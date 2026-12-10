-- =====================================================================
-- 0007: user IDs, UPI IDs, friends, and adding friends to a trip.
--
-- Run the whole file once in Supabase -> SQL Editor. It is safe to run
-- again: every step skips what already exists.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. New profile columns
--    username: the public user ID friends search for. Letters, numbers,
--              underscores and full stops, 3 to 30 characters. Unique
--              regardless of upper/lower case.
--    upi_id:   shown to trip-mates when they settle up with this person.
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists username text;
alter table public.profiles add column if not exists upi_id text;

do $$ begin
  alter table public.profiles add constraint profiles_username_format
    check (username is null or username ~ '^[A-Za-z0-9_.]{3,30}$');
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.profiles add constraint profiles_upi_format
    check (
      upi_id is null
      or (char_length(upi_id) <= 100 and upi_id ~ '^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9.]{1,63}$')
    );
exception when duplicate_object then null; end $$;

create unique index if not exists profiles_username_unique on public.profiles (lower(username));

-- ---------------------------------------------------------------------
-- 2. New accounts: save the user ID chosen on the sign-up form.
--    If it is invalid or was taken a moment earlier by someone else, the
--    account is still created without one (never a failed sign-up), and
--    the profile page asks the person to pick another.
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := left(coalesce(nullif(btrim(new.raw_user_meta_data->>'display_name'), ''), split_part(new.email, '@', 1)), 60);
  v_username text := nullif(btrim(new.raw_user_meta_data->>'username'), '');
begin
  if v_username is not null and (
       v_username !~ '^[A-Za-z0-9_.]{3,30}$'
       or exists (select 1 from public.profiles where lower(username) = lower(v_username))
     ) then
    v_username := null;
  end if;

  begin
    insert into public.profiles (id, display_name, avatar_url, username)
      values (new.id, v_name, new.raw_user_meta_data->>'avatar_url', v_username)
      on conflict (id) do nothing;
  exception when unique_violation then
    insert into public.profiles (id, display_name, avatar_url)
      values (new.id, v_name, new.raw_user_meta_data->>'avatar_url')
      on conflict (id) do nothing;
  end;
  return new;
end;
$$;

-- Used by the sign-up and profile forms (sign-up happens before login, so
-- anon can call it). Only answers yes/no.
create or replace function public.is_username_available(p_username text)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select coalesce(btrim(p_username), '') ~ '^[A-Za-z0-9_.]{3,30}$'
    and not exists (
      select 1 from public.profiles
      where lower(username) = lower(btrim(p_username))
        and id is distinct from auth.uid()
    );
$$;

-- ---------------------------------------------------------------------
-- 3. Friendships. One row per pair of people: pending until the other
--    person accepts. Nobody writes to this table directly; the functions
--    below do every change, so the rules cannot be skipped.
-- ---------------------------------------------------------------------
create table if not exists public.friendships (
  id uuid primary key default uuid_generate_v4(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (requester_id <> addressee_id)
);
create unique index if not exists friendships_pair_unique
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index if not exists idx_friendships_requester on public.friendships(requester_id);
create index if not exists idx_friendships_addressee on public.friendships(addressee_id);

alter table public.friendships enable row level security;
drop policy if exists friendships_select_own on public.friendships;
create policy friendships_select_own on public.friendships
  for select to authenticated
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

revoke insert, update, delete on public.friendships from anon, authenticated;
grant select on public.friendships to authenticated;

create or replace function public.are_friends(p_a uuid, p_b uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.friendships
    where status = 'accepted'
      and least(requester_id, addressee_id) = least(p_a, p_b)
      and greatest(requester_id, addressee_id) = greatest(p_a, p_b)
  );
$$;

-- Search people by user ID (starts with). Returns only name and user ID,
-- never email or UPI ID, plus how they relate to the caller.
create or replace function public.search_users(p_query text)
returns table (user_id uuid, display_name text, username text, relation text, friendship_id uuid)
language plpgsql
security definer
set search_path = public
stable
as $$
#variable_conflict use_column
declare
  v_me uuid := auth.uid();
  v_q text := lower(ltrim(btrim(coalesce(p_query, '')), '@'));
begin
  if v_me is null then
    raise exception 'UNAUTHENTICATED: please log in first';
  end if;
  if char_length(v_q) < 2 or v_q !~ '^[a-z0-9_.]+$' then
    return;
  end if;

  return query
    select p.id,
           p.display_name,
           p.username,
           case
             when f.id is null then 'none'
             when f.status = 'accepted' then 'friends'
             when f.requester_id = v_me then 'outgoing'
             else 'incoming'
           end,
           f.id
    from public.profiles p
    left join public.friendships f
      on least(f.requester_id, f.addressee_id) = least(p.id, v_me)
     and greatest(f.requester_id, f.addressee_id) = greatest(p.id, v_me)
    where p.username is not null
      and p.id <> v_me
      and starts_with(lower(p.username), v_q)
    order by (lower(p.username) = v_q) desc, lower(p.username)
    limit 10;
end;
$$;

-- Friends, requests you received and requests you sent.
create or replace function public.list_friends()
returns table (friendship_id uuid, user_id uuid, display_name text, username text, status text, created_at timestamptz)
language plpgsql
security definer
set search_path = public
stable
as $$
#variable_conflict use_column
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then
    raise exception 'UNAUTHENTICATED: please log in first';
  end if;

  return query
    select f.id,
           p.id,
           p.display_name,
           p.username,
           case
             when f.status = 'accepted' then 'friends'
             when f.requester_id = v_me then 'outgoing'
             else 'incoming'
           end,
           f.created_at
    from public.friendships f
    join public.profiles p
      on p.id = case when f.requester_id = v_me then f.addressee_id else f.requester_id end
    where f.requester_id = v_me or f.addressee_id = v_me
    order by lower(p.display_name);
end;
$$;

-- Send a request by user ID. If that person already sent you one, this
-- accepts it instead. Returns 'requested' or 'accepted'.
create or replace function public.send_friend_request(p_username text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_target uuid;
  v_existing public.friendships%rowtype;
  v_pending integer;
begin
  if v_me is null then
    raise exception 'UNAUTHENTICATED: please log in first';
  end if;

  select id into v_target from public.profiles
    where username is not null and lower(username) = lower(ltrim(btrim(coalesce(p_username, '')), '@'));
  if v_target is null then
    raise exception 'USER_NOT_FOUND: nobody has that user ID. Check the spelling and try again';
  end if;
  if v_target = v_me then
    raise exception 'SELF_REQUEST: that is your own user ID';
  end if;

  select * into v_existing from public.friendships
    where least(requester_id, addressee_id) = least(v_me, v_target)
      and greatest(requester_id, addressee_id) = greatest(v_me, v_target)
    for update;

  if found then
    if v_existing.status = 'accepted' then
      raise exception 'ALREADY_FRIENDS: you are already friends';
    end if;
    if v_existing.requester_id = v_me then
      raise exception 'ALREADY_REQUESTED: you already sent them a request. It will show as a friend once they accept';
    end if;
    update public.friendships set status = 'accepted', responded_at = now() where id = v_existing.id;
    return 'accepted';
  end if;

  select count(*) into v_pending from public.friendships where requester_id = v_me and status = 'pending';
  if v_pending >= 100 then
    raise exception 'TOO_MANY_REQUESTS: you have 100 requests waiting. Cancel some before sending more';
  end if;

  begin
    insert into public.friendships (requester_id, addressee_id) values (v_me, v_target);
  exception when unique_violation then
    raise exception 'ALREADY_REQUESTED: a request between you two already exists. Refresh the page';
  end;
  return 'requested';
end;
$$;

-- Accept or decline a request someone sent you.
create or replace function public.respond_friend_request(p_friendship_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.friendships%rowtype;
begin
  if auth.uid() is null then
    raise exception 'UNAUTHENTICATED: please log in first';
  end if;
  select * into v_row from public.friendships
    where id = p_friendship_id and addressee_id = auth.uid() and status = 'pending'
    for update;
  if not found then
    raise exception 'REQUEST_NOT_FOUND: that request no longer exists. Refresh the page';
  end if;

  if p_accept then
    update public.friendships set status = 'accepted', responded_at = now() where id = v_row.id;
  else
    delete from public.friendships where id = v_row.id;
  end if;
end;
$$;

-- Remove a friend, or cancel a request you sent.
create or replace function public.remove_friendship(p_friendship_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'UNAUTHENTICATED: please log in first';
  end if;
  delete from public.friendships
    where id = p_friendship_id and (requester_id = auth.uid() or addressee_id = auth.uid());
  if not found then
    raise exception 'REQUEST_NOT_FOUND: that friend or request no longer exists. Refresh the page';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Add a friend straight to a trip (the "invite friends" option).
--    Same rules as joining with the invite link: any member still on the
--    trip can do it, the trip must not be closed, and the friend is only
--    included in expenses from this moment on (late-joiner rule).
-- ---------------------------------------------------------------------
create or replace function public.add_friend_to_trip(p_trip_id uuid, p_friend_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_member public.trip_members%rowtype;
  v_me_name text;
  v_friend_name text;
begin
  if v_me is null then
    raise exception 'UNAUTHENTICATED: please log in first';
  end if;
  if not public.is_active_trip_member(p_trip_id, v_me) then
    raise exception 'FORBIDDEN: only members who are still on the trip can invite people';
  end if;
  if exists (select 1 from public.trips where id = p_trip_id and status = 'closed') then
    raise exception 'TRIP_CLOSED: this trip is closed, so nobody new can join';
  end if;
  if not public.are_friends(v_me, p_friend_id) then
    raise exception 'NOT_FRIENDS: you can only add people who are on your friends list';
  end if;

  select display_name into v_me_name from public.profiles where id = v_me;
  select display_name into v_friend_name from public.profiles where id = p_friend_id;

  select * into v_member from public.trip_members
    where trip_id = p_trip_id and user_id = p_friend_id
    for update;

  if found and v_member.status = 'active' then
    raise exception 'ALREADY_MEMBER: they are already on this trip';
  end if;

  if found then
    update public.trip_members
      set status = 'active', left_at = null, joined_at = now()
      where id = v_member.id;
  else
    insert into public.trip_members (trip_id, user_id, role, status, joined_at)
      values (p_trip_id, p_friend_id, 'member', 'active', now());
  end if;

  insert into public.activity_logs (trip_id, actor_id, action_type, summary)
    values (
      p_trip_id,
      v_me,
      'member_joined',
      left(coalesce(v_me_name, 'Someone') || ' added ' || coalesce(v_friend_name, 'a friend') || ' to the trip', 300)
    );
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Function permissions
-- ---------------------------------------------------------------------
revoke execute on function public.are_friends(uuid, uuid) from public, anon;
revoke execute on function public.search_users(text) from public, anon;
revoke execute on function public.list_friends() from public, anon;
revoke execute on function public.send_friend_request(text) from public, anon;
revoke execute on function public.respond_friend_request(uuid, boolean) from public, anon;
revoke execute on function public.remove_friendship(uuid) from public, anon;
revoke execute on function public.add_friend_to_trip(uuid, uuid) from public, anon;

grant execute on function public.is_username_available(text) to anon, authenticated;
grant execute on function public.are_friends(uuid, uuid) to authenticated;
grant execute on function public.search_users(text) to authenticated;
grant execute on function public.list_friends() to authenticated;
grant execute on function public.send_friend_request(text) to authenticated;
grant execute on function public.respond_friend_request(uuid, boolean) to authenticated;
grant execute on function public.remove_friendship(uuid) to authenticated;
grant execute on function public.add_friend_to_trip(uuid, uuid) to authenticated;

-- Make the API notice the new columns and functions straight away.
notify pgrst, 'reload schema';
