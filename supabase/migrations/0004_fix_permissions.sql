-- 0004: permission fixes. Run AFTER 0001-0003.
--
-- 1. Table privileges. Newer Supabase projects do not automatically grant
--    the `authenticated` role access to tables created in SQL, which causes
--    "permission denied for table trips". RLS policies still decide WHICH
--    rows each user can touch; these grants only allow access at all.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public
  grant execute on functions to authenticated;

-- 2. Let a trip's creator read the trip right after inserting it. Without
--    this, creating a trip fails: the creator is not a member yet at the
--    moment the new row is returned.
drop policy if exists trips_select_creator on public.trips;
create policy trips_select_creator on public.trips
  for select to authenticated
  using (created_by = auth.uid());

-- 3. Close a loophole: users could previously add themselves to ANY trip
--    (even as admin). Now you can only add yourself to a trip you created.
--    Everyone else joins through the join_trip_via_invite() function.
drop policy if exists trip_members_insert_self_or_admin on public.trip_members;
create policy trip_members_insert_creator_or_admin on public.trip_members
  for insert to authenticated
  with check (
    public.is_trip_admin(trip_id, auth.uid())
    or (
      user_id = auth.uid()
      and exists (
        select 1 from public.trips t
        where t.id = trip_id and t.created_by = auth.uid()
      )
    )
  );

-- 4. Close a loophole: members could previously edit their own row
--    (including making themselves admin). Only admins edit memberships now.
drop policy if exists trip_members_update_admin_or_self on public.trip_members;
create policy trip_members_update_admin on public.trip_members
  for update to authenticated
  using (public.is_trip_admin(trip_id, auth.uid()));
