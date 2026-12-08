import {
  computeTripBalances,
  computeTripSettlement,
  getExpensesWithSplits,
  requireTripAccess,
} from '@/lib/data/trips';
import { sumMinorUnits } from '@/lib/money';
import { dateKeyIST } from '@/lib/time';
import { toPlainJSON } from '@/lib/utils';
import AnalyticsView from '@/components/trip/analytics-view';

export default async function AnalyticsPage({ params }: { params: { tripId: string } }) {
  const { trip, members } = await requireTripAccess(params.tripId);
  const [{ expenses }, balances, settlement] = await Promise.all([
    getExpensesWithSplits(params.tripId),
    computeTripBalances(params.tripId),
    computeTripSettlement(params.tripId),
  ]);

  const categoryTotals: Record<string, bigint> = {};
  const dayTotals: Record<string, bigint> = {};
  for (const e of expenses) {
    const amount = BigInt(e.amount_minor_units);
    categoryTotals[e.category] = (categoryTotals[e.category] ?? BigInt(0)) + amount;
    // Group by the Indian calendar day (the server runs in UTC).
    const day = dateKeyIST(e.expense_at);
    dayTotals[day] = (dayTotals[day] ?? BigInt(0)) + amount;
  }

  return (
    <AnalyticsView
      trip={{ base_currency: trip.base_currency, status: trip.status }}
      members={members.map((m) => ({ user_id: m.user_id, name: m.profile?.display_name ?? 'Former member' }))}
      totalCost={sumMinorUnits(expenses.map((e) => e.amount_minor_units)).toString()}
      expenseCount={expenses.length}
      memberCount={members.filter((m) => m.status === 'active').length}
      balances={toPlainJSON(balances)}
      settlement={toPlainJSON(settlement)}
      categoryTotals={toPlainJSON(categoryTotals)}
      dayTotals={toPlainJSON(dayTotals)}
    />
  );
}
