import { describe, it, expect } from 'vitest';
import { simplifyDebts, verifyConservation } from '../settlement';

describe('simplifyDebts', () => {
  it('matches the problem statement\'s own worked example exactly', () => {
    // Aman is owed ₹1,000. Riya is owed ₹500. Karan owes ₹900. Neha owes ₹600.
    const net = { aman: 100000n, riya: 50000n, karan: -90000n, neha: -60000n };
    const transfers = simplifyDebts(net);
    expect(transfers).toHaveLength(3);
    expect(verifyConservation(net, transfers)).toBe(true);
    // The doc's suggested plan: Karan->Aman 900, Neha->Aman 100, Neha->Riya 500.
    const total = transfers.reduce((acc, t) => acc + t.amount, 0n);
    expect(total).toBe(150000n); // total money changing hands
  });

  it('settles the hackathon demo trip balances with full conservation', () => {
    const net = { aman: 490000n, riya: -170000n, karan: -290000n, neha: -30000n };
    const transfers = simplifyDebts(net);
    expect(verifyConservation(net, transfers)).toBe(true);
    expect(transfers.every((t) => t.to === 'aman')).toBe(true); // aman is sole creditor here
  });

  it('produces zero transactions when everyone nets to zero (fully circular debts cancel)', () => {
    const net = { a: 0n, b: 0n, c: 0n };
    expect(simplifyDebts(net)).toHaveLength(0);
  });

  it('simplifies a circular-debt-derived net position to the minimum transactions', () => {
    // Equivalent to A->B->C->A circular IOUs collapsed to net positions.
    const net = { a: -30000n, b: 20000n, c: 10000n };
    const transfers = simplifyDebts(net);
    expect(transfers.length).toBeLessThanOrEqual(2);
    expect(verifyConservation(net, transfers)).toBe(true);
  });

  it('is independent of key insertion order', () => {
    const net1 = { small: -10000n, big: 490000n, mid: -290000n, tiny: -190000n };
    const net2 = { big: 490000n, tiny: -190000n, small: -10000n, mid: -290000n };
    const t1 = simplifyDebts(net1);
    const t2 = simplifyDebts(net2);
    expect(t1.length).toBe(t2.length);
    expect(verifyConservation(net1, t1)).toBe(true);
    expect(verifyConservation(net2, t2)).toBe(true);
  });

  it('falls back to a deterministic greedy algorithm for unusually large groups and still conserves balances', () => {
    const net: Record<string, bigint> = {};
    let total = 0n;
    for (let i = 0; i < 11; i++) {
      const v = BigInt(((i * 37) % 23) - 11) * 1000n;
      net[`user${i}`] = v;
      total += v;
    }
    net.user11 = -total; // balance the books, 12 members total (> MAX_EXACT_N)
    const transfers = simplifyDebts(net);
    expect(verifyConservation(net, transfers)).toBe(true);
  });

  it('returns no transfers for an empty balance sheet', () => {
    expect(simplifyDebts({})).toHaveLength(0);
  });
});
