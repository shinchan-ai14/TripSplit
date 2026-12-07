import { computeTripBalances, computeTripSettlement, getTripWithMembers, getSettlementPayments } from '@/lib/data/trips';
import BalancesView from '@/components/trip/balances-view';

export default async function BalancesPage({ params }: { params: { tripId: string } }) {
  const { trip, members } = (await getTripWithMembers(params.tripId))!;
  const balances = await computeTripBalances(params.tripId);
  const settlement = await computeTripSettlement(params.tripId);
  const payments = await getSettlementPayments(params.tripId);

  return (
    <BalancesView
      tripId={params.tripId}
      currency={trip.base_currency}
      members={members}
      balances={balances}
      settlement={settlement}
      payments={payments}
    />
  );
}
