import Link from 'next/link';
import { cn } from '@/lib/utils';

/** The TripSplit mark: a route line between two stops on a navy-to-indigo tile. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn('bg-brand inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] shadow-sm ring-1 ring-white/10', className)}
      aria-hidden="true"
    >
      <svg viewBox="0 0 32 32" className="h-full w-full" focusable="false">
        <path
          d="M9 22c3.5 0 4-5 7-6s5.5-1 7-6"
          fill="none"
          stroke="rgb(255 255 255 / 0.7)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeDasharray="0.1 3.6"
        />
        <circle cx="9" cy="22" r="3" fill="#ffffff" />
        <circle cx="23" cy="10" r="3" fill="#fb923c" />
      </svg>
    </span>
  );
}

/**
 * Logo mark plus the TripSplit wordmark, linking to `href`.
 * In the signed-in header it doubles as the dashboard link.
 */
export function Logo({ href = '/', label = 'TripSplit home', className }: { href?: string; label?: string; className?: string }) {
  return (
    <Link href={href} className={cn('group inline-flex shrink-0 items-center gap-2 rounded-md', className)} aria-label={label} title={label}>
      <LogoMark className="transition-transform group-hover:scale-105" />
      <span className="text-lg font-bold tracking-tight text-primary">
        Trip<span className="text-gradient">Split</span>
      </span>
    </Link>
  );
}
