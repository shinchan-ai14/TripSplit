import {
  computeTripBalances,
  computeTripSettlement,
  getTripWithMembers,
  getSettlementPayments,
  getCurrentUser,
  getMyMembership,
} from '@/lib/data/trips';
import BalancesView from '@/components/trip/balances-view';
import { toPlainJSON } from '@/lib/utils';

export default async function BalancesPage({ params }: { params: { tripId: string } }) {
  const { trip, members } = (await getTripWithMembers(params.tripId))!;
  const balances = await computeTripBalances(params.tripId);
  const settlement = await computeTripSettlement(params.tripId);
  const payments = await getSettlementPayments(params.tripId);
  const user = await getCurrentUser();
  const membership = await getMyMembership(params.tripId);
  const isAdmin = membership?.role === 'admin' && membership?.status === 'active';

  return (
    <BalancesView
      tripId={params.tripId}
      currency={String(trip.base_currency)}
      tripStartDate={String(trip.start_date)}
      members={members}
      balances={toPlainJSON(balances)}
      settlement={toPlainJSON(settlement)}
      payments={payments}
      currentUserId={user?.id ?? ''}
      isAdmin={isAdmin}
    />
  );
}
