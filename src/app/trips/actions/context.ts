import 'server-only';

/**
 * Shared plumbing for the trip server actions: loading the trip and the
 * caller's membership, enforcing access rules, and logging activity.
 * Not a server-action module itself, so it can export plain helpers.
 */

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { ActionError, runSafely } from '@/lib/action-errors';
import { isUuid } from '@/lib/validations';

export type ActionResult = { error?: string; success?: boolean };

export function guard(fn: () => Promise<ActionResult>): Promise<ActionResult> {
  return runSafely(fn);
}

export interface TripRow {
  id: string;
  name: string;
  status: string;
  start_date: string;
  end_date: string;
  base_currency: string;
}

export interface TripContext {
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
export async function loadTrip(
  tripId: unknown,
  opts: { active?: boolean; admin?: boolean; open?: boolean } = {}
): Promise<TripContext> {
  if (!isUuid(tripId)) throw new ActionError('Trip not found.');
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

export async function logActivity(ctx: TripContext, actionType: string, summary: string) {
  await ctx.supabase.from('activity_logs').insert({
    trip_id: ctx.trip.id,
    actor_id: ctx.userId,
    action_type: actionType,
    summary: summary.slice(0, 300),
  });
}

export function refreshTrip(tripId: string) {
  revalidatePath(`/trips/${tripId}`, 'layout');
  revalidatePath('/dashboard');
}
