/**
 * Expense split calculation — the two supported split types.
 *
 * Both functions work entirely in integer minor units (see money.ts) and
 * guarantee the individual shares always sum EXACTLY to the expense total.
 */

import type { MinorUnits } from './money';

export type SplitShares = Record<string, MinorUnits>; // userId -> share in minor units

/**
 * Equal split: divide the total evenly among participants.
 *
 * When the total doesn't divide evenly, the remainder (1 minor unit each)
 * is distributed deterministically: participant ids are sorted
 * lexicographically and the first N = (total % participantCount)
 * participants each receive one extra minor unit. This is deterministic
 * regardless of the order ids were passed in, and the shares always sum
 * exactly to the total.
 */
export function equalSplit(totalMinorUnits: MinorUnits, participantIds: string[]): SplitShares {
  if (participantIds.length === 0) {
    throw new Error('EMPTY_PARTICIPANTS: an expense must be split among at least one person');
  }
  const uniqueIds = Array.from(new Set(participantIds)).sort();
  const n = BigInt(uniqueIds.length);
  const total = BigInt(totalMinorUnits);
  const base = total / n;
  const remainder = total % n; // 0 <= remainder < n

  const shares: SplitShares = {};
  uniqueIds.forEach((id, i) => {
    shares[id] = base + (BigInt(i) < remainder ? 1n : 0n);
  });
  return shares;
}

/**
 * Exact split: caller supplies an exact minor-unit amount per participant.
 * Rejected outright if the allocations do not add up EXACTLY to the total
 * — never silently rescaled or rounded.
 */
export function exactSplit(
  totalMinorUnits: MinorUnits,
  allocations: Record<string, MinorUnits | number | string>
): SplitShares {
  const total = BigInt(totalMinorUnits);
  const entries = Object.entries(allocations);
  if (entries.length === 0) {
    throw new Error('EMPTY_PARTICIPANTS: an expense must be split among at least one person');
  }
  let sum = 0n;
  const shares: SplitShares = {};
  for (const [id, amt] of entries) {
    const v = BigInt(amt);
    if (v < 0n) throw new Error(`NEGATIVE_SHARE: ${id} cannot have a negative share`);
    shares[id] = v;
    sum += v;
  }
  if (sum !== total) {
    throw new Error(
      `EXACT_SPLIT_MISMATCH: allocations sum to ${sum} but the expense total is ${total}`
    );
  }
  return shares;
}

export type SplitType = 'equal' | 'exact';

/** Convenience dispatcher used by the expense form/server action. */
export function computeSplit(
  splitType: SplitType,
  totalMinorUnits: MinorUnits,
  participantIds: string[],
  exactAllocations?: Record<string, MinorUnits | number | string>
): SplitShares {
  if (splitType === 'equal') {
    return equalSplit(totalMinorUnits, participantIds);
  }
  if (!exactAllocations) {
    throw new Error('MISSING_ALLOCATIONS: exact split requires per-person amounts');
  }
  return exactSplit(totalMinorUnits, exactAllocations);
}
