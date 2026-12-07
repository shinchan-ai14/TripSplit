import { describe, it, expect } from 'vitest';
import { isEligible, defaultEligibleParticipants, resolveParticipants } from '../membership';

// Mirrors the hackathon's own sample scenario: Aman & Riya join Day 1,
// Karan joins Day 2, Neha joins Day 4.
const members = [
  { user_id: 'aman', joined_at: '2026-01-01T00:00:00Z', left_at: null },
  { user_id: 'riya', joined_at: '2026-01-01T00:00:00Z', left_at: null },
  { user_id: 'karan', joined_at: '2026-01-02T00:00:00Z', left_at: null },
  { user_id: 'neha', joined_at: '2026-01-04T10:00:00Z', left_at: null },
];

describe('late joiner eligibility', () => {
  it('excludes members who join after the expense (Jaipur hotel, Day 1)', () => {
    const ids = defaultEligibleParticipants(members, '2026-01-01T12:00:00Z').sort();
    expect(ids).toEqual(['aman', 'riya']);
  });

  it('excludes Neha from the Day 2 dinner (she joins Day 4)', () => {
    const ids = defaultEligibleParticipants(members, '2026-01-02T20:00:00Z').sort();
    expect(ids).toEqual(['aman', 'karan', 'riya']);
  });

  it('includes Neha for an expense after her join time on her join day', () => {
    const ids = defaultEligibleParticipants(members, '2026-01-04T15:00:00Z').sort();
    expect(ids).toEqual(['aman', 'karan', 'neha', 'riya']);
  });

  it('uses actual timestamps, not calendar days: excludes Neha for an expense on her join day but before her join time', () => {
    const ids = defaultEligibleParticipants(members, '2026-01-04T09:00:00Z').sort();
    expect(ids).toEqual(['aman', 'karan', 'riya']);
  });
});

describe('early departure eligibility', () => {
  const leaver = { user_id: 'a', joined_at: '2026-01-01T00:00:00Z', left_at: '2026-01-03T00:00:00Z' };

  it('is eligible before the departure instant', () => {
    expect(isEligible(leaver, '2026-01-02T23:59:59Z')).toBe(true);
  });

  it('is excluded exactly at the departure instant (inclusive boundary)', () => {
    expect(isEligible(leaver, '2026-01-03T00:00:00Z')).toBe(false);
  });

  it('is excluded after departure', () => {
    expect(isEligible(leaver, '2026-01-05T00:00:00Z')).toBe(false);
  });
});

describe('admin historical overrides', () => {
  it('can explicitly include a late joiner in an earlier expense', () => {
    const ids = resolveParticipants(members, '2026-01-01T12:00:00Z', ['neha']).sort();
    expect(ids).toEqual(['aman', 'neha', 'riya']);
  });

  it('can explicitly exclude someone who would otherwise default in', () => {
    const ids = resolveParticipants(members, '2026-01-04T15:00:00Z', [], ['karan']).sort();
    expect(ids).toEqual(['aman', 'neha', 'riya']);
  });
});
