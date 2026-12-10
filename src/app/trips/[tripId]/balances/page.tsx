import {
  computeTripBalances,
  computeTripSettlement,
  getSettlementPayments,
  requireTripAccess,
} from '@/lib/data/trips';
import BalancesView from '@/components/trip/balances-view';
import { toPlainJSON } from '@/lib/utils';

export default async function BalancesPage({ params }: { params: { tripId: string } }) {
  const { userId, trip, members, isAdmin } = await requireTripAccess(params.tripId);
  const [balances, settlement, payments] = await Promise.all([
    computeTripBalances(params.tripId),
    computeTripSettlement(params.tripId),
    getSettlementPayments(params.tripId),
  ]);

  return (
    <BalancesView
      tripId={params.tripId}
      tripName={trip.name}
      currency={trip.base_currency}
      tripStartDate={trip.start_date}
      members={members}
      balances={toPlainJSON(balances)}
      settlement={toPlainJSON(settlement)}
      payments={payments}
      currentUserId={userId}
      isAdmin={isAdmin}
    />
  );
}
