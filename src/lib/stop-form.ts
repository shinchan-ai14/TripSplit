/**
 * Pure logic behind the itinerary's add/edit stop form, kept out of the React
 * component so it can be unit-tested (src/lib/tests/stop-form.test.ts).
 * The server repeats these checks (src/lib/trip-rules.ts); these exist so
 * mistakes show up before saving.
 */
import { dateTimeLocalToIso, formatTripRange, isWithinTrip } from './time';
import { TRAVEL_MODES, type TravelMode } from './types';

export interface StopFormValues {
  placeName: string;
  address: string;
  latitude: string;
  longitude: string;
  /** datetime-local input value */
  arrival: string;
  /** datetime-local input value */
  departure: string;
  notes: string;
  /** 'start', 'end', or the id of the stop to insert after */
  position: string;
  travelMode: TravelMode;
}

export const EMPTY_STOP_FORM: StopFormValues = {
  placeName: '',
  address: '',
  latitude: '',
  longitude: '',
  arrival: '',
  departure: '',
  notes: '',
  position: 'end',
  travelMode: 'car',
};

/** A Select value as a travel mode, falling back to car for anything unexpected. */
export function asTravelMode(value: string): TravelMode {
  return TRAVEL_MODES.find((m) => m.value === value)?.value ?? 'car';
}

export interface StopPayload {
  placeName: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  arrivalAt: string | null;
  departureAt: string | null;
  notes: string;
}

export const MAX_PLACE_NAME = 120;

function parseCoordinate(text: string, min: number, max: number): number | null {
  const value = Number(text);
  return Number.isFinite(value) && value >= min && value <= max ? value : null;
}

/** Check the form against the trip dates and return the values to save, or the first problem. */
export function validateStopForm(
  form: StopFormValues,
  trip: { start_date: string; end_date: string }
): { error: string } | { payload: StopPayload } {
  const placeName = form.placeName.trim();
  if (!placeName) return { error: 'Enter a place name.' };
  if (placeName.length > MAX_PLACE_NAME) return { error: 'Place name is too long.' };

  const range = formatTripRange(trip.start_date, trip.end_date);
  const arrivalAt = dateTimeLocalToIso(form.arrival);
  const departureAt = dateTimeLocalToIso(form.departure);
  if (form.arrival && !arrivalAt) return { error: 'Pick a valid arrival date and time.' };
  if (form.departure && !departureAt) return { error: 'Pick a valid departure date and time.' };
  if (arrivalAt && !isWithinTrip(arrivalAt, trip.start_date, trip.end_date)) {
    return { error: `Arrival must be between ${range}, the trip dates.` };
  }
  if (departureAt && !isWithinTrip(departureAt, trip.start_date, trip.end_date)) {
    return { error: `Departure must be between ${range}, the trip dates.` };
  }
  if (arrivalAt && departureAt && Date.parse(departureAt) < Date.parse(arrivalAt)) {
    return { error: 'Departure cannot be before arrival.' };
  }

  const latText = form.latitude.trim();
  const lngText = form.longitude.trim();
  if ((latText === '') !== (lngText === '')) return { error: 'Enter both latitude and longitude, or leave both empty.' };
  let latitude: number | null = null;
  let longitude: number | null = null;
  if (latText) {
    latitude = parseCoordinate(latText, -90, 90);
    if (latitude === null) return { error: 'Latitude must be a number between -90 and 90.' };
    longitude = parseCoordinate(lngText, -180, 180);
    if (longitude === null) return { error: 'Longitude must be a number between -180 and 180.' };
  }

  return {
    payload: {
      placeName,
      address: form.address.trim(),
      latitude,
      longitude,
      arrivalAt,
      departureAt,
      notes: form.notes.trim(),
    },
  };
}

/** 90 -> "1 h 30 min", 2 days 3 h -> "2 days 3 h". */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  const parts: string[] = [];
  if (days) parts.push(`${days} day${days === 1 ? '' : 's'}`);
  if (hours) parts.push(`${hours} h`);
  if (mins && !days) parts.push(`${mins} min`);
  return parts.join(' ');
}

interface TimedStop {
  place_name: string;
  arrival_at: string | null;
  departure_at: string | null;
}

/** A gentle warning (not an error) when a stop starts before the previous one ends. */
export function sequenceWarning(stops: readonly TimedStop[], index: number): string | null {
  const stop = stops[index];
  const prev = index > 0 ? stops[index - 1] : undefined;
  if (!stop || !prev || !stop.arrival_at) return null;
  const prevEnd = prev.departure_at ?? prev.arrival_at;
  if (prevEnd && Date.parse(stop.arrival_at) < Date.parse(prevEnd)) {
    return `Arrives before leaving ${prev.place_name}. Check the times or the order of stops.`;
  }
  return null;
}

/** Choices for "Where in the route" when adding a stop. */
export function positionOptions(stops: readonly { id: string; place_name: string }[]): { value: string; label: string }[] {
  return [
    { value: 'start', label: 'At the start' },
    ...stops.map((s, i) => {
      const last = i === stops.length - 1;
      return { value: last ? 'end' : s.id, label: last ? `After ${s.place_name} (at the end)` : `After ${s.place_name}` };
    }),
  ];
}

/** Default position for a new stop: just before the final destination. */
export function defaultPosition(stops: readonly { id: string }[]): string {
  const beforeLast = stops.length >= 2 ? stops[stops.length - 2] : undefined;
  return beforeLast ? beforeLast.id : 'end';
}
