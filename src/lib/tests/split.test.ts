import { describe, it, expect } from 'vitest';
import { equalSplit, exactSplit, computeSplit } from '../split';

describe('equalSplit', () => {
  it('splits evenly when the total divides cleanly', () => {
    const shares = equalSplit(100000n, ['aman', 'riya', 'karan', 'neha']); // ₹1000 / 4
    expect(shares.aman).toBe(25000n);
    expect(shares.riya).toBe(25000n);
    expect(Object.values(shares).reduce((a, b) => a + b, 0n)).toBe(100000n);
  });

  it('distributes the remainder deterministically and conserves the total', () => {
    const shares = equalSplit(100001n, ['c', 'a', 'b']); // ₹1000.01 / 3 -> remainder 2 paise
    // sorted ids: a, b, c -> first 2 get the extra paisa
    expect(shares.a).toBe(33334n);
    expect(shares.b).toBe(33334n);
    expect(shares.c).toBe(33333n);
    expect(shares.a + shares.b + shares.c).toBe(100001n);
  });

  it('gives the same result regardless of input order (order-independent)', () => {
    const s1 = equalSplit(100001n, ['a', 'b', 'c']);
    const s2 = equalSplit(100001n, ['c', 'b', 'a']);
    expect(s1).toEqual(s2);
  });

  it('rejects an empty participant list', () => {
    expect(() => equalSplit(1000n, [])).toThrow();
  });
});

describe('exactSplit', () => {
  it('accepts allocations that sum exactly to the total', () => {
    const shares = exactSplit(100000n, { aman: 40000, riya: 30000, karan: 20000, neha: 10000 });
    expect(shares.aman).toBe(40000n);
    expect(shares.neha).toBe(10000n);
  });

  it('rejects allocations that do not sum to the total', () => {
    expect(() => exactSplit(100000n, { a: 40000, b: 30000 })).toThrow(/EXACT_SPLIT_MISMATCH/);
  });

  it('rejects a negative share', () => {
    expect(() => exactSplit(0n, { a: -10, b: 10 })).toThrow(/NEGATIVE_SHARE/);
  });
});

describe('computeSplit dispatcher', () => {
  it('routes to equalSplit', () => {
    const shares = computeSplit('equal', 100000n, ['a', 'b']);
    expect(shares.a).toBe(50000n);
  });

  it('routes to exactSplit and requires allocations', () => {
    expect(() => computeSplit('exact', 1000n, ['a'])).toThrow(/MISSING_ALLOCATIONS/);
    const shares = computeSplit('exact', 1000n, [], { a: 600, b: 400 });
    expect(shares.a).toBe(600n);
  });
});
