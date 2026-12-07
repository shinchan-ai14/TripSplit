import { getRouteStops, getRouteLegs, getMyMembership } from '@/lib/data/trips';
import ItineraryEditor from '@/components/trip/itinerary-editor';

export default async function ItineraryPage({ params }: { params: { tripId: string } }) {
  const stops = await getRouteStops(params.tripId);
  const legs = await getRouteLegs(params.tripId);
  const membership = await getMyMembership(params.tripId);

  return (
    <ItineraryEditor
      tripId={params.tripId}
      initialStops={stops}
      initialLegs={legs}
      canEdit={!!membership && membership.status === 'active'}
    />
  );
}
