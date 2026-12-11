import { Router } from 'express';
import { CITIES, getCityConfig } from '../config/cities.js';
import {
  fetchBusStops,
  fetchBusRoutes,
  fetchRouteDetails,
  fetchNearbyStops
} from '../services/overpassService.js';
import { geocodePlace } from '../services/nominatimService.js';
import { calculateOsrmRoute } from '../services/osrmService.js';
import { fetchTransitlandRoutes } from '../services/transitlandService.js';
import { fetchLiveTrackingStatus } from '../services/delhiOtdService.js';
import {
  searchGtfsStops,
  searchGtfsRoutes,
  getGtfsRouteDetails,
  getGtfsTripStops,
  getGtfsStopDepartures,
  findDirectBusOptions,
  findBestGtfsStopMatch
} from '../services/gtfsService.js';
import { fetchTrafficAndRoadworks } from '../services/trafficService.js';

const router = Router();

/**
 * GET /api/cities
 * List all supported Indian cities and their transit agency metadata.
 */
router.get('/cities', (_req, res) => {
  const list = Object.values(CITIES).map((c) => ({
    ...c,
    transitlandConfigured: Boolean(process.env.TRANSITLAND_API_KEY?.trim()),
    delhiOtdConfigured: Boolean(process.env.DELHI_OTD_API_KEY?.trim())
  }));
  res.json({ count: list.length, cities: list });
});

/**
 * GET /api/stops?city=chennai&q=adyar&limit=60
 * Fetch real bus stops from OpenStreetMap Overpass API.
 */
router.get('/stops', async (req, res, next) => {
  try {
    const city = getCityConfig(req.query.city);
    if (!city) {
      return res.status(400).json({ error: 'Unsupported city. Check /api/cities.' });
    }
    const q = String(req.query.q || '');
    const limit = Math.min(Math.max(parseInt(req.query.limit || '60', 10) || 60, 1), 150);

    try {
      const gtfsData = await searchGtfsStops(city, q, limit);
      return res.json({ city: city.name, count: gtfsData.stops.length, ...gtfsData });
    } catch (_gtfsErr) {
      const data = await fetchBusStops(city, q, limit);
      return res.json({ city: city.name, count: data.stops.length, ...data });
    }
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/routes?city=chennai&q=21G&limit=30
 * Fetch real bus routes from Overpass API (+ optional Transitland GTFS routes).
 */
router.get('/routes', async (req, res, next) => {
  try {
    const city = getCityConfig(req.query.city);
    if (!city) {
      return res.status(400).json({ error: 'Unsupported city. Check /api/cities.' });
    }
    const q = String(req.query.q || '');
    const limit = Math.min(Math.max(parseInt(req.query.limit || '40', 10) || 40, 1), 100);

    const [gtfsPrimary, transitlandData] = await Promise.all([
      searchGtfsRoutes(city, q, limit).catch(() => null),
      fetchTransitlandRoutes(city, q).catch((err) => ({
        configured: true,
        error: err.message,
        routes: []
      }))
    ]);

    if (gtfsPrimary) {
      return res.json({
        city: city.name,
        count: gtfsPrimary.routes.length,
        totalAvailable: gtfsPrimary.totalAvailable,
        routes: gtfsPrimary.routes,
        gtfsRoutes: transitlandData.routes || [],
        gtfsConfigured: transitlandData.configured,
        gtfsMessage: transitlandData.message || null,
        apiMeta: gtfsPrimary.apiMeta,
        gtfsApiMeta: transitlandData.apiMeta || null
      });
    }

    const overpassData = await fetchBusRoutes(city, q, limit);
    res.json({
      city: city.name,
      count: overpassData.routes.length,
      routes: overpassData.routes,
      gtfsRoutes: transitlandData.routes || [],
      gtfsConfigured: transitlandData.configured,
      gtfsMessage: transitlandData.message || null,
      apiMeta: overpassData.apiMeta,
      gtfsApiMeta: transitlandData.apiMeta || null
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/routes/:routeId?city=chennai
 * Fetch ordered stops and real schedule departures for a GTFS route or OSM relation.
 */
router.get('/routes/:routeId', async (req, res, next) => {
  try {
    const city = getCityConfig(req.query.city);
    const routeId = req.params.routeId;
    const nowMins = req.query.nowMins !== undefined ? parseInt(req.query.nowMins, 10) : null;
    const direction = req.query.direction ? String(req.query.direction) : null;

    if (city) {
      const gtfsDetail = await getGtfsRouteDetails(
        city,
        routeId,
        Number.isFinite(nowMins) ? nowMins : null,
        direction
      ).catch(() => null);
      if (gtfsDetail) {
        return res.json(gtfsDetail);
      }
    }

    const relationId = Number(routeId);
    if (!Number.isFinite(relationId) || relationId <= 0) {
      return res.status(404).json({ error: 'Route not found in GTFS or OpenStreetMap' });
    }
    const data = await fetchRouteDetails(relationId);
    if (!data.route) {
      return res.status(404).json({ error: 'Route not found in OpenStreetMap' });
    }
    res.json(data);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/trips/:tripId?city=chennai
 * Fetch ordered stops & timings for a specific GTFS trip.
 */
router.get('/trips/:tripId', async (req, res, next) => {
  try {
    const city = getCityConfig(req.query.city);
    if (!city) {
      return res.status(400).json({ error: 'Unsupported city.' });
    }
    const data = await getGtfsTripStops(city, req.params.tripId);
    if (!data) {
      return res.status(404).json({ error: 'Trip not found' });
    }
    res.json(data);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/stops/:stopId/departures?city=chennai&nowMins=930
 * Fetch all bus routes & upcoming departures passing through a specific stop.
 */
router.get('/stops/:stopId/departures', async (req, res, next) => {
  try {
    const city = getCityConfig(req.query.city);
    if (!city) {
      return res.status(400).json({ error: 'Unsupported city.' });
    }
    const nowMins = req.query.nowMins !== undefined ? parseInt(req.query.nowMins, 10) : null;
    const data = await getGtfsStopDepartures(
      city,
      req.params.stopId,
      Number.isFinite(nowMins) ? nowMins : null
    );
    if (!data) {
      return res.status(404).json({ error: 'Stop not found' });
    }
    res.json(data);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/geocode?city=chennai&q=T+Nagar
 * Geocode places/landmarks in India using Nominatim.
 */
router.get('/geocode', async (req, res, next) => {
  try {
    const city = getCityConfig(req.query.city);
    if (!city) {
      return res.status(400).json({ error: 'Unsupported city.' });
    }
    const q = String(req.query.q || '');
    if (!q.trim()) {
      return res.status(400).json({ error: 'Query parameter q is required.' });
    }
    const data = await geocodePlace(q, city);
    res.json({ city: city.name, ...data });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/journey?city=chennai&from=Central+Station&to=Adyar
 * Full multi-API journey calculator:
 *   1) Nominatim geocodes origin & destination
 *   2) Overpass finds nearest bus stops to both points
 *   3) OSRM calculates real road path, distance & travel time
 */
router.get('/journey', async (req, res, next) => {
  try {
    const city = getCityConfig(req.query.city);
    if (!city) {
      return res.status(400).json({ error: 'Unsupported city.' });
    }
    const fromQuery = String(req.query.from || '').trim();
    const toQuery = String(req.query.to || '').trim();
    const fromLat = parseFloat(req.query.fromLat);
    const fromLon = parseFloat(req.query.fromLon);
    const hasFromCoords = Number.isFinite(fromLat) && Number.isFinite(fromLon);

    if ((!fromQuery && !hasFromCoords) || !toQuery) {
      return res.status(400).json({ error: 'Both origin (text or GPS) and destination are required.' });
    }

    const [fromGtfs, toGtfs] = await Promise.all([
      hasFromCoords ? Promise.resolve(null) : findBestGtfsStopMatch(city, fromQuery),
      findBestGtfsStopMatch(city, toQuery)
    ]);

    const [fromGeo, toGeo] = await Promise.all([
      hasFromCoords
        ? Promise.resolve({
            places: [{ displayName: fromQuery || 'My Current Location', lat: fromLat, lon: fromLon }],
            apiMeta: { provider: 'Browser Geolocation API', auth: 'User Permission', cached: false }
          })
        : fromGtfs
          ? Promise.resolve({
              places: [{ displayName: `${fromGtfs.name} (${city.name})`, lat: fromGtfs.lat, lon: fromGtfs.lon }],
              apiMeta: { provider: 'India_GTFS Stop Lookup', auth: 'None', cached: true }
            })
          : geocodePlace(fromQuery, city),
      toGtfs
        ? Promise.resolve({
            places: [{ displayName: `${toGtfs.name} (${city.name})`, lat: toGtfs.lat, lon: toGtfs.lon }],
            apiMeta: { provider: 'India_GTFS Stop Lookup', auth: 'None', cached: true }
          })
        : geocodePlace(toQuery, city)
    ]);

    const origin = fromGeo.places[0];
    const destination = toGeo.places[0];
    if (!origin || !destination) {
      return res.status(404).json({
        error: `Could not geocode ${!origin ? `"${fromQuery}"` : `"${toQuery}"`} in ${city.name}. Try a well-known landmark or area name.`
      });
    }

    const [originStopsRes, destStopsRes, osrmRes, busOptions, trafficRes] = await Promise.all([
      fetchNearbyStops(origin.lat, origin.lon, 1500, 6),
      fetchNearbyStops(destination.lat, destination.lon, 1500, 6),
      calculateOsrmRoute(origin, destination),
      findDirectBusOptions(city, origin, destination).catch(() => ({ directBuses: [], transferJourneys: [] })),
      fetchTrafficAndRoadworks(city).catch(() => ({ roadworks: [] }))
    ]);

    const directBuses = busOptions?.directBuses || [];
    const transferJourneys = busOptions?.transferJourneys || [];

    const roadworks = trafficRes?.roadworks || [];
    const segments = (osrmRes.segments || []).map((seg) => {
      const mid = seg.polyline[Math.floor(seg.polyline.length / 2)];
      const nearRoadwork = mid
        ? roadworks.find((rw) => approxMeters(mid[0], mid[1], rw.lat, rw.lon) <= 500)
        : null;
      if (nearRoadwork) {
        return { ...seg, level: 'heavy', roadwork: nearRoadwork.name };
      }
      return seg;
    });

    const heavySegments = segments.filter((s) => s.level === 'heavy');
    const moderateSegments = segments.filter((s) => s.level === 'moderate');
    const smoothSegments = segments.filter((s) => s.level === 'smooth');

    const busTravelMinutes = Math.max(5, Math.round((osrmRes.durationSeconds / 60) * 1.35));

    res.json({
      city: city.name,
      origin,
      destination,
      directBuses,
      transferJourneys,
      boardingStops: originStopsRes.stops,
      alightingStops: destStopsRes.stops,
      route: {
        distanceMeters: osrmRes.distanceMeters,
        distanceKm: Number((osrmRes.distanceMeters / 1000).toFixed(2)),
        drivingDurationMinutes: Math.round(osrmRes.durationSeconds / 60),
        estimatedBusMinutes: busTravelMinutes,
        polyline: osrmRes.polyline,
        segments,
        trafficSummary: {
          heavyCount: heavySegments.length,
          moderateCount: moderateSegments.length,
          smoothCount: smoothSegments.length,
          hotspots: Array.from(new Set(heavySegments.map((s) => s.road).filter((r) => r && r !== 'Unnamed road'))).slice(0, 5),
          tomtomTileUrl: trafficRes?.tomtomTileUrl || null
        },
        steps: osrmRes.steps
      },
      apiMeta: {
        pipeline: [
          fromGeo.apiMeta,
          originStopsRes.apiMeta,
          osrmRes.apiMeta
        ].filter(Boolean)
      }
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/live?city=delhi
 * Returns live bus tracking availability & real-time feed status.
 */
router.get('/live', async (req, res, next) => {
  try {
    const city = getCityConfig(req.query.city);
    if (!city) {
      return res.status(400).json({ error: 'Unsupported city.' });
    }
    const data = await fetchLiveTrackingStatus(city);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/traffic?city=chennai
 * Returns OSM Overpass roadworks/construction zones and optional TomTom live traffic flow.
 */
router.get('/traffic', async (req, res, next) => {
  try {
    const city = getCityConfig(req.query.city);
    if (!city) {
      return res.status(400).json({ error: 'Unsupported city.' });
    }
    const data = await fetchTrafficAndRoadworks(city);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

function approxMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default router;
