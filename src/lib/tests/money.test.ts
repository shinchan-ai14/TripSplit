import { describe, it, expect } from 'vitest';
import { decimalToMinorUnits, minorUnitsToDecimal, formatMoney } from '../money';

describe('money utilities', () => {
  it('converts whole-rupee amounts to paise', () => {
    expect(decimalToMinorUnits('9000').toString()).toBe('900000');
  });

  it('converts fractional amounts without floating point error', () => {
    expect(decimalToMinorUnits('250.50').toString()).toBe('25050');
    expect(decimalToMinorUnits('0.1').toString()).toBe('10');
    expect(decimalToMinorUnits('0.2').toString()).toBe('20');
    // the classic float bug: 0.1 + 0.2 !== 0.3 in IEEE754 — must be exact here
    expect((decimalToMinorUnits('0.1') + decimalToMinorUnits('0.2')).toString()).toBe('30');
  });

  it('rejects malformed input', () => {
    expect(() => decimalToMinorUnits('abc')).toThrow();
    expect(() => decimalToMinorUnits('12.345')).toThrow();
  });

  it('round-trips minor units back to decimal', () => {
    expect(minorUnitsToDecimal(25050n)).toBe('250.50');
    expect(minorUnitsToDecimal(-1230n)).toBe('-12.30');
  });

  it('formats currency with symbol and thousands separators', () => {
    expect(formatMoney(490000n, 'INR')).toBe('₹4,900.00');
    expect(formatMoney(-170000n, 'INR')).toBe('-₹1,700.00');
  });
});
