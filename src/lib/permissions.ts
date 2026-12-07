/**
 * Centralised permission checks. UI buttons are hidden based on these same
 * functions, but the REAL enforcement is server-side: every server action
 * and RPC re-checks role/membership against the database (see
 * supabase/migrations/0002_rls.sql) rather than trusting a client-supplied
 * role or user id.
 */

export type TripRole = 'admin' | 'member';
export type MembershipStatus = 'active' | 'left';

export interface TripMembership {
  user_id: string;
  role: TripRole;
  status: MembershipStatus;
}

export function isAdmin(membership: TripMembership | null | undefined): boolean {
  return !!membership && membership.role === 'admin' && membership.status === 'active';
}

export function isActiveMember(membership: TripMembership | null | undefined): boolean {
  return !!membership && membership.status === 'active';
}

export function canEditTripSettings(m: TripMembership | null | undefined): boolean {
  return isAdmin(m);
}

export function canManageMembers(m: TripMembership | null | undefined): boolean {
  return isAdmin(m);
}

export function canCloseOrReopenTrip(m: TripMembership | null | undefined): boolean {
  return isAdmin(m);
}

export function canAddExpense(m: TripMembership | null | undefined): boolean {
  return isActiveMember(m);
}

export function canEditOrDeleteExpense(
  m: TripMembership | null | undefined,
  expenseCreatedBy: string
): boolean {
  if (!isActiveMember(m)) return false;
  return isAdmin(m) || m!.user_id === expenseCreatedBy;
}

export function canEditItinerary(m: TripMembership | null | undefined): boolean {
  return isActiveMember(m);
}

export function canInviteMembers(m: TripMembership | null | undefined, allowMemberInvites: boolean): boolean {
  if (!isActiveMember(m)) return false;
  return isAdmin(m) || allowMemberInvites;
}

export function canOverrideHistoricalParticipation(m: TripMembership | null | undefined): boolean {
  return isAdmin(m);
}
