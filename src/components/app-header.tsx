import Link from 'next/link';
import { getCurrentUser, getCurrentProfile } from '@/lib/data/trips';
import { signOut, switchAccount } from '@/app/(auth)/actions';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { LayoutDashboard, LogOut, Repeat } from 'lucide-react';

/**
 * Top bar shown on every signed-in page: TripSplit logo and a Dashboard link
 * on the left, and the signed-in user's name with Switch account and Log out
 * on the right. `children` lets a page add context next to the logo (for
 * example the trip name on a trip page).
 */
export default async function AppHeader({ children }: { children?: React.ReactNode }) {
  const user = await getCurrentUser();
  const profile = user ? await getCurrentProfile() : null;
  const displayName: string = profile?.display_name ?? user?.email ?? 'Traveller';
  const initial = (displayName.trim()[0] ?? '?').toUpperCase();

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-card">
      <div className="container flex h-14 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Link href="/dashboard" className="shrink-0 text-lg font-bold text-primary">
            TripSplit
          </Link>
          {children}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button asChild variant="ghost" size="sm" title="Go to dashboard">
            <Link href="/dashboard">
              <LayoutDashboard className="h-4 w-4" />
              <span className="hidden md:inline">Dashboard</span>
            </Link>
          </Button>

          {user && (
            <>
              <div className="ml-1 flex items-center gap-2 border-l border-border pl-3" title={user.email ?? displayName}>
                <Avatar className="h-7 w-7">
                  <AvatarFallback className="text-xs">{initial}</AvatarFallback>
                </Avatar>
                <span className="max-w-[5.5rem] truncate text-xs font-medium text-foreground sm:max-w-[10rem] sm:text-sm">
                  {displayName}
                </span>
              </div>
              <form action={switchAccount}>
                <Button type="submit" variant="ghost" size="sm" title="Switch account">
                  <Repeat className="h-4 w-4" />
                  <span className="hidden lg:inline">Switch account</span>
                </Button>
              </form>
              <form action={signOut}>
                <Button type="submit" variant="ghost" size="sm" title="Log out">
                  <LogOut className="h-4 w-4" />
                  <span className="hidden lg:inline">Log out</span>
                </Button>
              </form>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
