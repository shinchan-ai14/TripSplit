-- 0005: leave a trip yourself + estimated cost per person. Run AFTER 0001-0004.

-- 1. Optional estimated cost per person for the whole trip, in minor units
--    (paise/cents). Used only for tracking spending against a plan; it never
--    affects balances or settlement.
alter table public.trips
  add column if not exists estimated_per_person_minor_units bigint
  check (estimated_per_person_minor_units is null or estimated_per_person_minor_units >= 0);

-- 2. Any active member can leave a trip mid-trip. Their membership row is
--    kept (status = 'left', left_at = now()) so past expenses and balances
--    stay correct, and they are not included in expenses after this moment.
--    The last remaining admin cannot leave while other members are still on
--    the trip, so a trip is never left without an admin.
create or replace function public.leave_trip(p_trip_id uuid)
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
  select * into v_member
  from public.trip_members
  where trip_id = p_trip_id and user_id = auth.uid()
  for update;

  if not found then
    raise exception 'NOT_A_MEMBER: you are not a member of this trip';
  end if;
  if v_member.status = 'left' then
    raise exception 'ALREADY_LEFT: you have already left this trip';
  end if;

  if v_member.role = 'admin' then
    select count(*) into v_other_admins
    from public.trip_members
    where trip_id = p_trip_id and user_id <> auth.uid()
      and role = 'admin' and status = 'active';

    select count(*) into v_other_active
    from public.trip_members
    where trip_id = p_trip_id and user_id <> auth.uid() and status = 'active';

    if v_other_admins = 0 and v_other_active > 0 then
      raise exception 'LAST_ADMIN: make another member an admin on the Members tab before you leave';
    end if;
  end if;

  update public.trip_members
  set status = 'left', left_at = now()
  where id = v_member.id;

  insert into public.activity_logs (trip_id, actor_id, action_type, summary)
  values (
    p_trip_id,
    auth.uid(),
    'member_left',
    coalesce((select display_name from public.profiles where id = auth.uid()), 'A member') || ' left the trip'
  );
end;
$$;

grant execute on function public.leave_trip(uuid) to authenticated;
