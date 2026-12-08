-- 0006: validation, data-integrity and security fixes. Run AFTER 0001-0005.
-- Safe to run more than once.

-- =====================================================================
-- 1. Helper functions
-- =====================================================================

-- Like is_trip_member, but only counts people who have not left.
create or replace function public.is_active_trip_member(p_trip_id uuid, p_user_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.trip_members tm
    where tm.trip_id = p_trip_id and tm.user_id = p_user_id and tm.status = 'active'
  );
$$;

-- True when the given user is the caller, or is on at least one trip with the caller.
create or replace function public.shares_trip_with(p_other uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select p_other = auth.uid() or exists (
    select 1
    from public.trip_members a
    join public.trip_members b on b.trip_id = a.trip_id
    where a.user_id = auth.uid() and b.user_id = p_other
  );
$$;

-- =====================================================================
-- 2. Extra constraints. NOT VALID means existing rows are not re-checked,
--    so this migration never fails on old data; new and edited rows are.
-- =====================================================================
do $$ begin
  alter table public.trips add constraint trips_budget_non_negative
    check (budget_minor_units is null or budget_minor_units >= 0) not valid;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.trips add constraint trips_max_length
    check (end_date - start_date <= 366) not valid;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.expenses add constraint expenses_amount_max
    check (amount_minor_units <= 1000000000) not valid;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.expenses add constraint expenses_title_length
    check (char_length(btrim(title)) between 1 and 140) not valid;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.settlement_payments add constraint settlement_payments_amount_max
    check (amount_minor_units <= 1000000000) not valid;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.route_stops add constraint route_stops_times_in_order
    check (arrival_at is null or departure_at is null or departure_at >= arrival_at) not valid;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.route_stops add constraint route_stops_place_name_length
    check (char_length(btrim(place_name)) between 1 and 120) not valid;
exception when duplicate_object then null; end $$;

-- =====================================================================
-- 3. Guards: dates must fall inside the trip (India time), and nothing on a
--    closed trip can be changed until an admin reopens it.
--    A trip with dates 1 Jan to 5 Jan allows times from 1 Jan 00:00 IST up
--    to (not including) 6 Jan 00:00 IST.
-- =====================================================================
create or replace function public.guard_route_stop()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trip public.trips%rowtype;
  v_start timestamptz;
  v_end timestamptz;
  v_range text;
begin
  if tg_op = 'DELETE' then
    select * into v_trip from public.trips where id = old.trip_id;
    if found and v_trip.status = 'closed' then
      raise exception 'TRIP_CLOSED: this trip is closed. An admin can reopen it from Settings to make changes';
    end if;
    return old;
  end if;

  select * into v_trip from public.trips where id = new.trip_id;
  if not found then
    return new;
  end if;
  if v_trip.status = 'closed' then
    raise exception 'TRIP_CLOSED: this trip is closed. An admin can reopen it from Settings to make changes';
  end if;

  -- Re-ordering stops only changes stop_order, so skip the date check then.
  if tg_op = 'UPDATE' then
    if new.arrival_at is not distinct from old.arrival_at
       and new.departure_at is not distinct from old.departure_at then
      return new;
    end if;
  end if;

  v_start := v_trip.start_date::timestamp at time zone 'Asia/Kolkata';
  v_end := (v_trip.end_date + 1)::timestamp at time zone 'Asia/Kolkata';
  v_range := to_char(v_trip.start_date, 'FMDD Mon YYYY') || ' and ' || to_char(v_trip.end_date, 'FMDD Mon YYYY');

  if new.arrival_at is not null and (new.arrival_at < v_start or new.arrival_at >= v_end) then
    raise exception 'STOP_OUTSIDE_TRIP: arrival must be between % (the trip dates)', v_range;
  end if;
  if new.departure_at is not null and (new.departure_at < v_start or new.departure_at >= v_end) then
    raise exception 'STOP_OUTSIDE_TRIP: departure must be between % (the trip dates)', v_range;
  end if;
  if new.arrival_at is not null and new.departure_at is not null and new.departure_at < new.arrival_at then
    raise exception 'STOP_TIMES: departure cannot be before arrival';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_route_stops_guard on public.route_stops;
create trigger trg_route_stops_guard
  before insert or update or delete on public.route_stops
  for each row execute function public.guard_route_stop();

create or replace function public.guard_route_leg()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  if tg_op = 'DELETE' then
    select status into v_status from public.trips where id = old.trip_id;
    if found and v_status = 'closed' then
      raise exception 'TRIP_CLOSED: this trip is closed. An admin can reopen it from Settings to make changes';
    end if;
    return old;
  end if;
  select status into v_status from public.trips where id = new.trip_id;
  if found and v_status = 'closed' then
    raise exception 'TRIP_CLOSED: this trip is closed. An admin can reopen it from Settings to make changes';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_route_legs_guard on public.route_legs;
create trigger trg_route_legs_guard
  before insert or update or delete on public.route_legs
  for each row execute function public.guard_route_leg();

create or replace function public.guard_expense()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trip public.trips%rowtype;
  v_start timestamptz;
  v_end timestamptz;
  v_range text;
begin
  if tg_op = 'DELETE' then
    select * into v_trip from public.trips where id = old.trip_id;
    if found and v_trip.status = 'closed' then
      raise exception 'TRIP_CLOSED: this trip is closed. An admin can reopen it from Settings to change expenses';
    end if;
    return old;
  end if;

  select * into v_trip from public.trips where id = new.trip_id;
  if not found then
    return new;
  end if;
  if v_trip.status = 'closed' then
    raise exception 'TRIP_CLOSED: this trip is closed. An admin can reopen it from Settings to change expenses';
  end if;

  if tg_op = 'UPDATE' then
    if new.expense_at is not distinct from old.expense_at then
      return new;
    end if;
  end if;

  v_start := v_trip.start_date::timestamp at time zone 'Asia/Kolkata';
  v_end := (v_trip.end_date + 1)::timestamp at time zone 'Asia/Kolkata';
  v_range := to_char(v_trip.start_date, 'FMDD Mon YYYY') || ' and ' || to_char(v_trip.end_date, 'FMDD Mon YYYY');
  if new.expense_at < v_start or new.expense_at >= v_end then
    raise exception 'EXPENSE_OUTSIDE_TRIP: the expense date must be between % (the trip dates)', v_range;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_expenses_guard on public.expenses;
create trigger trg_expenses_guard
  before insert or update or delete on public.expenses
  for each row execute function public.guard_expense();

-- =====================================================================
-- 4. Tighter row level security
-- =====================================================================

-- Profiles: you can see yourself and people you share a trip with
-- (previously every signed-in user could list every profile).
drop policy if exists profiles_select_authenticated on public.profiles;
drop policy if exists profiles_select_self_or_tripmates on public.profiles;
create policy profiles_select_self_or_tripmates on public.profiles
  for select to authenticated
  using (public.shares_trip_with(id));

-- Route: only members who have not left can change it.
drop policy if exists route_stops_write_members on public.route_stops;
drop policy if exists route_stops_write_active_members on public.route_stops;
create policy route_stops_write_active_members on public.route_stops
  for all to authenticated
  using (public.is_active_trip_member(trip_id, auth.uid()))
  with check (public.is_active_trip_member(trip_id, auth.uid()));

drop policy if exists route_legs_write_members on public.route_legs;
drop policy if exists route_legs_write_active_members on public.route_legs;
create policy route_legs_write_active_members on public.route_legs
  for all to authenticated
  using (public.is_active_trip_member(trip_id, auth.uid()))
  with check (public.is_active_trip_member(trip_id, auth.uid()));

-- Invites: only active members can create them.
drop policy if exists trip_invites_insert_members on public.trip_invites;
drop policy if exists trip_invites_insert_active_members on public.trip_invites;
create policy trip_invites_insert_active_members on public.trip_invites
  for insert to authenticated
  with check (created_by = auth.uid() and public.is_active_trip_member(trip_id, auth.uid()));

-- Expenses: you can only add expenses as yourself, the payer must be on the
-- trip, and only the person who added an expense (or an admin) can edit it.
-- Previously any member could rewrite anyone's expense directly.
drop policy if exists expenses_insert_members on public.expenses;
drop policy if exists expenses_insert_active_members on public.expenses;
create policy expenses_insert_active_members on public.expenses
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.is_active_trip_member(trip_id, auth.uid())
    and public.is_trip_member(trip_id, paid_by)
  );

drop policy if exists expenses_update_members on public.expenses;
drop policy if exists expenses_update_author_or_admin on public.expenses;
create policy expenses_update_author_or_admin on public.expenses
  for update to authenticated
  using (
    public.is_active_trip_member(trip_id, auth.uid())
    and (created_by = auth.uid() or public.is_trip_admin(trip_id, auth.uid()))
  )
  with check (
    public.is_active_trip_member(trip_id, auth.uid())
    and public.is_trip_member(trip_id, paid_by)
  );

drop policy if exists expenses_delete_author_or_admin on public.expenses;
create policy expenses_delete_author_or_admin on public.expenses
  for delete to authenticated
  using (
    public.is_active_trip_member(trip_id, auth.uid())
    and (created_by = auth.uid() or public.is_trip_admin(trip_id, auth.uid()))
  );

-- Splits: only the expense's author or an admin can change who shares it,
-- and everyone in a split must be on the trip. Previously any member could
-- rewrite the splits of any expense and so change everyone's balances.
drop policy if exists expense_splits_write_members on public.expense_splits;
drop policy if exists expense_splits_insert_author_or_admin on public.expense_splits;
drop policy if exists expense_splits_update_author_or_admin on public.expense_splits;
drop policy if exists expense_splits_delete_author_or_admin on public.expense_splits;

create policy expense_splits_insert_author_or_admin on public.expense_splits
  for insert to authenticated
  with check (exists (
    select 1 from public.expenses e
    where e.id = expense_id
      and public.is_active_trip_member(e.trip_id, auth.uid())
      and (e.created_by = auth.uid() or public.is_trip_admin(e.trip_id, auth.uid()))
      and public.is_trip_member(e.trip_id, user_id)
  ));

create policy expense_splits_update_author_or_admin on public.expense_splits
  for update to authenticated
  using (exists (
    select 1 from public.expenses e
    where e.id = expense_id
      and public.is_active_trip_member(e.trip_id, auth.uid())
      and (e.created_by = auth.uid() or public.is_trip_admin(e.trip_id, auth.uid()))
  ))
  with check (exists (
    select 1 from public.expenses e
    where e.id = expense_id
      and public.is_trip_member(e.trip_id, user_id)
  ));

create policy expense_splits_delete_author_or_admin on public.expense_splits
  for delete to authenticated
  using (exists (
    select 1 from public.expenses e
    where e.id = expense_id
      and public.is_active_trip_member(e.trip_id, auth.uid())
      and (e.created_by = auth.uid() or public.is_trip_admin(e.trip_id, auth.uid()))
  ));

-- Payments: you can record a payment you made or received (an admin can
-- record any), and both people must be on the trip. Previously any member
-- could record payments between any two people.
drop policy if exists settlement_payments_insert_members on public.settlement_payments;
drop policy if exists settlement_payments_insert_party_or_admin on public.settlement_payments;
create policy settlement_payments_insert_party_or_admin on public.settlement_payments
  for insert to authenticated
  with check (
    recorded_by = auth.uid()
    and public.is_trip_member(trip_id, auth.uid())
    and public.is_trip_member(trip_id, from_user_id)
    and public.is_trip_member(trip_id, to_user_id)
    and (auth.uid() in (from_user_id, to_user_id) or public.is_trip_admin(trip_id, auth.uid()))
  );

-- Activity log: entries can only be written as yourself (no forged authors).
drop policy if exists activity_logs_insert_members on public.activity_logs;
drop policy if exists activity_logs_insert_self on public.activity_logs;
create policy activity_logs_insert_self on public.activity_logs
  for insert to authenticated
  with check (actor_id = auth.uid() and public.is_trip_member(trip_id, auth.uid()));

-- =====================================================================
-- 5. Route changes in one transaction
--    Puts the trip's stops in the given order, renumbers them, and rebuilds
--    the legs between consecutive stops. Legs that still connect the same
--    two stops keep their travel mode. A new leg takes, in order of
--    preference: p_new_mode (for the leg arriving at p_new_stop), the mode of
--    the old leg leaving the same stop, the mode of the old leg arriving at
--    the same stop, p_gap_mode, or car.
--    The previous code renumbered stops one row at a time, which clashed with
--    the unique stop order and made re-ordering and mid-route inserts fail.
-- =====================================================================
create or replace function public.normalize_route(
  p_trip_id uuid,
  p_stop_ids uuid[] default null,
  p_new_stop uuid default null,
  p_new_mode text default null,
  p_gap_mode text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ids uuid[];
  v_count integer;
  v_i integer;
  v_from uuid;
  v_to uuid;
  v_mode text;
begin
  if not public.is_active_trip_member(p_trip_id, auth.uid()) then
    raise exception 'FORBIDDEN: only members who are still on the trip can edit the route';
  end if;
  if exists (select 1 from public.trips where id = p_trip_id and status = 'closed') then
    raise exception 'TRIP_CLOSED: this trip is closed. An admin can reopen it from Settings to make changes';
  end if;
  if p_new_mode is not null and p_new_mode not in ('car', 'bus', 'train', 'flight', 'bike', 'walking') then
    raise exception 'INVALID_MODE: choose a valid travel mode';
  end if;
  if p_gap_mode is not null and p_gap_mode not in ('car', 'bus', 'train', 'flight', 'bike', 'walking') then
    raise exception 'INVALID_MODE: choose a valid travel mode';
  end if;

  -- Lock this trip's stops so two route edits at the same moment run one
  -- after the other instead of corrupting the order.
  perform 1 from public.route_stops where trip_id = p_trip_id for update;

  select count(*) into v_count from public.route_stops where trip_id = p_trip_id;

  if p_stop_ids is null then
    select coalesce(array_agg(id order by stop_order, created_at), '{}'::uuid[])
      into v_ids
      from public.route_stops
      where trip_id = p_trip_id;
  else
    v_ids := p_stop_ids;
    if coalesce(cardinality(v_ids), 0) <> v_count
       or (select count(distinct x) from unnest(v_ids) as x) <> v_count
       or exists (
         select 1 from unnest(v_ids) as x
         where not exists (select 1 from public.route_stops s where s.id = x and s.trip_id = p_trip_id)
       ) then
      raise exception 'ROUTE_CHANGED: someone else changed the route at the same time. Refresh the page and try again';
    end if;
  end if;

  -- Two passes so no two stops ever share an order number mid-update.
  update public.route_stops
    set stop_order = -1 - array_position(v_ids, id)
    where trip_id = p_trip_id;
  update public.route_stops s
    set stop_order = array_position(v_ids, s.id) - 1,
        stop_type = case
          when array_position(v_ids, s.id) = 1 then 'origin'
          when array_position(v_ids, s.id) = v_count then 'destination'
          else 'intermediate'
        end
    where s.trip_id = p_trip_id;

  -- Add any missing legs (old legs are still there to copy modes from).
  for v_i in 1 .. v_count - 1 loop
    v_from := v_ids[v_i];
    v_to := v_ids[v_i + 1];
    if not exists (
      select 1 from public.route_legs
      where trip_id = p_trip_id and from_stop_id = v_from and to_stop_id = v_to
    ) then
      v_mode := null;
      if p_new_stop is not null and v_to = p_new_stop then
        v_mode := p_new_mode;
      end if;
      if v_mode is null then
        select travel_mode into v_mode from public.route_legs
          where trip_id = p_trip_id and from_stop_id = v_from limit 1;
      end if;
      if v_mode is null then
        select travel_mode into v_mode from public.route_legs
          where trip_id = p_trip_id and to_stop_id = v_to limit 1;
      end if;
      v_mode := coalesce(v_mode, p_gap_mode, 'car');
      insert into public.route_legs (trip_id, from_stop_id, to_stop_id, travel_mode)
        values (p_trip_id, v_from, v_to, v_mode);
    end if;
  end loop;

  -- Remove legs that no longer join two consecutive stops.
  delete from public.route_legs l
    where l.trip_id = p_trip_id
      and not exists (
        select 1 from generate_series(1, greatest(v_count - 1, 0)) as g
        where v_ids[g] = l.from_stop_id and v_ids[g + 1] = l.to_stop_id
      );
end;
$$;

-- =====================================================================
-- 6. Edit an expense and its splits in one transaction, with a version
--    check so two people editing the same expense cannot overwrite each
--    other. Runs as the caller, so all the policies above still apply.
-- =====================================================================
create or replace function public.update_expense_atomic(
  p_expense_id uuid,
  p_expected_version integer,
  p_title text,
  p_amount bigint,
  p_category text,
  p_expense_at timestamptz,
  p_paid_by uuid,
  p_split_type text,
  p_description text,
  p_is_fixed_cost boolean,
  p_splits jsonb
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_rows integer;
  v_total bigint;
begin
  update public.expenses
    set title = p_title,
        amount_minor_units = p_amount,
        category = p_category,
        expense_at = p_expense_at,
        paid_by = p_paid_by,
        split_type = p_split_type,
        description = p_description,
        is_fixed_cost = p_is_fixed_cost
    where id = p_expense_id and version = p_expected_version;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'EDIT_CONFLICT: someone else changed this expense while you were editing it. Close the form, check the latest version and try again';
  end if;

  delete from public.expense_splits where expense_id = p_expense_id;
  insert into public.expense_splits (expense_id, user_id, share_minor_units, is_historical_override)
    select p_expense_id,
           (x ->> 'user_id')::uuid,
           (x ->> 'share_minor_units')::bigint,
           coalesce((x ->> 'is_historical_override')::boolean, false)
    from jsonb_array_elements(p_splits) as x;

  select coalesce(sum(share_minor_units), 0) into v_total
    from public.expense_splits where expense_id = p_expense_id;
  if v_total <> p_amount then
    raise exception 'SPLIT_MISMATCH: the shares do not add up to the expense total';
  end if;
end;
$$;

-- =====================================================================
-- 7. Joining with an invite: cannot join a closed trip; joining again when
--    already on the trip changes nothing; rejoining after leaving starts a
--    new stay from now (so expenses from while you were away are not
--    charged to you by default).
-- =====================================================================
create or replace function public.join_trip_via_invite(p_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite public.trip_invites%rowtype;
  v_status text;
  v_member public.trip_members%rowtype;
  v_member_id uuid;
  v_name text;
begin
  if auth.uid() is null then
    raise exception 'UNAUTHENTICATED: please log in first';
  end if;

  select * into v_invite from public.trip_invites where code = upper(btrim(p_code)) for update;
  if not found then
    raise exception 'INVALID_INVITE: that join code does not exist. Check it and try again';
  end if;
  if v_invite.revoked then
    raise exception 'REVOKED_INVITE: this invite has been turned off';
  end if;
  if v_invite.expires_at is not null and v_invite.expires_at < now() then
    raise exception 'EXPIRED_INVITE: this invite has expired';
  end if;
  if v_invite.max_uses is not null and v_invite.use_count >= v_invite.max_uses then
    raise exception 'INVITE_EXHAUSTED: this invite has been used the maximum number of times';
  end if;

  select status into v_status from public.trips where id = v_invite.trip_id;
  if v_status = 'closed' then
    raise exception 'TRIP_CLOSED: this trip has already ended, so it cannot be joined';
  end if;

  select coalesce(display_name, 'Someone') into v_name from public.profiles where id = auth.uid();

  select * into v_member from public.trip_members
    where trip_id = v_invite.trip_id and user_id = auth.uid()
    for update;

  if found and v_member.status = 'active' then
    return v_member.id;
  end if;

  if found then
    update public.trip_members
      set status = 'active', left_at = null, joined_at = now()
      where id = v_member.id
      returning id into v_member_id;
    insert into public.activity_logs (trip_id, actor_id, action_type, summary)
      values (v_invite.trip_id, auth.uid(), 'member_joined', coalesce(v_name, 'Someone') || ' rejoined the trip');
  else
    insert into public.trip_members (trip_id, user_id, role, status, joined_at)
      values (v_invite.trip_id, auth.uid(), 'member', 'active', now())
      returning id into v_member_id;
    insert into public.activity_logs (trip_id, actor_id, action_type, summary)
      values (v_invite.trip_id, auth.uid(), 'member_joined', coalesce(v_name, 'Someone') || ' joined the trip');
  end if;

  update public.trip_invites set use_count = use_count + 1 where id = v_invite.id;
  return v_member_id;
end;
$$;

-- =====================================================================
-- 8. Marking a member as left: the time cannot be before they joined, and
--    the last admin cannot be removed while others are still on the trip.
-- =====================================================================
create or replace function public.mark_member_left(p_trip_id uuid, p_user_id uuid, p_left_at timestamptz)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_member public.trip_members%rowtype;
  v_other_admins integer;
  v_other_active integer;
begin
  if not public.is_trip_admin(p_trip_id, auth.uid()) then
    raise exception 'FORBIDDEN: only a trip admin can mark a member as left';
  end if;
  if exists (select 1 from public.trips where id = p_trip_id and status = 'closed') then
    raise exception 'TRIP_CLOSED: this trip is closed. Reopen it from Settings to change members';
  end if;

  select * into v_member from public.trip_members
    where trip_id = p_trip_id and user_id = p_user_id
    for update;
  if not found then
    raise exception 'NOT_A_MEMBER: that person is not a member of this trip';
  end if;
  if v_member.status = 'left' then
    raise exception 'ALREADY_LEFT: they have already left this trip';
  end if;
  if p_left_at < v_member.joined_at then
    raise exception 'LEFT_BEFORE_JOIN: the departure time cannot be before they joined (% IST)',
      to_char(v_member.joined_at at time zone 'Asia/Kolkata', 'FMDD Mon YYYY, FMHH12:MI am');
  end if;

  if v_member.role = 'admin' then
    select count(*) into v_other_admins from public.trip_members
      where trip_id = p_trip_id and user_id <> p_user_id and role = 'admin' and status = 'active';
    select count(*) into v_other_active from public.trip_members
      where trip_id = p_trip_id and user_id <> p_user_id and status = 'active';
    if v_other_admins = 0 and v_other_active > 0 then
      raise exception 'LAST_ADMIN: make another member an admin before marking this admin as left';
    end if;
  end if;

  update public.trip_members
    set status = 'left', left_at = p_left_at
    where id = v_member.id;

  insert into public.activity_logs (trip_id, actor_id, action_type, summary)
    values (
      p_trip_id,
      auth.uid(),
      'member_left',
      coalesce((select display_name from public.profiles where id = p_user_id), 'A member') || ' was marked as left'
    );
end;
$$;

-- =====================================================================
-- 9. Function permissions: signed-in users only (not anonymous visitors).
-- =====================================================================
revoke execute on function public.normalize_route(uuid, uuid[], uuid, text, text) from public, anon;
revoke execute on function public.update_expense_atomic(uuid, integer, text, bigint, text, timestamptz, uuid, text, text, boolean, jsonb) from public, anon;
revoke execute on function public.join_trip_via_invite(text) from public, anon;
revoke execute on function public.mark_member_left(uuid, uuid, timestamptz) from public, anon;
revoke execute on function public.leave_trip(uuid) from public, anon;

grant execute on function public.is_active_trip_member(uuid, uuid) to authenticated;
grant execute on function public.shares_trip_with(uuid) to authenticated;
grant execute on function public.normalize_route(uuid, uuid[], uuid, text, text) to authenticated;
grant execute on function public.update_expense_atomic(uuid, integer, text, bigint, text, timestamptz, uuid, text, text, boolean, jsonb) to authenticated;
grant execute on function public.join_trip_via_invite(text) to authenticated;
grant execute on function public.mark_member_left(uuid, uuid, timestamptz) to authenticated;
grant execute on function public.leave_trip(uuid) to authenticated;
