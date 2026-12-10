/** Shared TypeScript types mirroring the database schema (supabase/migrations/0001_schema.sql). */

export type TripStatus = 'planning' | 'active' | 'closed';
export type Currency = 'INR' | 'USD' | 'EUR' | 'GBP';
export type TripRole = 'admin' | 'member';
export type MembershipStatus = 'active' | 'left';
export type TravelMode = 'car' | 'bus' | 'train' | 'flight' | 'bike' | 'walking';
export type ExpenseCategory = 'stay' | 'food' | 'transport' | 'activities' | 'shopping' | 'other';
export type SplitType = 'equal' | 'exact';
export type StopType = 'origin' | 'intermediate' | 'destination';

export interface Profile {
  id: string;
  display_name: string;
  avatar_url: string | null;
  /** Public user ID that friends search for. Null for accounts made before user IDs existed. */
  username: string | null;
  /** Shown to trip-mates when they settle up with this person. */
  upi_id: string | null;
  created_at: string;
}

export type FriendStatus = 'friends' | 'incoming' | 'outgoing';

export interface UserSearchResult {
  user_id: string;
  display_name: string;
  username: string;
  relation: FriendStatus | 'none';
  friendship_id: string | null;
}

export interface Friendship {
  friendship_id: string;
  user_id: string;
  display_name: string;
  username: string | null;
  status: FriendStatus;
  created_at: string;
}

export interface Trip {
  id: string;
  name: string;
  origin: string;
  destination: string;
  start_date: string;
  end_date: string;
  base_currency: Currency;
  status: TripStatus;
  budget_minor_units: number | string | null;
  estimated_per_person_minor_units: number | string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  version: number;
}

export interface TripMember {
  id: string;
  trip_id: string;
  user_id: string;
  role: TripRole;
  status: MembershipStatus;
  joined_at: string;
  left_at: string | null;
}

export interface TripInvite {
  id: string;
  trip_id: string;
  code: string;
  created_by: string;
  expires_at: string | null;
  max_uses: number | null;
  use_count: number;
  revoked: boolean;
  created_at: string;
}

export interface RouteStop {
  id: string;
  trip_id: string;
  stop_order: number;
  place_name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  arrival_at: string | null;
  departure_at: string | null;
  duration_minutes: number | null;
  notes: string | null;
  stop_type: StopType;
}

export interface RouteLeg {
  id: string;
  trip_id: string;
  from_stop_id: string;
  to_stop_id: string;
  travel_mode: TravelMode;
  notes: string | null;
}

export interface Expense {
  id: string;
  trip_id: string;
  title: string;
  amount_minor_units: number | string;
  currency: Currency;
  category: ExpenseCategory;
  expense_at: string;
  paid_by: string;
  split_type: SplitType;
  description: string | null;
  is_fixed_cost: boolean;
  receipt_path: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  version: number;
}

export interface ExpenseSplit {
  id: string;
  expense_id: string;
  user_id: string;
  share_minor_units: number | string;
  is_historical_override: boolean;
}

export interface SettlementPayment {
  id: string;
  trip_id: string;
  from_user_id: string;
  to_user_id: string;
  amount_minor_units: number | string;
  currency: Currency;
  paid_at: string;
  note: string | null;
  recorded_by: string;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  trip_id: string;
  actor_id: string | null;
  action_type: string;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export const TRAVEL_MODES: { value: TravelMode; label: string }[] = [
  { value: 'car', label: 'Car / Cab' },
  { value: 'bus', label: 'Bus' },
  { value: 'train', label: 'Train' },
  { value: 'flight', label: 'Flight' },
  { value: 'bike', label: 'Bike / Two-wheeler' },
  { value: 'walking', label: 'Walking' },
];

export const EXPENSE_CATEGORIES: { value: ExpenseCategory; label: string }[] = [
  { value: 'stay', label: 'Stay' },
  { value: 'food', label: 'Food' },
  { value: 'transport', label: 'Transport' },
  { value: 'activities', label: 'Activities' },
  { value: 'shopping', label: 'Shopping' },
  { value: 'other', label: 'Other' },
];
