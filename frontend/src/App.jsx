import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowLeftRight,
  Bus,
  CheckCircle2,
  Clock,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  Radio,
  RefreshCw,
  Search
} from 'lucide-react';
import { api } from './api/client.js';
import Sidebar from './components/Sidebar.jsx';
import MapView from './components/MapView.jsx';
import ApiInspector from './components/ApiInspector.jsx';
import SchedulesView from './components/SchedulesView.jsx';
import SearchAutocomplete from './components/SearchAutocomplete.jsx';

const SAMPLE_JOURNEYS = {
  chennai: { from: 'Chennai Central', to: 'Tambaram' },
  delhi: { from: 'Connaught Place', to: 'Kashmere Gate' },
  bengaluru: { from: 'Majestic', to: 'Indiranagar' },
  mumbai: { from: 'CST Mumbai', to: 'Bandra' },
  hyderabad: { from: 'Secunderabad', to: 'Gachibowli' },
  kolkata: { from: 'Howrah Station', to: 'Park Street' },
  pune: { from: 'Pune Station', to: 'Kothrud' },
  kochi: { from: 'Ernakulam Junction', to: 'Edappally' },
  ahmedabad: { from: 'Lal Darwaja', to: 'Maninagar' },
  chandigarh: { from: 'Sector 17', to: 'ISBT Sector 43' },
  jaipur: { from: 'Jaipur Junction', to: 'Malviya Nagar' },
  lucknow: { from: 'Charbagh', to: 'Gomti Nagar' },
  guwahati: { from: 'Paltan Bazar', to: 'Jalukbari' },
  patna: { from: 'Patna Junction', to: 'Bailey Road' }
};

export default function App() {
  const [cities, setCities] = useState([]);
  const [cityId, setCityId] = useState('chennai');
  const [activePage, setActivePage] = useState('overview');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [health, setHealth] = useState(null);

  // Stops & Stop Details
  const [stopQuery, setStopQuery] = useState('');
  const [stops, setStops] = useState([]);
  const [selectedStop, setSelectedStop] = useState(null);
  const [stopDetailDepartures, setStopDetailDepartures] = useState([]);

  // Routes & Route Details
  const [routeQuery, setRouteQuery] = useState('');
  const [routeFilter, setRouteFilter] = useState('all');
  const [routes, setRoutes] = useState([]);
  const [gtfsRoutes, setGtfsRoutes] = useState([]);
  const [gtfsMessage, setGtfsMessage] = useState('');
  const [selectedRoute, setSelectedRoute] = useState(null);
  const [routeStops, setRouteStops] = useState([]);
  const [routeDepartures, setRouteDepartures] = useState([]);
  const [routeSubTab, setRouteSubTab] = useState('map');

  // Journey Planner
  const [fromInput, setFromInput] = useState(SAMPLE_JOURNEYS.chennai.from);
  const [fromCoords, setFromCoords] = useState(null);
  const [toInput, setToInput] = useState(SAMPLE_JOURNEYS.chennai.to);
  const [journeyTime, setJourneyTime] = useState('08:30');
  const [journey, setJourney] = useState(null);

  // Live Tracking
  const [liveStatus, setLiveStatus] = useState(null);
  const [liveQuery, setLiveQuery] = useState('21G');
  const [trackedRoute, setTrackedRoute] = useState(null);
  const [trackedStops, setTrackedStops] = useState([]);
  const [trackedDepartures, setTrackedDepartures] = useState([]);

  // Settings
  const [distanceUnit, setDistanceUnit] = useState('km');
  const [apiMeta, setApiMeta] = useState(null);

  const currentCity = cities.find((c) => c.id === cityId) || {
    id: 'chennai',
    name: 'Chennai',
    state: 'Tamil Nadu',
    agency: 'MTC (Metropolitan Transport Corporation)',
    center: [13.0827, 80.2707]
  };

  useEffect(() => {
    api.getCities().then((res) => setCities(res.cities || [])).catch((e) => setError(e.message));
    fetch('/api/health').then((r) => r.json()).then(setHealth).catch(() => {});
  }, []);

  useEffect(() => {
    const sample = SAMPLE_JOURNEYS[cityId] || { from: '', to: '' };
    setFromInput(sample.from);
    setToInput(sample.to);
    setJourney(null);
    setSelectedRoute(null);
    setSelectedStop(null);
    setRouteStops([]);
    setError('');
    loadOverviewData();
  }, [cityId]);

  async function loadOverviewData() {
    setLoading(true);
    try {
      const [stopsRes, routesRes] = await Promise.all([
        api.getStops(cityId, '', 30),
        api.getRoutes(cityId, '', 20)
      ]);
      setStops(stopsRes.stops || []);
      setRoutes(routesRes.routes || []);
      setGtfsRoutes(routesRes.gtfsRoutes || []);
      setGtfsMessage(routesRes.gtfsMessage || '');
      setApiMeta(routesRes.apiMeta || stopsRes.apiMeta);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function openStopDetails(stop) {
    setSelectedStop(stop);
    setStopDetailDepartures([]);
    setActivePage('stop-details');
    try {
      const res = await api.getStopDepartures(cityId, stop.id);
      setStopDetailDepartures(res.departures || []);
    } catch {
      // ignore if stop has no GTFS departures
    }
  }
  async function searchStops(q = stopQuery) {
    setLoading(true);
    setError('');
    setSelectedStop(null);
    try {
      const res = await api.getStops(cityId, q, 60);
      setStops(res.stops || []);
      setApiMeta(res.apiMeta);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function searchRoutes(q = routeQuery) {
    setLoading(true);
    setError('');
    setSelectedRoute(null);
    try {
      const res = await api.getRoutes(cityId, q, 30);
      setRoutes(res.routes || []);
      setGtfsRoutes(res.gtfsRoutes || []);
      setGtfsMessage(res.gtfsMessage || '');
      setApiMeta(res.apiMeta);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function openRouteDetails(route) {
    setLoading(true);
    setError('');
    try {
      const res = await api.getRouteDetails(cityId, route.id);
      setSelectedRoute(res.route);
      setRouteStops(res.stops || []);
      setRouteDepartures(res.departures || []);
      setRouteSubTab('map');
      setActivePage('route-details');
      setApiMeta(res.apiMeta);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handlePlanJourney(e) {
    if (e) e.preventDefault();
    if ((!fromInput.trim() && !fromCoords) || !toInput.trim()) return;
    setLoading(true);
    setError('');
    setActivePage('journey');
    try {
      const res = await api.planJourney(cityId, fromInput, toInput, fromCoords);
      setJourney(res);
      setApiMeta(res.apiMeta);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleUseMyLocation() {
    if (!navigator.geolocation) {
      setError('Browser geolocation is not supported on this device.');
      return;
    }
    setError('');
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lon = Number(pos.coords.longitude.toFixed(5));
        setFromCoords({ lat, lon });
        setFromInput(`My Current Location (${lat}, ${lon})`);
        setLoading(false);
      },
      (err) => {
        setError(`Could not access your GPS location: ${err.message}`);
        setLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function loadLive(busQuery = liveQuery) {
    setLoading(true);
    setError('');
    try {
      const statusPromise = api.getLiveStatus(cityId);
      const q = (busQuery || '').trim();
      let routeDetail = null;

      if (q) {
        const searchRes = await api.getRoutes(cityId, q, 5);
        const match = searchRes.routes?.[0];
        if (match) {
          routeDetail = await api.getRouteDetails(cityId, match.id);
        }
      }

      const res = await statusPromise;
      setLiveStatus(res);

      if (routeDetail) {
        setTrackedRoute(routeDetail.route);
        setTrackedStops(routeDetail.stops || []);
        setTrackedDepartures(routeDetail.departures || []);
        setApiMeta(routeDetail.apiMeta || res.apiMeta);
      } else {
        setTrackedRoute(null);
        setTrackedStops([]);
        setTrackedDepartures([]);
        setApiMeta(res.apiMeta);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleNavigate(page) {
    setError('');
    setActivePage(page);
    if (page === 'live') loadLive();
  }

  const filteredRoutes = routes.filter((r) => {
    if (routeFilter === 'all') return true;
    const text = `${r.ref} ${r.name} ${r.operator}`.toLowerCase();
    if (routeFilter === 'ac') return text.includes('ac') || text.includes('express') || text.includes('deluxe');
    return !text.includes('ac');
  });

  const liveTimeline = buildLiveTimeline(trackedStops);
  const activeBusStop = liveTimeline.find((t) => t.status === 'approaching') || liveTimeline[0] || null;

  return (
    <div className="layout">
      <Sidebar activePage={activePage} onNavigate={handleNavigate} />

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <select
              className="city-select"
              value={cityId}
              onChange={(e) => setCityId(e.target.value)}
              aria-label="Select City"
            >
              {cities.length > 0 ? (
                cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.state})
                  </option>
                ))
              ) : (
                <option value="chennai">Chennai (Tamil Nadu)</option>
              )}
            </select>
            <span className="agency-pill">{currentCity.agency}</span>
          </div>

          <div className="topbar-right">
            <span className="api-pill">
              <CheckCircle2 size={14} />
              <span>API Connected · {cities.length || 14} Cities</span>
            </span>
          </div>
        </header>

        <main className="page-content">
          {error && <div className="alert alert-error">{error}</div>}

          {/* 1. OVERVIEW / DASHBOARD */}
          {activePage === 'overview' && (
            <>
              <section className="hero-card">
                <h2>Where would you like to go in {currentCity.name}?</h2>
                <p>Plan your bus journey, explore real stops & routes, and inspect live open-data API responses.</p>

                <form className="hero-search-bar" onSubmit={handlePlanJourney}>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <SearchAutocomplete
                      cityId={cityId}
                      mode="stop"
                      placeholder="From (or click GPS)"
                      value={fromInput}
                      onChange={(val) => {
                        setFromCoords(null);
                        setFromInput(val);
                      }}
                      onSelect={(item) => {
                        setFromCoords({ lat: item.lat, lon: item.lon });
                        setFromInput(item.name);
                      }}
                    />
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={handleUseMyLocation}
                      title="Use My Current GPS Location"
                    >
                      <LocateFixed size={15} />
                    </button>
                  </div>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      setFromCoords(null);
                      setFromInput(toInput);
                      setToInput(fromInput);
                    }}
                    title="Swap Origin & Destination"
                  >
                    <ArrowLeftRight size={15} />
                  </button>
                  <SearchAutocomplete
                    cityId={cityId}
                    mode="stop"
                    placeholder="To (e.g. Kilambakkam, Adyar)"
                    value={toInput}
                    onChange={setToInput}
                    onSelect={(item) => setToInput(item.name)}
                  />
                  <button className="btn" type="submit" disabled={loading}>
                    {loading ? <Loader2 size={16} /> : <Search size={16} />}
                    <span>Search Journey</span>
                  </button>
                </form>
              </section>

              <section className="quick-actions-grid">
                <div className="action-card" onClick={() => handleNavigate('journey')}>
                  <div className="action-icon"><Navigation size={22} /></div>
                  <div>
                    <h3>Plan Journey</h3>
                    <p>Geocoding + nearest stops + OSRM routing</p>
                  </div>
                </div>
                <div className="action-card" onClick={() => handleNavigate('routes')}>
                  <div className="action-icon"><Bus size={22} /></div>
                  <div>
                    <h3>Find Buses</h3>
                    <p>Browse {routes.length} live OSM routes in {currentCity.name}</p>
                  </div>
                </div>
                <div className="action-card" onClick={() => handleNavigate('live')}>
                  <div className="action-icon"><Radio size={22} /></div>
                  <div>
                    <h3>Track Live</h3>
                    <p>Check real-time GTFS-RT feed availability</p>
                  </div>
                </div>
              </section>

              <section className="overview-bottom-grid">
                <div className="panel">
                  <div className="panel-header">
                    <h3>Popular Routes</h3>
                    <button type="button" className="chip" onClick={() => handleNavigate('routes')}>View all</button>
                  </div>
                  <div className="list">
                    {routes.slice(0, 4).map((r) => (
                      <div key={r.id} className="item-card" onClick={() => openRouteDetails(r)}>
                        <div>
                          <div className="item-title">{r.name}</div>
                          <div className="item-sub">{r.operator}</div>
                        </div>
                        <span className="badge badge-teal">{r.ref}</span>
                      </div>
                    ))}
                    {!loading && routes.length === 0 && (
                      <div className="item-sub">No routes loaded yet.</div>
                    )}
                  </div>
                </div>

                <div className="panel">
                  <div className="panel-header">
                    <h3>Nearby Stops</h3>
                    <button type="button" className="chip" onClick={() => handleNavigate('stops')}>View all</button>
                  </div>
                  <div className="list">
                    {stops.slice(0, 4).map((s) => (
                      <div
                        key={s.id}
                        className="item-card"
                        onClick={() => openStopDetails(s)}
                      >
                        <div>
                          <div className="item-title">{s.name}</div>
                          <div className="item-sub">{currentCity.name} · Bus Stop</div>
                        </div>
                        <MapPin size={16} color="#0d9488" />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="panel">
                  <div className="panel-header">
                    <h3>Transport & API Status</h3>
                    <span className="badge badge-green">Live</span>
                  </div>
                  <div className="list">
                    <div className="item-card" onClick={() => handleNavigate('about')}>
                      <div>
                        <div className="item-title">Overpass + Nominatim + OSRM</div>
                        <div className="item-sub">Active (Keyless Open-Source)</div>
                      </div>
                      <span className="badge badge-green">OK</span>
                    </div>
                    <div className="item-card" onClick={() => handleNavigate('live')}>
                      <div>
                        <div className="item-title">{currentCity.name} Live GPS</div>
                        <div className="item-sub">
                          {currentCity.liveTrackingAvailable ? 'GTFS-RT Supported (Key Optional)' : 'Static Open Data Only'}
                        </div>
                      </div>
                      <span className={`badge ${currentCity.liveTrackingAvailable ? 'badge-teal' : 'badge-amber'}`}>
                        {currentCity.liveTrackingAvailable ? 'Supported' : 'Limited'}
                      </span>
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}

          {/* 2. JOURNEY PLANNER */}
          {activePage === 'journey' && (
            <div className="split-view">
              <div className="panel">
                <div className="panel-header">
                  <h2>Plan Your Journey</h2>
                  <span className="badge badge-teal">{currentCity.name}</span>
                </div>

                <form onSubmit={handlePlanJourney} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <SearchAutocomplete
                      cityId={cityId}
                      mode="stop"
                      placeholder="From (or click GPS)"
                      value={fromInput}
                      onChange={(val) => {
                        setFromCoords(null);
                        setFromInput(val);
                      }}
                      onSelect={(item) => {
                        setFromCoords({ lat: item.lat, lon: item.lon });
                        setFromInput(item.name);
                      }}
                    />
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={handleUseMyLocation}
                      title="Capture My Live GPS Location"
                      disabled={loading}
                    >
                      <LocateFixed size={16} />
                      <span>GPS</span>
                    </button>
                  </div>
                  <SearchAutocomplete
                    cityId={cityId}
                    mode="stop"
                    placeholder="To (e.g. Kilambakkam, Adyar)"
                    value={toInput}
                    onChange={setToInput}
                    onSelect={(item) => setToInput(item.name)}
                  />
                  <div className="search-row" style={{ marginBottom: 0 }}>
                    <input
                      type="time"
                      className="input"
                      value={journeyTime}
                      onChange={(e) => setJourneyTime(e.target.value)}
                    />
                    <button className="btn" type="submit" disabled={loading}>
                      {loading ? <Loader2 size={16} /> : <Navigation size={16} />}
                      <span>Search</span>
                    </button>
                  </div>
                </form>

                {journey && (
                  <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div className="item-card">
                      <div>
                        <div className="item-title">
                          {journeyTime} · Recommended Transit Corridor
                        </div>
                        <div className="item-sub">
                          Distance: {distanceUnit === 'km' ? `${journey.route.distanceKm} km` : `${(journey.route.distanceKm * 0.621).toFixed(2)} mi`}
                          {' · '}Est. Bus Time: {journey.route.estimatedBusMinutes} min
                        </div>
                      </div>
                      <span className="badge badge-green">{journey.route.estimatedBusMinutes} min</span>
                    </div>

                    {journey.directBuses?.length > 0 ? (
                      <div className="panel" style={{ padding: 12 }}>
                        <div className="item-title" style={{ marginBottom: 8 }}>
                          Direct Buses Found ({journey.directBuses.length})
                        </div>
                        <div className="list" style={{ maxHeight: 165 }}>
                          {journey.directBuses.map((bus) => (
                            <div
                              key={bus.id}
                              className="item-card"
                              onClick={() => openRouteDetails(bus)}
                            >
                              <div>
                                <div className="item-title">{bus.ref} · {bus.name}</div>
                                <div className="item-sub">
                                  Board: {bus.boardingStop} ({bus.boardingWalkMeters}m) → Drop: {bus.alightingStop} ({bus.alightingWalkMeters}m)
                                </div>
                              </div>
                              <span className="badge badge-teal">Direct</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : journey.transferJourneys?.length > 0 ? (
                      <div className="panel" style={{ padding: 12 }}>
                        <div className="item-title" style={{ marginBottom: 8 }}>
                          Connecting Bus Routes (1 Transfer · {journey.transferJourneys.length})
                        </div>
                        <div className="list" style={{ maxHeight: 190 }}>
                          {journey.transferJourneys.map((tj) => (
                            <div key={tj.id} className="item-card" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
                              <div className="item-title">
                                {tj.leg1.ref} → Transfer at {tj.transferStop} → {tj.leg2.ref}
                              </div>
                              <div className="item-sub">
                                <strong>1.</strong> Board <strong>{tj.leg1.ref}</strong> at {tj.leg1.fromStop} ({tj.leg1.walkMeters}m walk) → Alight at {tj.leg1.toStop}
                              </div>
                              <div className="item-sub">
                                <strong>2.</strong> Board <strong>{tj.leg2.ref}</strong> at {tj.leg2.fromStop} → Alight at {tj.leg2.toStop} ({tj.leg2.walkMeters}m walk)
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="alert alert-info">
                        <strong>Boarding Stops:</strong>{' '}
                        {journey.boardingStops.slice(0, 3).map((s) => `${s.name} (${s.distanceMeters}m)`).join(', ') || 'None within 1.5km'}
                        <br />
                        <strong>Alighting Stops:</strong>{' '}
                        {journey.alightingStops.slice(0, 3).map((s) => `${s.name} (${s.distanceMeters}m)`).join(', ') || 'None within 1.5km'}
                      </div>
                    )}

                    {journey.route.trafficSummary && (
                      <div className="panel" style={{ padding: 12 }}>
                        <div className="item-title" style={{ marginBottom: 6 }}>
                          Traffic Along Your Path
                        </div>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                          <span className="badge badge-green">
                            Smooth: {journey.route.trafficSummary.smoothCount}
                          </span>
                          <span className="badge badge-amber">
                            Moderate: {journey.route.trafficSummary.moderateCount}
                          </span>
                          <span className="badge" style={{ background: '#fee2e2', color: '#991b1b' }}>
                            Heavy / Bottlenecks: {journey.route.trafficSummary.heavyCount}
                          </span>
                        </div>
                        {journey.route.trafficSummary.hotspots?.length > 0 && (
                          <div className="item-sub">
                            <strong>Slow / Red Roads:</strong> {journey.route.trafficSummary.hotspots.join(', ')}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="list" style={{ maxHeight: 190 }}>
                      {journey.route.steps.map((st, idx) => (
                        <div key={idx} className="item-card">
                          <div>
                            <div className="item-title">{st.road}</div>
                            <div className="item-sub">{st.instruction}</div>
                          </div>
                          <span className="badge">{st.distanceMeters} m</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="map-card">
                <MapView
                  center={currentCity.center}
                  stops={journey ? [...(journey.boardingStops || []), ...(journey.alightingStops || [])] : []}
                  polyline={journey?.route?.polyline || []}
                  segments={journey?.route?.segments || []}
                  trafficTileUrl={journey?.route?.trafficSummary?.tomtomTileUrl || null}
                  origin={journey?.origin || null}
                  destination={journey?.destination || null}
                  height="540px"
                />
              </div>
            </div>
          )}

          {/* 3. FIND BUSES */}
          {activePage === 'routes' && (
            <div className="split-view">
              <div className="panel">
                <div className="panel-header">
                  <h2>Find Buses in {currentCity.name}</h2>
                  <span className="badge">{filteredRoutes.length} routes</span>
                </div>

                <form
                  className="search-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    searchRoutes(routeQuery);
                  }}
                >
                  <SearchAutocomplete
                    cityId={cityId}
                    mode="route"
                    placeholder="Enter route no. or destination..."
                    value={routeQuery}
                    onChange={setRouteQuery}
                    onSelect={(item) => {
                      setRouteQuery(item.ref);
                      openRouteDetails(item);
                    }}
                  />
                  <button className="btn" type="submit" disabled={loading}>
                    {loading ? <Loader2 size={16} /> : <Search size={16} />}
                    <span>Search</span>
                  </button>
                </form>

                <div className="filter-chips">
                  <button type="button" className={`chip ${routeFilter === 'all' ? 'active' : ''}`} onClick={() => setRouteFilter('all')}>All</button>
                  <button type="button" className={`chip ${routeFilter === 'regular' ? 'active' : ''}`} onClick={() => setRouteFilter('regular')}>City Bus</button>
                  <button type="button" className={`chip ${routeFilter === 'ac' ? 'active' : ''}`} onClick={() => setRouteFilter('ac')}>Express / AC</button>
                </div>

                {gtfsMessage && <div className="alert alert-info" style={{ marginBottom: 10 }}>{gtfsMessage}</div>}

                <div className="list">
                  {filteredRoutes.map((r) => (
                    <div key={r.id} className="item-card" onClick={() => openRouteDetails(r)}>
                      <div>
                        <div className="item-title">{r.ref} · {r.name}</div>
                        <div className="item-sub">{r.operator}</div>
                      </div>
                      <button type="button" className="btn btn-outline btn-sm">
                        <span>View Route</span>
                        <ArrowRight size={13} />
                      </button>
                    </div>
                  ))}
                  {gtfsRoutes.map((gr) => (
                    <div key={gr.onestopId} className="item-card">
                      <div>
                        <div className="item-title">{gr.shortName} · {gr.longName}</div>
                        <div className="item-sub">{gr.agencyName}</div>
                      </div>
                      <span className="badge badge-green">GTFS</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="map-card">
                <MapView center={currentCity.center} stops={stops.slice(0, 30)} height="540px" />
              </div>
            </div>
          )}

          {/* 4. ROUTE DETAILS (Drill-down) */}
          {activePage === 'route-details' && selectedRoute && (
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2>Route {selectedRoute.ref}: {selectedRoute.name}</h2>
                  <div className="item-sub">
                    {selectedRoute.operator || currentCity.agency}
                    {selectedRoute.from && selectedRoute.to ? ` · ${selectedRoute.from} → ${selectedRoute.to}` : ''}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setActivePage('routes')}>
                    Back to Routes
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setLiveQuery(selectedRoute.ref);
                      setActivePage('live');
                      loadLive(selectedRoute.ref);
                    }}
                  >
                    <span>View Live Buses</span>
                    <ArrowRight size={14} />
                  </button>
                </div>
              </div>

              <div className="subtabs">
                <button type="button" className={`subtab ${routeSubTab === 'map' ? 'active' : ''}`} onClick={() => setRouteSubTab('map')}>Route Map</button>
                <button type="button" className={`subtab ${routeSubTab === 'stops' ? 'active' : ''}`} onClick={() => setRouteSubTab('stops')}>Stop List ({routeStops.length})</button>
                <button type="button" className={`subtab ${routeSubTab === 'schedule' ? 'active' : ''}`} onClick={() => setRouteSubTab('schedule')}>Schedule</button>
              </div>

              <div className="split-view-wide-map">
                <div>
                  {routeSubTab === 'map' && (
                    <div className="map-card">
                      <MapView
                        center={routeStops[0] ? [routeStops[0].lat, routeStops[0].lon] : currentCity.center}
                        stops={routeStops}
                        polyline={routeStops.map((s) => [s.lat, s.lon])}
                        height="440px"
                      />
                    </div>
                  )}
                  {routeSubTab === 'stops' && (
                    <div className="list">
                      {routeStops.map((st, idx) => (
                        <div key={`${st.id}-${idx}`} className="item-card">
                          <div>
                            <div className="item-title">{idx + 1}. {st.name}</div>
                            <div className="item-sub">
                              {st.departureTime ? `Scheduled: ${formatTime12h(st.departureTime.slice(0, 5))}` : currentCity.name}
                            </div>
                          </div>
                          <span className="badge badge-teal">{st.role}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {routeSubTab === 'schedule' && (
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Departure</th>
                          <th>Frequency</th>
                          <th>Service Days</th>
                        </tr>
                      </thead>
                      <tbody>
                        {buildScheduleRows(selectedRoute).map((row, idx) => (
                          <tr key={idx}>
                            <td>{row.departure}</td>
                            <td>{row.frequency}</td>
                            <td>{row.days}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div className="panel">
                  <h3>Route Information</h3>
                  <div className="list" style={{ marginTop: 10 }}>
                    <div className="item-card">
                      <span className="item-sub">Total Stops</span>
                      <strong>{routeStops.length}</strong>
                    </div>
                    <div className="item-card">
                      <span className="item-sub">Interval</span>
                      <strong>{selectedRoute.interval || '15–30 mins'}</strong>
                    </div>
                    <div className="item-card">
                      <span className="item-sub">Operating Hours</span>
                      <strong>{selectedRoute.openingHours || '05:00 – 22:30'}</strong>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 5. LIVE BUS TRACKING */}
          {activePage === 'live' && (
            <div className="split-view-wide-map">
              <div className="map-card">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    loadLive(liveQuery);
                  }}
                  style={{ padding: 12, borderBottom: '1px solid var(--border)', display: 'flex', gap: 8 }}
                >
                  <SearchAutocomplete
                    cityId={cityId}
                    mode="route"
                    placeholder={`Enter bus number in ${currentCity.name} (e.g. 21G, 570)...`}
                    value={liveQuery}
                    onChange={setLiveQuery}
                    onSelect={(item) => {
                      setLiveQuery(item.ref);
                      loadLive(item.ref);
                    }}
                  />
                  <button type="submit" className="btn" disabled={loading}>
                    <Search size={15} />
                    <span>Track</span>
                  </button>
                  <button type="button" className="btn btn-outline" onClick={() => loadLive(liveQuery)} disabled={loading}>
                    <RefreshCw size={15} />
                    <span>Refresh</span>
                  </button>
                </form>
                <MapView
                  center={trackedStops[0] ? [trackedStops[0].lat, trackedStops[0].lon] : currentCity.center}
                  stops={trackedStops.length > 0 ? trackedStops : stops.slice(0, 25)}
                  polyline={trackedStops.map((s) => [s.lat, s.lon])}
                  busMarker={
                    activeBusStop
                      ? { lat: activeBusStop.lat, lon: activeBusStop.lon, label: `Next: ${activeBusStop.name} (${activeBusStop.timeLabel})` }
                      : null
                  }
                  origin={trackedStops[0] || null}
                  destination={trackedStops.length > 1 ? trackedStops[trackedStops.length - 1] : null}
                  height="470px"
                />
              </div>

              <div className="panel">
                <div className="panel-header">
                  <h3>{trackedRoute ? `Bus ${trackedRoute.ref}` : 'Live Feed Status'}</h3>
                  <span className={`badge ${liveStatus?.configured ? 'badge-green' : 'badge-amber'}`}>
                    {liveStatus?.configured ? 'Live GPS' : 'Route + Schedule'}
                  </span>
                </div>

                {trackedRoute ? (
                  <div style={{ marginBottom: 12 }}>
                    <div className="item-card" style={{ marginBottom: 10 }}>
                      <div>
                        <div className="item-title">{trackedRoute.name}</div>
                        <div className="item-sub">
                          {trackedStops.length} stops · {trackedRoute.from || ''} → {trackedRoute.to || ''}
                        </div>
                      </div>
                      <span className="badge badge-amber">Schedule Est.</span>
                    </div>

                    <div className="timeline">
                      {liveTimeline.map((st, idx) => (
                        <div key={`${st.id}-${idx}`} className="timeline-item">
                          <div className="timeline-track">
                            <div className={`timeline-dot ${st.status}`} />
                            {idx < liveTimeline.length - 1 && (
                              <div className={`timeline-line ${st.status === 'passed' ? 'passed' : ''}`} />
                            )}
                          </div>
                          <div className="timeline-content">
                            <div>
                              <div className={`timeline-stop-name ${st.status}`}>
                                {st.name}
                              </div>
                              {st.status === 'approaching' && (
                                <span className="badge badge-amber" style={{ marginTop: 3 }}>
                                  Next Stop {st.etaText}
                                </span>
                              )}
                            </div>
                            <span className="timeline-time">{st.timeLabel}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : liveQuery.trim() && !loading ? (
                  <div className="alert alert-warn" style={{ marginBottom: 12 }}>
                    No exact route matched "{liveQuery}" in {currentCity.name}. Try another bus number.
                  </div>
                ) : null}

                {liveStatus?.configured && liveStatus?.feedBytes && (
                  <div className="alert alert-info">
                    <strong>{liveStatus.city} — {liveStatus.agency}</strong>
                    <p style={{ margin: '6px 0 0' }}>
                      Live GTFS-RT Payload: <strong>{liveStatus.feedBytes} bytes</strong>
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 6. BUS STOPS */}
          {activePage === 'stops' && (
            <div className="split-view">
              <div className="panel">
                <div className="panel-header">
                  <h2>Find Bus Stops</h2>
                  <span className="badge">{stops.length} found</span>
                </div>

                <form
                  className="search-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    searchStops(stopQuery);
                  }}
                >
                  <SearchAutocomplete
                    cityId={cityId}
                    mode="stop"
                    placeholder={`Search stops in ${currentCity.name}...`}
                    value={stopQuery}
                    onChange={setStopQuery}
                    onSelect={(item) => {
                      setStopQuery(item.name);
                      openStopDetails(item);
                    }}
                  />
                  <button className="btn" type="submit" disabled={loading}>
                    {loading ? <Loader2 size={16} /> : <Search size={16} />}
                    <span>Search</span>
                  </button>
                </form>

                <div className="list">
                  {stops.map((s) => (
                    <div
                      key={s.id}
                      className="item-card"
                      onClick={() => openStopDetails(s)}
                    >
                      <div>
                        <div className="item-title">{s.name}</div>
                        <div className="item-sub">ID: {s.id} · {s.operator}</div>
                      </div>
                      <ArrowRight size={15} color="#64748b" />
                    </div>
                  ))}
                </div>
              </div>

              <div className="map-card">
                <MapView center={currentCity.center} stops={stops} height="540px" />
              </div>
            </div>
          )}

          {/* 7. STOP DETAILS (Drill-down) */}
          {activePage === 'stop-details' && selectedStop && (
            <div className="split-view">
              <div className="panel">
                <div className="panel-header">
                  <div>
                    <h2>{selectedStop.name}</h2>
                    <div className="item-sub">Stop ID: {selectedStop.id}</div>
                  </div>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setActivePage('stops')}>
                    Back to Stops
                  </button>
                </div>

                <div className="list" style={{ marginBottom: 14 }}>
                  <div className="item-card">
                    <span className="item-sub">Operator</span>
                    <strong>{selectedStop.operator}</strong>
                  </div>
                  <div className="item-card">
                    <span className="item-sub">City</span>
                    <strong>{currentCity.name}, {currentCity.state}</strong>
                  </div>
                </div>

                <h3 style={{ margin: '0 0 8px', fontSize: '0.95rem' }}>
                  Next Buses at {selectedStop.name} ({stopDetailDepartures.length})
                </h3>
                <div className="list" style={{ maxHeight: 260 }}>
                  {stopDetailDepartures.slice(0, 15).map((d, idx) => (
                    <div
                      key={`${d.tripId}-${idx}`}
                      className="item-card"
                      onClick={() => openRouteDetails({ id: d.routeId })}
                    >
                      <div>
                        <div className="item-title">{d.ref} · {d.name}</div>
                        <div className="item-sub">Click to view route</div>
                      </div>
                      <span className="badge badge-teal">{formatTime12h(d.time)}</span>
                    </div>
                  ))}
                  {stopDetailDepartures.length === 0 && (
                    <div className="item-sub">No scheduled departures found for this stop.</div>
                  )}
                </div>
              </div>

              <div className="map-card">
                <MapView
                  center={[selectedStop.lat, selectedStop.lon]}
                  stops={[selectedStop]}
                  height="460px"
                />
              </div>
            </div>
          )}

          {/* 8. SCHEDULES */}
          {activePage === 'schedules' && (
            <SchedulesView
              city={currentCity}
              defaultRoutes={routes}
              formatTime12h={formatTime12h}
              onTrackLive={(busRef) => {
                setLiveQuery(busRef);
                setActivePage('live');
                loadLive(busRef);
              }}
              onApiMeta={setApiMeta}
            />
          )}

          {/* 9. ABOUT ZTRANSIT / DATA SOURCES */}
          {activePage === 'about' && (
            <div className="panel">
              <div className="panel-header">
                <h2>About ZTransit & Open Data Sources</h2>
                <span className="badge badge-green">100% Open-Source Stack</span>
              </div>
              <p style={{ color: 'var(--muted)', lineHeight: 1.6 }}>
                ZTransit is a full-stack Indian public transport assistant built to demonstrate genuine
                third-party API integration, backend caching/proxying, and geospatial visualization across
                <strong> 8 Indian cities</strong>.
              </p>

              <table className="data-table" style={{ marginTop: 14 }}>
                <thead>
                  <tr>
                    <th>Third-Party API</th>
                    <th>Role in ZTransit</th>
                    <th>Authentication</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>OpenStreetMap Overpass API</strong></td>
                    <td>Bus stops, bus routes, stop sequences, timetable tags</td>
                    <td>None (Public)</td>
                    <td><span className="badge badge-green">Active</span></td>
                  </tr>
                  <tr>
                    <td><strong>OpenStreetMap Nominatim</strong></td>
                    <td>Landmark & area geocoding in India</td>
                    <td>None (User-Agent)</td>
                    <td><span className="badge badge-green">Active</span></td>
                  </tr>
                  <tr>
                    <td><strong>OSRM Routing Machine</strong></td>
                    <td>Road distance, travel duration & route polylines</td>
                    <td>None (Public)</td>
                    <td><span className="badge badge-green">Active</span></td>
                  </tr>
                  <tr>
                    <td><strong>Transitland v2 API</strong></td>
                    <td>Optional GTFS schedule/operator enrichment</td>
                    <td>Free API Key</td>
                    <td><span className="badge">{health?.integrations?.transitland || 'Optional'}</span></td>
                  </tr>
                  <tr>
                    <td><strong>Delhi OTD GTFS-RT</strong></td>
                    <td>Official live bus GPS feed for Delhi</td>
                    <td>Free API Key</td>
                    <td><span className="badge">{health?.integrations?.delhiOtd || 'Optional'}</span></td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* 10. SETTINGS */}
          {activePage === 'settings' && (
            <div className="panel">
              <div className="panel-header">
                <h2>Preferences & API Configuration</h2>
              </div>
              <div className="list">
                <div className="item-card">
                  <div>
                    <div className="item-title">Distance Unit</div>
                    <div className="item-sub">Used in Journey Planner results</div>
                  </div>
                  <select
                    className="city-select"
                    value={distanceUnit}
                    onChange={(e) => setDistanceUnit(e.target.value)}
                  >
                    <option value="km">Kilometers (km)</option>
                    <option value="mi">Miles (mi)</option>
                  </select>
                </div>
                <div className="item-card">
                  <div>
                    <div className="item-title">Backend Health</div>
                    <div className="item-sub">Express proxy on http://localhost:5000</div>
                  </div>
                  <span className="badge badge-green">{health?.status || 'ok'}</span>
                </div>
              </div>
            </div>
          )}

          {/* Built-in Live API Inspector */}
          <ApiInspector apiMeta={apiMeta} />
        </main>
      </div>
    </div>
  );
}

function formatTime12h(timeStr) {
  if (!timeStr) return '--:--';
  const parts = String(timeStr).trim().split(':');
  const hh = parseInt(parts[0], 10);
  const mm = parseInt(parts[1] || '0', 10);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return timeStr;
  const normalizedH = hh % 24;
  const period = normalizedH >= 12 ? 'PM' : 'AM';
  const h12 = normalizedH % 12 === 0 ? 12 : normalizedH % 12;
  return `${h12}:${String(mm).padStart(2, '0')} ${period}`;
}

function buildLiveTimeline(stops) {
  if (!stops || stops.length === 0) return [];
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  let foundApproaching = false;

  return stops.map((s) => {
    const rawTime = s.departureTime || s.arrivalTime || '';
    const shortTime = rawTime ? rawTime.slice(0, 5) : '';
    const [hh, mm] = shortTime.split(':').map(Number);
    const stopMins = Number.isFinite(hh) && Number.isFinite(mm) ? hh * 60 + mm : null;

    let status = 'upcoming';
    let etaText = '';

    if (stopMins !== null) {
      if (stopMins < nowMins) {
        status = 'passed';
      } else if (!foundApproaching) {
        foundApproaching = true;
        status = 'approaching';
        const diff = stopMins - nowMins;
        if (diff <= 1) {
          etaText = '· Scheduled now (Timetable)';
        } else if (diff < 60) {
          etaText = `· Scheduled in ${diff} min`;
        } else {
          const hrs = Math.floor(diff / 60);
          const rem = diff % 60;
          etaText = `· Next scheduled trip (${hrs}h ${rem}m)`;
        }
      }
    }

    return {
      ...s,
      timeLabel: formatTime12h(shortTime),
      status,
      etaText
    };
  });
}

function buildScheduleRows(route, realDepartures = []) {
  const corridor =
    route?.from && route?.to ? `${route.from} → ${route.to}` : route?.name || 'City Service';
  if (realDepartures.length > 0) {
    return realDepartures.slice(0, 60).map((dep) => ({
      departure: formatTime12h(dep),
      corridor,
      status: 'Scheduled'
    }));
  }
  const departures = ['06:00', '07:00', '08:30', '10:00', '12:30', '15:00', '17:30', '20:00'];
  return departures.map((dep) => ({
    departure: formatTime12h(dep),
    corridor,
    status: 'Typical Window'
  }));
}
