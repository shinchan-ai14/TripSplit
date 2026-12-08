/**
 * Date and time helpers.
 *
 * TripSplit's home timezone is India (IST, UTC+05:30, no daylight saving).
 * Trip dates are plain calendar days (YYYY-MM-DD) and are treated as Indian
 * days: a trip from 1 Jan to 5 Jan covers 1 Jan 00:00 IST up to 5 Jan
 * 23:59:59 IST. The database uses exactly the same window (see
 * supabase/migrations/0006_validation_and_security.sql).
 *
 * Everything here is plain arithmetic, so it gives the same answer on any
 * server or browser regardless of the locale data installed.
 */

const IST_OFFSET_MS = 330 * 60 * 1000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function toMs(value: string | Date): number {
  return typeof value === 'string' ? Date.parse(value) : value.getTime();
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** First moment of the trip's first day (00:00 IST). */
export function tripStartMs(startDate: string): number {
  return Date.parse(`${startDate}T00:00:00+05:30`);
}

/** Last moment of the trip's last day (23:59:59.999 IST). */
export function tripEndMs(endDate: string): number {
  return Date.parse(`${endDate}T23:59:59.999+05:30`);
}

/** Is this moment inside the trip's dates? */
export function isWithinTrip(value: string | Date, startDate: string, endDate: string): boolean {
  const ms = toMs(value);
  if (Number.isNaN(ms)) return false;
  return ms >= tripStartMs(startDate) && ms <= tripEndMs(endDate);
}

/** The Indian calendar date (YYYY-MM-DD) of a moment. */
export function dateKeyIST(value: string | Date): string {
  const ms = toMs(value);
  if (Number.isNaN(ms)) return '';
  return new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Today's date in India (YYYY-MM-DD). */
export function todayIST(): string {
  return dateKeyIST(new Date());
}

/** "2027-01-05" -> "5 Jan 2027" */
export function formatTripDate(dateKey: string): string {
  const parts = dateKey.split('-');
  const y = parts[0];
  const m = Number(parts[1]) - 1;
  const d = Number(parts[2]);
  if (!y || Number.isNaN(m) || m < 0 || m > 11 || Number.isNaN(d)) return dateKey;
  return `${d} ${MONTHS[m]} ${y}`;
}

/** "1 Jan 2027 to 5 Jan 2027" */
export function formatTripRange(startDate: string, endDate: string): string {
  return `${formatTripDate(startDate)} to ${formatTripDate(endDate)}`;
}

/** Date of a moment in India, e.g. "5 Jan 2027". */
export function formatDateIST(value: string | Date): string {
  const key = dateKeyIST(value);
  return key ? formatTripDate(key) : '';
}

/** Time of a moment in India, e.g. "2:30 pm". */
export function formatTimeIST(value: string | Date): string {
  const ms = toMs(value);
  if (Number.isNaN(ms)) return '';
  const d = new Date(ms + IST_OFFSET_MS);
  const h = d.getUTCHours();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad(d.getUTCMinutes())} ${h < 12 ? 'am' : 'pm'}`;
}

/** e.g. "5 Jan 2027, 2:30 pm" */
export function formatDateTimeIST(value: string | Date): string {
  const date = formatDateIST(value);
  return date ? `${date}, ${formatTimeIST(value)}` : '';
}

// ---------------------------------------------------------------------------
// Helpers for <input type="datetime-local">. These use the browser's own
// timezone, which is what the input shows. Only call them in the browser
// (event handlers, effects), never while rendering on the server.
// ---------------------------------------------------------------------------

/** A moment as a datetime-local input value, e.g. "2027-01-05T14:30". */
export function toDateTimeLocalValue(value: string | Date): string {
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** A datetime-local input value as an ISO timestamp, or null if empty or invalid. */
export function dateTimeLocalToIso(value: string): string | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

/** min and max for a datetime-local input, limited to the trip's dates. */
export function tripInputBounds(startDate: string, endDate: string): { min: string; max: string } {
  return {
    min: toDateTimeLocalValue(new Date(tripStartMs(startDate))),
    max: toDateTimeLocalValue(new Date(tripEndMs(endDate))),
  };
}

/**
 * A sensible default time for a new entry: now, if the trip is under way;
 * otherwise midday on the trip's first day (trip not started yet) or last day
 * (trip already over).
 */
export function defaultTimeWithinTrip(startDate: string, endDate: string, now: Date = new Date()): Date {
  const start = tripStartMs(startDate);
  const end = tripEndMs(endDate);
  const n = now.getTime();
  if (n < start) return new Date(start + 12 * 3600 * 1000);
  if (n > end) return new Date(end + 1 - 12 * 3600 * 1000);
  return now;
}

// ---------------------------------------------------------------------------
// Trip phase, shown as the trip's status badge.
// ---------------------------------------------------------------------------
export type TripPhase = 'closed' | 'upcoming' | 'ongoing' | 'finished';

export function tripPhase(status: string, startDate: string, endDate: string, today: string = todayIST()): TripPhase {
  if (status === 'closed') return 'closed';
  if (today < startDate) return 'upcoming';
  if (today > endDate) return 'finished';
  return 'ongoing';
}

export const TRIP_PHASE_LABEL: Record<TripPhase, string> = {
  closed: 'Closed',
  upcoming: 'Upcoming',
  ongoing: 'Ongoing',
  finished: 'Ended, not closed',
};

export const TRIP_PHASE_BADGE: Record<TripPhase, 'muted' | 'outline' | 'success' | 'accent'> = {
  closed: 'muted',
  upcoming: 'outline',
  ongoing: 'success',
  finished: 'accent',
};
