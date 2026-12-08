'use server';

/**
 * Every change to trip data goes through these server actions. Each one
 * re-checks, on the server: that you are signed in, that you are a member
 * (and an admin where needed), that the trip is not closed, and that the
 * values are valid. The database repeats the most important checks with row
 * level security and triggers (supabase/migrations/0006_validation_and_security.sql),
 * so they hold even if someone calls the database directly.
 *
 * Actions never throw to the browser: they return { error } with a readable
 * message, or { success: true }.
 */

import { randomBytes } from 'crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import {
  MAX_AMOUNT_MINOR,
  createTripSchema,
  expenseInputSchema,
  inviteCodeSchema,
  paymentSchema,
  stopInputSchema,
  travelModeSchema,
  tripSettingsSchema,
} from '@/lib/validations';
import { decimalToMinorUnits, formatMoney } from '@/lib/money';
import { computeSplit } from '@/lib/split';
import { isEligible } from '@/lib/membership';
import { formatTripDate, isWithinTrip, todayIST, tripStartMs } from '@/lib/time';
import { computeTripBalances } from '@/lib/data/trips';

type ActionResult = { error?: string; success?: boolean };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An error whose message is safe and useful to show to the user. */
class ActionError extends Error {}

/** Turn a database error into a message a person can act on. */
function cleanDbError(message: string | undefined): string {
  if (!message) return 'Something went wrong. Please try again.';
  // Our own database checks raise "CODE: readable message".
  const own = message.match(/^[A-Z_]+: ([\s\S]+)$/);
  if (own && own[1]) return own[1].charAt(0).toUpperCase() + own[1].slice(1) + '.';
  if (message.includes('duplicate key')) return 'Someone else changed this at the same time. Refresh the page and try again.';
  if (message.includes('row-level security')) return 'You do not have permission to do that.';
  if (message.includes('violates check constraint')) return 'Some of the values are not allowed. Check the form and try again.';
  if (message.includes('violates foreign key')) return 'That item no longer exists. Refresh the page and try again.';
  return 'Something went wrong. Please try again.';
}

function firstIssue(error: { issues: { message: string }[] }): string {
  return error.issues[0]?.message ?? 'Check the form and try again.';
}

async function guard(fn: () => Promise<ActionResult>): Promise<ActionResult> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ActionError) return { error: e.message };
    console.error('[TripSplit action failed]', e);
    return { error: 'Something went wrong. Please try again.' };
  }
}

/**
 * A hard-to-guess join code such as "K7QM-R2XD": 8 characters from a
 * 32-letter alphabet (about 40 bits) from the cryptographic random generator.
 * The old version used Math.random, which is predictable. 0/O and 1/I are
 * left out so codes are easy to read aloud.
 */
function generateJoinCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 characters, so % 32 has no bias
  const bytes = randomBytes(8);
  let code = '';
  for (let i = 0; i < bytes.length; i++) code += alphabet[bytes[i] % alphabet.length];
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

interface TripRow {
  id: string;
  name: string;
  status: string;
  start_date: string;
  end_date: string;
  base_currency: string;
}

interface TripContext {
  supabase: ReturnType<typeof createClient>;
  userId: string;
  isAdmin: boolean;
  trip: TripRow;
}

/**
 * Load the trip and the caller's membership, and enforce the access rules.
 *  - active (default true): the caller must not have left the trip.
 *  - admin: the caller must be an active admin.
 *  - open: the trip must not be closed.
 */
async function loadTrip(
  tripId: unknown,
  opts: { active?: boolean; admin?: boolean; open?: boolean } = {}
): Promise<TripContext> {
  if (typeof tripId !== 'string' || !UUID_RE.test(tripId)) throw new ActionError('Trip not found.');
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new ActionError('Your session has expired. Please log in again.');

  const { data: membership } = await supabase
    .from('trip_members')
    .select('role, status')
    .eq('trip_id', tripId)
    .eq('user_id', auth.user.id)
    .maybeSingle();
  if (!membership) throw new ActionError('You are not a member of this trip.');

  const isActive = membership.status === 'active';
  const isAdmin = isActive && membership.role === 'admin';
  if ((opts.active ?? true) && !isActive) {
    throw new ActionError('You have left this trip, so you can no longer change it.');
  }
  if (opts.admin && !isAdmin) throw new ActionError('Only a trip admin can do that.');

  const { data: trip } = await supabase
    .from('trips')
    .select('id, name, status, start_date, end_date, base_currency')
    .eq('id', tripId)
    .single();
  if (!trip) throw new ActionError('Trip not found.');
  if (opts.open && trip.status === 'closed') {
    throw new ActionError('This trip is closed. An admin can reopen it from Settings to make changes.');
  }
  return { supabase, userId: auth.user.id, isAdmin, trip: trip as TripRow };
}

function tripRangeText(trip: TripRow): string {
  return `${formatTripDate(trip.start_date)} and ${formatTripDate(trip.end_date)}`;
}

async function logActivity(ctx: TripContext, actionType: string, summary: string) {
  await ctx.supabase.from('activity_logs').insert({
    trip_id: ctx.trip.id,
    actor_id: ctx.userId,
    action_type: actionType,
    summary: summary.slice(0, 300),
  });
}

function refreshTrip(tripId: string) {
  revalidatePath(`/trips/${tripId}`, 'layout');
  revalidatePath('/dashboard');
}

// ---------------------------------------------------------------------------
// Trips
// ---------------------------------------------------------------------------
export async function createTrip(input: unknown): Promise<ActionResult> {
  const created: { id?: string } = {};
  const result = await guard(async () => {
    const parsed = createTripSchema.safeParse(input);
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    const d = parsed.data;

    const supabase = createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) throw new ActionError('Your session has expired. Please log in again.');
    const userId = auth.user.id;

    const estimate = d.estimatedPerPerson ? decimalToMinorUnits(d.estimatedPerPerson) : null;
    if (estimate !== null && estimate > MAX_AMOUNT_MINOR) return { error: 'That estimate is too large.' };

    const { data: trip, error } = await supabase
      .from('trips')
      .insert({
        name: d.name,
        origin: d.origin,
        destination: d.destination,
        start_date: d.startDate,
        end_date: d.endDate,
        base_currency: d.baseCurrency,
        estimated_per_person_minor_units: estimate === null ? null : estimate.toString(),
        created_by: userId,
        status: 'planning',
      })
      .select('id')
      .single();
    if (error || !trip) return { error: cleanDbError(error?.message) };

    const { error: memberError } = await supabase
      .from('trip_members')
      .insert({ trip_id: trip.id, user_id: userId, role: 'admin', status: 'active' });
    if (memberError) return { error: cleanDbError(memberError.message) };

    // Join codes are random; retry in the rare case one is already taken.
    for (let attempt = 0; attempt < 5; attempt++) {
      const { error: inviteError } = await supabase
        .from('trip_invites')
        .insert({ trip_id: trip.id, code: generateJoinCode(), created_by: userId });
      if (!inviteError) break;
    }

    // Start the itinerary with the trip's origin and destination, joined by
    // the travel mode chosen in the form, so the route is never empty.
    const { data: stops } = await supabase
      .from('route_stops')
      .insert([
        { trip_id: trip.id, stop_order: 0, place_name: d.origin, stop_type: 'origin', created_by: userId },
        { trip_id: trip.id, stop_order: 1, place_name: d.destination, stop_type: 'destination', created_by: userId },
      ])
      .select('id, stop_order');
    const first = (stops ?? []).find((s: any) => s.stop_order === 0);
    const last = (stops ?? []).find((s: any) => s.stop_order === 1);
    if (first && last) {
      await supabase.from('route_legs').insert({
        trip_id: trip.id,
        from_stop_id: first.id,
        to_stop_id: last.id,
        travel_mode: d.firstLegMode,
      });
    }

    await supabase.from('activity_logs').insert({
      trip_id: trip.id,
      actor_id: userId,
      action_type: 'trip_created',
      summary: `Trip "${d.name}" was created`,
    });

    created.id = trip.id;
    return { success: true };
  });
  if (created.id) redirect(`/trips/${created.id}`);
  return result;
}

export async function updateTripSettings(tripId: string, input: unknown): Promise<ActionResult> {
  return guard(async () => {
    const ctx = await loadTrip(tripId, { admin: true });
    const parsed = tripSettingsSchema.safeParse(input);
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    const d = parsed.data;

    const budget = d.budget ? decimalToMinorUnits(d.budget) : null;
    const estimate = d.estimatedPerPerson ? decimalToMinorUnits(d.estimatedPerPerson) : null;
    if ((budget !== null && budget > MAX_AMOUNT_MINOR) || (estimate !== null && estimate > MAX_AMOUNT_MINOR)) {
      return { error: 'That amount is too large.' };
    }

    const { error } = await ctx.supabase
      .from('trips')
      .update({
        name: d.name,
        budget_minor_units: budget === null ? null : budget.toString(),
        estimated_per_person_minor_units: estimate === null ? null : estimate.toString(),
      })
      .eq('id', ctx.trip.id);
    if (error) return { error: cleanDbError(error.message) };
    refreshTrip(ctx.trip.id);
    return { success: true };
  });
}

/**
 * Admin only: close the trip now. If its planned end date is still in the
 * future, the end date moves to today (never earlier than the start date).
 */
export async function endTripEarly(tripId: string): Promise<ActionResult> {
  return guard(async () => {
    const ctx = await loadTrip(tripId, { admin: true });
    if (ctx.trip.status === 'closed') return { error: 'This trip is already closed.' };

    const today = todayIST();
    const plannedEnd = ctx.trip.end_date;
    let newEnd = plannedEnd;
    if (today < plannedEnd) newEnd = today < ctx.trip.start_date ? ctx.trip.start_date : today;

    const { error } = await ctx.supabase
      .from('trips')
      .update({ status: 'closed', closed_at: new Date().toISOString(), end_date: newEnd })
      .eq('id', ctx.trip.id);
    if (error) return { error: cleanDbError(error.message) };
    await logActivity(ctx, 'trip_closed', newEnd !== plannedEnd ? 'The admin ended the trip early' : 'The admin ended the trip');
    refreshTrip(ctx.trip.id);
    return { success: true };
  });
}

export async function closeTrip(tripId: string): Promise<ActionResult> {
  return guard(async () => {
    const ctx = await loadTrip(tripId, { admin: true });
    if (ctx.trip.status === 'closed') return { error: 'This trip is already closed.' };
    const { error } = await ctx.supabase
      .from('trips')
      .update({ status: 'closed', closed_at: new Date().toISOString() })
      .eq('id', ctx.trip.id);
    if (error) return { error: cleanDbError(error.message) };
    await logActivity(ctx, 'trip_closed', 'The admin closed the trip and generated the final settlement');
    refreshTrip(ctx.trip.id);
    return { success: true };
  });
}

export async function reopenTrip(tripId: string): Promise<ActionResult> {
  return guard(async () => {
    const ctx = await loadTrip(tripId, { admin: true });
    if (ctx.trip.status !== 'closed') return { error: 'This trip is not closed.' };
    const { error } = await ctx.supabase
      .from('trips')
      .update({ status: 'active', closed_at: null })
      .eq('id', ctx.trip.id);
    if (error) return { error: cleanDbError(error.message) };
    await logActivity(ctx, 'trip_reopened', 'The admin reopened the trip');
    refreshTrip(ctx.trip.id);
    return { success: true };
  });
}

// ---------------------------------------------------------------------------
// Invites and membership
// ---------------------------------------------------------------------------
export async function joinTripByCode(input: unknown): Promise<ActionResult> {
  const joined: { tripId?: string } = {};
  const result = await guard(async () => {
    const parsed = inviteCodeSchema.safeParse(input);
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    const supabase = createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) throw new ActionError('Please log in first.');

    const { data: memberId, error } = await supabase.rpc('join_trip_via_invite', {
      p_code: parsed.data.code.toUpperCase(),
    });
    if (error) return { error: cleanDbError(error.message) };

    const { data: member } = await supabase
      .from('trip_members')
      .select('trip_id')
      .eq('id', memberId)
      .maybeSingle();
    if (!member) return { error: 'Joined, but the trip could not be opened. Check your dashboard.' };
    joined.tripId = member.trip_id;
    return { success: true };
  });
  if (joined.tripId) {
    revalidatePath('/dashboard');
    redirect(`/trips/${joined.tripId}`);
  }
  return result;
}

/** Any active member: leave the trip from now on (history is kept). */
export async function leaveTrip(tripId: string): Promise<ActionResult> {
  return guard(async () => {
    const ctx = await loadTrip(tripId, { open: true });
    const { error } = await ctx.supabase.rpc('leave_trip', { p_trip_id: ctx.trip.id });
    if (error) return { error: cleanDbError(error.message) };
    refreshTrip(ctx.trip.id);
    return { success: true };
  });
}

export async function markMemberLeft(tripId: string, userId: string, leftAtIso: string): Promise<ActionResult> {
  return guard(async () => {
    const ctx = await loadTrip(tripId, { admin: true, open: true });
    if (typeof userId !== 'string' || !UUID_RE.test(userId)) return { error: 'Member not found.' };
    if (typeof leftAtIso !== 'string' || Number.isNaN(Date.parse(leftAtIso))) {
      return { error: 'Pick a valid departure date and time.' };
    }
    const { error } = await ctx.supabase.rpc('mark_member_left', {
      p_trip_id: ctx.trip.id,
      p_user_id: userId,
      p_left_at: new Date(leftAtIso).toISOString(),
    });
    if (error) return { error: cleanDbError(error.message) };
    refreshTrip(ctx.trip.id);
    return { success: true };
  });
}

/** Admin only: undo a "left" that was recorded by mistake. */
export async function reactivateMember(tripId: string, userId: string): Promise<ActionResult> {
  return guard(async () => {
    const ctx = await loadTrip(tripId, { admin: true, open: true });
    if (typeof userId !== 'string' || !UUID_RE.test(userId)) return { error: 'Member not found.' };
    const { data, error } = await ctx.supabase
      .from('trip_members')
      .update({ status: 'active', left_at: null })
      .eq('trip_id', ctx.trip.id)
      .eq('user_id', userId)
      .eq('status', 'left')
      .select('id');
    if (error) return { error: cleanDbError(error.message) };
    if (!data || data.length === 0) return { error: 'That member is already active.' };
    await logActivity(ctx, 'member_reactivated', 'A member was marked as back on the trip');
    refreshTrip(ctx.trip.id);
    return { success: true };
  });
}

export async function setMemberRole(tripId: string, userId: string, role: string): Promise<ActionResult> {
  return guard(async () => {
    const ctx = await loadTrip(tripId, { admin: true, open: true });
    if (role !== 'admin' && role !== 'member') return { error: 'Choose a valid role.' };
    if (typeof userId !== 'string' || !UUID_RE.test(userId)) return { error: 'Member not found.' };

    const { data: members } = await ctx.supabase
      .from('trip_members')
      .select('user_id, role, status')
      .eq('trip_id', ctx.trip.id);
    const list = (members ?? []) as { user_id: string; role: string; status: string }[];
    const target = list.find((m) => m.user_id === userId);
    if (!target) return { error: 'Member not found.' };
    if (target.role === role) return { success: true };
    if (role === 'admin' && target.status !== 'active') {
      return { error: 'Only people who are still on the trip can be made admin.' };
    }
    if (role === 'member') {
      const otherAdmins = list.filter((m) => m.user_id !== userId && m.role === 'admin' && m.status === 'active');
      if (otherAdmins.length === 0) return { error: 'A trip needs at least one admin. Make someone else an admin first.' };
    }

    const { error } = await ctx.supabase
      .from('trip_members')
      .update({ role })
      .eq('trip_id', ctx.trip.id)
      .eq('user_id', userId);
    if (error) return { error: cleanDbError(error.message) };
    refreshTrip(ctx.trip.id);
    return { success: true };
  });
}

// ---------------------------------------------------------------------------
// Itinerary
// ---------------------------------------------------------------------------
function stopDateError(arrivalAt: string | null | undefined, departureAt: string | null | undefined, trip: TripRow): string | null {
  const range = tripRangeText(trip);
  if (arrivalAt && !isWithinTrip(arrivalAt, trip.start_date, trip.end_date)) {
    return `Arrival must be between ${range}, the trip dates.`;
  }
  if (departureAt && !isWithinTrip(departureAt, trip.start_date, trip.end_date)) {
    return `Departure must be between ${range}, the trip dates.`;
  }
  if (arrivalAt && departureAt && Date.parse(departureAt) < Date.parse(arrivalAt)) {
    return 'Departure cannot be before arrival.';
  }
  return null;
}

function stopColumns(s: {
  placeName: string;
  address: string;
  latitude?: number | null;
  longitude?: number | null;
  arrivalAt?: string | null;
  departureAt?: string | null;
  notes: string;
}) {
  const arrival = s.arrivalAt ? new Date(s.arrivalAt).toISOString() : null;
  const departure = s.departureAt ? new Date(s.departureAt).toISOString() : null;
  return {
    place_name: s.placeName,
    address: s.address || null,
    latitude: s.latitude ?? null,
    longitude: s.longitude ?? null,
    arrival_at: arrival,
    departure_at: departure,
    duration_minutes:
      arrival && departure ? Math.round((Date.parse(departure) - Date.parse(arrival)) / 60000) : null,
    notes: s.notes || null,
  };
}

/**
 * Add a stop.
 *  position: 'start', 'end', or the id of the stop to insert after.
 *  travelMode: how the group travels into the new stop (or, when it is the
 *  new first stop, from it to the next stop).
 */
export async function addStop(
  tripId: string,
  input: unknown,
  position: string,
  travelMode: string | null
): Promise<ActionResult> {
  return guard(async () => {
    const ctx = await loadTrip(tripId, { open: true });
    const parsed = stopInputSchema.safeParse(input);
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    const s = parsed.data;
    const dateError = stopDateError(s.arrivalAt, s.departureAt, ctx.trip);
    if (dateError) return { error: dateError };

    let mode: string | null = null;
    if (travelMode != null) {
      const m = travelModeSchema.safeParse(travelMode);
      if (!m.success) return { error: 'Choose a travel mode.' };
      mode = m.data;
    }

    const { data: current } = await ctx.supabase
      .from('route_stops')
      .select('id, stop_order')
      .eq('trip_id', ctx.trip.id)
      .order('stop_order', { ascending: true });
    const rows = (current ?? []) as { id: string; stop_order: number }[];
    if (rows.length >= 50) return { error: 'A trip can have at most 50 stops.' };
    const ordered = rows.map((r) => r.id);

    let index: number;
    if (position === 'start') index = 0;
    else if (position === 'end') index = ordered.length;
    else {
      const i = ordered.indexOf(position);
      if (i === -1) return { error: 'The route changed while you were editing. Refresh the page and try again.' };
      index = i + 1;
    }

    const maxOrder = rows.reduce((m, r) => Math.max(m, r.stop_order), -1);
    const { data: createdStop, error } = await ctx.supabase
      .from('route_stops')
      .insert({
        trip_id: ctx.trip.id,
        stop_order: maxOrder + 1,
        stop_type: 'intermediate',
        created_by: ctx.userId,
        ...stopColumns(s),
      })
      .select('id')
      .single();
    if (error || !createdStop) return { error: cleanDbError(error?.message) };

    const newOrder = [...ordered.slice(0, index), createdStop.id, ...ordered.slice(index)];
    const { error: routeError } = await ctx.supabase.rpc('normalize_route', {
      p_trip_id: ctx.trip.id,
      p_stop_ids: newOrder,
      p_new_stop: createdStop.id,
      p_new_mode: mode,
      p_gap_mode: mode,
    });
    if (routeError) {
      await ctx.supabase.from('route_stops').delete().eq('id', createdStop.id);
      return { error: cleanDbError(routeError.message) };
    }

    await logActivity(ctx, 'stop_added', `${s.placeName} was added to the route`);
    refreshTrip(ctx.trip.id);
    return { success: true };
  });
}

export async function updateStop(tripId: string, stopId: string, input: unknown): Promise<ActionResult> {
  return guard(async () => {
    const ctx = await loadTrip(tripId, { open: true });
    if (typeof stopId !== 'string' || !UUID_RE.test(stopId)) return { error: 'Stop not found.' };
    const parsed = stopInputSchema.safeParse(input);
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    const s = parsed.data;
    const dateError = stopDateError(s.arrivalAt, s.departureAt, ctx.trip);
    if (dateError) return { error: dateError };

    // Only these columns can be changed: never the trip, order or author.
    const { data, error } = await ctx.supabase
      .from('route_stops')
      .update(stopColumns(s))
      .eq('id', stopId)
      .eq('trip_id', ctx.trip.id)
      .select('id');
    if (error) return { error: cleanDbError(error.message) };
    if (!data || data.length === 0) return { error: 'That stop no longer exists. Refresh the page.' };

    await logActivity(ctx, 'stop_updated', `${s.placeName} was updated`);
    refreshTrip(ctx.trip.id);
    return { success: true };
  });
}

export async function deleteStop(tripId: string, stopId: string): Promise<ActionResult> {
  return guard(async () => {
    const ctx = await loadTrip(tripId, { open: true });
    if (typeof stopId !== 'string' || !UUID_RE.test(stopId)) return { error: 'Stop not found.' };

    const { data: stop } = await ctx.supabase
      .from('route_stops')
      .select('id, place_name')
      .eq('id', stopId)
      .eq('trip_id', ctx.trip.id)
      .maybeSingle();
    if (!stop) return { error: 'That stop no longer exists. Refresh the page.' };

    // Keep the mode of the leg into the removed stop for the new joined-up leg.
    const { data: legIn } = await ctx.supabase
      .from('route_legs')
      .select('travel_mode')
      .eq('trip_id', ctx.trip.id)
      .eq('to_stop_id', stopId)
      .maybeSingle();

    const { error } = await ctx.supabase.from('route_stops').delete().eq('id', stopId).eq('trip_id', ctx.trip.id);
    if (error) return { error: cleanDbError(error.message) };

    const { error: routeError } = await ctx.supabase.rpc('normalize_route', {
      p_trip_id: ctx.trip.id,
      p_stop_ids: null,
      p_new_stop: null,
      p_new_mode: null,
      p_gap_mode: legIn?.travel_mode ?? null,
    });
    if (routeError) return { error: cleanDbError(routeError.message) };

    await logActivity(ctx, 'stop_removed', `${stop.place_name} was removed from the route`);
    refreshTrip(ctx.trip.id);
    return { success: true };
  });
}

export async function reorderStops(tripId: string, orderedStopIds: string[]): Promise<ActionResult> {
  return guard(async () => {
    const ctx = await loadTrip(tripId, { open: true });
    if (!Array.isArray(orderedStopIds) || orderedStopIds.length > 50 || !orderedStopIds.every((id) => typeof id === 'string' && UUID_RE.test(id))) {
      return { error: 'The route order is not valid. Refresh the page and try again.' };
    }
    const { error } = await ctx.supabase.rpc('normalize_route', {
      p_trip_id: ctx.trip.id,
      p_stop_ids: orderedStopIds,
      p_new_stop: null,
      p_new_mode: null,
      p_gap_mode: null,
    });
    if (error) return { error: cleanDbError(error.message) };
    await logActivity(ctx, 'route_reordered', 'The route order was changed');
    refreshTrip(ctx.trip.id);
    return { success: true };
  });
}

export async function setLegTravelMode(tripId: string, legId: string, travelMode: string): Promise<ActionResult> {
  return guard(async () => {
    const ctx = await loadTrip(tripId, { open: true });
    if (typeof legId !== 'string' || !UUID_RE.test(legId)) return { error: 'That part of the route no longer exists.' };
    const m = travelModeSchema.safeParse(travelMode);
    if (!m.success) return { error: 'Choose a travel mode.' };
    const { data, error } = await ctx.supabase
      .from('route_legs')
      .update({ travel_mode: m.data })
      .eq('id', legId)
      .eq('trip_id', ctx.trip.id)
      .select('id');
    if (error) return { error: cleanDbError(error.message) };
    if (!data || data.length === 0) return { error: 'That part of the route changed. Refresh the page.' };
    refreshTrip(ctx.trip.id);
    return { success: true };
  });
}

// ---------------------------------------------------------------------------
// Expenses
// ---------------------------------------------------------------------------
interface BuiltExpense {
  row: {
    title: string;
    amount_minor_units: string;
    category: string;
    expense_at: string;
    paid_by: string;
    split_type: 'equal' | 'exact';
    description: string | null;
    is_fixed_cost: boolean;
  };
  splits: { user_id: string; share_minor_units: string; is_historical_override: boolean }[];
}

/**
 * Validate an expense and work out its splits on the server. The browser's
 * share calculations are never trusted.
 *  - The date must fall inside the trip.
 *  - The payer and everyone in the split must be trip members.
 *  - Anyone who was not on the trip at that moment (joined later, or had
 *    already left) can only be included by an admin; the split row is then
 *    flagged as an admin override.
 */
async function buildExpense(ctx: TripContext, input: unknown): Promise<BuiltExpense | { error: string }> {
  const parsed = expenseInputSchema.safeParse(input);
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const d = parsed.data;
  const currency = ctx.trip.base_currency;

  const amountMinor = decimalToMinorUnits(d.amount);
  if (amountMinor <= BigInt(0)) return { error: 'The amount must be more than zero.' };
  if (amountMinor > MAX_AMOUNT_MINOR) return { error: 'That amount is too large.' };
  const expenseAt = new Date(d.expenseAt).toISOString();
  if (!isWithinTrip(expenseAt, ctx.trip.start_date, ctx.trip.end_date)) {
    return { error: `The expense date must be between ${tripRangeText(ctx.trip)}, the trip dates.` };
  }

  const { data: memberRows } = await ctx.supabase
    .from('trip_members')
    .select('user_id, joined_at, left_at, profile:profiles(display_name)')
    .eq('trip_id', ctx.trip.id);
  const members = (memberRows ?? []) as any[];
  const byId = new Map<string, any>(members.map((m) => [m.user_id as string, m]));
  const nameOf = (id: string): string => {
    const p = byId.get(id)?.profile;
    const name = Array.isArray(p) ? p[0]?.display_name : p?.display_name;
    return typeof name === 'string' && name ? name : 'That person';
  };
  const windowOf = (id: string) => {
    const m = byId.get(id);
    return m ? { user_id: m.user_id as string, joined_at: m.joined_at as string, left_at: (m.left_at as string | null) ?? null } : null;
  };

  const payer = windowOf(d.paidBy);
  if (!payer) return { error: 'The person who paid must be a member of this trip.' };
  if (!isEligible(payer, expenseAt) && !ctx.isAdmin) {
    return { error: `${nameOf(d.paidBy)} was not on the trip at that time. Only an admin can record a payment by them then.` };
  }

  let shares: Record<string, bigint>;
  if (d.splitType === 'equal') {
    const ids = Array.from(new Set(d.participantIds));
    if (ids.length === 0) return { error: 'Choose at least one person to split this with.' };
    shares = computeSplit('equal', amountMinor, ids);
  } else {
    const allocations: Record<string, bigint> = {};
    for (const a of d.allocations) {
      const v = decimalToMinorUnits(a.amount);
      if (v > BigInt(0)) allocations[a.userId] = (allocations[a.userId] ?? BigInt(0)) + v;
    }
    if (Object.keys(allocations).length === 0) return { error: 'Enter an amount for at least one person.' };
    const total = Object.values(allocations).reduce((sum, v) => sum + v, BigInt(0));
    if (total !== amountMinor) {
      return {
        error: `The amounts add up to ${formatMoney(total, currency)}, but the expense is ${formatMoney(amountMinor, currency)}. They must match exactly.`,
      };
    }
    shares = computeSplit('exact', amountMinor, [], allocations);
  }

  const overrides = new Set<string>();
  for (const id of Object.keys(shares)) {
    const w = windowOf(id);
    if (!w) return { error: 'Everyone in the split must be a member of this trip.' };
    if (!isEligible(w, expenseAt)) {
      if (!ctx.isAdmin) {
        return {
          error: `${nameOf(id)} was not on the trip at that time, so they cannot be included. Only an admin can add someone to an expense from before they joined or after they left.`,
        };
      }
      overrides.add(id);
    }
  }

  return {
    row: {
      title: d.title,
      amount_minor_units: amountMinor.toString(),
      category: d.category,
      expense_at: expenseAt,
      paid_by: d.paidBy,
      split_type: d.splitType,
      description: d.description || null,
      is_fixed_cost: d.isFixedCost,
    },
    splits: Object.entries(shares).map(([user_id, share]) => ({
      user_id,
      share_minor_units: share.toString(),
      is_historical_override: overrides.has(user_id),
    })),
  };
}

export async function createExpense(tripId: string, input: unknown): Promise<ActionResult> {
  return guard(async () => {
    const ctx = await loadTrip(tripId, { open: true });
    const built = await buildExpense(ctx, input);
    if ('error' in built) return { error: built.error };

    const { data: expense, error } = await ctx.supabase
      .from('expenses')
      .insert({ ...built.row, trip_id: ctx.trip.id, currency: ctx.trip.base_currency, created_by: ctx.userId })
      .select('id')
      .single();
    if (error || !expense) return { error: cleanDbError(error?.message) };

    const { error: splitError } = await ctx.supabase
      .from('expense_splits')
      .insert(built.splits.map((s) => ({ ...s, expense_id: expense.id })));
    if (splitError) {
      await ctx.supabase.from('expenses').delete().eq('id', expense.id);
      return { error: cleanDbError(splitError.message) };
    }

    await logActivity(
      ctx,
      'expense_added',
      `${built.row.title} (${formatMoney(built.row.amount_minor_units, ctx.trip.base_currency)}) was added`
    );
    refreshTrip(ctx.trip.id);
    return { success: true };
  });
}

/**
 * Edit an expense. expectedVersion is the version the editor started from;
 * if someone else saved a change in the meantime, the edit is refused
 * instead of silently overwriting theirs.
 */
export async function updateExpense(
  tripId: string,
  expenseId: string,
  expectedVersion: number,
  input: unknown
): Promise<ActionResult> {
  return guard(async () => {
    const ctx = await loadTrip(tripId, { open: true });
    if (typeof expenseId !== 'string' || !UUID_RE.test(expenseId)) return { error: 'Expense not found.' };
    if (!Number.isInteger(expectedVersion)) return { error: 'Refresh the page and try again.' };

    const { data: existing } = await ctx.supabase
      .from('expenses')
      .select('id, created_by, version')
      .eq('id', expenseId)
      .eq('trip_id', ctx.trip.id)
      .maybeSingle();
    if (!existing) return { error: 'That expense no longer exists. Refresh the page.' };
    if (existing.created_by !== ctx.userId && !ctx.isAdmin) {
      return { error: 'Only the person who added this expense, or an admin, can edit it.' };
    }
    if (existing.version !== expectedVersion) {
      return { error: 'Someone else changed this expense while you were editing it. Close the form to see the latest version.' };
    }

    const built = await buildExpense(ctx, input);
    if ('error' in built) return { error: built.error };

    const { error } = await ctx.supabase.rpc('update_expense_atomic', {
      p_expense_id: expenseId,
      p_expected_version: expectedVersion,
      p_title: built.row.title,
      p_amount: built.row.amount_minor_units,
      p_category: built.row.category,
      p_expense_at: built.row.expense_at,
      p_paid_by: built.row.paid_by,
      p_split_type: built.row.split_type,
      p_description: built.row.description,
      p_is_fixed_cost: built.row.is_fixed_cost,
      p_splits: built.splits,
    });
    if (error) return { error: cleanDbError(error.message) };

    await logActivity(ctx, 'expense_updated', `${built.row.title} was edited`);
    refreshTrip(ctx.trip.id);
    return { success: true };
  });
}

export async function deleteExpense(tripId: string, expenseId: string): Promise<ActionResult> {
  return guard(async () => {
    const ctx = await loadTrip(tripId, { open: true });
    if (typeof expenseId !== 'string' || !UUID_RE.test(expenseId)) return { error: 'Expense not found.' };
    const { data: expense } = await ctx.supabase
      .from('expenses')
      .select('created_by, title')
      .eq('id', expenseId)
      .eq('trip_id', ctx.trip.id)
      .maybeSingle();
    if (!expense) return { error: 'That expense no longer exists. Refresh the page.' };
    if (!ctx.isAdmin && expense.created_by !== ctx.userId) {
      return { error: 'Only the person who added this expense, or an admin, can delete it.' };
    }
    const { error } = await ctx.supabase.from('expenses').delete().eq('id', expenseId).eq('trip_id', ctx.trip.id);
    if (error) return { error: cleanDbError(error.message) };
    await logActivity(ctx, 'expense_deleted', `${expense.title} was deleted`);
    refreshTrip(ctx.trip.id);
    return { success: true };
  });
}

// ---------------------------------------------------------------------------
// Settlement payments
// ---------------------------------------------------------------------------
/**
 * Record a payment that actually happened. You can record a payment you made
 * or received; an admin can record any. People who have left can still
 * settle up. The amount cannot be more than the payer still owes or the
 * receiver is still owed, which stops typos from flipping balances.
 */
export async function recordSettlementPayment(tripId: string, input: unknown): Promise<ActionResult> {
  return guard(async () => {
    const ctx = await loadTrip(tripId, { active: false });
    const parsed = paymentSchema.safeParse(input);
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    const d = parsed.data;
    const currency = ctx.trip.base_currency;

    if (!ctx.isAdmin && d.fromUserId !== ctx.userId && d.toUserId !== ctx.userId) {
      return { error: 'You can only record payments you made or received. An admin can record others.' };
    }

    const amountMinor = decimalToMinorUnits(d.amount);
    if (amountMinor <= BigInt(0)) return { error: 'The amount must be more than zero.' };

    const today = todayIST();
    if (d.paidOn > today) return { error: 'The payment date cannot be in the future.' };
    const paidAt = `${d.paidOn}T12:00:00+05:30`;
    if (Date.parse(paidAt) < tripStartMs(ctx.trip.start_date)) {
      return { error: `The payment date cannot be before the trip started (${formatTripDate(ctx.trip.start_date)}).` };
    }

    const balances = await computeTripBalances(ctx.trip.id);
    const from = balances[d.fromUserId];
    const to = balances[d.toUserId];
    if (!from || !to) return { error: 'Both people must be members of this trip.' };
    const owes = from.netBalance < BigInt(0) ? -from.netBalance : BigInt(0);
    const owed = to.netBalance > BigInt(0) ? to.netBalance : BigInt(0);
    if (owes === BigInt(0)) return { error: 'The payer does not owe anything right now.' };
    if (owed === BigInt(0)) return { error: 'The receiver is not owed anything right now.' };
    const limit = owes < owed ? owes : owed;
    if (amountMinor > limit) {
      return { error: `That is more than is outstanding. The most this payment can be is ${formatMoney(limit, currency)}.` };
    }

    const { error } = await ctx.supabase.from('settlement_payments').insert({
      trip_id: ctx.trip.id,
      from_user_id: d.fromUserId,
      to_user_id: d.toUserId,
      amount_minor_units: amountMinor.toString(),
      currency,
      paid_at: paidAt,
      note: d.note || null,
      recorded_by: ctx.userId,
    });
    if (error) return { error: cleanDbError(error.message) };

    await logActivity(ctx, 'payment_recorded', `A payment of ${formatMoney(amountMinor, currency)} was recorded`);
    refreshTrip(ctx.trip.id);
    return { success: true };
  });
}
