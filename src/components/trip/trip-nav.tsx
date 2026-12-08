'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BarChart3, LayoutGrid, Map as MapIcon, Receipt, Scale, Settings, Users, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Tab {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Shown in the phone bottom bar (the rest stay in the scrolling top tabs). */
  mobile?: boolean;
}

const TABS: Tab[] = [
  { href: '', label: 'Overview', icon: LayoutGrid, mobile: true },
  { href: '/itinerary', label: 'Itinerary', icon: MapIcon, mobile: true },
  { href: '/expenses', label: 'Expenses', icon: Receipt, mobile: true },
  { href: '/balances', label: 'Balances', icon: Scale, mobile: true },
  { href: '/analytics', label: 'Analytics', icon: BarChart3, mobile: true },
  { href: '/members', label: 'Members', icon: Users },
  { href: '/settings', label: 'Settings', icon: Settings },
];

function useActiveHref(tripId: string) {
  const pathname = usePathname();
  const base = `/trips/${tripId}`;
  return { base, isActive: (href: string) => pathname === `${base}${href}` };
}

/** Section tabs for a trip, shown under the trip header. */
export default function TripNav({ tripId }: { tripId: string }) {
  const { base, isActive } = useActiveHref(tripId);
  return (
    <nav aria-label="Trip sections" className="flex gap-1">
      {TABS.map((tab) => {
        const active = isActive(tab.href);
        const Icon = tab.icon;
        return (
          <Link
            key={tab.label}
            href={`${base}${tab.href}`}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'relative inline-flex items-center gap-1.5 whitespace-nowrap px-3 pb-2.5 pt-1.5 text-sm font-medium transition-colors',
              active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Icon className={cn('h-4 w-4', active && 'text-accent')} aria-hidden="true" />
            {tab.label}
            {active && <span className="bg-sunset absolute inset-x-2 -bottom-px h-[3px] rounded-full" aria-hidden="true" />}
          </Link>
        );
      })}
    </nav>
  );
}

/** One-handed navigation on phones: the five most-used sections as a bottom bar. */
export function TripBottomNav({ tripId }: { tripId: string }) {
  const { base, isActive } = useActiveHref(tripId);
  return (
    <nav
      aria-label="Trip sections"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
    >
      <ul className="grid grid-cols-5">
        {TABS.filter((t) => t.mobile).map((tab) => {
          const active = isActive(tab.href);
          const Icon = tab.icon;
          return (
            <li key={tab.label}>
              <Link
                href={`${base}${tab.href}`}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium',
                  active ? 'text-accent' : 'text-muted-foreground'
                )}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
