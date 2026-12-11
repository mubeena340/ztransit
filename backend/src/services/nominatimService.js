import { cache } from '../utils/cache.js';

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';

/**
 * Geocode a place/landmark within an Indian city using OpenStreetMap Nominatim.
 */
export async function geocodePlace(query, city) {
  const clean = query.trim();
  if (!clean) return { places: [], apiMeta: null };

  const fullQuery = `${clean}, ${city.name}, India`;
  const cacheKey = `geo:${fullQuery.toLowerCase()}`;
  const cached = cache.get(cacheKey);
  if (cached) {
    return { ...cached, apiMeta: { ...cached.apiMeta, cached: true } };
  }

  const [south, west, north, east] = city.bbox;
  const candidates = [
    `${clean}, ${city.name}, India`,
    `${clean}, ${city.state}, India`,
    `${clean}, India`
  ];

  let raw = [];
  let usedUrl = '';

  for (const qCandidate of candidates) {
    const params = new URLSearchParams({
      q: qCandidate,
      format: 'jsonv2',
      addressdetails: '1',
      limit: '5',
      countrycodes: 'in',
      viewbox: `${west},${north},${east},${south}`
    });

    const requestUrl = `${NOMINATIM_URL}?${params.toString()}`;
    const response = await fetch(requestUrl, {
      headers: {
        'User-Agent': 'ZTransit-India/1.0 (Internship Assignment)'
      },
      signal: AbortSignal.timeout(12000)
    });

    if (!response.ok) {
      throw new Error(`Nominatim HTTP ${response.status}`);
    }

    const json = await response.json();
    if (json.length > 0) {
      raw = json;
      usedUrl = requestUrl;
      break;
    }
  }

  const places = raw.map((item) => ({
    placeId: item.place_id,
    displayName: item.display_name,
    lat: parseFloat(item.lat),
    lon: parseFloat(item.lon),
    type: item.type
  }));

  const result = {
    places,
    apiMeta: {
      provider: 'OpenStreetMap Nominatim API',
      endpoint: usedUrl || `${NOMINATIM_URL}?q=${encodeURIComponent(fullQuery)}`,
      auth: 'None (User-Agent header required)',
      cached: false,
      rawSample: raw.slice(0, 2)
    }
  };

  cache.set(cacheKey, result, 15 * 60 * 1000);
  return result;
}
