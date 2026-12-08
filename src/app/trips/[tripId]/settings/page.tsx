import { getTripWithMembers, getMyMembership } from '@/lib/data/trips';
import { minorUnitsToDecimal } from '@/lib/money';
import SettingsView from '@/components/trip/settings-view';

export default async function SettingsPage({ params }: { params: { tripId: string } }) {
  const { trip } = (await getTripWithMembers(params.tripId))!;
  const membership = await getMyMembership(params.tripId);

  return (
    <SettingsView
      tripId={params.tripId}
      trip={trip}
      isAdmin={membership?.role === 'admin'}
      currentBudgetDecimal={trip.budget_minor_units != null ? minorUnitsToDecimal(trip.budget_minor_units) : ''}
      currentEstimateDecimal={
        trip.estimated_per_person_minor_units != null
          ? minorUnitsToDecimal(trip.estimated_per_person_minor_units)
          : ''
      }
    />
  );
}
