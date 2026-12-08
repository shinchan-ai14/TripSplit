import { getTripWithMembers, getCurrentUser, getMyMembership } from '@/lib/data/trips';
import { createClient } from '@/lib/supabase/server';
import MembersView from '@/components/trip/members-view';

export default async function MembersPage({ params }: { params: { tripId: string } }) {
  const { trip, members } = (await getTripWithMembers(params.tripId))!;
  const user = await getCurrentUser();
  const membership = await getMyMembership(params.tripId);
  const isActive = membership?.status === 'active';

  const supabase = createClient();
  const { data: invites } = await supabase
    .from('trip_invites')
    .select('code')
    .eq('trip_id', params.tripId)
    .eq('revoked', false)
    .order('created_at', { ascending: false })
    .limit(1);

  return (
    <MembersView
      tripId={params.tripId}
      members={members}
      isAdmin={isActive && membership?.role === 'admin'}
      canInvite={isActive && trip.status !== 'closed'}
      isClosed={trip.status === 'closed'}
      currentUserId={user?.id ?? ''}
      inviteCode={invites?.[0]?.code ?? null}
    />
  );
}
