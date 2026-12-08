'use server';

/** Joining with an invite, leaving, and admin membership changes. */

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isUuid, inviteCodeSchema } from '@/lib/validations';
import { ActionError, cleanDbError, firstIssue } from '@/lib/action-errors';
import { type ActionResult, guard, loadTrip, logActivity, refreshTrip } from './context';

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
    if (!isUuid(userId)) return { error: 'Member not found.' };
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
    if (!isUuid(userId)) return { error: 'Member not found.' };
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
    if (!isUuid(userId)) return { error: 'Member not found.' };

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
