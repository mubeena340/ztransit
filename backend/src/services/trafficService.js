import { cache } from '../utils/cache.js';

const OVERPASS_MIRRORS = [
  'https://overpass.openstreetmap.fr/api/interpreter',
  'https://overpass.osm.ch/api/interpreter',
  'https://overpass-api.de/api/interpreter'
];

/**
 * Fetches live traffic & roadwork data for a city:
 * - Always queries OpenStreetMap Overpass for active road construction/closures (keyless).
 * - Optionally queries TomTom Traffic Flow API when TOMTOM_API_KEY is configured.
 */
export async function fetchTrafficAndRoadworks(city) {
  const [south, west, north, east] = city.bbox;
  const cacheKey = `traffic:${city.id}`;
  const cached = cache.get(cacheKey);
  if (cached) {
    return { ...cached, apiMeta: { ...cached.apiMeta, cached: true } };
  }

  // 1. Keyless OpenStreetMap roadworks & construction zones
  const ql = `
[out:json][timeout:15];
(
  node["highway"="construction"](${south},${west},${north},${east});
  way["highway"="construction"](${south},${west},${north},${east});
);
out center 25;
`.trim();

  let roadworks = [];
  let overpassEndpoint = OVERPASS_MIRRORS[0];

  for (const endpoint of OVERPASS_MIRRORS) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
          'User-Agent': 'ZTransit-India/1.0'
        },
        body: `data=${encodeURIComponent(ql)}`,
        signal: AbortSignal.timeout(15000)
      });
      if (!res.ok) continue;
      const text = await res.text();
      if (!text.trim().startsWith('{')) continue;
      const raw = JSON.parse(text);
      overpassEndpoint = endpoint;
      roadworks = (raw.elements || [])
        .map((el) => {
          const lat = el.lat ?? el.center?.lat;
          const lon = el.lon ?? el.center?.lon;
          if (!lat || !lon) return null;
          return {
            id: el.id,
            name: el.tags?.name || el.tags?.description || 'Road Construction / Disruption Zone',
            lat,
            lon,
            constructionType: el.tags?.construction || 'roadwork'
          };
        })
        .filter(Boolean);
      break;
    } catch {
      // try next mirror
    }
  }

  // 2. Optional TomTom Live Traffic Flow (when TOMTOM_API_KEY is set)
  const tomtomKey = process.env.TOMTOM_API_KEY?.trim();
  let tomtomFlow = null;
  let tomtomTileUrl = null;

  if (tomtomKey) {
    const [clat, clon] = city.center;
    const flowUrl = `https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json?point=${clat},${clon}&key=${encodeURIComponent(tomtomKey)}`;
    try {
      const ttRes = await fetch(flowUrl, { signal: AbortSignal.timeout(10000) });
      if (ttRes.ok) {
        const ttJson = await ttRes.json();
        const seg = ttJson.flowSegmentData;
        if (seg) {
          tomtomFlow = {
            currentSpeedKmh: seg.currentSpeed,
            freeFlowSpeedKmh: seg.freeFlowSpeed,
            confidence: seg.confidence,
            roadClosure: seg.roadClosure,
            congestionRatio: seg.freeFlowSpeed > 0
              ? Number((seg.currentSpeed / seg.freeFlowSpeed).toFixed(2))
              : 1
          };
          tomtomTileUrl = `https://api.tomtom.com/traffic/map/4/tile/flow/relative/{z}/{x}/{y}.png?key=${encodeURIComponent(tomtomKey)}`;
        }
      }
    } catch {
      // ignore TomTom failure, keep Overpass roadworks
    }
  }

  const result = {
    city: city.name,
    roadworks,
    tomtomConfigured: Boolean(tomtomKey),
    tomtomFlow,
    tomtomTileUrl,
    apiMeta: {
      provider: tomtomKey ? 'OSM Overpass + TomTom Traffic API' : 'OpenStreetMap Overpass (Roadworks)',
      endpoint: overpassEndpoint,
      auth: tomtomKey ? 'Overpass (None) + TomTom (API Key)' : 'None (Public Open Data)',
      cached: false,
      roadworksFound: roadworks.length,
      tomtomFlow
    }
  };

  cache.set(cacheKey, result, 5 * 60 * 1000);
  return result;
}
