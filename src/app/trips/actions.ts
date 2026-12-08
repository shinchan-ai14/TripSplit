'use server';

import { createClient } from '@/lib/supabase/server';
import { createTripSchema, createExpenseSchema, inviteCodeSchema } from '@/lib/validations';
import { decimalToMinorUnits } from '@/lib/money';
import { computeSplit } from '@/lib/split';
import { resolveParticipants, type MembershipWindow } from '@/lib/membership';
import { generateJoinCode } from '@/lib/utils';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

async function requireUser() {
  const supabase = createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error('UNAUTHENTICATED');
  return data.user;
}

async function requireAdmin(tripId: string) {
  const supabase = createClient();
  const user = await requireUser();
  const { data: membership } = await supabase
    .from('trip_members')
    .select('*')
    .eq('trip_id', tripId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!membership || membership.role !== 'admin' || membership.status !== 'active') {
    throw new Error('FORBIDDEN: only a trip admin can perform this action');
  }
  return { user, membership };
}

async function requireMember(tripId: string) {
  const supabase = createClient();
  const user = await requireUser();
  const { data: membership } = await supabase
    .from('trip_members')
    .select('*')
    .eq('trip_id', tripId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!membership || membership.status !== 'active') {
    throw new Error('FORBIDDEN: you are not an active member of this trip');
  }
  return { user, membership };
}

// ---------------------------------------------------------------------
// Trips
// ---------------------------------------------------------------------
export async function createTrip(input: unknown) {
  const parsed = createTripSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Invalid input' };

  const supabase = createClient();
  const user = await requireUser();
  const { name, origin, destination, startDate, endDate, baseCurrency, estimatedPerPerson } = parsed.data;

  let estimatedPerPersonMinor: string | null = null;
  try {
    estimatedPerPersonMinor = estimatedPerPerson ? decimalToMinorUnits(estimatedPerPerson).toString() : null;
  } catch {
    return { error: 'Enter a valid estimated cost per person, like 15000 or 15000.50' };
  }

  const { data: trip, error } = await supabase
    .from('trips')
    .insert({
      name,
      origin,
      destination,
      start_date: startDate,
      end_date: endDate,
      base_currency: baseCurrency,
      estimated_per_person_minor_units: estimatedPerPersonMinor,
      created_by: user.id,
      status: 'planning',
    })
    .select()
    .single();
  if (error || !trip) return { error: error?.message ?? 'Could not create trip' };

  await supabase.from('trip_members').insert({
    trip_id: trip.id,
    user_id: user.id,
    role: 'admin',
    status: 'active',
  });

  await supabase.from('trip_invites').insert({
    trip_id: trip.id,
    code: generateJoinCode(),
    created_by: user.id,
  });

  await supabase.from('activity_logs').insert({
    trip_id: trip.id,
    actor_id: user.id,
    action_type: 'trip_created',
    summary: `Trip "${name}" was created`,
  });

  redirect(`/trips/${trip.id}`);
}

export async function updateTripSettings(
  tripId: string,
  updates: Partial<{ name: string; budgetDecimal: string | null; estimatedPerPersonDecimal: string | null }>
): Promise<{ error?: string; success?: boolean }> {
  try {
    await requireAdmin(tripId);
  } catch (e) {
    return { error: e instanceof Error ? e.message.replace(/^.*?: /, '') : 'Not allowed' };
  }
  const supabase = createClient();
  const payload: Record<string, unknown> = {};
  if (updates.name) payload.name = updates.name;
  try {
    if (updates.budgetDecimal !== undefined) {
      payload.budget_minor_units = updates.budgetDecimal
        ? decimalToMinorUnits(updates.budgetDecimal).toString()
        : null;
    }
    if (updates.estimatedPerPersonDecimal !== undefined) {
      payload.estimated_per_person_minor_units = updates.estimatedPerPersonDecimal
        ? decimalToMinorUnits(updates.estimatedPerPersonDecimal).toString()
        : null;
    }
  } catch {
    return { error: 'Enter amounts as plain numbers, like 50000 or 15000.50' };
  }
  const { error } = await supabase.from('trips').update(payload).eq('id', tripId);
  if (error) return { error: error.message };
  revalidatePath(`/trips/${tripId}`);
  return { success: true };
}

/**
 * Admin-only: end the trip now, even if its planned end date is still in the
 * future. Closes the trip (so the final analytics and settlement are shown to
 * everyone) and moves the end date up to today. The end date never moves
 * earlier than the start date, so the database's date check always holds.
 */
export async function endTripEarly(tripId: string): Promise<{ error?: string; success?: boolean }> {
  let userId: string;
  try {
    const { user } = await requireAdmin(tripId);
    userId = user.id;
  } catch (e) {
    return { error: e instanceof Error ? e.message.replace(/^.*?: /, '') : 'Not allowed' };
  }
  const supabase = createClient();
  const { data: trip } = await supabase.from('trips').select('start_date, end_date').eq('id', tripId).single();
  if (!trip) return { error: 'Trip not found' };

  // Today's date as YYYY-MM-DD in India time (the app's home timezone).
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const startDate = String(trip.start_date);
  const plannedEnd = String(trip.end_date);
  let newEnd = plannedEnd;
  if (today < plannedEnd) newEnd = today < startDate ? startDate : today;

  const { error } = await supabase
    .from('trips')
    .update({ status: 'closed', closed_at: new Date().toISOString(), end_date: newEnd })
    .eq('id', tripId);
  if (error) return { error: error.message };

  await supabase.from('activity_logs').insert({
    trip_id: tripId,
    actor_id: userId,
    action_type: 'trip_closed',
    summary: newEnd !== plannedEnd ? 'The admin ended the trip early' : 'The admin ended the trip',
  });
  revalidatePath(`/trips/${tripId}`, 'layout');
  revalidatePath('/dashboard');
  return { success: true };
}

/**
 * Any active member: leave the trip from now on. Uses the leave_trip()
 * database function, which keeps the membership history and blocks the last
 * admin from leaving while other members remain.
 */
export async function leaveTrip(tripId: string): Promise<{ error?: string; success?: boolean }> {
  try {
    await requireUser();
  } catch {
    return { error: 'Please log in again.' };
  }
  const supabase = createClient();
  const { error } = await supabase.rpc('leave_trip', { p_trip_id: tripId });
  if (error) return { error: error.message.replace(/^.*?: /, '') };
  revalidatePath(`/trips/${tripId}`, 'layout');
  revalidatePath('/dashboard');
  return { success: true };
}

export async function closeTrip(tripId: string) {
  await requireAdmin(tripId);
  const supabase = createClient();
  const { error } = await supabase
    .from('trips')
    .update({ status: 'closed', closed_at: new Date().toISOString() })
    .eq('id', tripId);
  if (error) return { error: error.message };
  await supabase.from('activity_logs').insert({
    trip_id: tripId,
    action_type: 'trip_closed',
    summary: 'The trip admin closed the trip and generated the final settlement',
  });
  revalidatePath(`/trips/${tripId}`);
  return { success: true };
}

export async function reopenTrip(tripId: string) {
  await requireAdmin(tripId);
  const supabase = createClient();
  const { error } = await supabase.from('trips').update({ status: 'active', closed_at: null }).eq('id', tripId);
  if (error) return { error: error.message };
  revalidatePath(`/trips/${tripId}`);
  return { success: true };
}

// ---------------------------------------------------------------------
// Invites & membership
// ---------------------------------------------------------------------
export async function joinTripByCode(input: unknown) {
  const parsed = inviteCodeSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Invalid code' };

  const supabase = createClient();
  await requireUser();
  const { data: tripId, error } = await supabase.rpc('join_trip_via_invite', { p_code: parsed.data.code.toUpperCase() });
  if (error) return { error: error.message.replace(/^.*?: /, '') };

  const { data: member } = await supabase
    .from('trip_members')
    .select('trip_id')
    .eq('id', tripId)
    .maybeSingle();
  const resolvedTripId = member?.trip_id;
  if (resolvedTripId) redirect(`/trips/${resolvedTripId}`);
  return { success: true };
}

export async function markMemberLeft(tripId: string, userId: string, leftAtIso: string) {
  await requireAdmin(tripId);
  const supabase = createClient();
  const { error } = await supabase.rpc('mark_member_left', {
    p_trip_id: tripId,
    p_user_id: userId,
    p_left_at: leftAtIso,
  });
  if (error) return { error: error.message };
  revalidatePath(`/trips/${tripId}/members`);
  return { success: true };
}

export async function reactivateMember(tripId: string, userId: string) {
  await requireAdmin(tripId);
  const supabase = createClient();
  const { error } = await supabase
    .from('trip_members')
    .update({ status: 'active', left_at: null })
    .eq('trip_id', tripId)
    .eq('user_id', userId);
  if (error) return { error: error.message };
  revalidatePath(`/trips/${tripId}/members`);
  return { success: true };
}

export async function setMemberRole(tripId: string, userId: string, role: 'admin' | 'member') {
  await requireAdmin(tripId);
  const supabase = createClient();
  const { error } = await supabase.from('trip_members').update({ role }).eq('trip_id', tripId).eq('user_id', userId);
  if (error) return { error: error.message };
  revalidatePath(`/trips/${tripId}/members`);
  return { success: true };
}

// ---------------------------------------------------------------------
// Itinerary
// ---------------------------------------------------------------------
export async function addStop(
  tripId: string,
  stop: {
    placeName: string;
    address?: string;
    latitude?: number | null;
    longitude?: number | null;
    arrivalAt?: string | null;
    departureAt?: string | null;
    durationMinutes?: number | null;
    notes?: string;
    insertAfterOrder?: number | null; // null/undefined => append at end
  },
  travelModeFromPrevious?: string
) {
  const { user } = await requireMember(tripId);
  const supabase = createClient();

  const { data: existingStops } = await supabase
    .from('route_stops')
    .select('id, stop_order')
    .eq('trip_id', tripId)
    .order('stop_order', { ascending: true });

  const stops = existingStops ?? [];
  const insertAt = stop.insertAfterOrder != null ? stop.insertAfterOrder + 1 : stops.length;

  // Shift stop_order of everything at/after the insertion point to make room.
  for (const s of stops) {
    if (s.stop_order >= insertAt) {
      await supabase.from('route_stops').update({ stop_order: s.stop_order + 1 }).eq('id', s.id);
    }
  }

  const { data: newStop, error } = await supabase
    .from('route_stops')
    .insert({
      trip_id: tripId,
      stop_order: insertAt,
      place_name: stop.placeName,
      address: stop.address || null,
      latitude: stop.latitude ?? null,
      longitude: stop.longitude ?? null,
      arrival_at: stop.arrivalAt || null,
      departure_at: stop.departureAt || null,
      duration_minutes: stop.durationMinutes ?? null,
      notes: stop.notes || null,
      stop_type: insertAt === 0 ? 'origin' : 'intermediate',
      created_by: user.id,
    })
    .select()
    .single();
  if (error || !newStop) return { error: error?.message ?? 'Could not add stop' };

  // Rebuild legs for the whole trip: delete all legs, then recreate from
  // the new ordered stop list, PRESERVING travel_mode for any pair of stop
  // ids that already had a leg (so unaffected segments keep their mode).
  await rebuildLegsPreservingModes(tripId, newStop.id, travelModeFromPrevious);

  revalidatePath(`/trips/${tripId}/itinerary`);
  return { success: true, stop: newStop };
}

async function rebuildLegsPreservingModes(tripId: string, newlyInsertedStopId?: string, newLegMode?: string) {
  const supabase = createClient();
  const { data: stops } = await supabase
    .from('route_stops')
    .select('id, stop_order')
    .eq('trip_id', tripId)
    .order('stop_order', { ascending: true });
  const { data: existingLegs } = await supabase.from('route_legs').select('*').eq('trip_id', tripId);

  const legByPair = new Map<string, any>();
  for (const leg of existingLegs ?? []) legByPair.set(`${leg.from_stop_id}:${leg.to_stop_id}`, leg);

  const stopList = stops ?? [];
  const desiredPairs: Array<[string, string]> = [];
  for (let i = 0; i < stopList.length - 1; i++) {
    const from = stopList[i];
    const to = stopList[i + 1];
    if (!from || !to) continue;
    desiredPairs.push([from.id, to.id]);
  }

  // Delete legs that no longer correspond to a consecutive pair.
  const desiredKeys = new Set(desiredPairs.map(([a, b]) => `${a}:${b}`));
  for (const leg of existingLegs ?? []) {
    const key = `${leg.from_stop_id}:${leg.to_stop_id}`;
    if (!desiredKeys.has(key)) await supabase.from('route_legs').delete().eq('id', leg.id);
  }

  // Insert any missing legs, defaulting to a placeholder mode the UI will
  // immediately prompt the user to set (per spec: "ask the user to select
  // a mode when a new segment is created").
  for (const [fromId, toId] of desiredPairs) {
    const key = `${fromId}:${toId}`;
    if (legByPair.has(key)) continue; // preserved unchanged
    const involvesNewStop = fromId === newlyInsertedStopId || toId === newlyInsertedStopId;
    await supabase.from('route_legs').insert({
      trip_id: tripId,
      from_stop_id: fromId,
      to_stop_id: toId,
      travel_mode: involvesNewStop && newLegMode ? newLegMode : 'car',
    });
  }
}

export async function updateStop(tripId: string, stopId: string, updates: Record<string, unknown>) {
  await requireMember(tripId);
  const supabase = createClient();
  const { error } = await supabase.from('route_stops').update(updates).eq('id', stopId).eq('trip_id', tripId);
  if (error) return { error: error.message };
  revalidatePath(`/trips/${tripId}/itinerary`);
  return { success: true };
}

export async function deleteStop(tripId: string, stopId: string) {
  await requireMember(tripId);
  const supabase = createClient();
  const { error } = await supabase.from('route_stops').delete().eq('id', stopId).eq('trip_id', tripId);
  if (error) return { error: error.message };

  // Re-sequence remaining stop_order values and rebuild legs so the route
  // has no gaps and the segment on either side of the deleted stop is
  // reconnected (per spec: "update the affected route segments correctly").
  const { data: stops } = await supabase
    .from('route_stops')
    .select('id, stop_order')
    .eq('trip_id', tripId)
    .order('stop_order', { ascending: true });
  for (let i = 0; i < (stops?.length ?? 0); i++) {
    if (stops![i].stop_order !== i) {
      await supabase.from('route_stops').update({ stop_order: i }).eq('id', stops![i].id);
    }
  }
  await rebuildLegsPreservingModes(tripId);
  revalidatePath(`/trips/${tripId}/itinerary`);
  return { success: true };
}

export async function reorderStops(tripId: string, orderedStopIds: string[]) {
  await requireMember(tripId);
  const supabase = createClient();
  for (let i = 0; i < orderedStopIds.length; i++) {
    await supabase.from('route_stops').update({ stop_order: i }).eq('id', orderedStopIds[i]).eq('trip_id', tripId);
  }
  await rebuildLegsPreservingModes(tripId);
  revalidatePath(`/trips/${tripId}/itinerary`);
  return { success: true };
}

export async function setLegTravelMode(tripId: string, legId: string, travelMode: string) {
  await requireMember(tripId);
  const supabase = createClient();
  const { error } = await supabase.from('route_legs').update({ travel_mode: travelMode }).eq('id', legId).eq('trip_id', tripId);
  if (error) return { error: error.message };
  revalidatePath(`/trips/${tripId}/itinerary`);
  return { success: true };
}

// ---------------------------------------------------------------------
// Expenses
// ---------------------------------------------------------------------
export async function createExpense(tripId: string, input: unknown) {
  const parsed = createExpenseSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Invalid input' };
  const { user } = await requireMember(tripId);
  const supabase = createClient();

  const { data: trip } = await supabase.from('trips').select('base_currency').eq('id', tripId).single();
  if (!trip) return { error: 'Trip not found' };

  const amountMinor = decimalToMinorUnits(parsed.data.amount);
  const { title, category, expenseAt, paidBy, description, isFixedCost, split, historicalIncludeIds } = parsed.data;

  let participantIds: string[];
  let shares: Record<string, bigint>;

  if (split.splitType === 'equal') {
    // Resolve default eligible participants from membership windows, then
    // apply the admin's explicit historical overrides (if any) on top of
    // whatever the caller selected.
    const { data: members } = await supabase
      .from('trip_members')
      .select('user_id, joined_at, left_at')
      .eq('trip_id', tripId);
    const windows: MembershipWindow[] = members ?? [];
    const requested = new Set(split.participantIds);
    // Only keep requested participants who are actually eligible, UNLESS
    // explicitly included via historicalIncludeIds.
    const resolved = resolveParticipants(windows, expenseAt, historicalIncludeIds ?? []).filter((id) =>
      requested.has(id) || (historicalIncludeIds ?? []).includes(id)
    );
    participantIds = resolved.length > 0 ? resolved : Array.from(requested);
    shares = computeSplit('equal', amountMinor, participantIds);
  } else {
    const allocations: Record<string, string> = {};
    for (const a of split.allocations) allocations[a.userId] = a.amount;
    shares = computeSplit(
      'exact',
      amountMinor,
      [],
      Object.fromEntries(Object.entries(allocations).map(([k, v]) => [k, decimalToMinorUnits(v)]))
    );
    participantIds = Object.keys(shares);
  }

  const { data: expense, error } = await supabase
    .from('expenses')
    .insert({
      trip_id: tripId,
      title,
      amount_minor_units: amountMinor.toString(),
      currency: trip.base_currency,
      category,
      expense_at: expenseAt,
      paid_by: paidBy,
      split_type: split.splitType,
      description: description || null,
      is_fixed_cost: isFixedCost,
      created_by: user.id,
    })
    .select()
    .single();
  if (error || !expense) return { error: error?.message ?? 'Could not create expense' };

  const splitRows = participantIds.map((userId) => ({
    expense_id: expense.id,
    user_id: userId,
    share_minor_units: shares[userId].toString(),
    is_historical_override: (historicalIncludeIds ?? []).includes(userId),
  }));
  const { error: splitError } = await supabase.from('expense_splits').insert(splitRows);
  if (splitError) {
    await supabase.from('expenses').delete().eq('id', expense.id); // roll back
    return { error: splitError.message };
  }

  await supabase.from('activity_logs').insert({
    trip_id: tripId,
    actor_id: user.id,
    action_type: 'expense_added',
    summary: `${title} (${parsed.data.amount}) was added`,
  });

  revalidatePath(`/trips/${tripId}`);
  revalidatePath(`/trips/${tripId}/expenses`);
  revalidatePath(`/trips/${tripId}/balances`);
  return { success: true, expense };
}

export async function deleteExpense(tripId: string, expenseId: string) {
  const { user, membership } = await requireMember(tripId);
  const supabase = createClient();
  const { data: expense } = await supabase.from('expenses').select('created_by, title').eq('id', expenseId).single();
  if (!expense) return { error: 'Expense not found' };
  if (membership.role !== 'admin' && expense.created_by !== user.id) {
    return { error: 'Only the person who added this expense, or a trip admin, can delete it.' };
  }
  const { error } = await supabase.from('expenses').delete().eq('id', expenseId);
  if (error) return { error: error.message };
  await supabase.from('activity_logs').insert({
    trip_id: tripId,
    actor_id: user.id,
    action_type: 'expense_deleted',
    summary: `${expense.title} was deleted`,
  });
  revalidatePath(`/trips/${tripId}`);
  revalidatePath(`/trips/${tripId}/expenses`);
  revalidatePath(`/trips/${tripId}/balances`);
  return { success: true };
}

// ---------------------------------------------------------------------
// Settlement payments
// ---------------------------------------------------------------------
export async function recordSettlementPayment(
  tripId: string,
  fromUserId: string,
  toUserId: string,
  amountDecimal: string,
  note?: string
) {
  const { user } = await requireMember(tripId);
  const supabase = createClient();
  const { data: trip } = await supabase.from('trips').select('base_currency').eq('id', tripId).single();
  if (!trip) return { error: 'Trip not found' };

  const { error } = await supabase.from('settlement_payments').insert({
    trip_id: tripId,
    from_user_id: fromUserId,
    to_user_id: toUserId,
    amount_minor_units: decimalToMinorUnits(amountDecimal).toString(),
    currency: trip.base_currency,
    note: note || null,
    recorded_by: user.id,
  });
  if (error) return { error: error.message };
  revalidatePath(`/trips/${tripId}/balances`);
  revalidatePath(`/trips/${tripId}/analytics`);
  return { success: true };
}
