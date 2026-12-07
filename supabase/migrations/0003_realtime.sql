-- Enable Supabase Realtime change broadcasts for the tables the app
-- subscribes to (see src/components/trip/realtime-refresher.tsx).
alter publication supabase_realtime add table public.trips;
alter publication supabase_realtime add table public.trip_members;
alter publication supabase_realtime add table public.route_stops;
alter publication supabase_realtime add table public.route_legs;
alter publication supabase_realtime add table public.expenses;
alter publication supabase_realtime add table public.expense_splits;
alter publication supabase_realtime add table public.settlement_payments;
alter publication supabase_realtime add table public.activity_logs;
