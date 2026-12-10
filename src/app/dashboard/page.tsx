import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  computeTripBalances,
  getCurrentProfile,
  getCurrentUser,
  getExpensesWithSplits,
  getMyTrips,
  type TripSummary,
} from '@/lib/data/trips';
import { getFriendships } from '@/lib/data/friends';
import { formatMoney, sumMinorUnits } from '@/lib/money';
import { formatTripRange, tripPhase, TRIP_PHASE_BADGE, TRIP_PHASE_LABEL, type TripPhase } from '@/lib/time';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { StatCard } from '@/components/ui/stat-card';
import AppHeader from '@/components/app-header';
import JoinTripForm from '@/components/trip/join-trip-form';
import FriendsPanel from '@/components/friends/friends-panel';
import { ArrowDownLeft, ArrowUpRight, ArrowRight, CalendarDays, Compass, Luggage, Plus, Users } from 'lucide-react';

export const metadata: Metadata = { title: 'Dashboard' };

interface TripCardData extends TripSummary {
  phase: TripPhase;
  total: bigint;
  /** The signed-in user's own share of this trip's expenses. */
  mySpend: bigint;
  myBalance: bigint;
  expenseCount: number;
}

const ZERO = BigInt(0);
// Upcoming and ongoing trips first, then ended-but-open, then closed.
const PHASE_ORDER: Record<TripPhase, number> = { ongoing: 0, upcoming: 1, finished: 2, closed: 3 };

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const [profile, trips, friendships] = await Promise.all([getCurrentProfile(), getMyTrips(), getFriendships()]);
  const incomingRequests = friendships.items.filter((f) => f.status === 'incoming').length;

  const cards: TripCardData[] = await Promise.all(
    trips.map(async (trip) => {
      const [{ expenses }, balances] = await Promise.all([getExpensesWithSplits(trip.id), computeTripBalances(trip.id)]);
      return {
        ...trip,
        phase: tripPhase(trip.status, trip.start_date, trip.end_date),
        total: sumMinorUnits(expenses.map((e) => e.amount_minor_units)),
        mySpend: BigInt(balances[user.id]?.consumed ?? ZERO),
        myBalance: balances[user.id]?.netBalance ?? ZERO,
        expenseCount: expenses.length,
      };
    })
  );
  cards.sort((a, b) => PHASE_ORDER[a.phase] - PHASE_ORDER[b.phase] || a.start_date.localeCompare(b.start_date));

  // Totals per currency, so INR and USD trips are never added together.
  const owedToYou = new Map<string, bigint>();
  const youOwe = new Map<string, bigint>();
  for (const c of cards) {
    if (c.myBalance > ZERO) owedToYou.set(c.base_currency, (owedToYou.get(c.base_currency) ?? ZERO) + c.myBalance);
    if (c.myBalance < ZERO) youOwe.set(c.base_currency, (youOwe.get(c.base_currency) ?? ZERO) - c.myBalance);
  }
  const listTotals = (m: Map<string, bigint>) =>
    m.size === 0 ? formatMoney(0, cards[0]?.base_currency ?? 'INR') : Array.from(m, ([cur, v]) => formatMoney(v, cur)).join(' + ');

  const current = cards.filter((c) => c.phase !== 'closed');
  const closed = cards.filter((c) => c.phase === 'closed');
  const firstName = (profile?.display_name ?? '').split(' ')[0] || 'traveller';

  return (
    <div className="min-h-screen">
      <AppHeader />

      <main id="main-content" className="container flex flex-col gap-8 py-8">
        <section className="bg-brand relative overflow-hidden rounded-2xl px-6 py-8 text-white shadow-lifted sm:px-10">
          <div className="bg-dots-light absolute inset-0" aria-hidden="true" />
          <div className="bg-sunset absolute -right-24 -top-24 h-64 w-64 rounded-full opacity-40 blur-3xl" aria-hidden="true" />
          <div className="relative flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="text-sm text-white/80">Welcome back</p>
              <h1 className="mt-1 text-3xl font-bold">{`Hi ${firstName}, where to next?`}</h1>
              <p className="mt-2 max-w-md text-white/80">
                Plan the route, log costs as you go and settle up in a few taps.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button asChild variant="outline" size="lg" className="border-white/40 bg-white/10 text-white backdrop-blur hover:bg-white/20">
                <Link href="#friends">
                  <Users className="h-4 w-4" aria-hidden="true" /> Friends
                  {incomingRequests > 0 && (
                    <span className="bg-sunset ml-1 rounded-full px-2 py-0.5 text-xs font-semibold text-white">
                      {incomingRequests}
                      <span className="sr-only"> new friend requests</span>
                    </span>
                  )}
                </Link>
              </Button>
              <JoinTripForm size="lg" className="border-white/40 bg-white/10 text-white backdrop-blur hover:bg-white/20" />
              <Button asChild variant="accent" size="lg">
                <Link href="/trips/new">
                  <Plus className="h-4 w-4" aria-hidden="true" /> Create a trip
                </Link>
              </Button>
            </div>
          </div>
        </section>

        {cards.length > 0 && (
          <section aria-label="Your totals" className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Your trips" value={String(cards.length)} icon={Luggage} hint={`${current.length} active or upcoming`} />
            <StatCard label="Owed to you" value={listTotals(owedToYou)} icon={ArrowDownLeft} tone="success" />
            <StatCard label="You owe" value={listTotals(youOwe)} icon={ArrowUpRight} tone={youOwe.size > 0 ? 'destructive' : 'default'} />
          </section>
        )}

        {cards.length === 0 ? (
          <Card className="border-dashed py-16 text-center">
            <CardContent className="flex flex-col items-center gap-3">
              <span className="bg-sunset flex h-14 w-14 items-center justify-center rounded-full text-white">
                <Compass className="h-7 w-7" aria-hidden="true" />
              </span>
              <h2 className="text-lg font-semibold">No trips yet</h2>
              <p className="max-w-sm text-sm text-muted-foreground">
                Create your first trip, or join a friend&apos;s with the join code they shared.
              </p>
              <div className="mt-2 flex flex-wrap justify-center gap-3">
                <Button asChild variant="accent">
                  <Link href="/trips/new">Create your first trip</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/demo">See a demo trip</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <>
            {current.length > 0 && <TripGrid title="Active and upcoming" trips={current} />}
            {closed.length > 0 && <TripGrid title="Completed" trips={closed} />}
          </>
        )}

        <FriendsPanel friendships={friendships.items} myUsername={profile?.username ?? null} available={friendships.available} />
      </main>
    </div>
  );
}

function TripGrid({ title, trips }: { title: string; trips: TripCardData[] }) {
  return (
    <section>
      <h2 className="mb-4 text-lg font-semibold text-foreground">{title}</h2>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {trips.map((trip) => (
          <li key={trip.id}>
            <TripCard trip={trip} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function TripCard({ trip }: { trip: TripCardData }) {
  const balance = trip.myBalance;
  const balanceText =
    balance === ZERO
      ? 'Settled'
      : `${balance > ZERO ? 'You get' : 'You owe'} ${formatMoney(balance < ZERO ? -balance : balance, trip.base_currency)}`;

  return (
    <Link href={`/trips/${trip.id}`} className="group block h-full rounded-lg">
      <Card className="card-interactive flex h-full flex-col overflow-hidden">
        <div className={trip.phase === 'closed' ? 'h-1.5 bg-muted-foreground/30' : 'bg-sunset h-1.5'} aria-hidden="true" />
        <CardContent className="flex flex-1 flex-col gap-4 pt-5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate text-lg font-semibold text-foreground">{trip.name}</h3>
              <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                {formatTripRange(trip.start_date, trip.end_date)}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <Badge variant={TRIP_PHASE_BADGE[trip.phase]}>{TRIP_PHASE_LABEL[trip.phase]}</Badge>
              {trip.myStatus === 'left' && <Badge variant="muted">You left</Badge>}
            </div>
          </div>

          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
            <span className="truncate">{trip.origin}</span>
            <span className="relative h-px flex-1 border-t-2 border-dashed border-border" aria-hidden="true">
              <span className="absolute -top-[5px] right-0 h-2 w-2 rounded-full bg-accent" />
            </span>
            <span className="sr-only">to</span>
            <span className="truncate">{trip.destination}</span>
          </div>

          <dl className="mt-auto grid grid-cols-2 gap-3 rounded-lg bg-muted px-3 py-2.5 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Total spent</dt>
              <dd className="tabular font-semibold">{formatMoney(trip.total, trip.base_currency)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">You spent</dt>
              <dd className="tabular font-semibold" title="Your share of this trip's expenses">
                {formatMoney(trip.mySpend, trip.base_currency)}
              </dd>
            </div>
            <div className="col-span-2 border-t border-border/60 pt-2">
              <dt className="text-xs text-muted-foreground">Your balance</dt>
              <dd
                className={`tabular font-semibold ${balance > ZERO ? 'text-success' : balance < ZERO ? 'text-destructive' : 'text-muted-foreground'}`}
              >
                {balanceText}
              </dd>
            </div>
          </dl>
          <span className="inline-flex items-center gap-1 text-sm font-medium text-accent">
            Open trip <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </span>
        </CardContent>
      </Card>
    </Link>
  );
}
