import { describe, it, expect } from 'vitest';
import { displayNameError, normalizeUpi, normalizeUsername, upiError, upiPayLink, usernameError } from '../profile-rules';

describe('usernameError', () => {
  it('accepts letters, numbers, underscores and full stops', () => {
    expect(usernameError('harshit_kumar.13')).toBeNull();
    expect(usernameError('ABC')).toBeNull();
    expect(usernameError('a'.repeat(30))).toBeNull();
  });

  it('rejects anything else', () => {
    expect(usernameError('')).toMatch(/Choose/);
    expect(usernameError('ab')).toMatch(/at least 3/);
    expect(usernameError('a'.repeat(31))).toMatch(/at most 30/);
    for (const bad of ['harshit kumar', 'harshit-kumar', 'harshit@x', 'हर्षित', 'name!', 'a/b']) {
      expect(usernameError(bad)).toMatch(/only letters/);
    }
  });
});

describe('normalizeUsername', () => {
  it('trims spaces and a leading @', () => {
    expect(normalizeUsername('  @harshit ')).toBe('harshit');
    expect(normalizeUsername(42)).toBe('');
  });
});

describe('upiError', () => {
  it('allows an empty value and real UPI IDs', () => {
    expect(upiError('')).toBeNull();
    expect(upiError('harshit@okhdfcbank')).toBeNull();
    expect(upiError('9876543210@ybl')).toBeNull();
    expect(upiError('first.last-1@oksbi')).toBeNull();
  });

  it('rejects values that are not UPI IDs', () => {
    for (const bad of ['harshit', '@okaxis', 'harshit@', 'har shit@ybl', 'a@b', `${'a'.repeat(95)}@okaxis`]) {
      expect(upiError(bad)).not.toBeNull();
    }
  });

  it('trims spaces', () => {
    expect(normalizeUpi('  x1@ybl ')).toBe('x1@ybl');
  });
});

describe('displayNameError', () => {
  it('needs 1 to 60 characters', () => {
    expect(displayNameError('Harshit')).toBeNull();
    expect(displayNameError('')).not.toBeNull();
    expect(displayNameError('a'.repeat(61))).not.toBeNull();
  });
});

describe('upiPayLink', () => {
  it('builds a upi:// link in rupees from paise', () => {
    expect(
      upiPayLink({ upiId: 'aman@okaxis', payeeName: 'Aman', amountMinor: 170000n, currency: 'INR', note: 'Rajasthan Trip' })
    ).toBe('upi://pay?pa=aman@okaxis&pn=Aman&am=1700.00&cu=INR&tn=Rajasthan%20Trip');
  });

  it('returns null for other currencies, bad IDs and zero amounts', () => {
    expect(upiPayLink({ upiId: 'aman@okaxis', payeeName: 'A', amountMinor: 100, currency: 'USD', note: '' })).toBeNull();
    expect(upiPayLink({ upiId: 'not-upi', payeeName: 'A', amountMinor: 100, currency: 'INR', note: '' })).toBeNull();
    expect(upiPayLink({ upiId: 'aman@okaxis', payeeName: 'A', amountMinor: 0, currency: 'INR', note: '' })).toBeNull();
  });
});
