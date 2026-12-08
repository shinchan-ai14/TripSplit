import { getExpensesWithSplits, requireTripAccess } from '@/lib/data/trips';
import { canEditTrip } from '@/lib/permissions';
import ExpensesView from '@/components/trip/expenses-view';

export default async function ExpensesPage({ params }: { params: { tripId: string } }) {
  const { userId, trip, members, membership, isAdmin, isActive, isClosed } = await requireTripAccess(params.tripId);
  const { expenses, splits } = await getExpensesWithSplits(params.tripId);

  return (
    <ExpensesView
      tripId={params.tripId}
      currency={trip.base_currency}
      trip={{ start_date: trip.start_date, end_date: trip.end_date }}
      members={members}
      expenses={expenses}
      splits={splits}
      currentUserId={userId}
      isAdmin={isAdmin}
      canEdit={canEditTrip(membership, isClosed)}
      readOnlyReason={
        isClosed
          ? 'This trip is closed. An admin can reopen it from Settings to change expenses.'
          : !isActive
            ? 'You have left this trip, so you can view expenses but not add or change them.'
            : null
      }
    />
  );
}
