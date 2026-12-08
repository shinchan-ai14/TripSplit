import { getExpensesWithSplits, getTripWithMembers, getCurrentUser, getMyMembership } from '@/lib/data/trips';
import ExpensesView from '@/components/trip/expenses-view';

export default async function ExpensesPage({ params }: { params: { tripId: string } }) {
  const { trip, members } = (await getTripWithMembers(params.tripId))!;
  const { expenses, splits } = await getExpensesWithSplits(params.tripId);
  const user = await getCurrentUser();
  const membership = await getMyMembership(params.tripId);
  const isActive = membership?.status === 'active';
  const isAdmin = isActive && membership?.role === 'admin';
  const isClosed = trip.status === 'closed';

  return (
    <ExpensesView
      tripId={params.tripId}
      currency={String(trip.base_currency)}
      trip={{ start_date: String(trip.start_date), end_date: String(trip.end_date) }}
      members={members}
      expenses={expenses}
      splits={splits}
      currentUserId={user?.id ?? ''}
      isAdmin={isAdmin}
      canEdit={isActive && !isClosed}
      readOnlyReason={isClosed ? 'This trip is closed. An admin can reopen it from Settings to change expenses.' : !isActive ? 'You have left this trip, so you can view expenses but not add or change them.' : null}
    />
  );
}
