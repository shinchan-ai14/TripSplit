import Link from 'next/link';
import {
  computeTripBalances,
  getActivityLog,
  getExpensesWithSplits,
  getRouteStops,
  requireTripAccess,
} from '@/lib/data/trips';
import { formatMoney, sumMinorUnits } from '@/lib/money';
import { formatDateIST, formatDateTimeIST } from '@/lib/time';
import { EXPENSE_CATEGORIES } from '@/lib/types';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { StatCard } from '@/components/ui/stat-card';
import { Activity, MapPin, PiggyBank, Plus, Receipt, Route, Target, UserPlus, Users, Wallet } from 'lucide-react';

export default async function TripOverviewPage({ params }: { params: { tripId: string } }) {
  const { userId, trip, members, isActive, isClosed } = await requireTripAccess(params.tripId);
  const [stops, { expenses }, activity, balances] = await Promise.all([
    getRouteStops(params.tripId),
    getExpensesWithSplits(params.tripId),
    getActivityLog(params.tripId, 8),
    computeTripBalances(params.tripId),
  ]);

  const currency = trip.base_currency;
  const total = sumMinorUnits(expenses.map((e) => e.amount_minor_units));
  const activeMembers = members.filter((m) => m.status === 'active');
  const myNet = balances[userId]?.netBalance ?? BigInt(0);
  const myShare = balances[userId]?.consumed ?? BigInt(0);
  const budget = trip.budget_minor_units != null ? BigInt(trip.budget_minor_units) : null;
  const remaining = budget != null ? budget - total : null;
  const budgetUsedPct = budget && budget > BigInt(0) ? Number((total * BigInt(100)) / budget) : null;
  const estimate = trip.estimated_per_person_minor_units != null ? BigInt(trip.estimated_per_person_minor_units) : null;
  const nameOf = (id: string) => members.find((m) => m.user_id === id)?.profile?.display_name ?? 'Former member';
  const categoryLabel = (c: string) => EXPENSE_CATEGORIES.find((x) => x.value === c)?.label ?? c;
  const canEdit = isActive && !isClosed;
  const upcoming = stops.filter((s) => s.arrival_at && Date.parse(s.arrival_at) >= Date.now()).slice(0, 4);
  const shownStops = upcoming.length > 0 ? upcoming : stops.slice(0, 4);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-foreground">Overview</h2>
        <div className="flex flex-wrap gap-2">
          {canEdit && (
            <Button asChild variant="accent">
              <Link href={`/trips/${params.tripId}/expenses`}>
                <Plus className="h-4 w-4" aria-hidden="true" /> Add expense
              </Link>
            </Button>
          )}
          <Button asChild variant="outline">
            <Link href={`/trips/${params.tripId}/itinerary`}>
              <Route className="h-4 w-4" aria-hidden="true" /> {canEdit ? 'Edit itinerary' : 'View itinerary'}
            </Link>
          </Button>
          {canEdit && (
            <Button asChild variant="outline">
              <Link href={`/trips/${params.tripId}/members`}>
                <UserPlus className="h-4 w-4" aria-hidden="true" /> Invite members
              </Link>
            </Button>
          )}
        </div>
      </div>

      <section aria-label="Trip summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total spent" value={formatMoney(total, currency)} icon={Receipt} hint={`${expenses.length} expenses`} />
        <StatCard
          label="Your balance"
          value={myNet === BigInt(0) ? 'Settled' : `${myNet > BigInt(0) ? 'You get ' : 'You owe '}${formatMoney(myNet < BigInt(0) ? -myNet : myNet, currency)}`}
          icon={Wallet}
          tone={myNet > BigInt(0) ? 'success' : myNet < BigInt(0) ? 'destructive' : 'default'}
        />
        <StatCard
          label="Budget left"
          value={remaining != null ? formatMoney(remaining, currency) : 'No budget set'}
          icon={PiggyBank}
          tone={remaining != null && remaining < BigInt(0) ? 'destructive' : 'default'}
          hint={budgetUsedPct != null ? `${budgetUsedPct}% of the budget used` : 'Set one in Settings'}
          hintTone={budgetUsedPct != null && budgetUsedPct >= 90 ? 'destructive' : undefined}
        />
        <StatCard
          label="Estimate per person"
          value={estimate != null ? formatMoney(estimate, currency) : 'Not set'}
          icon={Target}
          tone="accent"
          hint={estimate != null ? `Your share so far: ${formatMoney(myShare, currency)}` : 'Set one in Settings'}
          hintTone={estimate != null && myShare > estimate ? 'destructive' : undefined}
        />
      </section>

      {budgetUsedPct != null && (
        <div>
          <div className="mb-1 flex justify-between text-xs text-muted-foreground">
            <span>Budget used</span>
            <span className="tabular">{`${formatMoney(total, currency)} of ${formatMoney(budget ?? 0, currency)}`}</span>
          </div>
          <div
            className="h-2 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-label="Budget used"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.min(budgetUsedPct, 100)}
          >
            <div
              className={budgetUsedPct >= 100 ? 'h-full bg-destructive' : budgetUsedPct >= 90 ? 'h-full bg-accent' : 'h-full bg-success'}
              style={{ width: `${Math.min(budgetUsedPct, 100)}%` }}
            />
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Receipt className="h-4 w-4 text-accent" aria-hidden="true" /> Recent expenses
            </CardTitle>
          </CardHeader>
          <CardContent>
            {expenses.length === 0 ? (
              <p className="text-sm text-muted-foreground">No expenses yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {expenses.slice(0, 5).map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">{e.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {`${categoryLabel(e.category)} · ${formatDateIST(e.expense_at)} · paid by ${e.payer?.display_name ?? nameOf(e.paid_by)}`}
                      </p>
                    </div>
                    <span className="tabular shrink-0 font-semibold">{formatMoney(e.amount_minor_units, currency)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MapPin className="h-4 w-4 text-accent" aria-hidden="true" /> {upcoming.length > 0 ? 'Upcoming stops' : 'Route'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {shownStops.length === 0 ? (
              <p className="text-sm text-muted-foreground">No stops planned yet.</p>
            ) : (
              <ol className="relative ml-2 border-l-2 border-dashed border-border">
                {shownStops.map((s) => (
                  <li key={s.id} className="relative pb-3 pl-5 last:pb-0">
                    <span className="absolute -left-[7px] top-1.5 h-3 w-3 rounded-full border-2 border-card bg-accent" aria-hidden="true" />
                    <p className="text-sm font-medium text-foreground">{s.place_name}</p>
                    <p className="text-xs text-muted-foreground">{s.arrival_at ? `Arrive ${formatDateTimeIST(s.arrival_at)}` : 'No time set'}</p>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4 text-accent" aria-hidden="true" /> Balances
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border">
              {Object.values(balances).map((b) => (
                <li key={b.userId} className="flex items-center justify-between py-2.5 text-sm">
                  <span>{nameOf(b.userId)}</span>
                  <span
                    className={`tabular font-medium ${b.netBalance > BigInt(0) ? 'text-success' : b.netBalance < BigInt(0) ? 'text-destructive' : 'text-muted-foreground'}`}
                  >
                    {b.netBalance === BigInt(0)
                      ? 'Settled'
                      : `${b.netBalance > BigInt(0) ? 'Gets' : 'Owes'} ${formatMoney(b.netBalance < BigInt(0) ? -b.netBalance : b.netBalance, currency)}`}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">{`${activeMembers.length} of ${members.length} members are still on the trip.`}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-4 w-4 text-accent" aria-hidden="true" /> Recent activity
            </CardTitle>
          </CardHeader>
          <CardContent>
            {activity.length === 0 ? (
              <p className="text-sm text-muted-foreground">No activity yet.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {activity.map((a) => (
                  <li key={a.id} className="py-2.5 text-sm first:pt-0 last:pb-0">
                    <p className="text-foreground">{a.summary}</p>
                    <p className="text-xs text-muted-foreground">{formatDateTimeIST(a.created_at)}</p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
