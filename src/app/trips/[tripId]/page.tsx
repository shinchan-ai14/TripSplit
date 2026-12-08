import Link from 'next/link';
import {
  getTripWithMembers,
  getRouteStops,
  getExpensesWithSplits,
  getActivityLog,
  computeTripBalances,
  getCurrentUser,
} from '@/lib/data/trips';
import { formatMoney, sumMinorUnits } from '@/lib/money';
import { formatDateIST, formatDateTimeIST, formatTripRange } from '@/lib/time';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Plus, Route, UserPlus } from 'lucide-react';

export default async function TripOverviewPage({ params }: { params: { tripId: string } }) {
  const user = await getCurrentUser();
  const { trip, members } = (await getTripWithMembers(params.tripId))!;
  const stops = await getRouteStops(params.tripId);
  const { expenses } = await getExpensesWithSplits(params.tripId);
  const activity = await getActivityLog(params.tripId, 8);
  const balances = await computeTripBalances(params.tripId);

  const totalExpenses = sumMinorUnits(expenses.map((e: any) => e.amount_minor_units));
  const activeMembers = members.filter((m: any) => m.status === 'active');
  const remainingBudget = trip.budget_minor_units != null
    ? BigInt(trip.budget_minor_units) - totalExpenses
    : null;
  const estimatePerPerson: bigint | null =
    trip.estimated_per_person_minor_units != null ? BigInt(trip.estimated_per_person_minor_units) : null;
  const myConsumed: bigint = balances[user!.id]?.consumed ?? 0n;
  const estimateHint =
    estimatePerPerson != null
      ? `Your share so far: ${formatMoney(myConsumed, trip.base_currency)}`
      : 'Set it in Settings';
  const recentExpenses = expenses.slice(0, 5);
  const upcomingStops = stops.filter((s: any) => s.arrival_at && new Date(s.arrival_at) >= new Date()).slice(0, 4);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{trip.name}</h1>
          <p className="text-muted-foreground">
            {trip.origin} → {trip.destination} · {formatTripRange(String(trip.start_date), String(trip.end_date))}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/trips/${params.tripId}/expenses`}><Button variant="accent"><Plus className="h-4 w-4" /> Add Expense</Button></Link>
          <Link href={`/trips/${params.tripId}/itinerary`}><Button variant="outline"><Route className="h-4 w-4" /> Edit Itinerary</Button></Link>
          <Link href={`/trips/${params.tripId}/members`}><Button variant="outline"><UserPlus className="h-4 w-4" /> Invite Members</Button></Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Members" value={String(activeMembers.length)} />
        <StatCard label="Total expenses" value={formatMoney(totalExpenses, trip.base_currency)} />
        <StatCard
          label="Your balance"
          value={`${(balances[user!.id]?.netBalance ?? 0n) >= 0n ? '+' : ''}${formatMoney(balances[user!.id]?.netBalance ?? 0n, trip.base_currency)}`}
          tone={(balances[user!.id]?.netBalance ?? 0n) >= 0n ? 'success' : 'destructive'}
        />
        <StatCard
          label="Budget remaining"
          value={remainingBudget != null ? formatMoney(remainingBudget, trip.base_currency) : 'Not set'}
          tone={remainingBudget != null && remainingBudget < 0n ? 'destructive' : undefined}
        />
        <StatCard
          label="Estimate per person"
          value={estimatePerPerson != null ? formatMoney(estimatePerPerson, trip.base_currency) : 'Not set'}
          hint={estimateHint}
          hintTone={estimatePerPerson != null && myConsumed > estimatePerPerson ? 'destructive' : undefined}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Recent expenses</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3">
            {recentExpenses.length === 0 && <p className="text-sm text-muted-foreground">No expenses logged yet.</p>}
            {recentExpenses.map((e: any) => (
              <div key={e.id} className="flex items-center justify-between border-b border-border pb-2 last:border-0 last:pb-0">
                <div>
                  <p className="text-sm font-medium text-foreground">{e.title}</p>
                  <p className="text-xs text-muted-foreground">{`${e.category} · ${formatDateIST(e.expense_at)}`}</p>
                </div>
                <span className="font-medium">{formatMoney(e.amount_minor_units, trip.base_currency)}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Upcoming itinerary stops</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3">
            {upcomingStops.length === 0 && <p className="text-sm text-muted-foreground">No upcoming stops planned.</p>}
            {upcomingStops.map((s: any) => (
              <div key={s.id} className="flex items-center justify-between border-b border-border pb-2 last:border-0 last:pb-0">
                <p className="text-sm font-medium text-foreground">{s.place_name}</p>
                <span className="text-xs text-muted-foreground">
                  {s.arrival_at ? formatDateTimeIST(s.arrival_at) : '—'}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Outstanding balances</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3">
            {Object.values(balances).map((b: any) => {
              const member = members.find((m: any) => m.user_id === b.userId);
              return (
                <div key={b.userId} className="flex items-center justify-between text-sm">
                  <span>{member?.profile?.display_name ?? 'Unknown'}</span>
                  <span className={b.netBalance >= 0n ? 'text-success' : 'text-destructive'}>
                    {b.netBalance >= 0n ? '+' : ''}{formatMoney(b.netBalance, trip.base_currency)}
                  </span>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Recent activity</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-2">
            {activity.length === 0 && <p className="text-sm text-muted-foreground">No activity yet.</p>}
            {activity.map((a: any) => (
              <div key={a.id} className="text-sm text-muted-foreground">
                <span className="text-foreground">{a.summary}</span>
                <span className="ml-2 text-xs">{formatDateTimeIST(a.created_at)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  tone,
  hint,
  hintTone,
}: {
  label: string;
  value: string;
  tone?: 'success' | 'destructive';
  hint?: string;
  hintTone?: 'destructive';
}) {
  return (
    <Card>
      <CardContent className="pt-5">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className={`mt-1 text-xl font-bold ${tone === 'success' ? 'text-success' : tone === 'destructive' ? 'text-destructive' : 'text-foreground'}`}>
          {value}
        </p>
        {hint && (
          <p className={`mt-1 text-xs ${hintTone === 'destructive' ? 'text-destructive' : 'text-muted-foreground'}`}>
            {hint}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
