import { cache } from '../utils/cache.js';

const TRANSITLAND_BASE = 'https://transit.land/api/v2/rest';

/**
 * Optional Transitland v2 GTFS integration.
 * Activates when TRANSITLAND_API_KEY is provided in backend/.env.
 */
export async function fetchTransitlandRoutes(city, searchQuery = '') {
  const apiKey = process.env.TRANSITLAND_API_KEY?.trim();
  if (!apiKey) {
    return {
      configured: false,
      routes: [],
      message: 'TRANSITLAND_API_KEY not set. Add a free Explorer key from transit.land to enable GTFS schedule/operator lookups.',
      apiMeta: {
        provider: 'Transitland v2 API',
        endpoint: `${TRANSITLAND_BASE}/routes`,
        auth: 'apikey query param / header (Not configured)',
        configured: false
      }
    };
  }

  const [lat, lon] = city.center;
  const cacheKey = `tl-routes:${city.id}:${searchQuery.toLowerCase()}`;
  const cached = cache.get(cacheKey);
  if (cached) {
    return { ...cached, apiMeta: { ...cached.apiMeta, cached: true } };
  }

  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
    radius: '20000',
    limit: '25',
    apikey: apiKey
  });
  if (searchQuery.trim()) {
    params.set('search', searchQuery.trim());
  }

  const requestUrl = `${TRANSITLAND_BASE}/routes?${params.toString()}`;
  const response = await fetch(requestUrl, {
    signal: AbortSignal.timeout(12000)
  });

  if (!response.ok) {
    throw new Error(`Transitland HTTP ${response.status}`);
  }

  const raw = await response.json();
  const routes = (raw.routes || []).map((r) => ({
    onestopId: r.onestop_id,
    shortName: r.route_short_name || 'N/A',
    longName: r.route_long_name || r.route_short_name || 'Unnamed GTFS Route',
    routeType: r.route_type,
    agencyName: r.agency?.agency_name || city.agency
  }));

  const result = {
    configured: true,
    routes,
    apiMeta: {
      provider: 'Transitland v2 API',
      endpoint: `${TRANSITLAND_BASE}/routes?lat=${lat}&lon=${lon}&radius=20000&apikey=***`,
      auth: 'apikey query parameter',
      configured: true,
      cached: false,
      rawCount: routes.length,
      rawSample: (raw.routes || []).slice(0, 3)
    }
  };

  cache.set(cacheKey, result, 10 * 60 * 1000);
  return result;
}
