'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatMoney, minorUnitsToDecimal } from '@/lib/money';
import { formatTripDate } from '@/lib/time';
import { EXPENSE_CATEGORIES } from '@/lib/types';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { StatCard } from '@/components/ui/stat-card';
import { ArrowRight, CalendarDays, Receipt, Scale, Users, Wallet, HandCoins } from 'lucide-react';

type Amount = string | number | bigint;

interface Balance {
  userId: string;
  paid: Amount;
  consumed: Amount;
  netBalance: Amount;
}
interface Transfer {
  from: string;
  to: string;
  amount: Amount;
}

export interface AnalyticsViewProps {
  trip: { base_currency: string; status: string };
  members: { user_id: string; name: string }[];
  totalCost: string;
  expenseCount: number;
  memberCount: number;
  balances: Record<string, Balance>;
  settlement: Transfer[];
  categoryTotals: Record<string, Amount>;
  dayTotals: Record<string, Amount>;
}

// Colours come from CSS variables (globals.css), so charts follow the light or
// dark theme. They are chosen to stay distinguishable for common colour-vision
// differences.
const themed = (name: string) => `hsl(var(--${name}))`;
const CATEGORY_COLORS: Record<string, string> = {
  stay: themed('cat-stay'),
  food: themed('cat-food'),
  transport: themed('cat-transport'),
  activities: themed('cat-activities'),
  shopping: themed('cat-shopping'),
  other: themed('cat-other'),
};
const AXIS_TICK = { fill: themed('muted-foreground'), fontSize: 12 };
const TOOLTIP_STYLE = {
  background: themed('card'),
  border: `1px solid ${themed('border')}`,
  borderRadius: 8,
  color: themed('foreground'),
};
const LEGEND_STYLE = { color: themed('muted-foreground'), fontSize: 13 };

const toNumber = (v: Amount) => Number(minorUnitsToDecimal(v));
const ZERO = BigInt(0);

/** A chart plus a screen-reader table with the same numbers. */
function ChartFigure({ label, children, table }: { label: string; children: React.ReactNode; table: React.ReactNode }) {
  return (
    <figure aria-label={label} className="m-0">
      <div aria-hidden="true">{children}</div>
      <figcaption className="sr-only">{table}</figcaption>
    </figure>
  );
}

export default function AnalyticsView({
  trip,
  members,
  totalCost,
  expenseCount,
  memberCount,
  balances,
  settlement,
  categoryTotals,
  dayTotals,
}: AnalyticsViewProps) {
  const currency = trip.base_currency;
  const money = (v: Amount) => formatMoney(v, currency);
  const nameOf = (id: string) => members.find((m) => m.user_id === id)?.name ?? 'Former member';
  const categoryLabel = (c: string) => EXPENSE_CATEGORIES.find((x) => x.value === c)?.label ?? c;
  const tooltipMoney = (v: number) => money(Math.round(v * 100));

  const total = BigInt(totalCost);
  const balanceList = Object.values(balances);
  const avgPerPerson = memberCount > 0 ? total / BigInt(memberCount) : ZERO;
  const totalPaid = balanceList.reduce((acc, b) => acc + BigInt(b.paid), ZERO);
  const outstanding = settlement.reduce((acc, t) => acc + BigInt(t.amount), ZERO);

  const categoryData = Object.entries(categoryTotals)
    .map(([category, amount]) => ({ key: category, name: categoryLabel(category), value: toNumber(amount), amount }))
    .sort((a, b) => b.value - a.value);

  const dayData = Object.entries(dayTotals)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, amount]) => ({ day: formatTripDate(day).replace(/ \d{4}$/, ''), fullDay: formatTripDate(day), value: toNumber(amount), amount }));
  const busiestDay = dayData.reduce<(typeof dayData)[number] | undefined>(
    (max, d) => (!max || d.value > max.value ? d : max),
    undefined
  );

  const paidVsConsumed = balanceList.map((b) => ({
    name: nameOf(b.userId),
    paid: toNumber(b.paid),
    consumed: toNumber(b.consumed),
  }));

  if (expenseCount === 0) {
    return (
      <div className="flex flex-col gap-6">
        <h2 className="text-xl font-bold text-foreground">Analytics</h2>
        <Card className="py-14 text-center">
          <CardContent>
            <Receipt className="mx-auto mb-3 h-10 w-10 text-muted-foreground" aria-hidden="true" />
            <p className="text-muted-foreground">Charts appear here once the group adds its first expense.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h2 className="text-xl font-bold text-foreground">
        {trip.status === 'closed' ? 'Final analytics and settlement' : 'Analytics so far'}
      </h2>

      <section aria-label="Trip totals" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard label="Total trip cost" value={money(total)} icon={Receipt} hint={`${expenseCount} expenses`} />
        <StatCard label="Average per person" value={money(avgPerPerson)} icon={Users} hint={`${memberCount} people on the trip`} />
        <StatCard
          label="Still to settle"
          value={outstanding === ZERO ? 'All settled' : money(outstanding)}
          icon={Scale}
          tone={outstanding === ZERO ? 'success' : 'accent'}
          hint={`${settlement.length} ${settlement.length === 1 ? 'payment' : 'payments'} needed · ${money(totalPaid)} paid out in total`}
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Where the money went</CardTitle>
            {categoryData[0] && (
              <CardDescription>{`${categoryData[0].name} was the biggest category at ${money(categoryData[0].amount)}.`}</CardDescription>
            )}
          </CardHeader>
          <CardContent>
            <ChartFigure
              label="Spending by category"
              table={
                <table>
                  <caption>Spending by category</caption>
                  <tbody>
                    {categoryData.map((c) => (
                      <tr key={c.key}>
                        <th scope="row">{c.name}</th>
                        <td>{money(c.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              }
            >
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie data={categoryData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={55} outerRadius={95} paddingAngle={2} stroke={themed('card')}>
                    {categoryData.map((entry) => (
                      <Cell key={entry.key} fill={CATEGORY_COLORS[entry.key] ?? CATEGORY_COLORS.other} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: number) => tooltipMoney(v)} contentStyle={TOOLTIP_STYLE} itemStyle={{ color: themed('foreground') }} cursor={{ fill: themed('muted') }} />
                  <Legend verticalAlign="bottom" iconType="circle" wrapperStyle={LEGEND_STYLE} />
                </PieChart>
              </ResponsiveContainer>
            </ChartFigure>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="h-4 w-4 text-accent" aria-hidden="true" /> Spending by day
            </CardTitle>
            {busiestDay && <CardDescription>{`Busiest day: ${busiestDay.fullDay}, ${money(busiestDay.amount)}.`}</CardDescription>}
          </CardHeader>
          <CardContent>
            <ChartFigure
              label="Spending by day"
              table={
                <table>
                  <caption>Spending by day</caption>
                  <tbody>
                    {dayData.map((d) => (
                      <tr key={d.fullDay}>
                        <th scope="row">{d.fullDay}</th>
                        <td>{money(d.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              }
            >
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={dayData} margin={{ left: 8, right: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={themed('chart-grid')} />
                  <XAxis dataKey="day" tickLine={false} axisLine={false} tick={AXIS_TICK} />
                  <YAxis tickLine={false} axisLine={false} tick={AXIS_TICK} width={60} />
                  <Tooltip formatter={(v: number) => tooltipMoney(v)} contentStyle={TOOLTIP_STYLE} itemStyle={{ color: themed('foreground') }} cursor={{ fill: themed('muted') }} />
                  <Line type="monotone" dataKey="value" name="Spent" stroke={themed('chart-share')} strokeWidth={2.5} dot={{ r: 4, fill: themed('chart-share') }} />
                </LineChart>
              </ResponsiveContainer>
            </ChartFigure>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Wallet className="h-4 w-4 text-accent" aria-hidden="true" /> Paid versus share of expenses
            </CardTitle>
            <CardDescription>Anyone whose orange bar is longer than their blue bar owes money to the group.</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartFigure
              label="Paid versus share per person"
              table={
                <table>
                  <caption>Paid versus share per person</caption>
                  <thead>
                    <tr>
                      <th scope="col">Person</th>
                      <th scope="col">Paid</th>
                      <th scope="col">Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {balanceList.map((b) => (
                      <tr key={b.userId}>
                        <th scope="row">{nameOf(b.userId)}</th>
                        <td>{money(b.paid)}</td>
                        <td>{money(b.consumed)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              }
            >
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={paidVsConsumed} barGap={4}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={themed('chart-grid')} />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} tick={AXIS_TICK} />
                  <YAxis tickLine={false} axisLine={false} tick={AXIS_TICK} width={60} />
                  <Tooltip formatter={(v: number) => tooltipMoney(v)} contentStyle={TOOLTIP_STYLE} itemStyle={{ color: themed('foreground') }} cursor={{ fill: themed('muted') }} />
                  <Legend iconType="circle" wrapperStyle={LEGEND_STYLE} />
                  <Bar dataKey="paid" fill={themed('chart-paid')} name="Paid" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="consumed" fill={themed('chart-share')} name="Share of expenses" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartFigure>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Per-person breakdown</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th scope="col" className="py-2 font-medium">Person</th>
                <th scope="col" className="py-2 text-right font-medium">Paid</th>
                <th scope="col" className="py-2 text-right font-medium">Share</th>
                <th scope="col" className="py-2 text-right font-medium">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {balanceList.map((b) => {
                const net = BigInt(b.netBalance);
                return (
                  <tr key={b.userId}>
                    <th scope="row" className="py-2.5 text-left font-medium">{nameOf(b.userId)}</th>
                    <td className="tabular py-2.5 text-right">{money(b.paid)}</td>
                    <td className="tabular py-2.5 text-right">{money(b.consumed)}</td>
                    <td className={`tabular py-2.5 text-right font-semibold ${net > ZERO ? 'text-success' : net < ZERO ? 'text-destructive' : 'text-muted-foreground'}`}>
                      {net === ZERO ? 'Settled' : `${net > ZERO ? 'Receives' : 'Pays'} ${money(net < ZERO ? -net : net)}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card className={trip.status === 'closed' ? 'border-accent/40' : undefined}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <HandCoins className="h-4 w-4 text-accent" aria-hidden="true" />
            {trip.status === 'closed' ? 'Final settlement plan' : 'Settlement if the trip ended now'}
          </CardTitle>
          <CardDescription>The fewest payments that settle everyone up.</CardDescription>
        </CardHeader>
        <CardContent>
          {settlement.length === 0 ? (
            <p className="text-sm text-muted-foreground">Everyone is settled up.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {settlement.map((t) => (
                <li key={`${t.from}-${t.to}`} className="flex flex-wrap items-center gap-2 rounded-lg bg-muted px-3 py-2.5 text-sm">
                  <span className="font-medium">{nameOf(t.from)}</span>
                  <ArrowRight className="h-4 w-4 text-muted-foreground" aria-label="pays" />
                  <span className="font-medium">{nameOf(t.to)}</span>
                  <span className="tabular ml-auto font-semibold text-accent">{money(t.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
