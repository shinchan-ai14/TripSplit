'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

// Tables that have a trip_id column. expense_splits has no trip_id, so it is
// not subscribed directly: every split change also changes its expense row.
const TRIP_TABLES = ['trip_members', 'route_stops', 'route_legs', 'expenses', 'settlement_payments', 'activity_logs'];

type LiveStatus = 'connecting' | 'live' | 'offline';

/**
 * Listens for changes to this trip made by anyone (Supabase Realtime) and
 * refreshes the page data, so a second browser sees updates without a
 * reload. Also shows a small connection indicator.
 *
 * Fixed: the trips table was filtered on a trip_id column it does not have
 * (it is "id"), and expense_splits was filtered the same way, which could
 * stop live updates from working at all.
 */
export default function RealtimeRefresher({ tripId }: { tripId: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<LiveStatus>('connecting');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const supabase = createClient();
    // Several rows often change together (an expense and its splits), so
    // wait a moment and refresh once.
    const refresh = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => router.refresh(), 400);
    };

    const channel = supabase.channel(`trip-${tripId}`);
    channel.on('postgres_changes', { event: '*', schema: 'public', table: 'trips', filter: `id=eq.${tripId}` }, refresh);
    for (const table of TRIP_TABLES) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `trip_id=eq.${tripId}` }, refresh);
    }
    channel.subscribe((state) => {
      const s = String(state);
      if (s === 'SUBSCRIBED') setStatus('live');
      else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') setStatus('offline');
    });

    const onOnline = () => {
      setStatus('connecting');
      router.refresh();
    };
    const onOffline = () => setStatus('offline');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      if (timer.current) clearTimeout(timer.current);
      supabase.removeChannel(channel);
    };
  }, [tripId, router]);

  const label = status === 'live' ? 'Live' : status === 'offline' ? 'Offline, reconnecting' : 'Connecting';
  const dot = status === 'live' ? 'bg-success' : status === 'offline' ? 'bg-destructive' : 'bg-muted-foreground';
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
      title={status === 'live' ? 'Changes by other members appear automatically' : 'Changes will appear when the connection is back'}
    >
      <span className={`h-2 w-2 rounded-full ${dot}`} />
      {label}
    </span>
  );
}
