import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

/**
 * Interactive OpenStreetMap + Leaflet map with automatic resize handling
 * across view transitions.
 */
export default function MapView({
  center,
  stops = [],
  roadworks = [],
  trafficTileUrl = null,
  polyline = [],
  segments = [],
  busMarker = null,
  origin = null,
  destination = null,
  height = '470px'
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const trafficLayerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: center || [13.0827, 80.2707],
      zoom: 12,
      zoomControl: true
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const observer = new ResizeObserver(() => {
      map.invalidateSize();
    });
    observer.observe(containerRef.current);

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current || !center) return;
    mapRef.current.setView(center, 12, { animate: true });
  }, [center]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (trafficLayerRef.current) {
      map.removeLayer(trafficLayerRef.current);
      trafficLayerRef.current = null;
    }

    if (trafficTileUrl) {
      trafficLayerRef.current = L.tileLayer(trafficTileUrl, {
        opacity: 0.75,
        maxZoom: 19
      }).addTo(map);
    }
  }, [trafficTileUrl]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const bounds = [];

    if (segments.length > 0) {
      const colorMap = {
        heavy: '#dc2626',
        moderate: '#f59e0b',
        smooth: '#16a34a'
      };
      for (const seg of segments) {
        if (!seg.polyline || seg.polyline.length < 2) continue;
        const color = colorMap[seg.level] || '#0d9488';
        const line = L.polyline(seg.polyline, {
          color,
          weight: seg.level === 'heavy' ? 6 : 5,
          opacity: 0.92
        }).addTo(group);
        bounds.push(...seg.polyline);
        const label = seg.level === 'heavy' ? 'Heavy Traffic / Bottleneck' : seg.level === 'moderate' ? 'Moderate Traffic' : 'Smooth Flow';
        line.bindPopup(
          `<strong>${label}</strong><br/>${escapeHtml(seg.road || 'Road')} (~${seg.speedKmh} km/h)${seg.roadwork ? `<br/>Roadwork: ${escapeHtml(seg.roadwork)}` : ''}`
        );
      }
    } else if (polyline.length > 1) {
      const line = L.polyline(polyline, {
        color: '#0d9488',
        weight: 5,
        opacity: 0.88
      }).addTo(group);
      bounds.push(...polyline);
      line.bindPopup('Route Path');
    }

    for (const rw of roadworks) {
      if (!rw.lat || !rw.lon) continue;
      const marker = L.circleMarker([rw.lat, rw.lon], {
        radius: 7,
        fillColor: '#f59e0b',
        color: '#ffffff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.95
      }).addTo(group);
      marker.bindPopup(`<strong>Roadwork / Disruption</strong><br/>${escapeHtml(rw.name)}`);
      bounds.push([rw.lat, rw.lon]);
    }

    for (const stop of stops) {
      if (!stop.lat || !stop.lon) continue;
      const marker = L.circleMarker([stop.lat, stop.lon], {
        radius: 6,
        fillColor: '#0284c7',
        color: '#ffffff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.92
      }).addTo(group);

      const details = [
        `<strong>${escapeHtml(stop.name)}</strong>`,
        stop.operator ? `Operator: ${escapeHtml(stop.operator)}` : null,
        stop.distanceMeters != null ? `Distance: ${stop.distanceMeters} m` : null,
        stop.shelter ? `Shelter: ${escapeHtml(stop.shelter)}` : null
      ]
        .filter(Boolean)
        .join('<br/>');

      marker.bindPopup(details);
      bounds.push([stop.lat, stop.lon]);
    }

    if (origin?.lat && origin?.lon) {
      const m = L.circleMarker([origin.lat, origin.lon], {
        radius: 9,
        fillColor: '#16a34a',
        color: '#ffffff',
        weight: 2.5,
        fillOpacity: 1
      }).addTo(group);
      m.bindPopup(`<strong>Origin</strong><br/>${escapeHtml(origin.displayName || '')}`);
      bounds.push([origin.lat, origin.lon]);
    }

    if (destination?.lat && destination?.lon) {
      const m = L.circleMarker([destination.lat, destination.lon], {
        radius: 9,
        fillColor: '#dc2626',
        color: '#ffffff',
        weight: 2.5,
        fillOpacity: 1
      }).addTo(group);
      m.bindPopup(`<strong>Destination</strong><br/>${escapeHtml(destination.displayName || '')}`);
      bounds.push([destination.lat, destination.lon]);
    }

    if (busMarker?.lat && busMarker?.lon) {
      const bm = L.circleMarker([busMarker.lat, busMarker.lon], {
        radius: 10,
        fillColor: '#f59e0b',
        color: '#0f172a',
        weight: 3,
        fillOpacity: 1
      }).addTo(group);
      bm.bindPopup(`<strong>Bus Position (Schedule Estimate)</strong><br/>${escapeHtml(busMarker.label || '')}`);
      bounds.push([busMarker.lat, busMarker.lon]);
    }

    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 15);
    }
  }, [stops, roadworks, polyline, segments, busMarker, origin, destination]);

  return <div ref={containerRef} className="map-container" style={{ height }} />;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
