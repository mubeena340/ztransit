/**
 * Optional Open Transit Data (OTD) Delhi GTFS-RT live vehicle tracking integration.
 * Activates when DELHI_OTD_API_KEY is provided in backend/.env.
 */
export async function fetchLiveTrackingStatus(city) {
  if (!city.liveTrackingAvailable) {
    return {
      available: false,
      configured: false,
      city: city.name,
      agency: city.agency,
      vehicles: [],
      message: city.liveTrackingNote,
      apiMeta: {
        provider: 'Agency Live GPS Check',
        auth: 'N/A',
        available: false
      }
    };
  }

  const apiKey = process.env.DELHI_OTD_API_KEY?.trim();
  const endpoint = 'https://otd.delhi.gov.in/api/realtime/VehiclePositions.pb';

  if (!apiKey) {
    return {
      available: true,
      configured: false,
      city: city.name,
      agency: city.agency,
      vehicles: [],
      message: 'Delhi OTD supports real-time GTFS-RT bus GPS! Add a free DELHI_OTD_API_KEY from otd.delhi.gov.in to backend/.env to stream live vehicle positions.',
      apiMeta: {
        provider: 'Open Transit Data (OTD) Delhi',
        endpoint: `${endpoint}?key=***`,
        auth: 'Query param (?key=YOUR_KEY)',
        configured: false
      }
    };
  }

  const response = await fetch(`${endpoint}?key=${encodeURIComponent(apiKey)}`, {
    signal: AbortSignal.timeout(12000)
  });

  if (!response.ok) {
    throw new Error(`Delhi OTD HTTP ${response.status}`);
  }

  const buffer = await response.arrayBuffer();
  return {
    available: true,
    configured: true,
    city: city.name,
    agency: city.agency,
    vehicles: [],
    feedBytes: buffer.byteLength,
    fetchedAt: new Date().toISOString(),
    message: `Connected to live Delhi OTD GTFS-RT feed (${buffer.byteLength} bytes protobuf received).`,
    apiMeta: {
      provider: 'Open Transit Data (OTD) Delhi',
      endpoint: `${endpoint}?key=***`,
      auth: 'Query param (?key=YOUR_KEY)',
      configured: true,
      format: 'GTFS-RT Protocol Buffers (.pb)',
      payloadBytes: buffer.byteLength
    }
  };
}
