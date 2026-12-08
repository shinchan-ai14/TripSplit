import { describe, it, expect } from 'vitest';
import {
  NO_FILTERS,
  asCategory,
  defaultParticipants,
  equalSplitPreview,
  exactAllocationTotal,
  expenseDays,
  filterExpenses,
  groupByExpense,
  notOnTripReason,
  parseAmount,
  validateExpenseForm,
  type ExpenseFormValues,
} from '../expense-form';

const trip = { start_date: '2027-01-01', end_date: '2027-01-06' };
const members = [
  { user_id: 'aman', joined_at: '2027-01-01T02:30:00Z', left_at: null },
  { user_id: 'riya', joined_at: '2027-01-01T02:30:00Z', left_at: null },
  { user_id: 'neha', joined_at: '2027-01-04T04:30:00Z', left_at: null },
];
const names: Record<string, string> = { aman: 'Aman', riya: 'Riya', neha: 'Neha' };
const ctx = (isAdmin = false) => ({ trip, members, isAdmin, currency: 'INR', nameOf: (id: string) => names[id] ?? id });

const form = (patch: Partial<ExpenseFormValues> = {}): ExpenseFormValues => ({
  title: 'Dinner',
  amount: '1200',
  category: 'food',
  expenseAt: '2027-01-02T20:00',
  paidBy: 'aman',
  description: '',
  isFixedCost: false,
  splitType: 'equal',
  participantIds: ['aman', 'riya'],
  exactAmounts: {},
  ...patch,
});

describe('amount parsing', () => {
  it('reads rupees as paise without rounding errors', () => {
    expect(parseAmount('1200.50')).toBe(BigInt(120050));
    expect(parseAmount(' 0.1 ')).toBe(BigInt(10));
  });

  it('rejects malformed amounts', () => {
    expect(parseAmount('12.345')).toBeNull();
    expect(parseAmount('-5')).toBeNull();
    expect(parseAmount('')).toBeNull();
  });
});

describe('split previews', () => {
  it('shows one figure when the split is even', () => {
    expect(equalSplitPreview('2400', ['a', 'b', 'c'], 'INR')).toBe('₹800.00 each');
  });

  it('shows a range when paise do not divide evenly', () => {
    expect(equalSplitPreview('1000.01', ['a', 'b', 'c'], 'INR')).toMatch(/^₹333\.33 to ₹333\.34 each/);
  });

  it('adds up exact amounts and flags bad input', () => {
    expect(exactAllocationTotal({ a: '400', b: '600.50', c: '' })).toEqual({ total: BigInt(100050), invalid: false });
    expect(exactAllocationTotal({ a: 'abc' }).invalid).toBe(true);
  });
});

describe('validateExpenseForm', () => {
  it('returns the payload for a valid equal split', () => {
    const result = validateExpenseForm(form(), ctx());
    if ('error' in result) throw new Error(result.error);
    expect(result.payload).toMatchObject({ title: 'Dinner', amount: '1200', splitType: 'equal', participantIds: ['aman', 'riya'] });
  });

  it('applies the late-joiner rule for members but not admins', () => {
    const withNeha = form({ participantIds: ['aman', 'neha'] });
    expect(validateExpenseForm(withNeha, ctx(false))).toEqual({ error: expect.stringContaining('Neha was not on the trip') });
    expect('payload' in validateExpenseForm(withNeha, ctx(true))).toBe(true);
  });

  it('requires exact amounts to match the total', () => {
    const exact = form({ splitType: 'exact', exactAmounts: { aman: '500', riya: '600' } });
    expect(validateExpenseForm(exact, ctx())).toEqual({ error: expect.stringContaining('add up to ₹1,100.00') });
    const ok = form({ splitType: 'exact', exactAmounts: { aman: '500', riya: '700' } });
    const result = validateExpenseForm(ok, ctx());
    if ('error' in result) throw new Error(result.error);
    expect(result.payload.allocations).toEqual([
      { userId: 'aman', amount: '500' },
      { userId: 'riya', amount: '700' },
    ]);
  });

  it('rejects dates outside the trip and empty fields', () => {
    expect(validateExpenseForm(form({ expenseAt: '2026-12-20T10:00' }), ctx())).toEqual({ error: expect.stringContaining('must be between') });
    expect(validateExpenseForm(form({ title: ' ' }), ctx())).toEqual({ error: 'Enter a title.' });
    expect(validateExpenseForm(form({ amount: '0' }), ctx())).toEqual({ error: expect.stringContaining('more than zero') });
    expect(validateExpenseForm(form({ participantIds: [] }), ctx())).toEqual({ error: expect.stringContaining('at least one') });
  });
});

describe('participants and reasons', () => {
  it('includes only people on the trip at that moment', () => {
    expect(defaultParticipants(members, '2027-01-02T10:00:00Z')).toEqual(['aman', 'riya']);
    expect(defaultParticipants(members, '2027-01-05T10:00:00Z')).toEqual(['aman', 'riya', 'neha']);
  });

  it('explains why someone is greyed out', () => {
    const neha = members[2];
    expect(notOnTripReason(neha, '2027-01-02T10:00:00Z', () => '4 Jan')).toBe('joined 4 Jan');
    const left = { user_id: 'k', joined_at: '2027-01-01T00:00:00Z', left_at: '2027-01-03T00:00:00Z' };
    expect(notOnTripReason(left, '2027-01-05T00:00:00Z', () => '3 Jan')).toBe('left 3 Jan');
  });

  it('maps unknown categories to other', () => {
    expect(asCategory('stay')).toBe('stay');
    expect(asCategory('nonsense')).toBe('other');
  });
});

describe('expense list filters', () => {
  const expenses = [
    { id: 'e1', category: 'stay', paid_by: 'aman', expense_at: '2027-01-01T09:00:00Z' },
    { id: 'e2', category: 'food', paid_by: 'riya', expense_at: '2027-01-02T15:00:00Z' },
    { id: 'e3', category: 'transport', paid_by: 'aman', expense_at: '2027-01-04T06:00:00Z' },
  ];
  const splits = groupByExpense([
    { expense_id: 'e1', user_id: 'aman' },
    { expense_id: 'e2', user_id: 'riya' },
    { expense_id: 'e3', user_id: 'neha' },
  ]);
  const ids = (list: { id: string }[]) => list.map((e) => e.id);

  it('sorts newest first by default and oldest first on request', () => {
    expect(ids(filterExpenses(expenses, splits, NO_FILTERS))).toEqual(['e3', 'e2', 'e1']);
    expect(ids(filterExpenses(expenses, splits, { ...NO_FILTERS, sort: 'oldest' }))).toEqual(['e1', 'e2', 'e3']);
  });

  it('filters by category, payer, participant and day', () => {
    expect(ids(filterExpenses(expenses, splits, { ...NO_FILTERS, category: 'food' }))).toEqual(['e2']);
    expect(ids(filterExpenses(expenses, splits, { ...NO_FILTERS, payer: 'aman' }))).toEqual(['e3', 'e1']);
    expect(ids(filterExpenses(expenses, splits, { ...NO_FILTERS, person: 'neha' }))).toEqual(['e3']);
    expect(ids(filterExpenses(expenses, splits, { ...NO_FILTERS, day: '2027-01-02' }))).toEqual(['e2']);
  });

  it('lists the days that have expenses', () => {
    expect(expenseDays(expenses)).toEqual(['2027-01-01', '2027-01-02', '2027-01-04']);
  });
});
