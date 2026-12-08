import { describe, it, expect } from 'vitest';
import {
  isWithinTrip,
  dateKeyIST,
  defaultTimeWithinTrip,
  tripPhase,
  formatTripDate,
  formatDateTimeIST,
} from '../time';
import { safeRedirectPath } from '../utils';
import { stopInputSchema, createTripSchema, expenseInputSchema } from '../validations';

const START = '2027-01-01';
const END = '2027-01-05';

describe('trip date window (India time)', () => {
  it('rejects stop or expense times before the trip starts', () => {
    expect(isWithinTrip('2026-12-31T23:59:00+05:30', START, END)).toBe(false);
    expect(isWithinTrip('2026-12-25T10:00:00+05:30', START, END)).toBe(false);
  });

  it('rejects times after the trip ends', () => {
    expect(isWithinTrip('2027-01-06T00:00:00+05:30', START, END)).toBe(false);
    expect(isWithinTrip('2027-02-10T12:00:00+05:30', START, END)).toBe(false);
  });

  it('accepts the whole first and last day', () => {
    expect(isWithinTrip('2027-01-01T00:00:00+05:30', START, END)).toBe(true);
    expect(isWithinTrip('2027-01-05T23:59:00+05:30', START, END)).toBe(true);
  });

  it('handles UTC timestamps correctly', () => {
    // 2026-12-31 19:00 UTC is 1 Jan 00:30 in India.
    expect(isWithinTrip('2026-12-31T19:00:00Z', START, END)).toBe(true);
  });

  it('rejects invalid dates', () => {
    expect(isWithinTrip('not a date', START, END)).toBe(false);
  });
});

describe('dates shown and grouped in India time', () => {
  it('puts a late-night expense on the right day', () => {
    expect(dateKeyIST('2027-01-01T19:30:00Z')).toBe('2027-01-02');
  });

  it('formats dates and times without relying on locale data', () => {
    expect(formatTripDate('2027-01-05')).toBe('5 Jan 2027');
    expect(formatDateTimeIST('2027-01-05T09:00:00Z')).toBe('5 Jan 2027, 2:30 pm');
  });

  it('picks a default time inside the trip', () => {
    const before = defaultTimeWithinTrip(START, END, new Date('2026-12-08T10:00:00Z'));
    const after = defaultTimeWithinTrip(START, END, new Date('2027-03-01T10:00:00Z'));
    expect(dateKeyIST(before)).toBe(START);
    expect(dateKeyIST(after)).toBe(END);
    expect(isWithinTrip(after, START, END)).toBe(true);
  });

  it('labels the trip status from its dates', () => {
    expect(tripPhase('planning', START, END, '2026-12-08')).toBe('upcoming');
    expect(tripPhase('planning', START, END, '2027-01-03')).toBe('ongoing');
    expect(tripPhase('active', START, END, '2027-02-01')).toBe('finished');
    expect(tripPhase('closed', START, END, '2027-01-03')).toBe('closed');
  });
});

describe('validation rules', () => {
  it('rejects a stop whose departure is before its arrival', () => {
    const result = stopInputSchema.safeParse({
      placeName: 'Ajmer',
      arrivalAt: '2027-01-03T12:00:00.000Z',
      departureAt: '2027-01-03T10:00:00.000Z',
    });
    expect(result.success).toBe(false);
  });

  it('rejects a trip that ends before it starts', () => {
    const result = createTripSchema.safeParse({
      name: 'Bihar',
      origin: 'Bodh Gaya',
      destination: 'Darbhanga',
      startDate: '2027-01-05',
      endDate: '2027-01-01',
      baseCurrency: 'INR',
    });
    expect(result.success).toBe(false);
  });

  it('rejects impossible calendar dates', () => {
    const result = createTripSchema.safeParse({
      name: 'Trip',
      origin: 'A',
      destination: 'B',
      startDate: '2027-02-30',
      endDate: '2027-03-01',
      baseCurrency: 'INR',
    });
    expect(result.success).toBe(false);
  });

  it('rejects negative and malformed expense amounts', () => {
    const base = {
      title: 'Dinner',
      category: 'food',
      expenseAt: '2027-01-02T15:00:00.000Z',
      paidBy: '00000000-0000-4000-8000-000000000001',
      splitType: 'equal',
      participantIds: ['00000000-0000-4000-8000-000000000001'],
    };
    expect(expenseInputSchema.safeParse({ ...base, amount: '-50' }).success).toBe(false);
    expect(expenseInputSchema.safeParse({ ...base, amount: '12.345' }).success).toBe(false);
    expect(expenseInputSchema.safeParse({ ...base, amount: '2400' }).success).toBe(true);
  });
});

describe('safeRedirectPath (open redirect protection)', () => {
  it('allows paths on this site', () => {
    expect(safeRedirectPath('/join/ABCD-EFGH')).toBe('/join/ABCD-EFGH');
  });

  it('blocks other websites', () => {
    for (const bad of ['//evil.example', 'https://evil.example', '/\\evil.example', 'javascript:alert(1)']) {
      expect(safeRedirectPath(bad)).toBe('/dashboard');
    }
  });
});
