import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { todayIST } from './time';

/** shadcn/ui's standard class-merge helper. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Only allow redirects to a path on this site ("/trips/..."), never to
 * another website ("//evil.example" or "https://..."). Prevents open
 * redirects through the ?next= parameter on the login page.
 */
export function safeRedirectPath(value: unknown, fallback = '/dashboard'): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 500) return fallback;
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback;
  if (/[\r\n\t]/.test(value)) return fallback;
  return value;
}

/**
 * Deep-converts every bigint value in an object/array to a string.
 *
 * REQUIRED before passing data computed by src/lib/balances.ts or
 * src/lib/settlement.ts (both return real JS `bigint`s) from a Server
 * Component into a 'use client' component: React Server Components cannot
 * serialize `bigint` across that boundary, and this failure happens at
 * request time (not during `npm run build`). Every money util accepts the
 * resulting string via BigInt(value), so nothing downstream needs to change.
 */
export function toPlainJSON<T>(value: T): T {
  return JSON.parse(JSON.stringify(value, (_key, v) => (typeof v === 'bigint' ? v.toString() : v)));
}

/** Today's date in India as YYYY-MM-DD. */
export function todayInIndia(): string {
  return todayIST();
}
