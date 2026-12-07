import { getTripWithMembers, getCurrentUser } from '@/lib/data/trips';
import { createClient } from '@/lib/supabase/server';
import MembersView from '@/components/trip/members-view';

export default async function MembersPage({ params }: { params: { tripId: string } }) {
  const { trip, members } = (await getTripWithMembers(params.tripId))!;
  const user = await getCurrentUser();
  const myMembership = members.find((m: any) => m.user_id === user?.id);

  const supabase = createClient();
  const { data: invites } = await supabase
    .from('trip_invites')
    .select('*')
    .eq('trip_id', params.tripId)
    .eq('revoked', false)
    .order('created_at', { ascending: false })
    .limit(1);

  return (
    <MembersView
      tripId={params.tripId}
      trip={trip}
      members={members}
      isAdmin={myMembership?.role === 'admin'}
      invite={invites?.[0] ?? null}
    />
  );
}
