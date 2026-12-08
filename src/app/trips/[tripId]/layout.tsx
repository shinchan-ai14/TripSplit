import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import { getCurrentUser, getTripWithMembers, getMyMembership } from '@/lib/data/trips';
import RealtimeRefresher from '@/components/trip/realtime-refresher';
import TripNav from '@/components/trip/trip-nav';
import TripActions from '@/components/trip/trip-actions';
import AppHeader from '@/components/app-header';
import { Badge } from '@/components/ui/badge';
import { formatTripRange, tripPhase, TRIP_PHASE_BADGE, TRIP_PHASE_LABEL } from '@/lib/time';
import { ArrowLeft } from 'lucide-react';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function TripWorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: { tripId: string };
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!UUID_RE.test(params.tripId)) notFound();

  const data = await getTripWithMembers(params.tripId);
  if (!data) notFound();
  const { trip } = data;

  const membership = await getMyMembership(params.tripId);
  if (!membership) {
    // Not a member: do not leak trip data.
    notFound();
  }

  const isAdmin = membership.role === 'admin' && membership.status === 'active';
  const isActiveMember = membership.status === 'active';
  const phase = tripPhase(String(trip.status), String(trip.start_date), String(trip.end_date));

  return (
    <div className="min-h-screen bg-background">
      <AppHeader>
        <span className="hidden text-muted-foreground sm:inline">/</span>
        <span className="hidden truncate font-semibold text-foreground sm:inline">{trip.name}</span>
      </AppHeader>

      <div className="border-b border-border bg-card">
        <div className="container flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <Link
              href="/dashboard"
              className="inline-flex shrink-0 items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" /> Back to dashboard
            </Link>
            <span className="truncate font-semibold text-foreground sm:hidden">{trip.name}</span>
            <Badge variant={TRIP_PHASE_BADGE[phase]}>{TRIP_PHASE_LABEL[phase]}</Badge>
            <span className="hidden text-xs text-muted-foreground md:inline">
              {formatTripRange(String(trip.start_date), String(trip.end_date))}
            </span>
            <RealtimeRefresher tripId={params.tripId} />
          </div>
          <TripActions
            tripId={params.tripId}
            isAdmin={isAdmin}
            isActiveMember={isActiveMember}
            tripStatus={String(trip.status)}
            endDate={String(trip.end_date)}
          />
        </div>
        <div className="container overflow-x-auto pb-2">
          <TripNav tripId={params.tripId} />
        </div>
      </div>

      <main className="container py-6">{children}</main>
    </div>
  );
}
