import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentProfile, getCurrentUser } from '@/lib/data/trips';
import AppHeader from '@/components/app-header';
import ProfileView from '@/components/profile/profile-view';

export const metadata: Metadata = { title: 'Your profile' };

export default async function ProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/profile');
  const profile = await getCurrentProfile();

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main id="main-content" className="container max-w-3xl py-8">
        <ProfileView
          email={user.email ?? ''}
          displayName={profile?.display_name ?? ''}
          username={profile?.username ?? null}
          upiId={profile?.upi_id ?? null}
        />
      </main>
    </div>
  );
}
