import { getExpensesWithSplits, getTripWithMembers } from '@/lib/data/trips';
import ExpensesView from '@/components/trip/expenses-view';

export default async function ExpensesPage({ params }: { params: { tripId: string } }) {
  const { trip, members } = (await getTripWithMembers(params.tripId))!;
  const { expenses, splits } = await getExpensesWithSplits(params.tripId);

  return (
    <ExpensesView
      tripId={params.tripId}
      currency={trip.base_currency}
      members={members}
      expenses={expenses}
      splits={splits}
    />
  );
}
