import { describe, it, expect } from 'vitest';
import { computeBalances, sumOfNetBalances, netBalancesOnly } from '../balances';
import { equalSplit } from '../split';

describe('computeBalances', () => {
  it('reproduces the hackathon sample trip and conserves balances', () => {
    const memberIds = ['aman', 'riya', 'karan', 'neha'];

    const e1Shares = equalSplit(900000n, ['aman', 'riya', 'karan']); // Jaipur hotel ₹9000
    const e2Shares = equalSplit(240000n, ['aman', 'riya', 'karan']); // Day 2 dinner ₹2400
    const e3Shares = equalSplit(120000n, ['aman', 'riya', 'karan', 'neha']); // scooter ₹1200

    const expenses = [
      { id: 'e1', paid_by: 'aman', amount_minor_units: 900000n },
      { id: 'e2', paid_by: 'riya', amount_minor_units: 240000n },
      { id: 'e3', paid_by: 'karan', amount_minor_units: 120000n },
    ];
    const splits = [
      ...Object.entries(e1Shares).map(([user_id, share_minor_units]) => ({ expense_id: 'e1', user_id, share_minor_units })),
      ...Object.entries(e2Shares).map(([user_id, share_minor_units]) => ({ expense_id: 'e2', user_id, share_minor_units })),
      ...Object.entries(e3Shares).map(([user_id, share_minor_units]) => ({ expense_id: 'e3', user_id, share_minor_units })),
    ];

    const balances = computeBalances(memberIds, expenses, splits);

    // Neha must not be charged for the hotel or Day 2 dinner (she wasn't a
    // participant on those expenses at all), only the scooter rental.
    expect(balances.neha.consumed).toBe(30000n); // 1200/4 = 300
    expect(balances.neha.paid).toBe(0n);
    expect(balances.neha.netBalance).toBe(-30000n);

    // aman paid the ₹9000 hotel and consumed a 1/3 share of two expenses.
    expect(balances.aman.paid).toBe(900000n);

    // Conservation law: net balances always sum to zero.
    expect(sumOfNetBalances(balances)).toBe(0n);
  });

  it('never counts a payer-participant share as owed to themselves', () => {
    // Single expense: aman pays ₹100, split equally between aman and riya.
    const shares = equalSplit(10000n, ['aman', 'riya']);
    const expenses = [{ id: 'e1', paid_by: 'aman', amount_minor_units: 10000n }];
    const splits = Object.entries(shares).map(([user_id, share_minor_units]) => ({
      expense_id: 'e1',
      user_id,
      share_minor_units,
    }));
    const balances = computeBalances(['aman', 'riya'], expenses, splits);
    // aman paid 100, consumed 50 -> net +50 (riya owes aman 50), not "owed to self".
    expect(balances.aman.netBalance).toBe(5000n);
    expect(balances.riya.netBalance).toBe(-5000n);
    expect(sumOfNetBalances(balances)).toBe(0n);
  });

  it('applies confirmed settlement payments to produce the outstanding balance', () => {
    const expenses = [{ id: 'e1', paid_by: 'a', amount_minor_units: 10000n }];
    const splits = [
      { expense_id: 'e1', user_id: 'a', share_minor_units: 5000n },
      { expense_id: 'e1', user_id: 'b', share_minor_units: 5000n },
    ];
    const balances = computeBalances(['a', 'b'], expenses, splits, [
      { from_user_id: 'b', to_user_id: 'a', amount_minor_units: 5000n },
    ]);
    expect(balances.a.grossNet).toBe(5000n);
    expect(balances.a.netBalance).toBe(0n); // fully settled now
    expect(balances.b.netBalance).toBe(0n);
  });

  it('netBalancesOnly extracts a plain {id: amount} map', () => {
    const expenses = [{ id: 'e1', paid_by: 'a', amount_minor_units: 1000n }];
    const splits = [{ expense_id: 'e1', user_id: 'b', share_minor_units: 1000n }];
    const balances = computeBalances(['a', 'b'], expenses, splits);
    expect(netBalancesOnly(balances)).toEqual({ a: 1000n, b: -1000n });
  });
});
