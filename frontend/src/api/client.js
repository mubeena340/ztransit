const API_BASE = '/api';

async function request(path) {
  const res = await fetch(`${API_BASE}${path}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getCities: () => request('/cities'),
  getStops: (city, q = '', limit = 60) =>
    request(`/stops?city=${encodeURIComponent(city)}&q=${encodeURIComponent(q)}&limit=${limit}`),
  getRoutes: (city, q = '', limit = 40) =>
    request(`/routes?city=${encodeURIComponent(city)}&q=${encodeURIComponent(q)}&limit=${limit}`),
  getRouteDetails: (city, routeId, direction = null) => {
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const dirParam = direction ? `&direction=${encodeURIComponent(direction)}` : '';
    return request(
      `/routes/${encodeURIComponent(routeId)}?city=${encodeURIComponent(city)}&nowMins=${nowMins}${dirParam}`
    );
  },
  getTripStops: (city, tripId) =>
    request(`/trips/${encodeURIComponent(tripId)}?city=${encodeURIComponent(city)}`),
  getStopDepartures: (city, stopId) => {
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    return request(`/stops/${encodeURIComponent(stopId)}/departures?city=${encodeURIComponent(city)}&nowMins=${nowMins}`);
  },
  planJourney: (city, from, to, fromCoords = null) => {
    const coords =
      fromCoords?.lat && fromCoords?.lon
        ? `&fromLat=${encodeURIComponent(fromCoords.lat)}&fromLon=${encodeURIComponent(fromCoords.lon)}`
        : '';
    return request(
      `/journey?city=${encodeURIComponent(city)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}${coords}`
    );
  },
  getLiveStatus: (city) => request(`/live?city=${encodeURIComponent(city)}`),
  getTraffic: (city) => request(`/traffic?city=${encodeURIComponent(city)}`)
};
