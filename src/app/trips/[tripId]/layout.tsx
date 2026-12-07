import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import { getCurrentUser, getTripWithMembers, getMyMembership } from '@/lib/data/trips';
import RealtimeRefresher from '@/components/trip/realtime-refresher';
import TripNav from '@/components/trip/trip-nav';
import { Badge } from '@/components/ui/badge';

export default async function TripWorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: { tripId: string };
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const data = await getTripWithMembers(params.tripId);
  if (!data) notFound();
  const { trip } = data;

  const membership = await getMyMembership(params.tripId);
  if (!membership) {
    // Not a member — do not leak trip data.
    notFound();
  }

  return (
    <div className="min-h-screen bg-background">
      <RealtimeRefresher tripId={params.tripId} />
      <header className="border-b border-border bg-card">
        <div className="container flex h-16 flex-wrap items-center justify-between gap-2 py-2">
          <div className="flex items-center gap-3">
            <Link href="/dashboard" className="text-lg font-bold text-primary">TripSplit</Link>
            <span className="text-muted-foreground">/</span>
            <span className="font-semibold text-foreground">{trip.name}</span>
            <Badge variant={trip.status === 'closed' ? 'muted' : trip.status === 'active' ? 'success' : 'outline'}>
              {trip.status}
            </Badge>
          </div>
        </div>
        <div className="container overflow-x-auto pb-2">
          <TripNav tripId={params.tripId} />
        </div>
      </header>
      <main className="container py-6">{children}</main>
    </div>
  );
}
