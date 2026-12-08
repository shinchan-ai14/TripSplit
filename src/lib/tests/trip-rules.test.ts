import { describe, it, expect } from 'vitest';
import { insertionIndex, maxPayment, resolveExpense, stopColumns, stopDateError, type TripMemberWindow } from '../trip-rules';
import type { ExpenseInput } from '../validations';

const trip = { start_date: '2027-01-01', end_date: '2027-01-06' };

// UUID-shaped ids, as the real app uses.
const AMAN = '00000000-0000-4000-8000-00000000000a';
const RIYA = '00000000-0000-4000-8000-00000000000b';
const KARAN = '00000000-0000-4000-8000-00000000000c';
const NEHA = '00000000-0000-4000-8000-00000000000d';

const members: TripMemberWindow[] = [
  { user_id: AMAN, name: 'Aman', joined_at: '2027-01-01T08:00:00+05:30', left_at: null },
  { user_id: RIYA, name: 'Riya', joined_at: '2027-01-01T08:00:00+05:30', left_at: null },
  { user_id: KARAN, name: 'Karan', joined_at: '2027-01-01T08:00:00+05:30', left_at: '2027-01-05T09:00:00+05:30' },
  { user_id: NEHA, name: 'Neha', joined_at: '2027-01-04T10:00:00+05:30', left_at: null },
];

function expense(overrides: Partial<ExpenseInput> = {}): ExpenseInput {
  return {
    title: 'Dinner in Jaipur',
    amount: '2400',
    category: 'food',
    expenseAt: '2027-01-02T20:30:00+05:30',
    paidBy: RIYA,
    description: '',
    isFixedCost: false,
    splitType: 'equal',
    participantIds: [AMAN, RIYA, KARAN],
    allocations: [],
    ...overrides,
  };
}

const asMember = { trip, currency: 'INR', members, callerIsAdmin: false };
const asAdmin = { ...asMember, callerIsAdmin: true };

function shares(result: ReturnType<typeof resolveExpense>) {
  if ('error' in result) throw new Error(result.error);
  return Object.fromEntries(result.splits.map((s) => [s.user_id, s.share_minor_units]));
}

describe('resolveExpense', () => {
  it('splits equally in exact paise', () => {
    expect(shares(resolveExpense(expense(), asMember))).toEqual({ [AMAN]: '80000', [RIYA]: '80000', [KARAN]: '80000' });
  });

  it('keeps the payer in their own split without counting it as owed to themselves', () => {
    const result = resolveExpense(expense(), asMember);
    if ('error' in result) throw new Error(result.error);
    expect(result.row.paid_by).toBe(RIYA);
    expect(result.splits.some((s) => s.user_id === RIYA)).toBe(true);
  });

  it('stops a member from charging a late joiner for an earlier expense', () => {
    const result = resolveExpense(expense({ participantIds: [AMAN, RIYA, NEHA] }), asMember);
    expect(result).toEqual({ error: expect.stringContaining('Neha was not on the trip at that time') });
  });

  it('lets an admin include a late joiner, flagged as an override', () => {
    const result = resolveExpense(expense({ participantIds: [AMAN, RIYA, NEHA] }), asAdmin);
    if ('error' in result) throw new Error(result.error);
    const neha = result.splits.find((s) => s.user_id === NEHA);
    const aman = result.splits.find((s) => s.user_id === AMAN);
    expect(neha?.is_historical_override).toBe(true);
    expect(aman?.is_historical_override).toBe(false);
  });

  it('excludes someone who left early from a later expense', () => {
    const later = expense({ expenseAt: '2027-01-05T18:00:00+05:30', participantIds: [AMAN, KARAN] });
    expect(resolveExpense(later, asMember)).toEqual({ error: expect.stringContaining('Karan was not on the trip') });
  });

  it('uses actual times on the day someone joins', () => {
    const beforeJoin = expense({ expenseAt: '2027-01-04T09:00:00+05:30', participantIds: [NEHA] , paidBy: AMAN });
    const afterJoin = expense({ expenseAt: '2027-01-04T11:30:00+05:30', participantIds: [NEHA], paidBy: AMAN });
    expect('error' in resolveExpense(beforeJoin, asMember)).toBe(true);
    expect('error' in resolveExpense(afterJoin, asMember)).toBe(false);
  });

  it('rejects an exact split that does not add up', () => {
    const exact = expense({
      splitType: 'exact',
      amount: '1000',
      allocations: [
        { userId: AMAN, amount: '400' },
        { userId: RIYA, amount: '500' },
      ],
    });
    expect(resolveExpense(exact, asMember)).toEqual({ error: expect.stringContaining('must match exactly') });
  });

  it('accepts an exact split that adds up to the paisa', () => {
    const exact = expense({
      splitType: 'exact',
      amount: '1000.50',
      allocations: [
        { userId: AMAN, amount: '400.25' },
        { userId: RIYA, amount: '600.25' },
      ],
    });
    expect(shares(resolveExpense(exact, asMember))).toEqual({ [AMAN]: '40025', [RIYA]: '60025' });
  });

  it('rejects dates outside the trip', () => {
    const early = expense({ expenseAt: '2026-12-31T20:00:00+05:30' });
    expect(resolveExpense(early, asMember)).toEqual({ error: expect.stringContaining('must be between') });
  });

  it('rejects people who are not on the trip at all', () => {
    const stranger = '00000000-0000-4000-8000-0000000000ff';
    expect(resolveExpense(expense({ paidBy: stranger }), asMember)).toEqual({ error: expect.stringContaining('must be a member') });
    expect(resolveExpense(expense({ participantIds: [AMAN, stranger] }), asAdmin)).toEqual({
      error: expect.stringContaining('must be a member'),
    });
  });

  it('rejects zero amounts and empty splits', () => {
    expect(resolveExpense(expense({ amount: '0' }), asMember)).toEqual({ error: expect.stringContaining('more than zero') });
    expect(resolveExpense(expense({ participantIds: [] }), asMember)).toEqual({ error: expect.stringContaining('at least one') });
  });
});

describe('stop rules', () => {
  it('rejects stop times before or after the trip', () => {
    expect(stopDateError('2026-12-30T10:00:00+05:30', null, trip)).toMatch(/Arrival must be between/);
    expect(stopDateError(null, '2027-01-07T10:00:00+05:30', trip)).toMatch(/Departure must be between/);
  });

  it('rejects a departure before the arrival', () => {
    expect(stopDateError('2027-01-03T12:00:00+05:30', '2027-01-03T10:00:00+05:30', trip)).toMatch(/cannot be before arrival/);
  });

  it('accepts valid times and missing times', () => {
    expect(stopDateError('2027-01-03T10:00:00+05:30', '2027-01-03T16:00:00+05:30', trip)).toBeNull();
    expect(stopDateError(null, null, trip)).toBeNull();
  });

  it('only writes the stop’s own columns and works out the stay length', () => {
    const cols = stopColumns({
      placeName: 'Ajmer',
      address: '',
      latitude: 26.45,
      longitude: 74.64,
      arrivalAt: '2027-01-03T11:00:00+05:30',
      departureAt: '2027-01-03T16:00:00+05:30',
      notes: '',
    });
    expect(Object.keys(cols).sort()).toEqual(
      ['address', 'arrival_at', 'departure_at', 'duration_minutes', 'latitude', 'longitude', 'notes', 'place_name'].sort()
    );
    expect(cols.duration_minutes).toBe(300);
    expect(cols.address).toBeNull();
  });

  it('works out where a new stop goes', () => {
    const route = ['delhi', 'jaipur', 'pushkar', 'udaipur'];
    expect(insertionIndex(route, 'start')).toBe(0);
    expect(insertionIndex(route, 'end')).toBe(4);
    expect(insertionIndex(route, 'jaipur')).toBe(2); // Ajmer between Jaipur and Pushkar
    expect(insertionIndex(route, 'missing')).toBe(-1);
  });
});

describe('maxPayment', () => {
  it('caps a payment at what is still owed on both sides', () => {
    expect(maxPayment(BigInt(-170000), BigInt(490000))).toBe(BigInt(170000));
    expect(maxPayment(BigInt(-500000), BigInt(30000))).toBe(BigInt(30000));
  });

  it('is zero when the payer owes nothing or the receiver is owed nothing', () => {
    expect(maxPayment(BigInt(1000), BigInt(5000))).toBe(BigInt(0));
    expect(maxPayment(BigInt(-1000), BigInt(-5000))).toBe(BigInt(0));
  });
});
