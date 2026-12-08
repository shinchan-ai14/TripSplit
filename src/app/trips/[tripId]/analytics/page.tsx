import {
  getTripWithMembers, getExpensesWithSplits, computeTripBalances, computeTripSettlement,
} from '@/lib/data/trips';
import { sumMinorUnits } from '@/lib/money';
import { dateKeyIST } from '@/lib/time';
import { toPlainJSON } from '@/lib/utils';
import AnalyticsView from '@/components/trip/analytics-view';

export default async function AnalyticsPage({ params }: { params: { tripId: string } }) {
  const { trip, members } = (await getTripWithMembers(params.tripId))!;
  const { expenses } = await getExpensesWithSplits(params.tripId);
  const balances = await computeTripBalances(params.tripId);
  const settlement = await computeTripSettlement(params.tripId);

  const totalCost = sumMinorUnits(expenses.map((e: any) => e.amount_minor_units));
  const activeMemberCount = members.filter((m: any) => m.status === 'active').length;

  const categoryTotals: Record<string, bigint> = {};
  for (const e of expenses) {
    categoryTotals[e.category] = (categoryTotals[e.category] ?? 0n) + BigInt(e.amount_minor_units);
  }

  const dayTotals: Record<string, bigint> = {};
  for (const e of expenses) {
    // Group by the Indian calendar day (the server runs in UTC, which shifted late-night expenses).
    const day = dateKeyIST(e.expense_at);
    dayTotals[day] = (dayTotals[day] ?? 0n) + BigInt(e.amount_minor_units);
  }

  return (
    <AnalyticsView
      trip={trip}
      members={members}
      totalCost={totalCost.toString()}
      expenseCount={expenses.length}
      memberCount={activeMemberCount}
      balances={toPlainJSON(balances)}
      settlement={toPlainJSON(settlement)}
      categoryTotals={toPlainJSON(categoryTotals)}
      dayTotals={toPlainJSON(dayTotals)}
    />
  );
}
