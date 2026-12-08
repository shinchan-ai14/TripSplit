import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** shadcn/ui's standard class-merge helper. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Generates a human-friendly, unambiguous join code, e.g. "RAJ-7KQ2". */
export function generateJoinCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I to avoid confusion
  let code = '';
  for (let i = 0; i < 7; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `${code.slice(0, 3)}-${code.slice(3)}`;
}

/**
 * Deep-converts every bigint value in an object/array to a string.
 *
 * REQUIRED before passing data computed by src/lib/balances.ts or
 * src/lib/settlement.ts (both return real JS `bigint`s) from a Server
 * Component into a 'use client' component: React Server Components cannot
 * serialize `bigint` across that boundary, and this failure happens at
 * request time (not during `npm run build`), so it can slip past a
 * successful build and only surface as a 500 error once a page is opened.
 * Every money util (money.ts, and the view components) accepts the
 * resulting string via BigInt(value), so nothing downstream needs to change.
 */
export function toPlainJSON<T>(value: T): T {
  return JSON.parse(JSON.stringify(value, (_key, v) => (typeof v === 'bigint' ? v.toString() : v)));
}

/**
 * Today's date in India as YYYY-MM-DD. India has no daylight saving, so a
 * fixed +05:30 offset is exact and does not depend on locale data.
 */
export function todayInIndia(): string {
  return new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);
}
