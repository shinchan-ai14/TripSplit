/**
 * Pure logic behind the expense form and list, kept out of React so it can be
 * unit-tested (src/lib/tests/expense-form.test.ts). The server re-checks
 * everything (src/lib/trip-rules.ts); these checks give instant feedback.
 */
import { decimalToMinorUnits, formatMoney } from './money';
import { equalSplit } from './split';
import { isEligible, type MembershipWindow } from './membership';
import { dateKeyIST, dateTimeLocalToIso, formatTripRange, isWithinTrip } from './time';
import { EXPENSE_CATEGORIES, type ExpenseCategory, type SplitType } from './types';

export interface ExpenseFormValues {
  title: string;
  amount: string;
  category: ExpenseCategory;
  /** datetime-local input value */
  expenseAt: string;
  paidBy: string;
  description: string;
  isFixedCost: boolean;
  splitType: SplitType;
  participantIds: string[];
  exactAmounts: Record<string, string>;
}

export interface ExpensePayload {
  title: string;
  amount: string;
  category: ExpenseCategory;
  expenseAt: string;
  paidBy: string;
  description: string;
  isFixedCost: boolean;
  splitType: SplitType;
  participantIds: string[];
  allocations: { userId: string; amount: string }[];
}

const AMOUNT_RE = /^\d{1,10}(\.\d{1,2})?$/;
const ZERO = BigInt(0);

/** Minor units (paise) from a typed amount, or null if it is not a valid amount. */
export function parseAmount(text: string): bigint | null {
  const t = text.trim();
  return AMOUNT_RE.test(t) ? decimalToMinorUnits(t) : null;
}

/** A Select value as a category, falling back to "other". */
export function asCategory(value: string): ExpenseCategory {
  return EXPENSE_CATEGORIES.find((c) => c.value === value)?.value ?? 'other';
}

/** Who is included by default at a moment: everyone on the trip then (the late-joiner rule). */
export function defaultParticipants(members: readonly MembershipWindow[], iso: string): string[] {
  return members.filter((m) => isEligible(m, iso)).map((m) => m.user_id);
}

/** Total of the exact amounts typed so far, and whether any of them is not a valid number. */
export function exactAllocationTotal(exactAmounts: Record<string, string>): { total: bigint; invalid: boolean } {
  let total = ZERO;
  let invalid = false;
  for (const v of Object.values(exactAmounts)) {
    if (!v.trim()) continue;
    const parsed = parseAmount(v);
    if (parsed === null) invalid = true;
    else total += parsed;
  }
  return { total, invalid };
}

/** "₹800.00 each", or a range when the paise do not divide evenly. Null when there is nothing to show. */
export function equalSplitPreview(amount: string, participantIds: readonly string[], currency: string): string | null {
  const minor = parseAmount(amount);
  if (!minor || minor <= ZERO || participantIds.length === 0) return null;
  const shares = Object.values(equalSplit(minor, [...participantIds]));
  const min = shares.reduce((a, b) => (b < a ? b : a));
  const max = shares.reduce((a, b) => (b > a ? b : a));
  return min === max
    ? `${formatMoney(min, currency)} each`
    : `${formatMoney(min, currency)} to ${formatMoney(max, currency)} each (the extra paise go to the first people in the list so the total matches exactly)`;
}

export interface ExpenseFormContext {
  trip: { start_date: string; end_date: string };
  members: readonly MembershipWindow[];
  isAdmin: boolean;
  currency: string;
  nameOf: (userId: string) => string;
}

/** Check the form and return the values to send to the server, or the first problem. */
export function validateExpenseForm(form: ExpenseFormValues, ctx: ExpenseFormContext): { error: string } | { payload: ExpensePayload } {
  const title = form.title.trim();
  if (!title) return { error: 'Enter a title.' };
  const amountMinor = parseAmount(form.amount);
  if (!amountMinor || amountMinor <= ZERO) return { error: 'Enter an amount more than zero, like 1200 or 1200.50.' };
  const atIso = dateTimeLocalToIso(form.expenseAt);
  if (!atIso) return { error: 'Pick a date and time.' };
  if (!isWithinTrip(atIso, ctx.trip.start_date, ctx.trip.end_date)) {
    return { error: `The expense date must be between ${formatTripRange(ctx.trip.start_date, ctx.trip.end_date)}, the trip dates.` };
  }
  const byId = new Map(ctx.members.map((m) => [m.user_id, m]));
  const payer = byId.get(form.paidBy);
  if (!payer) return { error: 'Choose who paid.' };
  if (!ctx.isAdmin && !isEligible(payer, atIso)) return { error: `${ctx.nameOf(payer.user_id)} was not on the trip at that time.` };

  let participantIds: string[];
  let allocations: { userId: string; amount: string }[] = [];
  if (form.splitType === 'equal') {
    participantIds = form.participantIds;
    if (participantIds.length === 0) return { error: 'Choose at least one person to split this with.' };
  } else {
    const { total, invalid } = exactAllocationTotal(form.exactAmounts);
    if (invalid) return { error: 'Enter each amount as a number, like 400 or 400.50.' };
    allocations = Object.entries(form.exactAmounts)
      .filter(([, v]) => (parseAmount(v) ?? ZERO) > ZERO)
      .map(([userId, v]) => ({ userId, amount: v.trim() }));
    if (allocations.length === 0) return { error: 'Enter an amount for at least one person.' };
    if (total !== amountMinor) {
      return {
        error: `The amounts add up to ${formatMoney(total, ctx.currency)}, but the expense is ${formatMoney(amountMinor, ctx.currency)}.`,
      };
    }
    participantIds = allocations.map((a) => a.userId);
  }

  if (!ctx.isAdmin) {
    const blocked = participantIds.find((id) => {
      const m = byId.get(id);
      return !m || !isEligible(m, atIso);
    });
    if (blocked) return { error: `${ctx.nameOf(blocked)} was not on the trip at that time. Only an admin can include them.` };
  }

  return {
    payload: {
      title,
      amount: form.amount.trim(),
      category: form.category,
      expenseAt: atIso,
      paidBy: form.paidBy,
      description: form.description.trim(),
      isFixedCost: form.isFixedCost,
      splitType: form.splitType,
      participantIds: form.splitType === 'equal' ? participantIds : [],
      allocations,
    },
  };
}

/** Why someone is greyed out at a moment, e.g. "joined 4 Jan 2027, 10:00 am". */
export function notOnTripReason(member: MembershipWindow, iso: string, formatTime: (v: string) => string): string {
  if (Date.parse(member.joined_at) > Date.parse(iso)) return `joined ${formatTime(member.joined_at)}`;
  if (member.left_at) return `left ${formatTime(member.left_at)}`;
  return '';
}

// ---------------------------------------------------------------------------
// List filtering
// ---------------------------------------------------------------------------

export interface ExpenseFilters {
  category: string;
  payer: string;
  person: string;
  day: string;
  sort: 'newest' | 'oldest';
}

export const NO_FILTERS: ExpenseFilters = { category: 'all', payer: 'all', person: 'all', day: 'all', sort: 'newest' };

interface FilterableExpense {
  id: string;
  category: string;
  paid_by: string;
  expense_at: string;
}

/** Group split rows by the expense they belong to. */
export function groupByExpense<T extends { expense_id: string }>(rows: readonly T[]): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const list = map.get(row.expense_id) ?? [];
    list.push(row);
    map.set(row.expense_id, list);
  }
  return map;
}

/** Apply the list filters and sort by date. */
export function filterExpenses<T extends FilterableExpense>(
  expenses: readonly T[],
  splitsByExpense: Map<string, { user_id: string }[]>,
  f: ExpenseFilters
): T[] {
  return expenses
    .filter((e) => {
      if (f.category !== 'all' && e.category !== f.category) return false;
      if (f.payer !== 'all' && e.paid_by !== f.payer) return false;
      if (f.day !== 'all' && dateKeyIST(e.expense_at) !== f.day) return false;
      if (f.person !== 'all' && !(splitsByExpense.get(e.id) ?? []).some((s) => s.user_id === f.person)) return false;
      return true;
    })
    .sort((a, b) => {
      const diff = Date.parse(a.expense_at) - Date.parse(b.expense_at);
      return f.sort === 'newest' ? -diff : diff;
    });
}

/** The distinct Indian calendar days that have expenses, oldest first. */
export function expenseDays(expenses: readonly { expense_at: string }[]): string[] {
  return Array.from(new Set(expenses.map((e) => dateKeyIST(e.expense_at)))).filter(Boolean).sort();
}
