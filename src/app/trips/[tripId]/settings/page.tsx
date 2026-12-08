import { requireTripAccess } from '@/lib/data/trips';
import { minorUnitsToDecimal } from '@/lib/money';
import SettingsView from '@/components/trip/settings-view';

export default async function SettingsPage({ params }: { params: { tripId: string } }) {
  const { trip, isAdmin } = await requireTripAccess(params.tripId);
  const toDecimal = (v: number | string | null) => (v != null ? minorUnitsToDecimal(v) : '');

  return (
    <SettingsView
      tripId={params.tripId}
      trip={{ name: trip.name, status: trip.status, base_currency: trip.base_currency }}
      isAdmin={isAdmin}
      currentBudgetDecimal={toDecimal(trip.budget_minor_units)}
      currentEstimateDecimal={toDecimal(trip.estimated_per_person_minor_units)}
    />
  );
}
