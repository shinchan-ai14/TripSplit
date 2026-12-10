import 'server-only';
import { cache } from 'react';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { computeBalances, type MemberBalance } from '@/lib/balances';
import { simplifyDebts, type Transfer } from '@/lib/settlement';
import { isActiveMember, isAdmin } from '@/lib/permissions';
import type {
  ActivityLog,
  Expense,
  ExpenseSplit,
  Profile,
  RouteLeg,
  RouteStop,
  SettlementPayment,
  Trip,
  TripMember,
} from '@/lib/types';

/*
 * Read-only data access for Server Components. Every function is wrapped in
 * React's cache(), so a page and its layout can ask for the same data and it
 * is only fetched once per request. Row level security in the database
 * decides what each user can read; these functions never use the service key.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type MemberWithProfile = TripMember & {
  profile: (Pick<Profile, 'display_name' | 'avatar_url'> & Partial<Pick<Profile, 'username' | 'upi_id'>>) | null;
};
export type ExpenseWithPayer = Expense & { payer: Pick<Profile, 'display_name'> | null };
export type ActivityWithActor = ActivityLog & { actor: Pick<Profile, 'display_name'> | null };
export type TripSummary = Trip & { myRole: TripMember['role']; myStatus: TripMember['status'] };

export const getCurrentUser = cache(async () => {
  const supabase = createClient();
  const { data } = await supabase.auth.getUser();
  return data.user;
});

export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = createClient();
  const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
  return (data as Profile | null) ?? null;
});

export const getMyTrips = cache(async (): Promise<TripSummary[]> => {
  const user = await getCurrentUser();
  if (!user) return [];
  const supabase = createClient();
  const { data } = await supabase
    .from('trip_members')
    .select('role, status, trips(*)')
    .eq('user_id', user.id);

  type Row = { role: TripMember['role']; status: TripMember['status']; trips: Trip | Trip[] | null };
  return ((data ?? []) as Row[]).flatMap((row) => {
    const trip = Array.isArray(row.trips) ? row.trips[0] : row.trips;
    return trip ? [{ ...trip, myRole: row.role, myStatus: row.status }] : [];
  });
});

export const getTripWithMembers = cache(
  async (tripId: string): Promise<{ trip: Trip; members: MemberWithProfile[] } | null> => {
    if (!UUID_RE.test(tripId)) return null;
    const supabase = createClient();
    const { data: trip } = await supabase.from('trips').select('*').eq('id', tripId).maybeSingle();
    if (!trip) return null;

    const loadMembers = (profileColumns: string) =>
      supabase
        .from('trip_members')
        .select(`*, profile:profiles(${profileColumns})`)
        .eq('trip_id', tripId)
        .order('joined_at', { ascending: true });

    const full = await loadMembers('display_name, avatar_url, username, upi_id');
    // Before migration 0007 runs, the user ID and UPI columns do not exist yet.
    // Fall back to the old columns so trip pages keep working.
    const members = full.error ? (await loadMembers('display_name, avatar_url')).data : full.data;

    return { trip: trip as Trip, members: (members ?? []) as unknown as MemberWithProfile[] };
  }
);

export const getMyMembership = cache(async (tripId: string): Promise<TripMember | null> => {
  const user = await getCurrentUser();
  const data = await getTripWithMembers(tripId);
  if (!user || !data) return null;
  return data.members.find((m) => m.user_id === user.id) ?? null;
});

export interface TripAccess {
  userId: string;
  trip: Trip;
  members: MemberWithProfile[];
  membership: TripMember;
  isAdmin: boolean;
  isActive: boolean;
  isClosed: boolean;
}

/**
 * Everything a trip page needs to decide what to show. Sends visitors who are
 * not signed in to the login page, and shows "not found" for trips that do
 * not exist or that the user is not a member of, so no trip data leaks.
 */
export const requireTripAccess = cache(async (tripId: string): Promise<TripAccess> => {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const data = await getTripWithMembers(tripId);
  if (!data) notFound();
  const membership = data.members.find((m) => m.user_id === user.id);
  if (!membership) notFound();
  return {
    userId: user.id,
    trip: data.trip,
    members: data.members,
    membership,
    isAdmin: isAdmin(membership),
    isActive: isActiveMember(membership),
    isClosed: data.trip.status === 'closed',
  };
});

export const getRouteStops = cache(async (tripId: string): Promise<RouteStop[]> => {
  const supabase = createClient();
  const { data } = await supabase
    .from('route_stops')
    .select('*')
    .eq('trip_id', tripId)
    .order('stop_order', { ascending: true });
  return (data ?? []) as RouteStop[];
});

export const getRouteLegs = cache(async (tripId: string): Promise<RouteLeg[]> => {
  const supabase = createClient();
  const { data } = await supabase.from('route_legs').select('*').eq('trip_id', tripId);
  return (data ?? []) as RouteLeg[];
});

export const getExpensesWithSplits = cache(
  async (tripId: string): Promise<{ expenses: ExpenseWithPayer[]; splits: ExpenseSplit[] }> => {
    const supabase = createClient();
    const { data: expenseRows } = await supabase
      .from('expenses')
      .select('*, payer:profiles!expenses_paid_by_fkey(display_name)')
      .eq('trip_id', tripId)
      .order('expense_at', { ascending: false });
    const expenses = (expenseRows ?? []) as ExpenseWithPayer[];
    if (expenses.length === 0) return { expenses, splits: [] };

    const { data: splitRows } = await supabase
      .from('expense_splits')
      .select('*')
      .in(
        'expense_id',
        expenses.map((e) => e.id)
      );
    return { expenses, splits: (splitRows ?? []) as ExpenseSplit[] };
  }
);

export const getSettlementPayments = cache(async (tripId: string): Promise<SettlementPayment[]> => {
  const supabase = createClient();
  const { data } = await supabase.from('settlement_payments').select('*').eq('trip_id', tripId);
  return (data ?? []) as SettlementPayment[];
});

export const getActivityLog = cache(async (tripId: string, limit = 20): Promise<ActivityWithActor[]> => {
  const supabase = createClient();
  const { data } = await supabase
    .from('activity_logs')
    .select('*, actor:profiles(display_name)')
    .eq('trip_id', tripId)
    .order('created_at', { ascending: false })
    .limit(limit);
  return (data ?? []) as ActivityWithActor[];
});

/** Every member's live balance for a trip, computed from the real ledger rows. */
export const computeTripBalances = cache(async (tripId: string): Promise<Record<string, MemberBalance>> => {
  const [tripData, { expenses, splits }, payments] = await Promise.all([
    getTripWithMembers(tripId),
    getExpensesWithSplits(tripId),
    getSettlementPayments(tripId),
  ]);
  return computeBalances(
    (tripData?.members ?? []).map((m) => m.user_id),
    expenses.map((e) => ({ id: e.id, paid_by: e.paid_by, amount_minor_units: e.amount_minor_units })),
    splits.map((s) => ({ expense_id: s.expense_id, user_id: s.user_id, share_minor_units: s.share_minor_units })),
    payments.map((p) => ({
      from_user_id: p.from_user_id,
      to_user_id: p.to_user_id,
      amount_minor_units: p.amount_minor_units,
    }))
  );
});

/** The current minimal settlement plan, from live balances. */
export const computeTripSettlement = cache(async (tripId: string): Promise<Transfer[]> => {
  const balances = await computeTripBalances(tripId);
  const net: Record<string, bigint> = {};
  for (const [id, b] of Object.entries(balances)) net[id] = b.netBalance;
  return simplifyDebts(net);
});
