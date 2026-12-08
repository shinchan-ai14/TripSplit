'use server';

/** Creating trips, trip settings, and closing, ending early or reopening a trip. */

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { MAX_AMOUNT_MINOR, createTripSchema, tripSettingsSchema } from '@/lib/validations';
import { decimalToMinorUnits } from '@/lib/money';
import { todayIST } from '@/lib/time';
import { ActionError, cleanDbError, firstIssue } from '@/lib/action-errors';
import { generateJoinCode } from '@/lib/join-code';
import { type ActionResult, guard, loadTrip, logActivity, refreshTrip } from './context';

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
    const createdStops = (stops ?? []) as { id: string; stop_order: number }[];
    const first = createdStops.find((s) => s.stop_order === 0);
    const last = createdStops.find((s) => s.stop_order === 1);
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
