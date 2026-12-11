/**
 * Supported Indian cities with bounding boxes [south, west, north, east]
 * focused on dense urban transit cores so Overpass queries stay fast and reliable.
 */
export const CITIES = {
  chennai: {
    id: 'chennai',
    name: 'Chennai',
    state: 'Tamil Nadu',
    agency: 'MTC (Metropolitan Transport Corporation)',
    center: [13.0827, 80.2707],
    bbox: [12.90, 80.12, 13.18, 80.32],
    osmAreaName: 'Chennai',
    gtfsFeedPath: 'tamil-nadu/chennai/mtc-bus.zip',
    liveTrackingAvailable: false,
    liveTrackingNote: 'MTC does not expose an open public real-time GPS API. Showing real OSM stops, routes, and OSRM journey routing.'
  },
  delhi: {
    id: 'delhi',
    name: 'Delhi',
    state: 'Delhi NCR',
    agency: 'DTC / DIMTS Cluster',
    center: [28.6139, 77.2090],
    bbox: [28.48, 77.05, 28.75, 77.35],
    osmAreaName: 'Delhi',
    gtfsFeedPath: 'delhi/bus.zip',
    liveTrackingAvailable: true,
    liveTrackingNote: 'Official GTFS-RT live vehicle feed supported via Open Transit Data Delhi (otd.delhi.gov.in) when DELHI_OTD_API_KEY is configured.'
  },
  bengaluru: {
    id: 'bengaluru',
    name: 'Bengaluru',
    state: 'Karnataka',
    agency: 'BMTC (Bengaluru Metropolitan Transport Corporation)',
    center: [12.9716, 77.5946],
    bbox: [12.85, 77.48, 13.08, 77.72],
    osmAreaName: 'Bengaluru',
    gtfsFeedPath: 'karnataka/bengaluru/bus.zip',
    liveTrackingAvailable: false,
    liveTrackingNote: 'BMTC does not expose an open public real-time GPS API. Showing real OSM stops, routes, and OSRM journey routing.'
  },
  mumbai: {
    id: 'mumbai',
    name: 'Mumbai',
    state: 'Maharashtra',
    agency: 'BEST (Brihanmumbai Electric Supply & Transport)',
    center: [19.0760, 72.8777],
    bbox: [18.89, 72.77, 19.27, 72.98],
    osmAreaName: 'Mumbai',
    gtfsFeedPath: 'maharashtra/mumbai/bus.zip',
    liveTrackingAvailable: false,
    liveTrackingNote: 'BEST does not expose an open public real-time GPS API. Showing real OSM stops, routes, and OSRM journey routing.'
  },
  hyderabad: {
    id: 'hyderabad',
    name: 'Hyderabad',
    state: 'Telangana',
    agency: 'TGSRTC (Telangana State Road Transport Corporation)',
    center: [17.3850, 78.4867],
    bbox: [17.28, 78.35, 17.52, 78.58],
    osmAreaName: 'Hyderabad',
    gtfsFeedPath: 'telangana/hyderabad/bus.zip',
    liveTrackingAvailable: false,
    liveTrackingNote: 'TGSRTC does not expose an open public real-time GPS API. Showing real OSM stops, routes, and OSRM journey routing.'
  },
  kolkata: {
    id: 'kolkata',
    name: 'Kolkata',
    state: 'West Bengal',
    agency: 'WBTC (West Bengal Transport Corporation)',
    center: [22.5726, 88.3639],
    bbox: [22.45, 88.26, 22.66, 88.45],
    osmAreaName: 'Kolkata',
    gtfsFeedPath: 'west-bengal/wbtc/bus.zip',
    liveTrackingAvailable: false,
    liveTrackingNote: 'WBTC does not expose an open public real-time GPS API. Showing real OSM stops, routes, and OSRM journey routing.'
  },
  pune: {
    id: 'pune',
    name: 'Pune',
    state: 'Maharashtra',
    agency: 'PMPML (Pune Mahanagar Parivahan Mahamandal Ltd)',
    center: [18.5204, 73.8567],
    bbox: [18.42, 73.75, 18.62, 73.96],
    osmAreaName: 'Pune',
    gtfsFeedPath: 'maharashtra/pune/bus.zip',
    liveTrackingAvailable: false,
    liveTrackingNote: 'PMPML does not expose an open public real-time GPS API. Showing real OSM stops, routes, and OSRM journey routing.'
  },
  kochi: {
    id: 'kochi',
    name: 'Kochi',
    state: 'Kerala',
    agency: 'KSRTC / Kochi Metro Feeder',
    center: [9.9312, 76.2673],
    bbox: [9.88, 76.22, 10.05, 76.38],
    osmAreaName: 'Kochi',
    gtfsFeedPath: 'kerala/kochi/bus.zip',
    liveTrackingAvailable: false,
    liveTrackingNote: 'KSRTC does not expose an open public real-time GPS API. Showing real GTFS stops, routes, and OSRM journey routing.'
  },
  ahmedabad: {
    id: 'ahmedabad',
    name: 'Ahmedabad',
    state: 'Gujarat',
    agency: 'AMTS / Janmarg BRTS',
    center: [23.0225, 72.5714],
    bbox: [22.95, 72.48, 23.12, 72.68],
    osmAreaName: 'Ahmedabad',
    gtfsFeedPath: 'gujarat/ahmedabad/bus.zip',
    liveTrackingAvailable: false,
    liveTrackingNote: 'AMTS/BRTS does not expose an open public real-time GPS API. Showing real GTFS routes, stops, and OSRM journey routing.'
  },
  chandigarh: {
    id: 'chandigarh',
    name: 'Chandigarh',
    state: 'Chandigarh Tricity',
    agency: 'CTU (Chandigarh Transport Undertaking)',
    center: [30.7333, 76.7794],
    bbox: [30.65, 76.68, 30.80, 76.86],
    osmAreaName: 'Chandigarh',
    gtfsFeedPath: 'chandigarh/tricity/bus.zip',
    liveTrackingAvailable: false,
    liveTrackingNote: 'CTU does not expose an open public real-time GPS API. Showing real GTFS routes, stops, and OSRM journey routing.'
  },
  jaipur: {
    id: 'jaipur',
    name: 'Jaipur',
    state: 'Rajasthan',
    agency: 'JCTSL (Jaipur City Transport)',
    center: [26.9124, 75.7873],
    bbox: [26.82, 75.70, 26.98, 75.88],
    osmAreaName: 'Jaipur',
    gtfsFeedPath: 'rajasthan/jaipur/bus.zip',
    liveTrackingAvailable: false,
    liveTrackingNote: 'JCTSL does not expose an open public real-time GPS API. Showing real GTFS routes, stops, and OSRM journey routing.'
  },
  lucknow: {
    id: 'lucknow',
    name: 'Lucknow',
    state: 'Uttar Pradesh',
    agency: 'LCTSL (Lucknow City Transport)',
    center: [26.8467, 80.9462],
    bbox: [26.76, 80.85, 26.94, 81.05],
    osmAreaName: 'Lucknow',
    gtfsFeedPath: 'uttar-pradesh/lucknow/bus.zip',
    liveTrackingAvailable: false,
    liveTrackingNote: 'LCTSL does not expose an open public real-time GPS API. Showing real GTFS routes, stops, and OSRM journey routing.'
  },
  guwahati: {
    id: 'guwahati',
    name: 'Guwahati',
    state: 'Assam',
    agency: 'ASTC City Bus',
    center: [26.1445, 91.7362],
    bbox: [26.08, 91.64, 26.22, 91.84],
    osmAreaName: 'Guwahati',
    gtfsFeedPath: 'assam/guwahati/bus.zip',
    liveTrackingAvailable: false,
    liveTrackingNote: 'ASTC does not expose an open public real-time GPS API. Showing real GTFS routes, stops, and OSRM journey routing.'
  },
  patna: {
    id: 'patna',
    name: 'Patna',
    state: 'Bihar',
    agency: 'BSRTC City Bus',
    center: [25.5941, 85.1376],
    bbox: [25.54, 85.05, 25.66, 85.24],
    osmAreaName: 'Patna',
    gtfsFeedPath: 'bihar/patna/bus.zip',
    liveTrackingAvailable: false,
    liveTrackingNote: 'BSRTC does not expose an open public real-time GPS API. Showing real GTFS routes, stops, and OSRM journey routing.'
  }
};

export function getCityConfig(cityId) {
  const key = (cityId || 'chennai').toLowerCase().trim();
  return CITIES[key] || null;
}
