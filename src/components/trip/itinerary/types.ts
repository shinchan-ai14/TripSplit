/** Row shapes the itinerary components work with (a subset of the database rows). */

export interface Stop {
  id: string;
  stop_order: number;
  place_name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  arrival_at: string | null;
  departure_at: string | null;
  duration_minutes: number | null;
  notes: string | null;
}

export interface Leg {
  id: string;
  from_stop_id: string;
  to_stop_id: string;
  travel_mode: string;
}

export interface TripInfo {
  start_date: string;
  end_date: string;
  status: string;
}

export interface InputBounds {
  min: string;
  max: string;
}
