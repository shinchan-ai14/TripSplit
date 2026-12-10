import 'server-only';
import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import type { Friendship } from '@/lib/types';

/**
 * Friends, requests you received and requests you sent, for the signed-in
 * user. `available` is false when the database has not been updated with
 * migration 0007 yet, so pages can say so instead of failing.
 */
export const getFriendships = cache(async (): Promise<{ available: boolean; items: Friendship[] }> => {
  const supabase = createClient();
  const { data, error } = await supabase.rpc('list_friends');
  if (error) {
    console.error('[TripSplit friends]', error.message);
    return { available: false, items: [] };
  }
  return { available: true, items: (data ?? []) as Friendship[] };
});
