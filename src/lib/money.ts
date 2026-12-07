/**
 * Centralised money utilities.
 *
 * CRITICAL RULE: money is NEVER represented as a JS floating point number
 * anywhere in business logic. All amounts are stored and computed as
 * integer "minor units" (paise for INR, cents for USD/EUR/GBP) using
 * BigInt, so no rounding error can ever creep into a split or balance.
 *
 * Only at the UI boundary (displaying a value, or parsing a value a user
 * typed into a form) do we convert to/from a decimal string.
 */

export type MinorUnits = bigint;

const DECIMAL_RE = /^-?\d+(\.\d{1,2})?$/;

/**
 * Convert a decimal string (e.g. "250.5", "9000", "-12.30") typed by a user
 * into integer minor units (e.g. 25050, 900000, -1230).
 *
 * Works purely on strings/BigInt — never touches a floating point number —
 * so values like 0.1 + 0.2 can never produce 0.30000000000000004.
 */
export function decimalToMinorUnits(decimalStr: string): MinorUnits {
  const s = String(decimalStr).trim();
  if (!DECIMAL_RE.test(s)) {
    throw new Error(`Invalid money amount: "${decimalStr}"`);
  }
  const neg = s.startsWith('-');
  const abs = neg ? s.slice(1) : s;
  const [whole, frac = ''] = abs.split('.');
  const fracPadded = (frac + '00').slice(0, 2);
  const minor = BigInt(whole) * 100n + BigInt(fracPadded);
  return neg ? -minor : minor;
}

/** Convert integer minor units back to a "123.45" decimal string for display. */
export function minorUnitsToDecimal(minor: MinorUnits | number | string): string {
  const n = BigInt(minor);
  const neg = n < 0n;
  const abs = neg ? -n : n;
  const whole = abs / 100n;
  const frac = abs % 100n;
  return (neg ? '-' : '') + whole.toString() + '.' + frac.toString().padStart(2, '0');
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
};

/** Format minor units as a localized currency string, e.g. "₹4,900.00". */
export function formatMoney(minor: MinorUnits | number | string, currency: string): string {
  const decimal = minorUnitsToDecimal(minor);
  const neg = decimal.startsWith('-');
  const abs = neg ? decimal.slice(1) : decimal;
  const [whole, frac] = abs.split('.');
  const withCommas = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const symbol = CURRENCY_SYMBOLS[currency] ?? currency + ' ';
  return `${neg ? '-' : ''}${symbol}${withCommas}.${frac}`;
}

export function sumMinorUnits(values: Array<MinorUnits | number | string>): MinorUnits {
  return values.reduce((acc: MinorUnits, v) => acc + BigInt(v), 0n);
}

export const SUPPORTED_CURRENCIES = ['INR', 'USD', 'EUR', 'GBP'] as const;
export type Currency = (typeof SUPPORTED_CURRENCIES)[number];
