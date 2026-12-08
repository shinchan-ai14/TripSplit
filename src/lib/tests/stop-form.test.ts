import { describe, it, expect } from 'vitest';
import {
  EMPTY_STOP_FORM,
  asTravelMode,
  defaultPosition,
  formatDuration,
  positionOptions,
  sequenceWarning,
  validateStopForm,
  type StopFormValues,
} from '../stop-form';

const trip = { start_date: '2027-01-01', end_date: '2027-01-06' };
const form = (patch: Partial<StopFormValues>): StopFormValues => ({ ...EMPTY_STOP_FORM, placeName: 'Ajmer', ...patch });

describe('validateStopForm', () => {
  it('requires a place name', () => {
    expect(validateStopForm(form({ placeName: '   ' }), trip)).toEqual({ error: 'Enter a place name.' });
  });

  it('rejects times outside the trip dates', () => {
    const before = validateStopForm(form({ arrival: '2026-12-25T10:00' }), trip);
    const after = validateStopForm(form({ departure: '2027-02-01T10:00' }), trip);
    expect(before).toEqual({ error: expect.stringContaining('Arrival must be between') });
    expect(after).toEqual({ error: expect.stringContaining('Departure must be between') });
  });

  it('rejects a departure before the arrival', () => {
    const result = validateStopForm(form({ arrival: '2027-01-03T12:00', departure: '2027-01-03T09:00' }), trip);
    expect(result).toEqual({ error: 'Departure cannot be before arrival.' });
  });

  it('needs both coordinates, each in range', () => {
    expect(validateStopForm(form({ latitude: '26.4' }), trip)).toEqual({ error: expect.stringContaining('both latitude') });
    expect(validateStopForm(form({ latitude: '95', longitude: '74' }), trip)).toEqual({ error: expect.stringContaining('Latitude') });
    expect(validateStopForm(form({ latitude: '26', longitude: 'abc' }), trip)).toEqual({ error: expect.stringContaining('Longitude') });
  });

  it('returns trimmed values ready to save', () => {
    const result = validateStopForm(
      form({ placeName: '  Ajmer ', address: ' Dargah Bazaar ', latitude: '26.45', longitude: '74.64', arrival: '2027-01-03T11:00' }),
      trip
    );
    if ('error' in result) throw new Error(result.error);
    expect(result.payload).toMatchObject({ placeName: 'Ajmer', address: 'Dargah Bazaar', latitude: 26.45, longitude: 74.64, departureAt: null });
    expect(result.payload.arrivalAt).toMatch(/^2027-01-03T/);
  });
});

describe('itinerary helpers', () => {
  it('formats stay lengths', () => {
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(90)).toBe('1 h 30 min');
    expect(formatDuration(2 * 1440 + 180)).toBe('2 days 3 h');
  });

  it('warns when a stop starts before the previous one ends', () => {
    const stops = [
      { place_name: 'Jaipur', arrival_at: '2027-01-01T14:00:00Z', departure_at: '2027-01-03T09:00:00Z' },
      { place_name: 'Ajmer', arrival_at: '2027-01-02T12:00:00Z', departure_at: null },
    ];
    expect(sequenceWarning(stops, 1)).toMatch(/before leaving Jaipur/);
    expect(sequenceWarning(stops, 0)).toBeNull();
  });

  it('offers every insertion point and defaults to just before the destination', () => {
    const stops = [
      { id: 'delhi', place_name: 'Delhi' },
      { id: 'jaipur', place_name: 'Jaipur' },
      { id: 'udaipur', place_name: 'Udaipur' },
    ];
    expect(positionOptions(stops).map((o) => o.value)).toEqual(['start', 'delhi', 'jaipur', 'end']);
    expect(defaultPosition(stops)).toBe('jaipur');
    expect(defaultPosition([])).toBe('end');
  });

  it('only accepts known travel modes', () => {
    expect(asTravelMode('train')).toBe('train');
    expect(asTravelMode('rocket')).toBe('car');
  });
});
