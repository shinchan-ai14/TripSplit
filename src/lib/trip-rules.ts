/**
 * Pure business rules for itinerary stops and expenses. The server actions
 * call these after loading data from the database; keeping them free of any
 * database or framework code means every rule here is unit-tested
 * (src/lib/tests/trip-rules.test.ts).
 */
import { decimalToMinorUnits, formatMoney } from './money';
import { computeSplit } from './split';
import { isEligible, type MembershipWindow } from './membership';
import { formatTripDate, isWithinTrip } from './time';
import { MAX_AMOUNT_MINOR, type ExpenseInput, type StopInput } from './validations';

export interface TripDates {
  start_date: string;
  end_date: string;
}

export interface TripMemberWindow extends MembershipWindow {
  name: string;
}

export function tripRangeText(trip: TripDates): string {
  return `${formatTripDate(trip.start_date)} and ${formatTripDate(trip.end_date)}`;
}

// ---------------------------------------------------------------------------
// Stops
// ---------------------------------------------------------------------------

/** Why a stop's times are not allowed, or null when they are fine. */
export function stopDateError(
  arrivalAt: string | null | undefined,
  departureAt: string | null | undefined,
  trip: TripDates
): string | null {
  const range = tripRangeText(trip);
  if (arrivalAt && !isWithinTrip(arrivalAt, trip.start_date, trip.end_date)) {
    return `Arrival must be between ${range}, the trip dates.`;
  }
  if (departureAt && !isWithinTrip(departureAt, trip.start_date, trip.end_date)) {
    return `Departure must be between ${range}, the trip dates.`;
  }
  if (arrivalAt && departureAt && Date.parse(departureAt) < Date.parse(arrivalAt)) {
    return 'Departure cannot be before arrival.';
  }
  return null;
}

/** The only columns a stop form may write. Anything else in the request is ignored. */
export function stopColumns(s: StopInput) {
  const arrival = s.arrivalAt ? new Date(s.arrivalAt).toISOString() : null;
  const departure = s.departureAt ? new Date(s.departureAt).toISOString() : null;
  return {
    place_name: s.placeName,
    address: s.address || null,
    latitude: s.latitude ?? null,
    longitude: s.longitude ?? null,
    arrival_at: arrival,
    departure_at: departure,
    duration_minutes: arrival && departure ? Math.round((Date.parse(departure) - Date.parse(arrival)) / 60000) : null,
    notes: s.notes || null,
  };
}

/** Where a new stop goes: 'start', 'end', or after the stop with this id. Returns -1 if that stop is gone. */
export function insertionIndex(orderedStopIds: string[], position: string): number {
  if (position === 'start') return 0;
  if (position === 'end') return orderedStopIds.length;
  const i = orderedStopIds.indexOf(position);
  return i === -1 ? -1 : i + 1;
}

// ---------------------------------------------------------------------------
// Expenses
// ---------------------------------------------------------------------------

export interface ResolvedExpense {
  row: {
    title: string;
    amount_minor_units: string;
    category: ExpenseInput['category'];
    expense_at: string;
    paid_by: string;
    split_type: ExpenseInput['splitType'];
    description: string | null;
    is_fixed_cost: boolean;
  };
  splits: { user_id: string; share_minor_units: string; is_historical_override: boolean }[];
}

/**
 * Check an expense and work out every share on the server. The browser's own
 * calculations are never trusted.
 *  - The amount must be positive and the date inside the trip.
 *  - The payer and everyone in the split must be trip members.
 *  - Equal splits use exact paise (see split.ts); exact splits must add up to
 *    the total to the paisa.
 *  - Late-joiner rule: anyone not on the trip at that moment (joined later,
 *    or had already left) can only be included by an admin, and their share
 *    is flagged as an admin override.
 */
export function resolveExpense(
  input: ExpenseInput,
  ctx: { trip: TripDates; currency: string; members: TripMemberWindow[]; callerIsAdmin: boolean }
): ResolvedExpense | { error: string } {
  const amountMinor = decimalToMinorUnits(input.amount);
  if (amountMinor <= BigInt(0)) return { error: 'The amount must be more than zero.' };
  if (amountMinor > MAX_AMOUNT_MINOR) return { error: 'That amount is too large.' };

  const expenseAt = new Date(input.expenseAt).toISOString();
  if (!isWithinTrip(expenseAt, ctx.trip.start_date, ctx.trip.end_date)) {
    return { error: `The expense date must be between ${tripRangeText(ctx.trip)}, the trip dates.` };
  }

  const byId = new Map(ctx.members.map((m) => [m.user_id, m]));
  const nameOf = (id: string) => byId.get(id)?.name || 'That person';

  const payer = byId.get(input.paidBy);
  if (!payer) return { error: 'The person who paid must be a member of this trip.' };
  if (!ctx.callerIsAdmin && !isEligible(payer, expenseAt)) {
    return { error: `${payer.name} was not on the trip at that time. Only an admin can record a payment by them then.` };
  }

  let shares: Record<string, bigint>;
  if (input.splitType === 'equal') {
    const ids = Array.from(new Set(input.participantIds));
    if (ids.length === 0) return { error: 'Choose at least one person to split this with.' };
    shares = computeSplit('equal', amountMinor, ids);
  } else {
    const allocations: Record<string, bigint> = {};
    for (const a of input.allocations) {
      const v = decimalToMinorUnits(a.amount);
      if (v > BigInt(0)) allocations[a.userId] = (allocations[a.userId] ?? BigInt(0)) + v;
    }
    if (Object.keys(allocations).length === 0) return { error: 'Enter an amount for at least one person.' };
    const total = Object.values(allocations).reduce((sum, v) => sum + v, BigInt(0));
    if (total !== amountMinor) {
      return {
        error: `The amounts add up to ${formatMoney(total, ctx.currency)}, but the expense is ${formatMoney(amountMinor, ctx.currency)}. They must match exactly.`,
      };
    }
    shares = computeSplit('exact', amountMinor, [], allocations);
  }

  const overrides = new Set<string>();
  for (const id of Object.keys(shares)) {
    const member = byId.get(id);
    if (!member) return { error: 'Everyone in the split must be a member of this trip.' };
    if (!isEligible(member, expenseAt)) {
      if (!ctx.callerIsAdmin) {
        return {
          error: `${nameOf(id)} was not on the trip at that time, so they cannot be included. Only an admin can add someone to an expense from before they joined or after they left.`,
        };
      }
      overrides.add(id);
    }
  }

  return {
    row: {
      title: input.title,
      amount_minor_units: amountMinor.toString(),
      category: input.category,
      expense_at: expenseAt,
      paid_by: input.paidBy,
      split_type: input.splitType,
      description: input.description || null,
      is_fixed_cost: input.isFixedCost,
    },
    splits: Object.entries(shares).map(([user_id, share]) => ({
      user_id,
      share_minor_units: share.toString(),
      is_historical_override: overrides.has(user_id),
    })),
  };
}

// ---------------------------------------------------------------------------
// Settlement payments
// ---------------------------------------------------------------------------

/**
 * The most a payment from `payerNet` to `receiverNet` can be: what the payer
 * still owes, capped by what the receiver is still owed. Zero means no
 * payment is possible between these two people right now.
 */
export function maxPayment(payerNet: bigint, receiverNet: bigint): bigint {
  const owes = payerNet < BigInt(0) ? -payerNet : BigInt(0);
  const owed = receiverNet > BigInt(0) ? receiverNet : BigInt(0);
  return owes < owed ? owes : owed;
}
