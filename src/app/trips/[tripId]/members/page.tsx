import { requireTripAccess } from '@/lib/data/trips';
import { createClient } from '@/lib/supabase/server';
import MembersView from '@/components/trip/members-view';

export default async function MembersPage({ params }: { params: { tripId: string } }) {
  const { userId, members, isAdmin, isActive, isClosed } = await requireTripAccess(params.tripId);

  const supabase = createClient();
  const { data: invites } = await supabase
    .from('trip_invites')
    .select('code')
    .eq('trip_id', params.tripId)
    .eq('revoked', false)
    .order('created_at', { ascending: false })
    .limit(1);
  const inviteCode = (invites?.[0] as { code: string } | undefined)?.code ?? null;

  return (
    <MembersView
      tripId={params.tripId}
      members={members}
      isAdmin={isAdmin}
      canInvite={isActive && !isClosed}
      isClosed={isClosed}
      currentUserId={userId}
      inviteCode={inviteCode}
    />
  );
}
