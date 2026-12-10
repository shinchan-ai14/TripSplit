/**
 * Rules for user IDs, UPI IDs and names. Pure functions, shared by the forms
 * and the server actions, and mirrored by the checks in
 * supabase/migrations/0007_profiles_and_friends.sql.
 */
import { minorUnitsToDecimal } from './money';

/** Letters, numbers, underscores and full stops; 3 to 30 characters. */
export const USERNAME_PATTERN = '[A-Za-z0-9_.]{3,30}';
const USERNAME_RE = new RegExp(`^${USERNAME_PATTERN}$`);

/** name@bank, for example harshit@okhdfcbank. */
const UPI_RE = /^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9.]{1,63}$/;
const UPI_MAX = 100;

/** Trims spaces and a leading "@" that people often type. */
export function normalizeUsername(value: unknown): string {
  return typeof value === 'string' ? value.trim().replace(/^@/, '') : '';
}

export function usernameError(username: string): string | null {
  if (!username) return 'Choose a user ID.';
  if (username.length < 3) return 'Your user ID must be at least 3 characters.';
  if (username.length > 30) return 'Your user ID can be at most 30 characters.';
  if (!USERNAME_RE.test(username)) return 'Use only letters, numbers, underscores (_) and full stops (.) in your user ID.';
  return null;
}

export function normalizeUpi(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Empty is allowed: the UPI ID is optional. */
export function upiError(upi: string): string | null {
  if (!upi) return null;
  if (upi.length > UPI_MAX || !UPI_RE.test(upi)) return 'Enter a UPI ID like yourname@okhdfcbank.';
  return null;
}

export function displayNameError(name: string): string | null {
  if (!name) return 'Enter your name.';
  if (name.length > 60) return 'Your name can be at most 60 characters.';
  return null;
}

/**
 * A upi:// link that opens a UPI app with the payee, amount and note filled
 * in. Only for INR trips; returns null for other currencies.
 */
export function upiPayLink(opts: {
  upiId: string;
  payeeName: string;
  amountMinor: bigint | number | string;
  currency: string;
  note: string;
}): string | null {
  if (opts.currency !== 'INR' || upiError(opts.upiId) || !opts.upiId) return null;
  const amount = minorUnitsToDecimal(opts.amountMinor);
  if (amount.startsWith('-') || amount === '0.00') return null;
  // "@" is kept as it is: some UPI apps do not decode %40 in the payee address.
  const pa = encodeURIComponent(opts.upiId).replace(/%40/g, '@');
  const pn = encodeURIComponent(opts.payeeName.slice(0, 50));
  const tn = encodeURIComponent(opts.note.slice(0, 50));
  return `upi://pay?pa=${pa}&pn=${pn}&am=${amount}&cu=INR&tn=${tn}`;
}
