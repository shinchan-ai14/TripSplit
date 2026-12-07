/**
 * Live balance calculation.
 *
 * For every member:
 *   paid     = sum of amount_minor_units of expenses they are `paid_by`
 *   consumed = sum of share_minor_units of expense_splits rows for them
 *   net      = paid - consumed
 *
 * Convention (matches the problem statement):
 *   net > 0  => this person should RECEIVE money (net creditor)
 *   net < 0  => this person should PAY money (net debtor)
 *
 * A payer who is also a participant simply has both a `paid` entry and a
 * `consumed` entry for the same expense — their own share is never counted
 * as something owed TO themselves, because `consumed` only ever reduces
 * the SAME person's net, it is not transferred to anyone.
 *
 * Confirmed settlement_payments (actual money that has changed hands,
 * recorded separately from the generated settlement suggestion) are then
 * applied on top, so the "outstanding" balance reflects what's really left.
 *
 * INVARIANT: sum of all net balances (before or after payments) is always
 * exactly zero for a closed set of expenses/payments — this is enforced by
 * construction (every unit paid is matched by units consumed) and verified
 * by unit tests.
 */

import type { MinorUnits } from './money';

export interface ExpenseForBalance {
  id: string;
  paid_by: string;
  amount_minor_units: MinorUnits | number | string;
}

export interface ExpenseSplitForBalance {
  expense_id: string;
  user_id: string;
  share_minor_units: MinorUnits | number | string;
}

export interface SettlementPaymentForBalance {
  from_user_id: string;
  to_user_id: string;
  amount_minor_units: MinorUnits | number | string;
}

export interface MemberBalance {
  userId: string;
  paid: MinorUnits;
  consumed: MinorUnits;
  /** paid - consumed, BEFORE recorded settlement payments are applied */
  grossNet: MinorUnits;
  /** grossNet adjusted for confirmed settlement payments already made */
  netBalance: MinorUnits;
}

export function computeBalances(
  memberUserIds: string[],
  expenses: ExpenseForBalance[],
  expenseSplits: ExpenseSplitForBalance[],
  settlementPayments: SettlementPaymentForBalance[] = []
): Record<string, MemberBalance> {
  const balances: Record<string, { paid: MinorUnits; consumed: MinorUnits }> = {};
  const ensure = (id: string) => {
    if (!balances[id]) balances[id] = { paid: 0n, consumed: 0n };
    return balances[id];
  };
  memberUserIds.forEach(ensure);

  const splitsByExpense = new Map<string, ExpenseSplitForBalance[]>();
  for (const s of expenseSplits) {
    const list = splitsByExpense.get(s.expense_id) ?? [];
    list.push(s);
    splitsByExpense.set(s.expense_id, list);
  }

  for (const exp of expenses) {
    ensure(exp.paid_by).paid += BigInt(exp.amount_minor_units);
    for (const s of splitsByExpense.get(exp.id) ?? []) {
      ensure(s.user_id).consumed += BigInt(s.share_minor_units);
    }
  }

  const result: Record<string, MemberBalance> = {};
  for (const [userId, b] of Object.entries(balances)) {
    result[userId] = {
      userId,
      paid: b.paid,
      consumed: b.consumed,
      grossNet: b.paid - b.consumed,
      netBalance: b.paid - b.consumed, // adjusted below
    };
  }

  for (const p of settlementPayments) {
    const amt = BigInt(p.amount_minor_units);
    if (result[p.from_user_id]) result[p.from_user_id].netBalance += amt; // paying off reduces what they owe
    if (result[p.to_user_id]) result[p.to_user_id].netBalance -= amt; // receiving reduces what they're owed
  }

  return result;
}

/** Extract just {userId: netBalance} for feeding into the settlement algorithm. */
export function netBalancesOnly(
  balances: Record<string, MemberBalance>,
  useOutstanding = true
): Record<string, MinorUnits> {
  const out: Record<string, MinorUnits> = {};
  for (const [id, b] of Object.entries(balances)) {
    out[id] = useOutstanding ? b.netBalance : b.grossNet;
  }
  return out;
}

/** Sanity check used by unit tests and (optionally) at runtime after any mutation. */
export function sumOfNetBalances(balances: Record<string, MemberBalance>): MinorUnits {
  return Object.values(balances).reduce((acc, b) => acc + b.netBalance, 0n);
}
