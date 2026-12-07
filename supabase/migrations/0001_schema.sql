-- TripSplit database schema
-- Run against a fresh Supabase (PostgreSQL) project.
-- All money is stored in INTEGER MINOR UNITS (e.g. paise for INR, cents for USD).
-- Never use floating point for money.

create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";

-- =========================================================
-- 1. profiles  (mirrors auth.users, 1:1)
-- =========================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Auto-create a profile row whenever a new auth user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- =========================================================
-- 2. trips
-- =========================================================
create table if not exists public.trips (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  origin text not null,
  destination text not null,
  start_date date not null,
  end_date date not null,
  base_currency text not null default 'INR' check (base_currency in ('INR','USD','EUR','GBP')),
  status text not null default 'planning' check (status in ('planning','active','closed')),
  budget_minor_units bigint,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz,
  version integer not null default 1,
  check (end_date >= start_date)
);
create index if not exists idx_trips_created_by on public.trips(created_by);

-- =========================================================
-- 3. trip_members  (membership history, never deleted)
-- =========================================================
create table if not exists public.trip_members (
  id uuid primary key default uuid_generate_v4(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('admin','member')),
  status text not null default 'active' check (status in ('active','left')),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  created_at timestamptz not null default now(),
  unique (trip_id, user_id),
  check (left_at is null or left_at >= joined_at)
);
create index if not exists idx_trip_members_trip on public.trip_members(trip_id);
create index if not exists idx_trip_members_user on public.trip_members(user_id);

-- =========================================================
-- 4. trip_invites  (shareable link + join code)
-- =========================================================
create table if not exists public.trip_invites (
  id uuid primary key default uuid_generate_v4(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  code text not null unique,
  created_by uuid not null references public.profiles(id),
  expires_at timestamptz,
  max_uses integer,
  use_count integer not null default 0,
  revoked boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_trip_invites_trip on public.trip_invites(trip_id);
create index if not exists idx_trip_invites_code on public.trip_invites(code);

-- =========================================================
-- 5. route_stops
-- =========================================================
create table if not exists public.route_stops (
  id uuid primary key default uuid_generate_v4(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  stop_order integer not null,
  place_name text not null,
  address text,
  latitude double precision,
  longitude double precision,
  arrival_at timestamptz,
  departure_at timestamptz,
  duration_minutes integer,
  notes text,
  stop_type text not null default 'intermediate' check (stop_type in ('origin','intermediate','destination')),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (trip_id, stop_order)
);
create index if not exists idx_route_stops_trip on public.route_stops(trip_id, stop_order);

-- =========================================================
-- 6. route_legs  (segment between two consecutive stops)
-- =========================================================
create table if not exists public.route_legs (
  id uuid primary key default uuid_generate_v4(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  from_stop_id uuid not null references public.route_stops(id) on delete cascade,
  to_stop_id uuid not null references public.route_stops(id) on delete cascade,
  travel_mode text not null check (travel_mode in ('car','bus','train','flight','bike','walking')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (trip_id, from_stop_id, to_stop_id)
);
create index if not exists idx_route_legs_trip on public.route_legs(trip_id);

-- =========================================================
-- 7. expenses
-- =========================================================
create table if not exists public.expenses (
  id uuid primary key default uuid_generate_v4(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null,
  amount_minor_units bigint not null check (amount_minor_units > 0),
  currency text not null,
  category text not null check (category in ('stay','food','transport','activities','shopping','other')),
  expense_at timestamptz not null,
  paid_by uuid not null references public.profiles(id),
  split_type text not null check (split_type in ('equal','exact')),
  description text,
  is_fixed_cost boolean not null default false,
  receipt_path text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1
);
create index if not exists idx_expenses_trip on public.expenses(trip_id);
create index if not exists idx_expenses_trip_date on public.expenses(trip_id, expense_at);
create index if not exists idx_expenses_paid_by on public.expenses(paid_by);
create index if not exists idx_expenses_category on public.expenses(trip_id, category);

-- =========================================================
-- 8. expense_splits  (actual stored participants + share, never recomputed silently)
-- =========================================================
create table if not exists public.expense_splits (
  id uuid primary key default uuid_generate_v4(),
  expense_id uuid not null references public.expenses(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  share_minor_units bigint not null check (share_minor_units >= 0),
  is_historical_override boolean not null default false,
  created_at timestamptz not null default now(),
  unique (expense_id, user_id)
);
create index if not exists idx_expense_splits_expense on public.expense_splits(expense_id);
create index if not exists idx_expense_splits_user on public.expense_splits(user_id);

-- =========================================================
-- 9. expense_receipts
-- =========================================================
create table if not exists public.expense_receipts (
  id uuid primary key default uuid_generate_v4(),
  expense_id uuid not null references public.expenses(id) on delete cascade,
  storage_path text not null,
  file_name text,
  uploaded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
create index if not exists idx_expense_receipts_expense on public.expense_receipts(expense_id);

-- =========================================================
-- 10. settlement_payments  (actual recorded payments, separate from generated suggestions)
-- =========================================================
create table if not exists public.settlement_payments (
  id uuid primary key default uuid_generate_v4(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  from_user_id uuid not null references public.profiles(id),
  to_user_id uuid not null references public.profiles(id),
  amount_minor_units bigint not null check (amount_minor_units > 0),
  currency text not null,
  paid_at timestamptz not null default now(),
  note text,
  recorded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  check (from_user_id <> to_user_id)
);
create index if not exists idx_settlement_payments_trip on public.settlement_payments(trip_id);

-- =========================================================
-- 11. activity_logs
-- =========================================================
create table if not exists public.activity_logs (
  id uuid primary key default uuid_generate_v4(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  actor_id uuid references public.profiles(id),
  action_type text not null,
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_activity_logs_trip on public.activity_logs(trip_id, created_at desc);

-- =========================================================
-- Helper: updated_at trigger
-- =========================================================
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_trips_updated_at on public.trips;
create trigger trg_trips_updated_at before update on public.trips
  for each row execute procedure public.set_updated_at();

drop trigger if exists trg_route_stops_updated_at on public.route_stops;
create trigger trg_route_stops_updated_at before update on public.route_stops
  for each row execute procedure public.set_updated_at();

drop trigger if exists trg_route_legs_updated_at on public.route_legs;
create trigger trg_route_legs_updated_at before update on public.route_legs
  for each row execute procedure public.set_updated_at();

drop trigger if exists trg_expenses_updated_at on public.expenses;
create trigger trg_expenses_updated_at before update on public.expenses
  for each row execute procedure public.set_updated_at();

-- =========================================================
-- Optimistic concurrency: bump version on every update of trips/expenses
-- =========================================================
create or replace function public.bump_version()
returns trigger language plpgsql as $$
begin
  new.version = old.version + 1;
  return new;
end;
$$;

drop trigger if exists trg_trips_version on public.trips;
create trigger trg_trips_version before update on public.trips
  for each row execute procedure public.bump_version();

drop trigger if exists trg_expenses_version on public.expenses;
create trigger trg_expenses_version before update on public.expenses
  for each row execute procedure public.bump_version();
