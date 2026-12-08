import { describe, it, expect } from 'vitest';
import { buildDemo } from '../demo-data';

/**
 * End-to-end check of the hackathon's sample scenario, run through the real
 * split, balance and settlement code (no numbers are hardcoded in the demo).
 */
describe('Rajasthan Trip demo scenario', () => {
  const demo = buildDemo();
  const person = (name: string) => demo.people.find((p) => p.name === name);
  const expense = (id: string) => demo.expenses.find((e) => e.id === id);

  it('has the route with Ajmer inserted between Jaipur and Pushkar', () => {
    expect(demo.stops.map((s) => s.place_name)).toEqual(['Delhi', 'Jaipur', 'Ajmer', 'Pushkar', 'Udaipur']);
    expect(demo.legs.map((l) => l.mode)).toEqual(['train', 'car', 'car', 'bus']);
  });

  it('does not charge Neha for the hotel or the day 2 dinner', () => {
    expect(expense('hotel')?.shares.map((s) => s.name)).toEqual(['Aman', 'Riya', 'Karan']);
    expect(expense('dinner')?.shares.map((s) => s.name)).toEqual(['Aman', 'Riya', 'Karan']);
    expect(expense('hotel')?.excluded.map((x) => x.name)).toEqual(['Neha']);
  });

  it('includes Neha in the scooter rental after she joined', () => {
    expect(expense('scooter')?.shares.map((s) => s.name)).toEqual(['Aman', 'Riya', 'Karan', 'Neha']);
  });

  it('produces the expected balances', () => {
    expect(person('Aman')).toMatchObject({ direction: 'receives', net: '₹4,900.00' });
    expect(person('Riya')).toMatchObject({ direction: 'pays', net: '₹1,700.00' });
    expect(person('Karan')).toMatchObject({ direction: 'pays', net: '₹2,900.00' });
    expect(person('Neha')).toMatchObject({ direction: 'pays', net: '₹300.00', consumed: '₹300.00' });
  });

  it('settles in the minimum number of payments and balances to zero', () => {
    expect(demo.transfers).toHaveLength(3);
    expect(demo.transfers.every((t) => t.to === 'Aman')).toBe(true);
    expect(demo.conservationOk).toBe(true);
  });

  it('reports the trip totals', () => {
    expect(demo.stats.total).toBe('₹12,600.00');
    expect(demo.stats.expenseCount).toBe(3);
    expect(demo.story).toHaveLength(9);
  });
});
