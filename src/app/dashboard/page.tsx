import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser, getCurrentProfile, getMyTrips, computeTripBalances, getExpensesWithSplits } from '@/lib/data/trips';
import { formatMoney, sumMinorUnits } from '@/lib/money';
import { formatTripRange, tripPhase, TRIP_PHASE_BADGE, TRIP_PHASE_LABEL } from '@/lib/time';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import AppHeader from '@/components/app-header';
import { MapPin, Plus } from 'lucide-react';
import JoinTripForm from '@/components/trip/join-trip-form';

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const profile = await getCurrentProfile();
  const trips = await getMyTrips();

  const tripsWithStats = await Promise.all(
    trips.map(async (trip: any) => {
      const { expenses } = await getExpensesWithSplits(trip.id);
      const total = sumMinorUnits(expenses.map((e: any) => e.amount_minor_units));
      const balances = await computeTripBalances(trip.id);
      const myBalance = balances[user.id]?.netBalance ?? 0n;
      return { ...trip, totalExpenses: total, myBalance, expenseCount: expenses.length };
    })
  );

  const active = tripsWithStats.filter((t) => t.status !== 'closed');
  const closed = tripsWithStats.filter((t) => t.status === 'closed');

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />

      <main className="container py-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Welcome back, {profile?.display_name ?? 'traveller'}</h1>
            <p className="text-muted-foreground">Here is what is happening across your trips.</p>
          </div>
          <div className="flex gap-3">
            <JoinTripForm />
            <Button asChild variant="accent">
              <Link href="/trips/new">
                <Plus className="h-4 w-4" /> Create New Trip
              </Link>
            </Button>
          </div>
        </div>

        {trips.length === 0 ? (
          <Card className="py-16 text-center">
            <CardContent>
              <MapPin className="mx-auto mb-4 h-10 w-10 text-muted-foreground" />
              <CardTitle className="mb-2">No trips yet</CardTitle>
              <CardDescription className="mb-6">
                Create your first trip or join one with an invite link or join code.
              </CardDescription>
              <Button asChild variant="accent">
                <Link href="/trips/new">Create your first trip</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            {active.length > 0 && (
              <section className="mb-10">
                <h2 className="mb-4 text-lg font-semibold text-foreground">Active and upcoming trips</h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {active.map((trip) => <TripCard key={trip.id} trip={trip} />)}
                </div>
              </section>
            )}
            {closed.length > 0 && (
              <section>
                <h2 className="mb-4 text-lg font-semibold text-foreground">Completed trips</h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {closed.map((trip) => <TripCard key={trip.id} trip={trip} />)}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}

function TripCard({ trip }: { trip: any }) {
  const balance = trip.myBalance as bigint;
  return (
    <Link href={`/trips/${trip.id}`}>
      <Card className="h-full transition-shadow hover:shadow-popover">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle>{trip.name}</CardTitle>
            <div className="flex gap-1">
              {trip.myStatus === 'left' && <Badge variant="muted">You left</Badge>}
              <Badge variant={TRIP_PHASE_BADGE[tripPhase(String(trip.status), String(trip.start_date), String(trip.end_date))]}>
                {TRIP_PHASE_LABEL[tripPhase(String(trip.status), String(trip.start_date), String(trip.end_date))]}
              </Badge>
            </div>
          </div>
          <CardDescription>{trip.origin} → {trip.destination}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>{formatTripRange(String(trip.start_date), String(trip.end_date))}</span>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Total expenses</span>
            <span className="font-medium">{formatMoney(trip.totalExpenses, trip.base_currency)}</span>
          </div>
          {trip.estimated_per_person_minor_units != null && (
            <div className="mt-1 flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Estimate per person</span>
              <span className="font-medium">{formatMoney(trip.estimated_per_person_minor_units, trip.base_currency)}</span>
            </div>
          )}
          <div className="mt-1 flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Your balance</span>
            <span className={`font-semibold ${balance >= 0n ? 'text-success' : 'text-destructive'}`}>
              {balance >= 0n ? '+' : ''}{formatMoney(balance, trip.base_currency)}
            </span>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
