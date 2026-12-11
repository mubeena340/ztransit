import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Bookmark,
  Clock,
  Loader2,
  MapPin,
  Radio,
  Search
} from 'lucide-react';
import { api } from '../api/client.js';

const POPULAR_CHIPS = {
  chennai: ['21G', '570', '51FCT', 'Guindy', 'Velachery', 'Tambaram'],
  delhi: ['534', '764', '410', 'Kashmere Gate', 'Connaught Place'],
  bengaluru: ['500C', '335E', 'Majestic', 'Silk Board', 'Whitefield'],
  mumbai: ['A-1', 'C-1', 'Dadar', 'Bandra', 'Andheri'],
  hyderabad: ['218', '10H', 'Secunderabad', 'Gachibowli', 'Koti']
};

export default function SchedulesView({
  city,
  defaultRoutes,
  formatTime12h,
  onTrackLive,
  onApiMeta
}) {
  const [mode, setMode] = useState('route'); // 'route' | 'stop'
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [scheduleDate, setScheduleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Single source of truth for Route mode
  const [selectedRoute, setSelectedRoute] = useState(null);
  const [directions, setDirections] = useState([]);
  const [activeDirectionId, setActiveDirectionId] = useState(null);
  const [departuresList, setDeparturesList] = useState([]);
  const [selectedTripId, setSelectedTripId] = useState(null);
  const [selectedDepTime, setSelectedDepTime] = useState('');
  const [stops, setStops] = useState([]);
  const [timeFilter, setTimeFilter] = useState('all'); // all | upcoming | morning | afternoon | evening

  // Stop Departure Board mode
  const [selectedStop, setSelectedStop] = useState(null);
  const [stopDepartures, setStopDepartures] = useState([]);

  // Bookmarks in localStorage
  const [bookmarks, setBookmarks] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('ztransit_bookmarks') || '[]');
    } catch {
      return [];
    }
  });

  // Load initial route when city changes
  useEffect(() => {
    setQuery('');
    setSuggestions([]);
    setSelectedStop(null);
    setStopDepartures([]);
    if (defaultRoutes?.[0]) {
      loadRoute(defaultRoutes[0].id);
    }
  }, [city.id, defaultRoutes?.[0]?.id]);

  // Debounced instant-filter autocomplete
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        if (mode === 'route') {
          const res = await api.getRoutes(city.id, trimmed, 10);
          setSuggestions(res.routes || []);
        } else {
          const res = await api.getStops(city.id, trimmed, 10);
          setSuggestions(res.stops || []);
        }
        setShowDropdown(true);
      } catch {
        // ignore transient typing errors
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [query, mode, city.id]);

  async function loadRoute(routeId, directionId = null) {
    setLoading(true);
    setError('');
    try {
      const res = await api.getRouteDetails(city.id, routeId, directionId);
      setSelectedRoute(res.route);
      setDirections(res.directions || []);
      setActiveDirectionId(res.activeDirectionId || null);
      setDeparturesList(res.departuresList || []);
      setSelectedTripId(res.selectedTripId || null);
      const matchedDep = (res.departuresList || []).find((d) => d.tripId === res.selectedTripId);
      setSelectedDepTime(matchedDep?.time || res.stops?.[0]?.departureTime?.slice(0, 5) || '');
      setStops(res.stops || []);
      onApiMeta?.(res.apiMeta);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleSelectDeparture(dep) {
    setSelectedTripId(dep.tripId);
    setSelectedDepTime(dep.time);
    setLoading(true);
    try {
      const res = await api.getTripStops(city.id, dep.tripId);
      setStops(res.stops || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleReverseDirection() {
    if (directions.length < 2) return;
    const currentIdx = directions.findIndex((d) => d.directionId === activeDirectionId);
    const nextDir = directions[(currentIdx + 1) % directions.length];
    if (nextDir && selectedRoute) {
      await loadRoute(selectedRoute.id, nextDir.directionId);
    }
  }

  async function loadStopBoard(stop) {
    setMode('stop');
    setShowDropdown(false);
    setLoading(true);
    setError('');
    try {
      const res = await api.getStopDepartures(city.id, stop.id);
      setSelectedStop(res.stop);
      setStopDepartures(res.departures || []);
      onApiMeta?.(res.apiMeta);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleChipClick(chip) {
    setQuery(chip);
    setShowDropdown(false);
    if (mode === 'route') {
      const res = await api.getRoutes(city.id, chip, 5);
      if (res.routes?.[0]) {
        loadRoute(res.routes[0].id);
      }
    } else {
      const res = await api.getStops(city.id, chip, 5);
      if (res.stops?.[0]) {
        loadStopBoard(res.stops[0]);
      }
    }
  }

  function toggleBookmark() {
    if (!selectedRoute) return;
    const key = `${city.id}:${selectedRoute.id}`;
    const exists = bookmarks.some((b) => b.key === key);
    const updated = exists
      ? bookmarks.filter((b) => b.key !== key)
      : [...bookmarks, { key, cityId: city.id, id: selectedRoute.id, ref: selectedRoute.ref, name: selectedRoute.name }];
    setBookmarks(updated);
    localStorage.setItem('ztransit_bookmarks', JSON.stringify(updated));
  }

  const isBookmarked = selectedRoute && bookmarks.some((b) => b.key === `${city.id}:${selectedRoute.id}`);

  // Time awareness against selectedDate + current clock
  const todayStr = new Date().toISOString().slice(0, 10);
  const isToday = scheduleDate === todayStr;
  const isPastDate = scheduleDate < todayStr;
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();

  const nextUpcomingDep = isToday
    ? departuresList.find((d) => d.minutes >= nowMins)
    : !isPastDate
      ? departuresList[0]
      : null;

  const filteredDepartures = departuresList.filter((d) => {
    if (timeFilter === 'upcoming') return isToday ? d.minutes >= nowMins : !isPastDate;
    if (timeFilter === 'morning') return d.minutes < 12 * 60;
    if (timeFilter === 'afternoon') return d.minutes >= 12 * 60 && d.minutes < 17 * 60;
    if (timeFilter === 'evening') return d.minutes >= 17 * 60;
    return true;
  });

  const originStartMins = toMins(stops[0]?.departureTime || stops[0]?.arrivalTime);
  const chips = POPULAR_CHIPS[city.id] || (defaultRoutes || []).slice(0, 5).map((r) => r.ref);

  return (
    <div className="panel">
      <div className="panel-header" style={{ flexWrap: 'wrap' }}>
        <div>
          <h2>Bus Schedules — {city.name}</h2>
          <div className="item-sub">Real timetables, direction switching & stop departure boards</div>
        </div>

        <div className="segmented-control">
          <button
            type="button"
            className={`segment-btn ${mode === 'route' ? 'active' : ''}`}
            onClick={() => {
              setMode('route');
              setQuery('');
              setSuggestions([]);
            }}
          >
            By Bus Route
          </button>
          <button
            type="button"
            className={`segment-btn ${mode === 'stop' ? 'active' : ''}`}
            onClick={() => {
              setMode('stop');
              setQuery('');
              setSuggestions([]);
            }}
          >
            By Area / Stop
          </button>
        </div>
      </div>

      {/* Autocomplete Search + Date */}
      <div className="search-row" style={{ alignItems: 'flex-start' }}>
        <div className="autocomplete-wrap">
          <input
            className="input"
            placeholder={
              mode === 'route'
                ? `Type bus no. or area (e.g. 21G, Guindy, Velachery)...`
                : `Type stop or area name in ${city.name}...`
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => suggestions.length > 0 && setShowDropdown(true)}
          />
          {showDropdown && suggestions.length > 0 && (
            <div className="autocomplete-menu">
              {suggestions.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="autocomplete-item"
                  onClick={() => {
                    setShowDropdown(false);
                    setQuery(mode === 'route' ? `${item.ref} — ${item.name}` : item.name);
                    if (mode === 'route') loadRoute(item.id);
                    else loadStopBoard(item);
                  }}
                >
                  <span>
                    <strong>{mode === 'route' ? item.ref : item.name}</strong>
                    {mode === 'route' ? ` · ${item.name}` : ''}
                  </span>
                  <span className="badge badge-teal">
                    {mode === 'route' ? 'Route' : 'Stop'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <input
          type="date"
          className="input"
          style={{ maxWidth: 175 }}
          value={scheduleDate}
          onChange={(e) => setScheduleDate(e.target.value)}
        />
      </div>

      {/* Popular Chips */}
      <div className="filter-chips" style={{ alignItems: 'center' }}>
        <span className="item-sub" style={{ marginRight: 4 }}>Popular:</span>
        {chips.map((c) => (
          <button key={c} type="button" className="chip" onClick={() => handleChipClick(c)}>
            {c}
          </button>
        ))}
      </div>

      {error && <div className="alert alert-error" style={{ marginBottom: 12 }}>{error}</div>}

      {/* ROUTE MODE */}
      {mode === 'route' && selectedRoute && (
        <>
          <div
            className="alert alert-info"
            style={{
              marginBottom: 14,
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10
            }}
          >
            <div>
              <strong style={{ fontSize: '0.98rem' }}>
                {selectedRoute.ref} — {selectedRoute.from} → {selectedRoute.to}
              </strong>
              <div className="item-sub" style={{ color: '#0369a1', marginTop: 2 }}>
                {departuresList.length} scheduled departures · Service: {formatTime12h(departuresList[0]?.time)} – {formatTime12h(departuresList[departuresList.length - 1]?.time)}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {directions.length > 1 && (
                <button type="button" className="btn btn-outline btn-sm" onClick={handleReverseDirection} disabled={loading}>
                  <ArrowLeftRight size={14} />
                  <span>Reverse Direction</span>
                </button>
              )}
              <button type="button" className="btn btn-outline btn-sm" onClick={() => onTrackLive(selectedRoute.ref)}>
                <Radio size={14} />
                <span>Track Live</span>
              </button>
              <button
                type="button"
                className={`btn btn-sm ${isBookmarked ? '' : 'btn-outline'}`}
                onClick={toggleBookmark}
              >
                <Bookmark size={14} />
                <span>{isBookmarked ? 'Saved' : 'Bookmark'}</span>
              </button>
            </div>
          </div>

          <div className="split-view">
            {/* Left: Interactive Departures */}
            <div>
              <div className="filter-chips">
                {['all', 'upcoming', 'morning', 'afternoon', 'evening'].map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={`chip ${timeFilter === f ? 'active' : ''}`}
                    onClick={() => setTimeFilter(f)}
                  >
                    {f[0].toUpperCase() + f.slice(1)}
                  </button>
                ))}
              </div>

              <div className="list" style={{ maxHeight: 400 }}>
                {filteredDepartures.map((dep) => {
                  const departed = isPastDate || (isToday && dep.minutes < nowMins);
                  const isNext = nextUpcomingDep && nextUpcomingDep.tripId === dep.tripId;
                  const isSelected = selectedTripId === dep.tripId;
                  const diff = dep.minutes - nowMins;

                  return (
                    <div
                      key={dep.tripId}
                      className={`departure-row ${isSelected ? 'selected' : ''} ${departed ? 'departed' : ''}`}
                      onClick={() => handleSelectDeparture(dep)}
                    >
                      <div>
                        <div className="item-title">{formatTime12h(dep.time)}</div>
                        <div className="item-sub">
                          {selectedRoute.from} → {selectedRoute.to}
                        </div>
                      </div>
                      {isNext ? (
                        <span className="badge badge-amber">
                          Next · {diff < 60 ? `in ${diff}m` : `in ${Math.floor(diff / 60)}h ${diff % 60}m`}
                        </span>
                      ) : departed ? (
                        <span className="badge" style={{ background: '#e2e8f0', color: '#475569' }}>
                          Departed
                        </span>
                      ) : (
                        <span className="badge badge-teal">Scheduled</span>
                      )}
                    </div>
                  );
                })}
                {filteredDepartures.length === 0 && (
                  <div className="item-sub">No departures in this time window.</div>
                )}
              </div>
            </div>

            {/* Right: Vertical Stop-by-Stop Timeline */}
            <div>
              <div className="panel-header" style={{ marginBottom: 10 }}>
                <h3>
                  Stop-by-Stop Timings for {formatTime12h(selectedDepTime)} departure · {stops.length} stops
                </h3>
                {loading && <Loader2 size={16} />}
              </div>

              <div className="timeline" style={{ maxHeight: 420 }}>
                {stops.map((st, idx) => {
                  const stopTime = (st.departureTime || st.arrivalTime || '').slice(0, 5);
                  const stopMins = toMins(stopTime);
                  const elapsed =
                    originStartMins !== null && stopMins !== null && stopMins >= originStartMins
                      ? stopMins - originStartMins
                      : null;
                  const dotClass =
                    idx === 0 ? 'passed' : idx === stops.length - 1 ? 'approaching' : '';

                  return (
                    <div key={`${st.id}-${idx}`} className="timeline-item">
                      <div className="timeline-track">
                        <div className={`timeline-dot ${dotClass}`} />
                        {idx < stops.length - 1 && <div className="timeline-line passed" />}
                      </div>
                      <div className="timeline-content">
                        <div>
                          <div className="timeline-stop-name">{st.name}</div>
                          <button
                            type="button"
                            className="chip"
                            style={{ marginTop: 4, padding: '2px 8px', fontSize: '0.7rem' }}
                            onClick={() => loadStopBoard(st)}
                          >
                            See all buses at this stop
                          </button>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div className="timeline-time" style={{ fontWeight: 700, color: 'var(--text)' }}>
                            {formatTime12h(stopTime)}
                          </div>
                          {elapsed !== null && (
                            <div className="item-sub">+{elapsed} min</div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}

      {/* STOP DEPARTURE BOARD MODE */}
      {mode === 'stop' && (
        <div>
          {selectedStop ? (
            <>
              <div className="alert alert-info" style={{ marginBottom: 12 }}>
                <strong>
                  <MapPin size={14} style={{ verticalAlign: 'middle' }} /> {selectedStop.name}
                </strong>
                {' · '}Showing {stopDepartures.length} scheduled bus departures passing through this stop
              </div>

              <div className="list" style={{ maxHeight: 420 }}>
                {stopDepartures.map((d, idx) => {
                  const diff = d.minutes - nowMins;
                  const isUpcoming = isToday ? d.minutes >= nowMins : !isPastDate;
                  return (
                    <div
                      key={`${d.tripId}-${idx}`}
                      className="item-card"
                      onClick={() => {
                        setMode('route');
                        loadRoute(d.routeId);
                      }}
                    >
                      <div>
                        <div className="item-title">
                          {d.ref} · {d.name}
                        </div>
                        <div className="item-sub">Click to view full route timetable</div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontWeight: 700 }}>{formatTime12h(d.time)}</div>
                        {isToday && isUpcoming && diff <= 60 && (
                          <span className="badge badge-amber">in {diff}m</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="alert alert-info">
              Search any bus stop or area above (or click a popular chip like <strong>Guindy</strong>) to view all buses passing through that stop.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function toMins(t) {
  if (!t) return null;
  const [h, m] = String(t).trim().slice(0, 5).split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
}
