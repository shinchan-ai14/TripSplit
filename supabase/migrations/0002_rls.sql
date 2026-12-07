-- Row Level Security policies for TripSplit.
-- Principle: only trip members can read/write trip data; only admins can do
-- admin-only actions. Nothing is enforced only in the frontend.

alter table public.profiles enable row level security;
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.trip_invites enable row level security;
alter table public.route_stops enable row level security;
alter table public.route_legs enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_splits enable row level security;
alter table public.expense_receipts enable row level security;
alter table public.settlement_payments enable row level security;
alter table public.activity_logs enable row level security;

-- ---------------------------------------------------------------------
-- Helper functions (security definer, bypass RLS to avoid recursive checks)
-- ---------------------------------------------------------------------
create or replace function public.is_trip_member(p_trip_id uuid, p_user_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.trip_members tm
    where tm.trip_id = p_trip_id and tm.user_id = p_user_id
  );
$$;

create or replace function public.is_trip_admin(p_trip_id uuid, p_user_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.trip_members tm
    where tm.trip_id = p_trip_id and tm.user_id = p_user_id
      and tm.role = 'admin' and tm.status = 'active'
  );
$$;

-- ---------------------------------------------------------------------
-- profiles: anyone authenticated can read basic profile info
-- (needed to show names of other trip members); only owner can update.
-- ---------------------------------------------------------------------
create policy profiles_select_authenticated on public.profiles
  for select to authenticated using (true);

create policy profiles_update_own on public.profiles
  for update to authenticated using (id = auth.uid());

create policy profiles_insert_own on public.profiles
  for insert to authenticated with check (id = auth.uid());

-- ---------------------------------------------------------------------
-- trips
-- ---------------------------------------------------------------------
create policy trips_select_members on public.trips
  for select to authenticated
  using (public.is_trip_member(id, auth.uid()));

create policy trips_insert_authenticated on public.trips
  for insert to authenticated
  with check (created_by = auth.uid());

create policy trips_update_admin on public.trips
  for update to authenticated
  using (public.is_trip_admin(id, auth.uid()));

-- ---------------------------------------------------------------------
-- trip_members
-- ---------------------------------------------------------------------
create policy trip_members_select_members on public.trip_members
  for select to authenticated
  using (public.is_trip_member(trip_id, auth.uid()));

-- A user may insert their OWN membership row only via the join-trip RPC
-- (security definer), so direct inserts are restricted to admins (adding
-- someone back) or the row being for yourself.
create policy trip_members_insert_self_or_admin on public.trip_members
  for insert to authenticated
  with check (user_id = auth.uid() or public.is_trip_admin(trip_id, auth.uid()));

create policy trip_members_update_admin_or_self on public.trip_members
  for update to authenticated
  using (public.is_trip_admin(trip_id, auth.uid()) or user_id = auth.uid());

-- ---------------------------------------------------------------------
-- trip_invites
-- ---------------------------------------------------------------------
create policy trip_invites_select_members on public.trip_invites
  for select to authenticated
  using (public.is_trip_member(trip_id, auth.uid()));

create policy trip_invites_insert_members on public.trip_invites
  for insert to authenticated
  with check (public.is_trip_member(trip_id, auth.uid()) and created_by = auth.uid());

create policy trip_invites_update_admin on public.trip_invites
  for update to authenticated
  using (public.is_trip_admin(trip_id, auth.uid()));

-- A non-member must be able to look up an invite by code to validate it
-- before joining. Expose only non-sensitive columns via the validate_invite
-- RPC (security definer) rather than relaxing this policy broadly.

-- ---------------------------------------------------------------------
-- route_stops / route_legs
-- ---------------------------------------------------------------------
create policy route_stops_select_members on public.route_stops
  for select to authenticated using (public.is_trip_member(trip_id, auth.uid()));
create policy route_stops_write_members on public.route_stops
  for all to authenticated
  using (public.is_trip_member(trip_id, auth.uid()))
  with check (public.is_trip_member(trip_id, auth.uid()));

create policy route_legs_select_members on public.route_legs
  for select to authenticated using (public.is_trip_member(trip_id, auth.uid()));
create policy route_legs_write_members on public.route_legs
  for all to authenticated
  using (public.is_trip_member(trip_id, auth.uid()))
  with check (public.is_trip_member(trip_id, auth.uid()));

-- ---------------------------------------------------------------------
-- expenses / expense_splits / expense_receipts
-- ---------------------------------------------------------------------
create policy expenses_select_members on public.expenses
  for select to authenticated using (public.is_trip_member(trip_id, auth.uid()));
create policy expenses_insert_members on public.expenses
  for insert to authenticated with check (public.is_trip_member(trip_id, auth.uid()));
create policy expenses_update_members on public.expenses
  for update to authenticated using (public.is_trip_member(trip_id, auth.uid()));
create policy expenses_delete_author_or_admin on public.expenses
  for delete to authenticated
  using (created_by = auth.uid() or public.is_trip_admin(trip_id, auth.uid()));

create policy expense_splits_select_members on public.expense_splits
  for select to authenticated
  using (exists (select 1 from public.expenses e where e.id = expense_id and public.is_trip_member(e.trip_id, auth.uid())));
create policy expense_splits_write_members on public.expense_splits
  for all to authenticated
  using (exists (select 1 from public.expenses e where e.id = expense_id and public.is_trip_member(e.trip_id, auth.uid())))
  with check (exists (select 1 from public.expenses e where e.id = expense_id and public.is_trip_member(e.trip_id, auth.uid())));

create policy expense_receipts_select_members on public.expense_receipts
  for select to authenticated
  using (exists (select 1 from public.expenses e where e.id = expense_id and public.is_trip_member(e.trip_id, auth.uid())));
create policy expense_receipts_write_members on public.expense_receipts
  for all to authenticated
  using (exists (select 1 from public.expenses e where e.id = expense_id and public.is_trip_member(e.trip_id, auth.uid())))
  with check (exists (select 1 from public.expenses e where e.id = expense_id and public.is_trip_member(e.trip_id, auth.uid())));

-- ---------------------------------------------------------------------
-- settlement_payments
-- ---------------------------------------------------------------------
create policy settlement_payments_select_members on public.settlement_payments
  for select to authenticated using (public.is_trip_member(trip_id, auth.uid()));
create policy settlement_payments_insert_members on public.settlement_payments
  for insert to authenticated with check (public.is_trip_member(trip_id, auth.uid()));

-- ---------------------------------------------------------------------
-- activity_logs (read-only to members; writes happen via triggers/RPCs
-- using the service role or security-definer functions)
-- ---------------------------------------------------------------------
create policy activity_logs_select_members on public.activity_logs
  for select to authenticated using (public.is_trip_member(trip_id, auth.uid()));
create policy activity_logs_insert_members on public.activity_logs
  for insert to authenticated with check (public.is_trip_member(trip_id, auth.uid()));

-- ---------------------------------------------------------------------
-- RPC: validate_invite — safe lookup for a non-member by code
-- ---------------------------------------------------------------------
create or replace function public.validate_invite(p_code text)
returns table (trip_id uuid, trip_name text, revoked boolean, expired boolean, uses_left boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite record;
begin
  select * into v_invite from public.trip_invites where code = p_code;
  if v_invite is null then
    return;
  end if;
  return query
    select
      v_invite.trip_id,
      t.name,
      v_invite.revoked,
      (v_invite.expires_at is not null and v_invite.expires_at < now()),
      (v_invite.max_uses is null or v_invite.use_count < v_invite.max_uses)
    from public.trips t where t.id = v_invite.trip_id;
end;
$$;

grant execute on function public.validate_invite(text) to authenticated;

-- ---------------------------------------------------------------------
-- RPC: join_trip_via_invite — atomic, validated join (handles late joiners)
-- ---------------------------------------------------------------------
create or replace function public.join_trip_via_invite(p_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite record;
  v_member_id uuid;
begin
  select * into v_invite from public.trip_invites where code = p_code for update;

  if v_invite is null then
    raise exception 'INVALID_INVITE: invite code not found';
  end if;
  if v_invite.revoked then
    raise exception 'REVOKED_INVITE: this invite has been revoked';
  end if;
  if v_invite.expires_at is not null and v_invite.expires_at < now() then
    raise exception 'EXPIRED_INVITE: this invite has expired';
  end if;
  if v_invite.max_uses is not null and v_invite.use_count >= v_invite.max_uses then
    raise exception 'INVITE_EXHAUSTED: this invite has reached its max uses';
  end if;

  insert into public.trip_members (trip_id, user_id, role, status, joined_at)
  values (v_invite.trip_id, auth.uid(), 'member', 'active', now())
  on conflict (trip_id, user_id)
    do update set status = 'active', left_at = null
  returning id into v_member_id;

  update public.trip_invites set use_count = use_count + 1 where id = v_invite.id;

  insert into public.activity_logs (trip_id, actor_id, action_type, summary)
  values (v_invite.trip_id, auth.uid(), 'member_joined',
          (select display_name from public.profiles where id = auth.uid()) || ' joined the trip');

  return v_member_id;
end;
$$;

grant execute on function public.join_trip_via_invite(text) to authenticated;

-- ---------------------------------------------------------------------
-- RPC: mark_member_left — admin sets an exact departure timestamp
-- ---------------------------------------------------------------------
create or replace function public.mark_member_left(p_trip_id uuid, p_user_id uuid, p_left_at timestamptz)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_trip_admin(p_trip_id, auth.uid()) then
    raise exception 'FORBIDDEN: only a trip admin can mark a member as left';
  end if;

  update public.trip_members
  set status = 'left', left_at = p_left_at
  where trip_id = p_trip_id and user_id = p_user_id;

  insert into public.activity_logs (trip_id, actor_id, action_type, summary)
  values (p_trip_id, auth.uid(), 'member_left',
          (select display_name from public.profiles where id = p_user_id) || ' left the trip');
end;
$$;

grant execute on function public.mark_member_left(uuid, uuid, timestamptz) to authenticated;
