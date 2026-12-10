'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { ActionError, cleanDbError, runSafely } from '@/lib/action-errors';
import { normalizeUsername, usernameError } from '@/lib/profile-rules';
import type { UserSearchResult } from '@/lib/types';

/*
 * Friends. Every change goes through a database function in
 * supabase/migrations/0007_profiles_and_friends.sql, which re-checks the
 * rules (who can accept, who counts as a friend, who can add to a trip).
 */

type Result = { error?: string; success?: boolean };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SEARCH_RE = /^[A-Za-z0-9_.]{2,30}$/;

async function signedInClient() {
  const supabase = createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new ActionError('Your session has expired. Please log in again.');
  return supabase;
}

function uuid(value: unknown, message: string): string {
  if (typeof value !== 'string' || !UUID_RE.test(value)) throw new ActionError(message);
  return value;
}

/** People whose user ID starts with the search text. */
export async function searchUsers(query: unknown): Promise<{ error?: string; results?: UserSearchResult[] }> {
  return runSafely(async () => {
    const q = normalizeUsername(query);
    if (!SEARCH_RE.test(q)) return { results: [] };
    const supabase = await signedInClient();
    const { data, error } = await supabase.rpc('search_users', { p_query: q });
    if (error) return { error: cleanDbError(error.message) };
    return { results: (data ?? []) as UserSearchResult[] };
  });
}

export async function sendFriendRequest(username: unknown): Promise<Result & { accepted?: boolean }> {
  return runSafely(async () => {
    const name = normalizeUsername(username);
    const problem = usernameError(name);
    if (problem) return { error: 'Enter a valid user ID.' };
    const supabase = await signedInClient();
    const { data, error } = await supabase.rpc('send_friend_request', { p_username: name });
    if (error) return { error: cleanDbError(error.message) };
    revalidatePath('/dashboard');
    return { success: true, accepted: data === 'accepted' };
  });
}

export async function respondToFriendRequest(friendshipId: unknown, accept: unknown): Promise<Result> {
  return runSafely(async () => {
    const id = uuid(friendshipId, 'That request no longer exists. Refresh the page.');
    const supabase = await signedInClient();
    const { error } = await supabase.rpc('respond_friend_request', { p_friendship_id: id, p_accept: accept === true });
    if (error) return { error: cleanDbError(error.message) };
    revalidatePath('/dashboard');
    return { success: true };
  });
}

/** Remove a friend, or cancel a request you sent. */
export async function removeFriendship(friendshipId: unknown): Promise<Result> {
  return runSafely(async () => {
    const id = uuid(friendshipId, 'That friend or request no longer exists. Refresh the page.');
    const supabase = await signedInClient();
    const { error } = await supabase.rpc('remove_friendship', { p_friendship_id: id });
    if (error) return { error: cleanDbError(error.message) };
    revalidatePath('/dashboard');
    return { success: true };
  });
}

/** Put a friend straight onto a trip. They share expenses from now on only. */
export async function addFriendToTrip(tripId: unknown, friendId: unknown): Promise<Result> {
  return runSafely(async () => {
    const trip = uuid(tripId, 'Trip not found.');
    const friend = uuid(friendId, 'That friend could not be found. Refresh the page.');
    const supabase = await signedInClient();
    const { error } = await supabase.rpc('add_friend_to_trip', { p_trip_id: trip, p_friend_id: friend });
    if (error) return { error: cleanDbError(error.message) };
    revalidatePath(`/trips/${trip}`, 'layout');
    revalidatePath('/dashboard');
    return { success: true };
  });
}
