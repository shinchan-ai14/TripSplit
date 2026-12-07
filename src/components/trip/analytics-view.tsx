'use client';

import {
  BarChart, Bar, PieChart, Pie, Cell, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend, CartesianGrid,
} from 'recharts';
import { formatMoney, minorUnitsToDecimal } from '@/lib/money';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { ArrowRight } from 'lucide-react';

const CATEGORY_COLORS: Record<string, string> = {
  stay: '#1e2a4a', food: '#f0632a', transport: '#2f6690', activities: '#8a5cf5', shopping: '#e05a9e', other: '#9aa5b1',
};

export default function AnalyticsView({
  trip, members, totalCost, expenseCount, memberCount, balances, settlement, categoryTotals, dayTotals,
}: any) {
  const currency = trip.base_currency;
  const nameOf = (id: string) => members.find((m: any) => m.user_id === id)?.profile?.display_name ?? 'Unknown';
  const avgPerPerson = memberCount > 0 ? BigInt(totalCost) / BigInt(memberCount) : 0n;
  const totalPaid = Object.values(balances).reduce((acc: bigint, b: any) => acc + BigInt(b.paid), 0n);
  const outstanding = settlement.reduce((acc: bigint, t: any) => acc + BigInt(t.amount), 0n);

  const categoryData = Object.entries(categoryTotals).map(([category, amount]: [string, any]) => ({
    name: category,
    value: Number(minorUnitsToDecimal(amount)),
  }));

  const dayData = Object.entries(dayTotals)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, amount]: [string, any]) => ({ day: day.slice(5), amount: Number(minorUnitsToDecimal(amount)) }));
  const highestSpendingDay = dayData.reduce((max, d) => (d.amount > (max?.amount ?? -1) ? d : max), dayData[0]);

  const paidVsConsumed = Object.values(balances).map((b: any) => ({
    name: nameOf(b.userId),
    paid: Number(minorUnitsToDecimal(b.paid)),
    consumed: Number(minorUnitsToDecimal(b.consumed)),
  }));

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-foreground">Analytics {trip.status === 'closed' ? '& final settlement' : ''}</h1>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total trip cost" value={formatMoney(totalCost, currency)} />
        <Stat label="Expenses logged" value={String(expenseCount)} />
        <Stat label="Participants" value={String(memberCount)} />
        <Stat label="Avg. per participant" value={formatMoney(avgPerPerson, currency)} />
        <Stat label="Total paid out" value={formatMoney(totalPaid, currency)} />
        <Stat label="Still outstanding" value={formatMoney(outstanding, currency)} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Spending by category</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={categoryData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label={(d) => d.name}>
                  {categoryData.map((entry) => (
                    <Cell key={entry.name} fill={CATEGORY_COLORS[entry.name] ?? '#9aa5b1'} />
                  ))}
                </Pie>
                <Tooltip formatter={(v: number) => formatMoney(Math.round(v * 100), currency)} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Day-wise spending trend</CardTitle>
            {highestSpendingDay && <CardDescription>Highest-spending day: {highestSpendingDay.day}</CardDescription>}
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={dayData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="day" />
                <YAxis />
                <Tooltip formatter={(v: number) => formatMoney(Math.round(v * 100), currency)} />
                <Line type="monotone" dataKey="amount" stroke="#f0632a" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Paid vs. consumed per person</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={paidVsConsumed}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip formatter={(v: number) => formatMoney(Math.round(v * 100), currency)} />
                <Legend />
                <Bar dataKey="paid" fill="#1e2a4a" name="Paid" />
                <Bar dataKey="consumed" fill="#f0632a" name="Consumed" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Per-person breakdown</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-2">
          {Object.values(balances).map((b: any) => (
            <div key={b.userId} className="flex items-center justify-between border-b border-border py-2 text-sm last:border-0">
              <span className="font-medium">{nameOf(b.userId)}</span>
              <span className="text-muted-foreground">Paid {formatMoney(b.paid, currency)}</span>
              <span className="text-muted-foreground">Consumed {formatMoney(b.consumed, currency)}</span>
              <span className={BigInt(b.netBalance) >= 0n ? 'text-success' : 'text-destructive'}>
                {BigInt(b.netBalance) >= 0n ? 'Receives' : 'Pays'} {formatMoney(BigInt(b.netBalance) < 0n ? BigInt(b.netBalance) * -1n : b.netBalance, currency)}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>

      {trip.status === 'closed' && (
        <Card>
          <CardHeader><CardTitle>Final settlement plan</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-2">
            {settlement.length === 0 && <p className="text-sm text-muted-foreground">Everyone was already settled up.</p>}
            {settlement.map((t: any, i: number) => (
              <div key={i} className="flex items-center gap-2 text-sm">
                <span className="font-medium">{nameOf(t.from)}</span>
                <ArrowRight className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium">{nameOf(t.to)}</span>
                <span className="ml-2 font-semibold text-accent">{formatMoney(t.amount, currency)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="pt-5">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="mt-1 text-xl font-bold text-foreground">{value}</p>
      </CardContent>
    </Card>
  );
}
