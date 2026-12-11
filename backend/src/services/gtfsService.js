import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import AdmZip from 'adm-zip';

const INDIA_GTFS_RAW_BASE = 'https://raw.githubusercontent.com/reclaimchennai/India_GTFS/main';
const CACHE_DIR =
  process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME
    ? path.join(os.tmpdir(), 'ztransit_gtfs_cache')
    : path.resolve(process.cwd(), '.gtfs_cache');

// In-memory parsed GTFS index per cityId
const cityGtfsCache = new Map();
const inFlightLoads = new Map();

/**
 * Simple RFC-4180 CSV line parser handling quoted commas.
 */
function parseCsvLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

function parseCsvText(text) {
  const lines = text.split(/\r?\n/);
  if (lines.length === 0) return [];
  const headers = parseCsvLine(lines[0].replace(/^\uFEFF/, '')).map((h) => h.trim());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const cols = parseCsvLine(line);
    const obj = {};
    for (let j = 0; j < headers.length; j++) {
      obj[headers[j]] = (cols[j] ?? '').trim();
    }
    rows.push(obj);
  }
  return rows;
}

async function getZipBuffer(city) {
  if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  }
  const localZip = path.join(CACHE_DIR, `${city.id}.zip`);
  if (fs.existsSync(localZip)) {
    return { buffer: fs.readFileSync(localZip), fromDisk: true };
  }

  const url = `${INDIA_GTFS_RAW_BASE}/${city.gtfsFeedPath}`;
  const response = await fetch(url, {
    headers: { 'User-Agent': 'ZTransit-India/1.0' },
    signal: AbortSignal.timeout(30000)
  });

  if (!response.ok) {
    throw new Error(`India_GTFS HTTP ${response.status} for ${url}`);
  }

  const arrayBuf = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuf);
  fs.writeFileSync(localZip, buffer);
  return { buffer, fromDisk: false };
}

/**
 * Loads and indexes a city's GTFS feed (routes, stops, and zip handle for trips/stop_times).
 */
export async function loadCityGtfs(city) {
  if (!city.gtfsFeedPath) return null;
  if (cityGtfsCache.has(city.id)) {
    const entry = cityGtfsCache.get(city.id);
    entry.cached = true;
    return entry;
  }
  if (inFlightLoads.has(city.id)) {
    return inFlightLoads.get(city.id);
  }

  const promise = (async () => {
    const { buffer, fromDisk } = await getZipBuffer(city);
    const zip = new AdmZip(buffer);

    const routesEntry = zip.getEntry('routes.txt');
    const stopsEntry = zip.getEntry('stops.txt');

    const rawRoutes = routesEntry ? parseCsvText(routesEntry.getData().toString('utf8')) : [];
    const rawStops = stopsEntry ? parseCsvText(stopsEntry.getData().toString('utf8')) : [];

    const routes = rawRoutes.map((r) => ({
      id: r.route_id,
      ref: r.route_short_name || r.route_id,
      name: r.route_long_name || r.route_short_name || `Route ${r.route_id}`,
      operator: city.agency,
      routeType: r.route_type || '3',
      source: 'GTFS'
    }));

    const stopsMap = new Map();
    const stops = [];
    for (const s of rawStops) {
      const lat = parseFloat(s.stop_lat);
      const lon = parseFloat(s.stop_lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const stopObj = {
        id: s.stop_id,
        name: s.stop_name || `Stop ${s.stop_id}`,
        lat,
        lon,
        operator: city.agency,
        code: s.stop_code || null,
        source: 'GTFS'
      };
      stops.push(stopObj);
      stopsMap.set(s.stop_id, stopObj);
    }

    const index = {
      cityId: city.id,
      feedUrl: `${INDIA_GTFS_RAW_BASE}/${city.gtfsFeedPath}`,
      fromDisk,
      routes,
      stops,
      stopsMap,
      zip,
      tripsByRoute: null // lazily indexed on first route detail request
    };

    cityGtfsCache.set(city.id, { ...index, cached: false });
    return cityGtfsCache.get(city.id);
  })();

  inFlightLoads.set(city.id, promise);
  try {
    return await promise;
  } finally {
    inFlightLoads.delete(city.id);
  }
}

export async function searchGtfsStops(city, query = '', limit = 60) {
  const data = await loadCityGtfs(city);
  const q = query.trim().toLowerCase();

  let matched = data.stops;
  if (q) {
    matched = data.stops.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        String(s.id).toLowerCase().includes(q) ||
        (s.code && s.code.toLowerCase().includes(q))
    );
    // Phonetic/fuzzy fallback (e.g. "Paris" -> "Parrys", "Madavaram" -> "Madhavaram")
    if (matched.length === 0 && q.length >= 4) {
      const norm = (str) =>
        str
          .toLowerCase()
          .replace(/h/g, '')
          .replace(/y/g, 'i')
          .replace(/([a-z])\1+/g, '$1')
          .replace(/[^a-z0-9]/g, '');
      const qNorm = norm(q);
      matched = data.stops.filter((s) => norm(s.name).includes(qNorm));
    }
  }

  return {
    stops: matched.slice(0, limit),
    totalAvailable: matched.length,
    apiMeta: {
      provider: 'India_GTFS Open Data (reclaimchennai/India_GTFS)',
      endpoint: data.feedUrl,
      auth: 'None (Public Open GTFS)',
      cached: data.cached || data.fromDisk,
      totalStopsInFeed: data.stops.length,
      rawSample: matched.slice(0, 5)
    }
  };
}

export async function searchGtfsRoutes(city, query = '', limit = 40) {
  const data = await loadCityGtfs(city);
  const q = query.trim().toLowerCase();

  let matched = data.routes;
  if (q) {
    // Prioritize exact or prefix matches on bus number (e.g. "21G")
    const exact = [];
    const prefix = [];
    const partial = [];
    for (const r of data.routes) {
      const ref = r.ref.toLowerCase();
      const name = r.name.toLowerCase();
      if (ref === q) exact.push(r);
      else if (ref.startsWith(q)) prefix.push(r);
      else if (ref.includes(q) || name.includes(q)) partial.push(r);
    }
    matched = [...exact, ...prefix, ...partial];
  }

  return {
    routes: matched.slice(0, limit),
    totalAvailable: matched.length,
    apiMeta: {
      provider: 'India_GTFS Open Data (reclaimchennai/India_GTFS)',
      endpoint: data.feedUrl,
      auth: 'None (Public Open GTFS)',
      cached: data.cached || data.fromDisk,
      totalRoutesInFeed: data.routes.length,
      rawSample: matched.slice(0, 5)
    }
  };
}

/**
 * Returns ordered stops and real scheduled departures from trips.txt + stop_times.txt
 * grouped by direction for a specific GTFS route_id.
 */
export async function getGtfsRouteDetails(city, routeId, nowMinsParam = null, directionParam = null) {
  const data = await loadCityGtfs(city);
  const route = data.routes.find((r) => String(r.id) === String(routeId));
  if (!route) return null;

  // Lazy-index trips.txt on first route detail lookup
  if (!data.tripsByRoute) {
    const tripsEntry = data.zip.getEntry('trips.txt');
    const tripsByRoute = new Map();
    const tripMeta = new Map();
    if (tripsEntry) {
      const lines = tripsEntry.getData().toString('utf8').split(/\r?\n/);
      const headers = parseCsvLine((lines[0] || '').replace(/^\uFEFF/, '')).map((h) => h.trim());
      const rIdx = headers.indexOf('route_id');
      const tIdx = headers.indexOf('trip_id');
      const hIdx = headers.indexOf('trip_headsign');
      const dIdx = headers.indexOf('direction_id');
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        const cols = parseCsvLine(line);
        const rid = (cols[rIdx] || '').trim();
        const tid = (cols[tIdx] || '').trim();
        if (!rid || !tid) continue;
        const meta = {
          tripId: tid,
          routeId: rid,
          headsign: hIdx >= 0 ? (cols[hIdx] || '').trim() : '',
          directionId: dIdx >= 0 && cols[dIdx]?.trim() !== '' ? cols[dIdx].trim() : '0'
        };
        if (!tripsByRoute.has(rid)) tripsByRoute.set(rid, []);
        tripsByRoute.get(rid).push(meta);
        tripMeta.set(tid, meta);
      }
    }
    data.tripsByRoute = tripsByRoute;
    data.tripMeta = tripMeta;
  }

  const trips = data.tripsByRoute.get(String(route.id)) || [];
  const allRouteTripIds = new Set(trips.map((t) => t.tripId));
  const tripToDir = new Map(trips.map((t) => [t.tripId, t.directionId]));

  const stopTimesEntry = data.zip.getEntry('stop_times.txt');
  const tripStopsMap = new Map();

  if (stopTimesEntry && allRouteTripIds.size > 0) {
    const rawText = stopTimesEntry.getData().toString('utf8');
    const lines = rawText.split(/\r?\n/);
    const headers = parseCsvLine((lines[0] || '').replace(/^\uFEFF/, '')).map((h) => h.trim());
    const tIdx = headers.indexOf('trip_id');
    const arrIdx = headers.indexOf('arrival_time');
    const depIdx = headers.indexOf('departure_time');
    const sIdx = headers.indexOf('stop_id');
    const seqIdx = headers.indexOf('stop_sequence');

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const firstComma = line.indexOf(',');
      const maybeTripId = tIdx === 0 && firstComma > 0 ? line.slice(0, firstComma).trim() : null;
      if (maybeTripId && !allRouteTripIds.has(maybeTripId)) continue;

      const cols = parseCsvLine(line);
      const tid = (cols[tIdx] || '').trim();
      if (!allRouteTripIds.has(tid)) continue;

      const seq = parseInt(cols[seqIdx] || '0', 10);
      const dep = (cols[depIdx] || '').trim();
      const arr = (cols[arrIdx] || '').trim();
      const stopId = (cols[sIdx] || '').trim();

      if (!tripStopsMap.has(tid)) tripStopsMap.set(tid, []);
      tripStopsMap.get(tid).push({ seq, stopId, dep, arr });
    }
  }

  // Group trips by direction (using direction_id or inferred origin->dest if all direction_id are same)
  const dirGroups = new Map();
  for (const [tid, stList] of tripStopsMap.entries()) {
    stList.sort((a, b) => a.seq - b.seq);
    if (stList.length === 0) continue;
    const firstStop = data.stopsMap.get(stList[0].stopId);
    const lastStop = data.stopsMap.get(stList[stList.length - 1].stopId);
    const rawDir = tripToDir.get(tid) || '0';
    // Group by rawDir if multiple exist, else by corridor endpoints
    const key = new Set(trips.map((t) => t.directionId)).size > 1
      ? rawDir
      : `${firstStop?.name || ''}->${lastStop?.name || ''}`;

    if (!dirGroups.has(key)) {
      dirGroups.set(key, {
        directionId: key,
        from: firstStop?.name || 'Origin',
        to: lastStop?.name || 'Destination',
        trips: []
      });
    }
    dirGroups.get(key).trips.push({
      tripId: tid,
      startTime: stList[0]?.dep || stList[0]?.arr || '',
      endTime: stList[stList.length - 1]?.arr || stList[stList.length - 1]?.dep || '',
      stops: stList
    });
  }

  const directions = Array.from(dirGroups.values()).map((g) => ({
    directionId: g.directionId,
    from: g.from,
    to: g.to,
    label: `${g.from} → ${g.to}`,
    tripCount: g.trips.length
  }));

  const activeDirKey =
    directionParam && dirGroups.has(directionParam)
      ? directionParam
      : directions[0]?.directionId || null;

  const activeGroup = activeDirKey ? dirGroups.get(activeDirKey) : null;
  const activeTrips = activeGroup?.trips || [];

  const toMins = (t) => {
    if (!t) return null;
    const [h, m] = t.split(':').map(Number);
    return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
  };

  // Deduplicate departures by startTime HH:MM and sort chronologically
  const depByMinute = new Map();
  for (const tr of activeTrips) {
    const hhmm = tr.startTime.slice(0, 5);
    if (!hhmm || depByMinute.has(hhmm)) continue;
    depByMinute.set(hhmm, {
      tripId: tr.tripId,
      time: hhmm,
      timeFull: tr.startTime,
      minutes: toMins(tr.startTime) ?? 9999
    });
  }
  const departuresList = Array.from(depByMinute.values()).sort((a, b) => a.minutes - b.minutes);
  const departures = departuresList.map((d) => d.time);

  // If this stopId is an inactive duplicate with 0 trips, check nearby stops within 350m
  if (departures.length === 0 && stopTimesEntry) {
    const nearby = data.stops
      .filter((s) => String(s.id) !== stopIdStr && haversineMeters(stop.lat, stop.lon, s.lat, s.lon) <= 350)
      .slice(0, 5);
    const nearbyIds = new Set(nearby.map((s) => String(s.id)));

    if (nearbyIds.size > 0) {
      const lines = data.stopTimesText.split(/\r?\n/);
      const headers = parseCsvLine((lines[0] || '').replace(/^\uFEFF/, '')).map((h) => h.trim());
      const tIdx = headers.indexOf('trip_id');
      const depIdx = headers.indexOf('departure_time');
      const arrIdx = headers.indexOf('arrival_time');
      const sIdx = headers.indexOf('stop_id');

      for (let i = 1; i < lines.length; i++) {
        const line = lines[i];
        if (!line) continue;
        let maybeNearby = false;
        for (const nid of nearbyIds) {
          if (line.includes(nid)) {
            maybeNearby = true;
            break;
          }
        }
        if (!maybeNearby) continue;

        const cols = parseCsvLine(line);
        const sid = (cols[sIdx] || '').trim();
        if (!nearbyIds.has(sid)) continue;

        const tripId = (cols[tIdx] || '').trim();
        const routeId = data.tripToRoute.get(tripId);
        const route = routeId ? routesMap.get(String(routeId)) : null;
        if (!route) continue;

        const rawTime = (cols[depIdx] || cols[arrIdx] || '').trim();
        const hhmm = rawTime.slice(0, 5);
        const mins = toMins(rawTime);
        if (mins === null) continue;

        const dedupeKey = `${route.id}_${hhmm}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);

        departures.push({
          routeId: route.id,
          ref: route.ref,
          name: route.name,
          tripId,
          time: hhmm,
          minutes: mins
        });
      }
    }
  }

  if (!data.stopDeparturesCache) data.stopDeparturesCache = new Map();
  data.stopDeparturesCache.set(cacheKey, departures);

  const now = new Date();
  const nowMins = Number.isFinite(nowMinsParam)
    ? nowMinsParam
    : now.getHours() * 60 + now.getMinutes();

  let bestTrip = activeTrips[0] || null;
  let bestScore = Infinity;

  for (const tr of activeTrips) {
    const startMins = toMins(tr.startTime);
    const endMins = toMins(tr.endTime);
    if (startMins === null || endMins === null) continue;

    let score;
    if (startMins <= nowMins && nowMins <= endMins) {
      score = -10000 + (nowMins - startMins);
    } else if (startMins > nowMins) {
      score = startMins - nowMins;
    } else {
      score = 20000 + startMins;
    }

    if (score < bestScore) {
      bestScore = score;
      bestTrip = tr;
    }
  }

  const orderedStops = (bestTrip?.stops || [])
    .map((st) => {
      const stop = data.stopsMap.get(st.stopId);
      if (!stop) return null;
      return {
        ...stop,
        role: 'stop',
        arrivalTime: st.arr,
        departureTime: st.dep
      };
    })
    .filter(Boolean);

  return {
    route: {
      ...route,
      from: activeGroup?.from || orderedStops[0]?.name || null,
      to: activeGroup?.to || orderedStops[orderedStops.length - 1]?.name || null,
      tripCount: trips.length,
      openingHours: departures.length > 0 ? `${departures[0]} – ${departures[departures.length - 1]}` : '05:00 – 22:30'
    },
    activeDirectionId: activeDirKey,
    directions,
    selectedTripId: bestTrip?.tripId || null,
    departuresList,
    departures,
    stops: orderedStops,
    apiMeta: {
      provider: 'India_GTFS Open Data (reclaimchennai/India_GTFS)',
      endpoint: data.feedUrl,
      auth: 'None (Public Open GTFS)',
      cached: data.cached || data.fromDisk,
      tripsFound: trips.length,
      directionsFound: directions.length,
      stopsInPrimaryTrip: orderedStops.length,
      rawSample: orderedStops.slice(0, 4)
    }
  };
}

/**
 * Fetches ordered stops & timings for a specific GTFS tripId.
 */
export async function getGtfsTripStops(city, tripId) {
  const data = await loadCityGtfs(city);
  if (!data) return null;

  const stopTimesEntry = data.zip.getEntry('stop_times.txt');
  if (!stopTimesEntry) return null;

  const lines = stopTimesEntry.getData().toString('utf8').split(/\r?\n/);
  const headers = parseCsvLine((lines[0] || '').replace(/^\uFEFF/, '')).map((h) => h.trim());
  const tIdx = headers.indexOf('trip_id');
  const arrIdx = headers.indexOf('arrival_time');
  const depIdx = headers.indexOf('departure_time');
  const sIdx = headers.indexOf('stop_id');
  const seqIdx = headers.indexOf('stop_sequence');

  const list = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const firstComma = line.indexOf(',');
    const maybeTripId = tIdx === 0 && firstComma > 0 ? line.slice(0, firstComma).trim() : null;
    if (maybeTripId && maybeTripId !== tripId) continue;

    const cols = parseCsvLine(line);
    if ((cols[tIdx] || '').trim() !== tripId) continue;

    list.push({
      seq: parseInt(cols[seqIdx] || '0', 10),
      stopId: (cols[sIdx] || '').trim(),
      dep: (cols[depIdx] || '').trim(),
      arr: (cols[arrIdx] || '').trim()
    });
  }

  list.sort((a, b) => a.seq - b.seq);
  const stops = list
    .map((st) => {
      const stop = data.stopsMap.get(st.stopId);
      if (!stop) return null;
      return {
        ...stop,
        role: 'stop',
        arrivalTime: st.arr,
        departureTime: st.dep
      };
    })
    .filter(Boolean);

  return { tripId, stops };
}

/**
 * Returns all bus routes & upcoming departures passing through a specific stopId.
 */
export async function getGtfsStopDepartures(city, stopId, nowMinsParam = null) {
  const data = await loadCityGtfs(city);
  if (!data) return null;
  const stop = data.stopsMap.get(String(stopId));
  if (!stop) return null;

  if (!data.tripToRoute) {
    const tripsEntry = data.zip.getEntry('trips.txt');
    const tripToRoute = new Map();
    if (tripsEntry) {
      const lines = tripsEntry.getData().toString('utf8').split(/\r?\n/);
      const headers = parseCsvLine((lines[0] || '').replace(/^\uFEFF/, '')).map((h) => h.trim());
      const rIdx = headers.indexOf('route_id');
      const tIdx = headers.indexOf('trip_id');
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        const cols = parseCsvLine(line);
        const rid = (cols[rIdx] || '').trim();
        const tid = (cols[tIdx] || '').trim();
        if (rid && tid) tripToRoute.set(tid, rid);
      }
    }
    data.tripToRoute = tripToRoute;
  }

  const routesMap = new Map(data.routes.map((r) => [String(r.id), r]));
  const stopTimesEntry = data.zip.getEntry('stop_times.txt');
  const seen = new Set();
  const departures = [];

  const toMins = (t) => {
    if (!t) return null;
    const [h, m] = t.split(':').map(Number);
    return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
  };

  const stopIdStr = String(stopId);
  const cacheKey = `${city.id}:${stopIdStr}`;
  if (data.stopDeparturesCache?.has(cacheKey)) {
    const cachedList = data.stopDeparturesCache.get(cacheKey);
    const now = new Date();
    const nowMins = Number.isFinite(nowMinsParam)
      ? nowMinsParam
      : now.getHours() * 60 + now.getMinutes();
    const sorted = [...cachedList].sort((a, b) => {
      const aUp = a.minutes >= nowMins ? 0 : 1;
      const bUp = b.minutes >= nowMins ? 0 : 1;
      return aUp !== bUp ? aUp - bUp : a.minutes - b.minutes;
    });
    return {
      stop,
      departures: sorted.slice(0, 60),
      apiMeta: {
        provider: 'India_GTFS Open Data (reclaimchennai/India_GTFS)',
        endpoint: data.feedUrl,
        auth: 'None (Public Open GTFS)',
        cached: true,
        departuresFound: sorted.length
      }
    };
  }

  if (stopTimesEntry) {
    if (!data.stopTimesText) {
      data.stopTimesText = stopTimesEntry.getData().toString('utf8');
    }
    const lines = data.stopTimesText.split(/\r?\n/);
    const headers = parseCsvLine((lines[0] || '').replace(/^\uFEFF/, '')).map((h) => h.trim());
    const tIdx = headers.indexOf('trip_id');
    const depIdx = headers.indexOf('departure_time');
    const arrIdx = headers.indexOf('arrival_time');
    const sIdx = headers.indexOf('stop_id');

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (!line || !line.includes(stopIdStr)) continue;
      const cols = parseCsvLine(line);
      if ((cols[sIdx] || '').trim() !== stopIdStr) continue;

      const tripId = (cols[tIdx] || '').trim();
      const routeId = data.tripToRoute.get(tripId);
      const route = routeId ? routesMap.get(String(routeId)) : null;
      if (!route) continue;

      const rawTime = (cols[depIdx] || cols[arrIdx] || '').trim();
      const hhmm = rawTime.slice(0, 5);
      const mins = toMins(rawTime);
      if (mins === null) continue;

      const dedupeKey = `${route.id}_${hhmm}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      departures.push({
        routeId: route.id,
        ref: route.ref,
        name: route.name,
        tripId,
        time: hhmm,
        minutes: mins
      });
    }
  }

  // If this stopId is an inactive duplicate with 0 trips, check nearby stops within 350m
  if (departures.length === 0 && stopTimesEntry) {
    const nearby = data.stops
      .filter((s) => String(s.id) !== stopIdStr && haversineMeters(stop.lat, stop.lon, s.lat, s.lon) <= 350)
      .slice(0, 5);
    const nearbyIds = new Set(nearby.map((s) => String(s.id)));

    if (nearbyIds.size > 0) {
      const lines = data.stopTimesText.split(/\r?\n/);
      const headers = parseCsvLine((lines[0] || '').replace(/^\uFEFF/, '')).map((h) => h.trim());
      const tIdx = headers.indexOf('trip_id');
      const depIdx = headers.indexOf('departure_time');
      const arrIdx = headers.indexOf('arrival_time');
      const sIdx = headers.indexOf('stop_id');

      for (let i = 1; i < lines.length; i++) {
        const line = lines[i];
        if (!line) continue;
        let maybeNearby = false;
        for (const nid of nearbyIds) {
          if (line.includes(nid)) {
            maybeNearby = true;
            break;
          }
        }
        if (!maybeNearby) continue;

        const cols = parseCsvLine(line);
        const sid = (cols[sIdx] || '').trim();
        if (!nearbyIds.has(sid)) continue;

        const tripId = (cols[tIdx] || '').trim();
        const routeId = data.tripToRoute.get(tripId);
        const route = routeId ? routesMap.get(String(routeId)) : null;
        if (!route) continue;

        const rawTime = (cols[depIdx] || cols[arrIdx] || '').trim();
        const hhmm = rawTime.slice(0, 5);
        const mins = toMins(rawTime);
        if (mins === null) continue;

        const dedupeKey = `${route.id}_${hhmm}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);

        departures.push({
          routeId: route.id,
          ref: route.ref,
          name: route.name,
          tripId,
          time: hhmm,
          minutes: mins
        });
      }
    }
  }

  if (!data.stopDeparturesCache) data.stopDeparturesCache = new Map();
  data.stopDeparturesCache.set(cacheKey, departures);

  const now = new Date();
  const nowMins = Number.isFinite(nowMinsParam)
    ? nowMinsParam
    : now.getHours() * 60 + now.getMinutes();

  // Sort upcoming departures first, then earlier ones
  departures.sort((a, b) => {
    const aUpcoming = a.minutes >= nowMins ? 0 : 1;
    const bUpcoming = b.minutes >= nowMins ? 0 : 1;
    if (aUpcoming !== bUpcoming) return aUpcoming - bUpcoming;
    return a.minutes - b.minutes;
  });

  return {
    stop,
    departures: departures.slice(0, 60),
    apiMeta: {
      provider: 'India_GTFS Open Data (reclaimchennai/India_GTFS)',
      endpoint: data.feedUrl,
      auth: 'None (Public Open GTFS)',
      cached: data.cached || data.fromDisk,
      departuresFound: departures.length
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

/**
 * Finds real direct bus routes connecting stops near origin and stops near destination
 * by indexing trip->route and stop->routes from the city's GTFS bundle.
 */
export async function findDirectBusOptions(city, origin, destination) {
  const data = await loadCityGtfs(city);
  if (!data) return [];

  // Nearest GTFS stops within 2km of origin and destination
  const originStops = data.stops
    .map((s) => ({ ...s, distanceMeters: Math.round(haversineMeters(origin.lat, origin.lon, s.lat, s.lon)) }))
    .filter((s) => s.distanceMeters <= 2000)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, 12);

  const destStops = data.stops
    .map((s) => ({ ...s, distanceMeters: Math.round(haversineMeters(destination.lat, destination.lon, s.lat, s.lon)) }))
    .filter((s) => s.distanceMeters <= 2000)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, 12);

  if (originStops.length === 0 || destStops.length === 0) {
    return [];
  }

  const originStopIds = new Set(originStops.map((s) => String(s.id)));
  const destStopIds = new Set(destStops.map((s) => String(s.id)));
  const targetStopIds = new Set([...originStopIds, ...destStopIds]);

  // Build tripId -> routeId map once
  if (!data.tripToRoute) {
    const tripsEntry = data.zip.getEntry('trips.txt');
    const tripToRoute = new Map();
    if (tripsEntry) {
      const lines = tripsEntry.getData().toString('utf8').split(/\r?\n/);
      const headers = parseCsvLine((lines[0] || '').replace(/^\uFEFF/, '')).map((h) => h.trim());
      const rIdx = headers.indexOf('route_id');
      const tIdx = headers.indexOf('trip_id');
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        const cols = parseCsvLine(line);
        const rid = (cols[rIdx] || '').trim();
        const tid = (cols[tIdx] || '').trim();
        if (rid && tid) tripToRoute.set(tid, rid);
      }
    }
    data.tripToRoute = tripToRoute;
  }

  // Scan stop_times.txt for routes visiting both an origin stop and a destination stop
  const routeOriginStop = new Map();
  const routeDestStop = new Map();
  const stopTimesEntry = data.zip.getEntry('stop_times.txt');

  if (stopTimesEntry) {
    const lines = stopTimesEntry.getData().toString('utf8').split(/\r?\n/);
    const headers = parseCsvLine((lines[0] || '').replace(/^\uFEFF/, '')).map((h) => h.trim());
    const tIdx = headers.indexOf('trip_id');
    const sIdx = headers.indexOf('stop_id');

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const cols = parseCsvLine(line);
      const stopId = (cols[sIdx] || '').trim();
      if (!targetStopIds.has(stopId)) continue;

      const tripId = (cols[tIdx] || '').trim();
      const routeId = data.tripToRoute.get(tripId);
      if (!routeId) continue;

      if (originStopIds.has(stopId) && !routeOriginStop.has(routeId)) {
        routeOriginStop.set(routeId, originStops.find((s) => String(s.id) === stopId));
      }
      if (destStopIds.has(stopId) && !routeDestStop.has(routeId)) {
        routeDestStop.set(routeId, destStops.find((s) => String(s.id) === stopId));
      }
    }
  }

  const routesMap = new Map(data.routes.map((r) => [String(r.id), r]));
  const directBuses = [];

  for (const [routeId, bStop] of routeOriginStop.entries()) {
    if (!routeDestStop.has(routeId)) continue;
    const aStop = routeDestStop.get(routeId);
    const route = routesMap.get(String(routeId));
    if (!route) continue;
    directBuses.push({
      id: route.id,
      ref: route.ref,
      name: route.name,
      boardingStop: bStop.name,
      boardingWalkMeters: bStop.distanceMeters,
      alightingStop: aStop.name,
      alightingWalkMeters: aStop.distanceMeters
    });
  }

  return {
    directBuses: directBuses
      .sort((a, b) => a.boardingWalkMeters + a.alightingWalkMeters - (b.boardingWalkMeters + b.alightingWalkMeters))
      .slice(0, 8),
    transferJourneys:
      directBuses.length > 0
        ? []
        : findOneTransferOptions(data, originStops, destStops, routeOriginStop, routeDestStop)
  };
}

function findOneTransferOptions(data, originStops, destStops, routeOriginStop, routeDestStop) {
  // Build routeStopsMap once per city
  if (!data.routeStopsMap) {
    const routeStopsMap = new Map();
    const stopTimesEntry = data.zip.getEntry('stop_times.txt');
    if (stopTimesEntry && data.tripToRoute) {
      const lines = stopTimesEntry.getData().toString('utf8').split(/\r?\n/);
      const headers = parseCsvLine((lines[0] || '').replace(/^\uFEFF/, '')).map((h) => h.trim());
      const tIdx = headers.indexOf('trip_id');
      const sIdx = headers.indexOf('stop_id');
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        const cols = parseCsvLine(line);
        const rid = data.tripToRoute.get((cols[tIdx] || '').trim());
        const sid = (cols[sIdx] || '').trim();
        if (!rid || !sid) continue;
        if (!routeStopsMap.has(rid)) routeStopsMap.set(rid, new Set());
        routeStopsMap.get(rid).add(sid);
      }
    }
    data.routeStopsMap = routeStopsMap;
  }

  const routesMap = new Map(data.routes.map((r) => [String(r.id), r]));
  const originRoutes = Array.from(routeOriginStop.keys()).slice(0, 20);
  const destRoutes = Array.from(routeDestStop.keys()).slice(0, 20);
  const transfers = [];
  const seenPairs = new Set();

  for (const r1Id of originRoutes) {
    const stops1 = data.routeStopsMap.get(r1Id);
    if (!stops1) continue;
    for (const r2Id of destRoutes) {
      if (r1Id === r2Id) continue;
      const pairKey = `${r1Id}->${r2Id}`;
      if (seenPairs.has(pairKey)) continue;

      const stops2 = data.routeStopsMap.get(r2Id);
      if (!stops2) continue;

      // Find first common transfer stop
      let transferStop = null;
      for (const sid of stops1) {
        if (stops2.has(sid) && data.stopsMap.has(sid)) {
          transferStop = data.stopsMap.get(sid);
          break;
        }
      }
      if (!transferStop) continue;

      const r1 = routesMap.get(String(r1Id));
      const r2 = routesMap.get(String(r2Id));
      const bStop = routeOriginStop.get(r1Id);
      const aStop = routeDestStop.get(r2Id);
      if (!r1 || !r2 || !bStop || !aStop) continue;

      seenPairs.add(pairKey);
      transfers.push({
        id: `${r1.id}-${r2.id}`,
        transferStop: transferStop.name,
        leg1: {
          routeId: r1.id,
          ref: r1.ref,
          name: r1.name,
          fromStop: bStop.name,
          walkMeters: bStop.distanceMeters,
          toStop: transferStop.name
        },
        leg2: {
          routeId: r2.id,
          ref: r2.ref,
          name: r2.name,
          fromStop: transferStop.name,
          toStop: aStop.name,
          walkMeters: aStop.distanceMeters
        }
      });

      if (transfers.length >= 5) return transfers;
    }
  }

  return transfers;
}

/**
 * Matches a place/stop query against the city's GTFS stops (normalizing common
 * Indian spelling variations like "Madavaram" vs "Madhavaram").
 */
export async function findBestGtfsStopMatch(city, query) {
  const data = await loadCityGtfs(city).catch(() => null);
  if (!data || !query) return null;

  const normalize = (s) =>
    s
      .toLowerCase()
      .replace(/h/g, '')
      .replace(/[^a-z0-9]/g, '');

  const qRaw = query.trim().toLowerCase();
  const qNorm = normalize(qRaw);
  if (qNorm.length < 4) return null;

  const exact = data.stops.find((s) => s.name.toLowerCase() === qRaw);
  if (exact) return exact;

  const prefix = data.stops.find((s) => s.name.toLowerCase().startsWith(qRaw));
  if (prefix) return prefix;

  const fuzzy = data.stops.find((s) => normalize(s.name).includes(qNorm));
  return fuzzy || null;
}
