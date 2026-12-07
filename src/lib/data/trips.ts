import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { computeBalances, type MemberBalance } from '@/lib/balances';
import { simplifyDebts, type Transfer } from '@/lib/settlement';

export async function getCurrentUser() {
  const supabase = createClient();
  const { data } = await supabase.auth.getUser();
  return data.user;
}

export async function getCurrentProfile() {
  const supabase = createClient();
  const user = await getCurrentUser();
  if (!user) return null;
  const { data } = await supabase.from('profiles').select('*').eq('id', user.id).single();
  return data;
}

export async function getMyTrips() {
  const supabase = createClient();
  const user = await getCurrentUser();
  if (!user) return [];

  const { data: memberships } = await supabase
    .from('trip_members')
    .select('trip_id, role, status, joined_at, left_at, trips(*)')
    .eq('user_id', user.id);

  return (memberships ?? [])
    .filter((m: any) => m.trips)
    .map((m: any) => ({ ...m.trips, myRole: m.role, myStatus: m.status }));
}

export async function getTripWithMembers(tripId: string) {
  const supabase = createClient();
  const { data: trip } = await supabase.from('trips').select('*').eq('id', tripId).single();
  if (!trip) return null;

  const { data: members } = await supabase
    .from('trip_members')
    .select('*, profile:profiles(*)')
    .eq('trip_id', tripId)
    .order('joined_at', { ascending: true });

  return { trip, members: members ?? [] };
}

export async function getMyMembership(tripId: string) {
  const supabase = createClient();
  const user = await getCurrentUser();
  if (!user) return null;
  const { data } = await supabase
    .from('trip_members')
    .select('*')
    .eq('trip_id', tripId)
    .eq('user_id', user.id)
    .maybeSingle();
  return data;
}

export async function getRouteStops(tripId: string) {
  const supabase = createClient();
  const { data } = await supabase
    .from('route_stops')
    .select('*')
    .eq('trip_id', tripId)
    .order('stop_order', { ascending: true });
  return data ?? [];
}

export async function getRouteLegs(tripId: string) {
  const supabase = createClient();
  const { data } = await supabase.from('route_legs').select('*').eq('trip_id', tripId);
  return data ?? [];
}

export async function getExpensesWithSplits(tripId: string) {
  const supabase = createClient();
  const { data: expenses } = await supabase
    .from('expenses')
    .select('*, payer:profiles!expenses_paid_by_fkey(*)')
    .eq('trip_id', tripId)
    .order('expense_at', { ascending: false });

  const expenseIds = (expenses ?? []).map((e: any) => e.id);
  let splits: any[] = [];
  if (expenseIds.length > 0) {
    const { data } = await supabase
      .from('expense_splits')
      .select('*, profile:profiles(*)')
      .in('expense_id', expenseIds);
    splits = data ?? [];
  }
  return { expenses: expenses ?? [], splits };
}

export async function getSettlementPayments(tripId: string) {
  const supabase = createClient();
  const { data } = await supabase.from('settlement_payments').select('*').eq('trip_id', tripId);
  return data ?? [];
}

export async function getActivityLog(tripId: string, limit = 20) {
  const supabase = createClient();
  const { data } = await supabase
    .from('activity_logs')
    .select('*, actor:profiles(*)')
    .eq('trip_id', tripId)
    .order('created_at', { ascending: false })
    .limit(limit);
  return data ?? [];
}

/** Computes every member's live balance for a trip, from real DB rows. */
export async function computeTripBalances(tripId: string): Promise<Record<string, MemberBalance>> {
  const tripData = await getTripWithMembers(tripId);    // Fixed null handling for trip members
  const members = tripData?.members ?? [];
  const { expenses, splits } = await getExpensesWithSplits(tripId);
  const payments = await getSettlementPayments(tripId);

  return computeBalances(
    members.map((m: any) => m.user_id),
    expenses.map((e: any) => ({ id: e.id, paid_by: e.paid_by, amount_minor_units: e.amount_minor_units })),
    splits.map((s: any) => ({
      expense_id: s.expense_id,
      user_id: s.user_id,
      share_minor_units: s.share_minor_units,
    })),
    payments.map((p: any) => ({
      from_user_id: p.from_user_id,
      to_user_id: p.to_user_id,
      amount_minor_units: p.amount_minor_units,
    }))
  );
}

/** Computes the current minimal settlement plan from live balances. */
export async function computeTripSettlement(tripId: string): Promise<Transfer[]> {
  const balances = await computeTripBalances(tripId);
  const net: Record<string, bigint> = {};
  for (const [id, b] of Object.entries(balances)) net[id] = b.netBalance;
  return simplifyDebts(net);
}
