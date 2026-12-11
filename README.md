# ZTransit India — Public Transport Assistant

ZTransit is an open-source, full-stack public transport assistant covering **8 major Indian cities**:
**Chennai, Delhi, Bengaluru, Mumbai, Hyderabad, Kolkata, Pune, and Kochi**.

It integrates genuine third-party open-source APIs—without requiring any paid services—to search bus stops, inspect bus routes & timetable metadata, calculate journeys, and check live tracking availability.

## Features
- **8 Indian Cities Supported:** Chennai (MTC), Delhi (DTC/DIMTS), Bengaluru (BMTC), Mumbai (BEST), Hyderabad (TGSRTC), Kolkata (WBTC), Pune (PMPML), and Kochi (KSRTC).
- **Bus Stop Finder:** Queries real bus stop nodes and shelter metadata from OpenStreetMap via the **Overpass API**.
- **Bus Routes & Schedules:** Queries OSM bus route relations (`type=route`, `route=bus`), ordered stop sequences, and schedule tags (`interval`, `opening_hours`), plus optional **Transitland v2 GTFS** routes.
- **Journey Planner:** Combines **Nominatim** (geocoding), **Overpass** (nearest boarding/alighting bus stops), and **OSRM** (road-network distance, duration, and GeoJSON route polyline).
- **Live Bus Tracking Status:** Integrates with **Open Transit Data (OTD) Delhi** GTFS-RT when `DELHI_OTD_API_KEY` is provided, and transparently reports agency live-feed availability for other Indian cities.
- **Live API Response Inspector:** Built-in UI panel showing the exact third-party provider, endpoint, auth method, cache status, and raw JSON response.

## Tech Stack
- **Backend:** Node.js, Express, native `fetch`, in-memory TTL cache
- **Frontend:** React, Vite, Leaflet + OpenStreetMap, Lucide Icons
- **External APIs:** Overpass API, Nominatim, OSRM, Transitland v2 (optional key), Delhi OTD (optional key)

## Quick Start

### 1. Start the Backend
```bash
cd backend
npm install
cp .env.example .env
npm run dev
```
Backend runs on `http://localhost:5000`.

### 2. Start the Frontend
```bash
cd frontend
npm install
npm run dev
```
Frontend runs on `http://localhost:5173` (proxies `/api/*` to `http://localhost:5000`).

## Deliverables Included
- **Working Application:** `backend/` + `frontend/`
- **API Integration Documentation:** [`docs/API_INTEGRATION.md`](docs/API_INTEGRATION.md)
- **Postman Testing Collection:** [`postman/ZTransit.postman_collection.json`](postman/ZTransit.postman_collection.json)
