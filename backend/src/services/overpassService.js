import { cache } from '../utils/cache.js';

const OVERPASS_MIRRORS = [
  'https://overpass.openstreetmap.fr/api/interpreter',
  'https://overpass.osm.ch/api/interpreter',
  'https://overpass-api.de/api/interpreter'
];

/**
 * Executes an Overpass QL query against OpenStreetMap Overpass mirrors
 * with timeout, caching, and automatic fallback.
 */
async function queryOverpass(ql, cacheKey, ttlMs = 10 * 60 * 1000) {
  const cached = cache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  let lastError = null;
  for (const endpoint of OVERPASS_MIRRORS) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
          'User-Agent': 'ZTransit-India/1.0 (Internship Assignment)'
        },
        body: `data=${encodeURIComponent(ql)}`,
        signal: AbortSignal.timeout(18000)
      });

      if (!response.ok) {
        lastError = new Error(`Overpass HTTP ${response.status} from ${endpoint}`);
        continue;
      }

      const text = await response.text();
      if (!text.trim().startsWith('{')) {
        lastError = new Error(`Overpass non-JSON response from ${endpoint}`);
        continue;
      }

      const raw = JSON.parse(text);
      const result = {
        endpoint,
        cached: false,
        raw
      };
      cache.set(cacheKey, result, ttlMs);
      return result;
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('All Overpass API mirrors failed');
}

/**
 * Fetch bus stops inside a city bounding box (optionally filtered by name).
 */
export async function fetchBusStops(city, searchQuery = '', limit = 60) {
  const [south, west, north, east] = city.bbox;
  const cleanSearch = searchQuery.trim();
  const safeRegex = cleanSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const nameFilter = safeRegex ? `["name"~"${safeRegex}",i]` : '["name"]';

  const ql = `
[out:json][timeout:18];
(
  node["highway"="bus_stop"]${nameFilter}(${south},${west},${north},${east});
  node["public_transport"="platform"]["bus"="yes"]${nameFilter}(${south},${west},${north},${east});
);
out body ${limit};
`.trim();

  const cacheKey = `stops:${city.id}:${cleanSearch.toLowerCase()}:${limit}`;
  const { endpoint, cached, raw } = await queryOverpass(ql, cacheKey);

  const seen = new Set();
  const stops = [];
  for (const el of raw.elements || []) {
    if (el.type !== 'node' || !el.lat || !el.lon) continue;
    const name = el.tags?.name || el.tags?.['name:en'] || `Bus Stop #${el.id}`;
    const dedupeKey = `${name.toLowerCase()}_${el.lat.toFixed(4)}_${el.lon.toFixed(4)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    stops.push({
      id: el.id,
      name,
      lat: el.lat,
      lon: el.lon,
      operator: el.tags?.operator || city.agency,
      network: el.tags?.network || null,
      shelter: el.tags?.shelter || null,
      bench: el.tags?.bench || null,
      ref: el.tags?.ref || null
    });
  }

  return {
    stops,
    apiMeta: {
      provider: 'OpenStreetMap Overpass API',
      endpoint,
      auth: 'None (Public Open Data)',
      cached,
      query: ql,
      rawElementCount: (raw.elements || []).length,
      rawSample: (raw.elements || []).slice(0, 5)
    }
  };
}

/**
 * Fetch bus routes (OSM relations with type=route, route=bus) in a city.
 */
export async function fetchBusRoutes(city, searchQuery = '', limit = 30) {
  const [south, west, north, east] = city.bbox;
  const cleanSearch = searchQuery.trim();
  const safeRegex = cleanSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const filterClause = safeRegex
    ? `(
  relation["type"="route"]["route"="bus"]["ref"~"${safeRegex}",i](${south},${west},${north},${east});
  relation["type"="route"]["route"="bus"]["name"~"${safeRegex}",i](${south},${west},${north},${east});
);`
    : `relation["type"="route"]["route"="bus"](${south},${west},${north},${east});`;

  const ql = `
[out:json][timeout:20];
${filterClause}
out tags ${limit};
`.trim();

  const cacheKey = `routes:${city.id}:${cleanSearch.toLowerCase()}:${limit}`;
  const { endpoint, cached, raw } = await queryOverpass(ql, cacheKey);

  const routes = (raw.elements || [])
    .filter((el) => el.type === 'relation')
    .map((el) => ({
      id: el.id,
      ref: el.tags?.ref || 'N/A',
      name: el.tags?.name || `Route ${el.tags?.ref || el.id}`,
      from: el.tags?.from || null,
      to: el.tags?.to || null,
      operator: el.tags?.operator || city.agency,
      network: el.tags?.network || null,
      interval: el.tags?.interval || null,
      openingHours: el.tags?.opening_hours || null
    }));

  return {
    routes,
    apiMeta: {
      provider: 'OpenStreetMap Overpass API',
      endpoint,
      auth: 'None (Public Open Data)',
      cached,
      query: ql,
      rawElementCount: (raw.elements || []).length,
      rawSample: (raw.elements || []).slice(0, 5)
    }
  };
}

/**
 * Fetch detailed stops and geometry for a specific OSM bus route relation.
 */
export async function fetchRouteDetails(relationId) {
  const ql = `
[out:json][timeout:20];
relation(${Number(relationId)});
out body;
node(r);
out body;
`.trim();

  const cacheKey = `route-detail:${relationId}`;
  const { endpoint, cached, raw } = await queryOverpass(ql, cacheKey);

  const elements = raw.elements || [];
  const relation = elements.find((el) => el.type === 'relation');
  const nodeMap = new Map();
  for (const el of elements) {
    if (el.type === 'node') {
      nodeMap.set(el.id, el);
    }
  }

  const orderedStops = [];
  if (relation?.members) {
    for (const m of relation.members) {
      if (m.type === 'node' && nodeMap.has(m.ref)) {
        const node = nodeMap.get(m.ref);
        orderedStops.push({
          id: node.id,
          name: node.tags?.name || `Stop #${node.id}`,
          role: m.role || 'stop',
          lat: node.lat,
          lon: node.lon
        });
      }
    }
  }

  return {
    route: relation
      ? {
          id: relation.id,
          ref: relation.tags?.ref || 'N/A',
          name: relation.tags?.name || `Route ${relation.id}`,
          from: relation.tags?.from || null,
          to: relation.tags?.to || null,
          operator: relation.tags?.operator || null,
          interval: relation.tags?.interval || null,
          openingHours: relation.tags?.opening_hours || null
        }
      : null,
    stops: orderedStops,
    apiMeta: {
      provider: 'OpenStreetMap Overpass API',
      endpoint,
      auth: 'None (Public Open Data)',
      cached,
      query: ql,
      rawElementCount: elements.length,
      rawSample: elements.slice(0, 4)
    }
  };
}

/**
 * Find nearest bus stops around a lat/lon coordinate (used by Journey Planner).
 */
export async function fetchNearbyStops(lat, lon, radiusMeters = 1200, limit = 10) {
  const ql = `
[out:json][timeout:15];
(
  node["highway"="bus_stop"](around:${radiusMeters},${lat},${lon});
  node["public_transport"="platform"]["bus"="yes"](around:${radiusMeters},${lat},${lon});
);
out body ${limit};
`.trim();

  const cacheKey = `nearby:${lat.toFixed(3)}:${lon.toFixed(3)}:${radiusMeters}`;
  const { endpoint, cached, raw } = await queryOverpass(ql, cacheKey);

  const stops = (raw.elements || [])
    .filter((el) => el.type === 'node')
    .map((el) => ({
      id: el.id,
      name: el.tags?.name || `Stop #${el.id}`,
      lat: el.lat,
      lon: el.lon,
      distanceMeters: Math.round(haversineMeters(lat, lon, el.lat, el.lon))
    }))
    .sort((a, b) => a.distanceMeters - b.distanceMeters);

  return {
    stops,
    apiMeta: {
      provider: 'OpenStreetMap Overpass API',
      endpoint,
      auth: 'None (Public Open Data)',
      cached,
      rawElementCount: (raw.elements || []).length
    }
  };
}

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
