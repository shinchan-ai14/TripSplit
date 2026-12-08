import { getRouteLegs, getRouteStops, requireTripAccess } from '@/lib/data/trips';
import { canEditTrip } from '@/lib/permissions';
import ItineraryEditor from '@/components/trip/itinerary-editor';

export default async function ItineraryPage({ params }: { params: { tripId: string } }) {
  const { trip, membership, isActive, isClosed } = await requireTripAccess(params.tripId);
  const [stops, legs] = await Promise.all([getRouteStops(params.tripId), getRouteLegs(params.tripId)]);

  return (
    <ItineraryEditor
      tripId={params.tripId}
      trip={{ start_date: trip.start_date, end_date: trip.end_date, status: trip.status }}
      initialStops={stops}
      initialLegs={legs}
      canEdit={canEditTrip(membership, isClosed)}
      readOnlyReason={
        isClosed
          ? 'This trip is closed, so the route can no longer be changed.'
          : !isActive
            ? 'You have left this trip, so you can view the route but not change it.'
            : null
      }
    />
  );
}
