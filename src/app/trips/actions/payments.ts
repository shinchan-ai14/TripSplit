'use server';

/** Recording settlement payments that actually happened. */

import { paymentSchema } from '@/lib/validations';
import { decimalToMinorUnits, formatMoney } from '@/lib/money';
import { formatTripDate, todayIST, tripStartMs } from '@/lib/time';
import { cleanDbError, firstIssue } from '@/lib/action-errors';
import { maxPayment } from '@/lib/trip-rules';
import { computeTripBalances } from '@/lib/data/trips';
import { type ActionResult, guard, loadTrip, logActivity, refreshTrip } from './context';

/**
 * Record a payment that actually happened. You can record a payment you made
 * or received; an admin can record any. People who have left can still
 * settle up. The amount cannot be more than the payer still owes or the
 * receiver is still owed, which stops typos from flipping balances.
 */
export async function recordSettlementPayment(tripId: string, input: unknown): Promise<ActionResult> {
  return guard(async () => {
    const ctx = await loadTrip(tripId, { active: false });
    const parsed = paymentSchema.safeParse(input);
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    const d = parsed.data;
    const currency = ctx.trip.base_currency;

    if (!ctx.isAdmin && d.fromUserId !== ctx.userId && d.toUserId !== ctx.userId) {
      return { error: 'You can only record payments you made or received. An admin can record others.' };
    }

    const amountMinor = decimalToMinorUnits(d.amount);
    if (amountMinor <= BigInt(0)) return { error: 'The amount must be more than zero.' };

    const today = todayIST();
    if (d.paidOn > today) return { error: 'The payment date cannot be in the future.' };
    const paidAt = `${d.paidOn}T12:00:00+05:30`;
    if (Date.parse(paidAt) < tripStartMs(ctx.trip.start_date)) {
      return { error: `The payment date cannot be before the trip started (${formatTripDate(ctx.trip.start_date)}).` };
    }

    const balances = await computeTripBalances(ctx.trip.id);
    const from = balances[d.fromUserId];
    const to = balances[d.toUserId];
    if (!from || !to) return { error: 'Both people must be members of this trip.' };
    if (from.netBalance >= BigInt(0)) return { error: 'The payer does not owe anything right now.' };
    if (to.netBalance <= BigInt(0)) return { error: 'The receiver is not owed anything right now.' };
    const limit = maxPayment(from.netBalance, to.netBalance);
    if (amountMinor > limit) {
      return { error: `That is more than is outstanding. The most this payment can be is ${formatMoney(limit, currency)}.` };
    }

    const { error } = await ctx.supabase.from('settlement_payments').insert({
      trip_id: ctx.trip.id,
      from_user_id: d.fromUserId,
      to_user_id: d.toUserId,
      amount_minor_units: amountMinor.toString(),
      currency,
      paid_at: paidAt,
      note: d.note || null,
      recorded_by: ctx.userId,
    });
    if (error) return { error: cleanDbError(error.message) };

    await logActivity(ctx, 'payment_recorded', `A payment of ${formatMoney(amountMinor, currency)} was recorded`);
    refreshTrip(ctx.trip.id);
    return { success: true };
  });
}
