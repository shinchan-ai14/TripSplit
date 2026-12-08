import Image from 'next/image';
import Link from 'next/link';
import { cn } from '@/lib/utils';

/**
 * The TripSplit pin mark (public/brand/). On dark backgrounds the navy half of
 * the pin would disappear, so a version with a light half is shown instead:
 * automatically in dark mode (`auto`), or always (`onDark`, for navy banners).
 */
export function LogoMark({ className, variant = 'auto' }: { className?: string; variant?: 'auto' | 'onDark' }) {
  const size = cn('h-8 w-8 shrink-0 object-contain', className);
  if (variant === 'onDark') {
    return <Image src="/brand/logo-mark-dark.png" alt="" width={64} height={64} className={size} priority />;
  }
  return (
    <>
      <Image src="/brand/logo-mark.png" alt="" width={64} height={64} className={cn(size, 'dark:hidden')} priority />
      <Image src="/brand/logo-mark-dark.png" alt="" width={64} height={64} className={cn(size, 'hidden dark:block')} priority />
    </>
  );
}

/**
 * Logo mark plus the TripSplit wordmark, linking to `href`.
 * In the signed-in header it doubles as the dashboard link.
 */
export function Logo({ href = '/', label = 'TripSplit home', className }: { href?: string; label?: string; className?: string }) {
  return (
    <Link href={href} className={cn('group inline-flex shrink-0 items-center gap-2 rounded-md', className)} aria-label={label} title={label}>
      <span className="inline-flex transition-transform group-hover:scale-105">
        <LogoMark />
      </span>
      <span className="text-lg font-bold tracking-tight text-primary">
        Trip<span className="text-logo">Split</span>
      </span>
    </Link>
  );
}
