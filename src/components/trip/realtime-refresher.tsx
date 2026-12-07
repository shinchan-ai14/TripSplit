'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

/**
 * Subscribes to Supabase Realtime changes for everything scoped to this
 * trip (itinerary, expenses, members, settlements) and refreshes the
 * current Server Component tree when anything changes — so a second
 * browser session sees updates without a manual reload.
 */
export default function RealtimeRefresher({ tripId }: { tripId: string }) {
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
    const tables = [
      'trips',
      'trip_members',
      'route_stops',
      'route_legs',
      'expenses',
      'expense_splits',
      'settlement_payments',
      'activity_logs',
    ];

    const channel = supabase.channel(`trip-${tripId}`);
    for (const table of tables) {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table, filter: `trip_id=eq.${tripId}` },
        () => router.refresh()
      );
    }
    channel.subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [tripId, router]);

  return null;
}
