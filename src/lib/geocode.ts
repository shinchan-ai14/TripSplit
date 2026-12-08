/**
 * Optional map coordinates from OpenStreetMap's free place search. The
 * itinerary works without coordinates, so callers treat every failure as
 * "no result" and let the user type them or leave them empty.
 */
export interface Coordinates {
  latitude: number;
  longitude: number;
}

const ENDPOINT = 'https://nominatim.openstreetmap.org/search';

/** Coordinates for a place, `null` when nothing matches. Throws when the service is unreachable. */
export async function geocodePlace(query: string, fetcher: typeof fetch = fetch): Promise<Coordinates | null> {
  const q = query.trim();
  if (!q) return null;
  const res = await fetcher(`${ENDPOINT}?format=json&limit=1&q=${encodeURIComponent(q)}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`Place search failed (${res.status})`);
  const results = (await res.json()) as { lat?: string; lon?: string }[];
  const hit = results[0];
  if (!hit?.lat || !hit.lon) return null;
  const latitude = Number(hit.lat);
  const longitude = Number(hit.lon);
  return Number.isFinite(latitude) && Number.isFinite(longitude) ? { latitude, longitude } : null;
}
