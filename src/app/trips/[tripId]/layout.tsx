import Link from 'next/link';
import { requireTripAccess } from '@/lib/data/trips';
import RealtimeRefresher from '@/components/trip/realtime-refresher';
import TripNav, { TripBottomNav } from '@/components/trip/trip-nav';
import TripActions from '@/components/trip/trip-actions';
import AppHeader from '@/components/app-header';
import { Badge } from '@/components/ui/badge';
import { formatTripRange, tripPhase, TRIP_PHASE_BADGE, TRIP_PHASE_LABEL } from '@/lib/time';
import { ArrowLeft, CalendarDays, MapPin, Users } from 'lucide-react';

export default async function TripWorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: { tripId: string };
}) {
  const { trip, members, isAdmin, isActive } = await requireTripAccess(params.tripId);
  const phase = tripPhase(trip.status, trip.start_date, trip.end_date);
  const activeCount = members.filter((m) => m.status === 'active').length;

  return (
    <div className="min-h-screen">
      <AppHeader>
        <span className="hidden text-muted-foreground sm:inline" aria-hidden="true">
          /
        </span>
        <span className="hidden truncate font-semibold text-foreground sm:inline">{trip.name}</span>
      </AppHeader>

      <div className="bg-card/70 backdrop-blur">
        <div className="container flex flex-col gap-4 pt-4">
          <Link
            href="/dashboard"
            className="inline-flex w-fit items-center gap-1 rounded-sm text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to dashboard
          </Link>

          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-2xl font-bold text-foreground sm:text-3xl">{trip.name}</h1>
                <Badge variant={TRIP_PHASE_BADGE[phase]}>{TRIP_PHASE_LABEL[phase]}</Badge>
                <RealtimeRefresher tripId={params.tripId} />
              </div>
              <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
                <li className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-accent" aria-hidden="true" />
                  {trip.origin} to {trip.destination}
                </li>
                <li className="inline-flex items-center gap-1.5">
                  <CalendarDays className="h-4 w-4 text-accent" aria-hidden="true" />
                  {formatTripRange(trip.start_date, trip.end_date)}
                </li>
                <li className="inline-flex items-center gap-1.5">
                  <Users className="h-4 w-4 text-accent" aria-hidden="true" />
                  {activeCount} {activeCount === 1 ? 'member' : 'members'}
                </li>
              </ul>
            </div>
            <TripActions
              tripId={params.tripId}
              isAdmin={isAdmin}
              isActiveMember={isActive}
              tripStatus={trip.status}
              endDate={trip.end_date}
            />
          </div>

          <div className="overflow-x-auto">
            <TripNav tripId={params.tripId} />
          </div>
        </div>
        <div className="gradient-rule" aria-hidden="true" />
      </div>

      <main id="main-content" className="container py-6 pb-24 sm:pb-10">
        {children}
      </main>
      <TripBottomNav tripId={params.tripId} />
    </div>
  );
}
