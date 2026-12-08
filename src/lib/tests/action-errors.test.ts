import { describe, it, expect, vi } from 'vitest';
import { ActionError, cleanDbError, firstIssue, runSafely } from '../action-errors';
import { generateJoinCode, JOIN_CODE_PATTERN } from '../join-code';

describe('cleanDbError', () => {
  it('keeps the readable part of our own database messages', () => {
    expect(cleanDbError('STOP_OUTSIDE_TRIP: arrival must be between 1 Jan 2027 and 5 Jan 2027 (the trip dates)')).toBe(
      'Arrival must be between 1 Jan 2027 and 5 Jan 2027 (the trip dates).'
    );
    expect(cleanDbError('TRIP_CLOSED: this trip is closed.')).toBe('This trip is closed.');
  });

  it('never leaks table or constraint names', () => {
    const msg = cleanDbError('new row for relation "expenses" violates check constraint "expenses_amount_max"');
    expect(msg).not.toContain('expenses_amount_max');
    expect(msg).toMatch(/not allowed/);
    expect(cleanDbError('new row violates row-level security policy for table "trips"')).toBe(
      'You do not have permission to do that.'
    );
    expect(cleanDbError('duplicate key value violates unique constraint')).toMatch(/at the same time/);
  });

  it('falls back to a generic message', () => {
    expect(cleanDbError(undefined)).toBe('Something went wrong. Please try again.');
    expect(cleanDbError('connection reset by peer')).toBe('Something went wrong. Please try again.');
  });
});

describe('firstIssue', () => {
  it('returns the first validation message', () => {
    expect(firstIssue({ issues: [{ message: 'Enter a title' }, { message: 'Other' }] })).toBe('Enter a title');
    expect(firstIssue({ issues: [] })).toBe('Check the form and try again.');
  });
});

describe('runSafely', () => {
  it('returns the result when nothing goes wrong', async () => {
    await expect(runSafely(async () => ({ success: true }))).resolves.toEqual({ success: true });
  });

  it('shows ActionError messages as they are', async () => {
    await expect(
      runSafely(async () => {
        throw new ActionError('Only a trip admin can do that.');
      })
    ).resolves.toEqual({ error: 'Only a trip admin can do that.' });
  });

  it('hides unexpected errors behind a generic message', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(
      runSafely(async () => {
        throw new Error('secret stack detail');
      })
    ).resolves.toEqual({ error: 'Something went wrong. Please try again.' });
    spy.mockRestore();
  });
});

describe('generateJoinCode', () => {
  it('produces readable codes in the expected format', () => {
    for (let i = 0; i < 200; i++) expect(generateJoinCode()).toMatch(JOIN_CODE_PATTERN);
  });

  it('does not repeat across many codes', () => {
    const codes = new Set(Array.from({ length: 5000 }, generateJoinCode));
    expect(codes.size).toBe(5000);
  });

  it('never uses easily confused characters', () => {
    const joined = Array.from({ length: 500 }, generateJoinCode).join('');
    expect(joined).not.toMatch(/[01OI]/);
  });
});
