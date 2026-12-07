/**
 * Debt simplification / final settlement.
 *
 * Given each member's net balance (positive = owed money, negative = owes
 * money), compute the minimum set of transfers that settles everyone to
 * zero, preserving every individual's net balance exactly.
 *
 * Algorithm: for small/typical group sizes (<= MAX_EXACT_N members with a
 * nonzero balance) this runs an exact branch-and-bound DFS — the classic
 * "Optimal Account Balancing" approach: repeatedly pick the first
 * unsettled person, try paying off a complementary (opposite-sign) person
 * in every possible pairing, and recurse, keeping the branch with the
 * fewest transactions. This explores the full search space (pruned by the
 * best solution found so far) and is proven optimal for the group sizes a
 * real trip has (a handful to a dozen people).
 *
 * For unusually large groups (more members with a nonzero balance than
 * MAX_EXACT_N) the exact search is exponential, so a deterministic greedy
 * fallback is used instead: repeatedly match the largest creditor with the
 * largest debtor. This is not guaranteed minimal but is correct (conserves
 * every balance exactly), fast (O(n log n)), and fully deterministic.
 *
 * This file contains NO randomness and NO LLM calls — settlement math is
 * always exact, deterministic TypeScript, per the hackathon's requirement
 * that money logic never be computed by an LLM.
 */

import type { MinorUnits } from './money';

export interface Transfer {
  from: string; // user id who pays
  to: string; // user id who receives
  amount: MinorUnits;
}

const MAX_EXACT_N = 10;

export function simplifyDebts(netBalances: Record<string, MinorUnits | number | string>): Transfer[] {
  const entries = Object.entries(netBalances)
    .map(([id, v]) => [id, BigInt(v)] as [string, bigint])
    .filter(([, v]) => v !== 0n);

  if (entries.length === 0) return [];

  if (entries.length <= MAX_EXACT_N) {
    return exactMinimumTransfers(entries);
  }
  return greedySettlement(entries);
}

/** Exact minimum-transaction-count settlement via pruned DFS (small/typical N). */
function exactMinimumTransfers(entries: Array<[string, bigint]>): Transfer[] {
  const ids = entries.map(([id]) => id);
  const amounts = entries.map(([, v]) => v);

  let best: { count: number; transfers: Transfer[] } = { count: Infinity, transfers: [] };

  function dfs(amts: bigint[], transfers: Transfer[]) {
    let i = 0;
    while (i < amts.length && amts[i] === 0n) i++;
    if (i === amts.length) {
      if (transfers.length < best.count) {
        best = { count: transfers.length, transfers: transfers.slice() };
      }
      return;
    }
    if (transfers.length >= best.count) return; // branch-and-bound prune

    for (let j = i + 1; j < amts.length; j++) {
      if (amts[j] === 0n) continue;
      const a = amts[i];
      const b = amts[j];
      if ((a > 0n && b > 0n) || (a < 0n && b < 0n)) continue; // only opposite signs settle directly

      const absA = a < 0n ? -a : a;
      const absB = b < 0n ? -b : b;
      const transferAmt = absA < absB ? absA : absB;

      const from = a < 0n ? ids[i] : ids[j];
      const to = a < 0n ? ids[j] : ids[i];

      const next = amts.slice();
      // Whichever side has the smaller magnitude is fully settled (becomes
      // zero); the other absorbs the signed remainder a + b. This keeps the
      // running total exactly conserved at every recursion step.
      if (absA <= absB) {
        next[i] = 0n;
        next[j] = a + b;
      } else {
        next[j] = 0n;
        next[i] = a + b;
      }

      transfers.push({ from, to, amount: transferAmt });
      dfs(next, transfers);
      transfers.pop();
    }
  }

  dfs(amounts.slice(), []);
  return best.transfers;
}

/** Deterministic O(n log n) greedy fallback for unusually large groups. */
function greedySettlement(entries: Array<[string, bigint]>): Transfer[] {
  type Party = { id: string; amt: bigint };
  const creditors: Party[] = [];
  const debtors: Party[] = [];
  for (const [id, v] of entries) {
    if (v > 0n) creditors.push({ id, amt: v });
    else if (v < 0n) debtors.push({ id, amt: -v });
  }
  // Deterministic ordering: largest first, ties broken by id for stability.
  creditors.sort((x, y) => (y.amt !== x.amt ? (y.amt > x.amt ? 1 : -1) : x.id.localeCompare(y.id)));
  debtors.sort((x, y) => (y.amt !== x.amt ? (y.amt > x.amt ? 1 : -1) : x.id.localeCompare(y.id)));

  const transfers: Transfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = debtors[i].amt < creditors[j].amt ? debtors[i].amt : creditors[j].amt;
    if (pay > 0n) transfers.push({ from: debtors[i].id, to: creditors[j].id, amount: pay });
    debtors[i].amt -= pay;
    creditors[j].amt -= pay;
    if (debtors[i].amt === 0n) i++;
    if (creditors[j].amt === 0n) j++;
  }
  return transfers;
}

/** Verifies a settlement plan exactly conserves every person's net balance. Used by tests and defensively before persisting a plan. */
export function verifyConservation(
  netBalances: Record<string, MinorUnits | number | string>,
  transfers: Transfer[]
): boolean {
  const resulting: Record<string, bigint> = {};
  for (const id of Object.keys(netBalances)) resulting[id] = 0n;
  for (const t of transfers) {
    resulting[t.from] = (resulting[t.from] ?? 0n) - t.amount;
    resulting[t.to] = (resulting[t.to] ?? 0n) + t.amount;
  }
  for (const [id, v] of Object.entries(netBalances)) {
    if ((resulting[id] ?? 0n) !== BigInt(v)) return false;
  }
  return true;
}
