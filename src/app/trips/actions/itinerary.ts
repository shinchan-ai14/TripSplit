'use server';

/** Adding, editing, removing and reordering stops, and travel modes between them. */

import { isUuid, stopInputSchema, travelModeSchema } from '@/lib/validations';
import { cleanDbError, firstIssue } from '@/lib/action-errors';
import { insertionIndex, stopColumns, stopDateError } from '@/lib/trip-rules';
import { type ActionResult, guard, loadTrip, logActivity, refreshTrip } from './context';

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

    const index = insertionIndex(ordered, typeof position === 'string' ? position : 'end');
    if (index === -1) return { error: 'The route changed while you were editing. Refresh the page and try again.' };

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
    if (!isUuid(stopId)) return { error: 'Stop not found.' };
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
    if (!isUuid(stopId)) return { error: 'Stop not found.' };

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
    if (!Array.isArray(orderedStopIds) || orderedStopIds.length > 50 || !orderedStopIds.every((id) => typeof id === 'string' && isUuid(id))) {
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
    if (!isUuid(legId)) return { error: 'That part of the route no longer exists.' };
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
