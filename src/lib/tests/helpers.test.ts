import { describe, it, expect, vi } from 'vitest';
import { geocodePlace } from '../geocode';
import { FORMER_MEMBER, memberName, memberNamer } from '../members';
import { isUuid } from '../validations';

function fakeFetch(body: unknown, ok = true, status = 200) {
  return vi.fn(async () => ({ ok, status, json: async () => body }) as Response) as unknown as typeof fetch;
}

describe('geocodePlace', () => {
  it('returns coordinates for the first match', async () => {
    const fetcher = fakeFetch([{ lat: '26.4499', lon: '74.6399' }]);
    await expect(geocodePlace('Ajmer', fetcher)).resolves.toEqual({ latitude: 26.4499, longitude: 74.6399 });
  });

  it('returns null when nothing matches or the query is empty', async () => {
    await expect(geocodePlace('Nowhere', fakeFetch([]))).resolves.toBeNull();
    const fetcher = fakeFetch([]);
    await expect(geocodePlace('  ', fetcher)).resolves.toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('throws when the service fails, so the caller can fall back', async () => {
    await expect(geocodePlace('Ajmer', fakeFetch([], false, 503))).rejects.toThrow('503');
  });
});

describe('member names', () => {
  const members = [
    { user_id: 'a', profile: { display_name: 'Aman' } },
    { user_id: 'b', profile: { display_name: '  ' } },
    { user_id: 'c', profile: null },
  ];

  it('finds names and falls back for missing or blank ones', () => {
    expect(memberName(members, 'a')).toBe('Aman');
    expect(memberName(members, 'b')).toBe(FORMER_MEMBER);
    expect(memberName(members, 'zzz', 'Someone')).toBe('Someone');
  });

  it('builds a reusable lookup', () => {
    const nameOf = memberNamer(members);
    expect(nameOf('a')).toBe('Aman');
    expect(nameOf('c')).toBe(FORMER_MEMBER);
  });
});

describe('isUuid', () => {
  it('accepts database ids and rejects anything else', () => {
    expect(isUuid('3f1c2b9e-8d7a-4c6b-9e5f-1a2b3c4d5e6f')).toBe(true);
    expect(isUuid('not-a-uuid')).toBe(false);
    expect(isUuid("1' OR '1'='1")).toBe(false);
    expect(isUuid(42)).toBe(false);
    expect(isUuid(undefined)).toBe(false);
  });
});
