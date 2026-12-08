/**
 * Centralised permission rules. The UI uses these to decide which buttons to
 * show, but they are not the security boundary: every server action re-checks
 * the caller's membership against the database, and row level security
 * (supabase/migrations/0006_validation_and_security.sql) enforces the same
 * rules even for direct database calls.
 */

export type TripRole = 'admin' | 'member';
export type MembershipStatus = 'active' | 'left';

export interface TripMembership {
  user_id: string;
  role: TripRole;
  status: MembershipStatus;
}

type MaybeMembership = TripMembership | null | undefined;

/** Still on the trip (has not left). */
export function isActiveMember(m: MaybeMembership): m is TripMembership {
  return !!m && m.status === 'active';
}

/** An admin who is still on the trip. */
export function isAdmin(m: MaybeMembership): boolean {
  return isActiveMember(m) && m.role === 'admin';
}

/** Change the route, add expenses: any active member, while the trip is open. */
export function canEditTrip(m: MaybeMembership, tripClosed: boolean): boolean {
  return !tripClosed && isActiveMember(m);
}

/** Edit or delete an expense: the person who added it, or an admin. */
export function canChangeExpense(m: MaybeMembership, expenseCreatedBy: string, tripClosed: boolean): boolean {
  if (tripClosed || !isActiveMember(m)) return false;
  return m.role === 'admin' || m.user_id === expenseCreatedBy;
}

/** Include someone in an expense from before they joined or after they left. */
export function canOverrideParticipation(m: MaybeMembership): boolean {
  return isAdmin(m);
}

/** Trip settings, member roles, closing and reopening the trip. */
export function canManageTrip(m: MaybeMembership): boolean {
  return isAdmin(m);
}

/** Record a settlement payment: the payer, the receiver, or an admin. */
export function canRecordPayment(m: MaybeMembership, fromUserId: string, toUserId: string): boolean {
  if (!m) return false;
  return isAdmin(m) || m.user_id === fromUserId || m.user_id === toUserId;
}
