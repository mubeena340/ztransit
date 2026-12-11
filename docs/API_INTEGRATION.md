# ZTransit India — API Integration Documentation

## 1. Free & Open-Source API Research Summary

Before selecting APIs for ZTransit, free-tier public transit APIs were evaluated for India coverage, authentication, rate limits, and data completeness:

| Third-Party API | Purpose | Authentication | Free Tier & Rate Limits | Coverage in India |
| :--- | :--- | :--- | :--- | :--- |
| **OpenStreetMap Overpass API** | Bus stops, roadworks/construction zones, fallback routes | None (Public) | Free; fair-use concurrency/timeout limits (mitigated with 5–10 min backend TTL cache & mirror fallback) | All 14 supported Indian cities |
| **India_GTFS Open Data** | Official/community GTFS `.zip` feeds (`routes.txt`, `stops.txt`, `trips.txt`, `stop_times.txt`) | None (Public GitHub Raw) | Free; cached locally in `.gtfs_cache/` | All 14 supported Indian cities (Chennai, Delhi, Bengaluru, Mumbai, Hyderabad, Kolkata, Pune, Kochi, Ahmedabad, Chandigarh, Jaipur, Lucknow, Guwahati, Patna) |
| **TomTom Traffic API** *(Optional)* | Live traffic flow speed & map tiles | `key` query param | Free tier: 2,500 req/day | Pan-India |
| **OpenStreetMap Nominatim** | Place & landmark geocoding | None (`User-Agent` header required) | Free; max 1 req/sec fair-use policy (mitigated with 15-min backend TTL cache) | Pan-India (`countrycodes=in`) |
| **OSRM (Open Source Routing Machine)** | Road distance, travel duration, turn-by-turn steps, GeoJSON polyline | None (Public Demo Server) | Free; fair-use rate limits (mitigated with 10-min backend TTL cache) | Pan-India road network |
| **Transitland v2 API** *(Optional)* | Standardized GTFS schedules & operator metadata | `apikey` query param / header | Explorer Plan: 5,000 REST requests/month (Free) | Aggregated Indian GTFS feeds (Chennai, Delhi, Bengaluru, Mumbai, Hyderabad) |
| **Open Transit Data (OTD) Delhi** *(Optional)* | Live GTFS-RT bus GPS positions | `?key=YOUR_KEY` query param | Free developer registration | Delhi (DTC & DIMTS Cluster buses) |

### Honest Limitation Note (India Live GPS)
In India, **Delhi** is the only major city with an official, free, public real-time GTFS-RT bus tracking API (`otd.delhi.gov.in`). Agencies in **Chennai (MTC), Bengaluru (BMTC), Mumbai (BEST), Hyderabad (TGSRTC), Kolkata, Pune, and Kochi** do not expose open public live GPS endpoints. ZTransit never fabricates live GPS positions—it connects to real live feeds where available and transparently reports agency status elsewhere.

---

## 2. Architecture: How External APIs Communicate with the Backend

```
[React + Leaflet UI]
        │  GET /api/stops, /api/routes, /api/journey, /api/live
        ▼
[Express Backend Proxy (Port 5000)]
   ├── TTLCache (in-memory, 5–15 min) -> prevents rate-limit hits
   ├── overpassService.js   ──▶ POST https://overpass-api.de/api/interpreter (fallback: kumi.systems)
   ├── nominatimService.js  ──▶ GET  https://nominatim.openstreetmap.org/search
   ├── osrmService.js       ──▶ GET  https://router.project-osrm.org/route/v1/driving/...
   ├── transitlandService.js──▶ GET  https://transit.land/api/v2/rest/routes (if TRANSITLAND_API_KEY set)
   └── delhiOtdService.js   ──▶ GET  https://otd.delhi.gov.in/api/realtime/VehiclePositions.pb (if DELHI_OTD_API_KEY set)
```

Every backend endpoint also returns an `apiMeta` object containing the upstream provider name, endpoint URL, auth method, cache status, and raw response sample so the frontend **Live API Inspector** can display actual third-party data.

---

## 3. ZTransit Backend Endpoints

### `GET /api/health`
Returns server status and active integration states.

### `GET /api/cities`
Lists all 8 supported Indian cities, their transit agencies, bounding boxes, and live-tracking capabilities.

### `GET /api/stops?city=chennai&q=adyar&limit=60`
Queries Overpass API for `highway=bus_stop` and `public_transport=platform` nodes inside the city's bounding box.

### `GET /api/routes?city=chennai&q=21G&limit=30`
Queries Overpass API for `type=route` + `route=bus` relations, plus Transitland v2 GTFS routes if `TRANSITLAND_API_KEY` is configured.

### `GET /api/routes/:relationId`
Fetches ordered stops and schedule tags (`interval`, `opening_hours`) for a specific OSM bus route relation.

### `GET /api/journey?city=chennai&from=Chennai+Central&to=Adyar`
Multi-API pipeline:
1. **Nominatim** geocodes `from` and `to` within the city.
2. **Overpass** finds nearest bus stops within 1.5 km of origin and destination.
3. **OSRM** calculates road distance, estimated bus travel time, turn-by-turn steps, and map polyline.

### `GET /api/live?city=delhi`
Checks live GTFS-RT availability and connects to `otd.delhi.gov.in` when `DELHI_OTD_API_KEY` is configured.
