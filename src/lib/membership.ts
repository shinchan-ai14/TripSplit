/**
 * Late-joiner / early-departure eligibility rules.
 *
 * A trip member's default eligibility for an expense is determined by
 * actual timestamps, not calendar days:
 *
 *   eligible  <=>  joined_at <= expense_at  AND  (left_at IS NULL OR expense_at < left_at)
 *
 * This default can always be overridden by the Admin explicitly adding or
 * removing a participant on a specific expense (stored as an
 * `is_historical_override` row in expense_splits) — but the override is
 * never silently recomputed when membership later changes, because the
 * actual split rows are the source of truth once an expense is saved.
 */

export interface MembershipWindow {
  user_id: string;
  joined_at: string; // ISO timestamp
  left_at: string | null; // ISO timestamp or null if still active
}

/** Is this member eligible, by default, for an expense at the given timestamp? */
export function isEligible(member: MembershipWindow, expenseAt: string | Date): boolean {
  const joinedMs = new Date(member.joined_at).getTime();
  const expenseMs = new Date(expenseAt).getTime();

  if (joinedMs > expenseMs) return false; // hasn't joined yet at expense time
  if (member.left_at != null) {
    const leftMs = new Date(member.left_at).getTime();
    if (expenseMs >= leftMs) return false; // already left by expense time (inclusive)
  }
  return true;
}

/** Default eligible participant user ids for an expense at the given timestamp. */
export function defaultEligibleParticipants(
  members: MembershipWindow[],
  expenseAt: string | Date
): string[] {
  return members.filter((m) => isEligible(m, expenseAt)).map((m) => m.user_id);
}

/**
 * Resolve the actual participant list for an expense, given:
 *  - the trip's membership windows,
 *  - the expense timestamp,
 *  - and any admin-specified historical overrides.
 *
 * `includeOverrides` are user ids the Admin explicitly added even though
 * they fail the default eligibility check (e.g. a late joiner who agreed to
 * retroactively cover part of an earlier cost).
 * `excludeOverrides` are user ids the Admin explicitly removed even though
 * they would otherwise default in (rare, but supported for correctness).
 */
export function resolveParticipants(
  members: MembershipWindow[],
  expenseAt: string | Date,
  includeOverrides: string[] = [],
  excludeOverrides: string[] = []
): string[] {
  const defaults = new Set(defaultEligibleParticipants(members, expenseAt));
  for (const id of includeOverrides) defaults.add(id);
  for (const id of excludeOverrides) defaults.delete(id);
  return Array.from(defaults);
}
