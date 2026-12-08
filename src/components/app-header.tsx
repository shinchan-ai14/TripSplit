import { getCurrentUser, getCurrentProfile } from '@/lib/data/trips';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Logo } from '@/components/logo';
import ThemeToggle from '@/components/theme-toggle';
import UserMenu from '@/components/user-menu';

/**
 * Top bar shown on every signed-in page. The TripSplit logo on the left is
 * the link back to the dashboard. On the right: the light/dark switch, the
 * signed-in user's name, and a three-dot menu (Switch account, Log out).
 * `children` adds context next to the logo, such as the trip name.
 */
export default async function AppHeader({ children }: { children?: React.ReactNode }) {
  const user = await getCurrentUser();
  const profile = user ? await getCurrentProfile() : null;
  const displayName: string = profile?.display_name ?? user?.email ?? 'Traveller';
  const initial = (displayName.trim()[0] ?? '?').toUpperCase();

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-card/80 backdrop-blur supports-[backdrop-filter]:bg-card/70">
      <div className="container flex h-16 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Logo href="/dashboard" label="TripSplit, go to your dashboard" />
          {children}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <ThemeToggle />

          {user && (
            <>
              <div className="ml-1 flex items-center gap-2 border-l border-border pl-3">
                <Avatar className="h-8 w-8 ring-2 ring-accent/30">
                  <AvatarFallback className="text-xs" aria-hidden="true">
                    {initial}
                  </AvatarFallback>
                </Avatar>
                <span className="max-w-[5.5rem] truncate text-xs font-medium text-foreground sm:max-w-[10rem] sm:text-sm">
                  {displayName}
                </span>
              </div>
              <UserMenu displayName={displayName} email={user.email ?? null} />
            </>
          )}
        </div>
      </div>
    </header>
  );
}
