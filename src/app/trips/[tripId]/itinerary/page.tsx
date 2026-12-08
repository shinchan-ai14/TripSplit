import { getRouteStops, getRouteLegs, getMyMembership, getTripWithMembers } from '@/lib/data/trips';
import ItineraryEditor from '@/components/trip/itinerary-editor';

export default async function ItineraryPage({ params }: { params: { tripId: string } }) {
  const { trip } = (await getTripWithMembers(params.tripId))!;
  const stops = await getRouteStops(params.tripId);
  const legs = await getRouteLegs(params.tripId);
  const membership = await getMyMembership(params.tripId);
  const isActive = membership?.status === 'active';
  const isClosed = trip.status === 'closed';

  return (
    <ItineraryEditor
      tripId={params.tripId}
      trip={{ start_date: String(trip.start_date), end_date: String(trip.end_date), status: String(trip.status) }}
      initialStops={stops}
      initialLegs={legs}
      canEdit={isActive && !isClosed}
      readOnlyReason={isClosed ? 'This trip is closed, so the route can no longer be changed.' : !isActive ? 'You have left this trip, so you can view the route but not change it.' : null}
    />
  );
}
