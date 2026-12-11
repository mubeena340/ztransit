import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';

/**
 * Reusable debounced autocomplete input for bus stops/areas or bus routes.
 */
export default function SearchAutocomplete({
  cityId,
  mode = 'stop', // 'stop' | 'route'
  value,
  onChange,
  onSelect,
  placeholder
}) {
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    const q = (value || '').trim();
    if (q.length < 2 || q.startsWith('My Current Location')) {
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        if (mode === 'route') {
          const res = await api.getRoutes(cityId, q, 8);
          setSuggestions(res.routes || []);
        } else {
          const res = await api.getStops(cityId, q, 8);
          setSuggestions(res.stops || []);
        }
        setOpen(true);
      } catch {
        // ignore transient typing errors
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [value, cityId, mode]);

  return (
    <div className="autocomplete-wrap" ref={wrapRef}>
      <input
        className="input"
        placeholder={placeholder}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
        }}
        onFocus={() => suggestions.length > 0 && setOpen(true)}
      />

      {open && suggestions.length > 0 && (
        <div className="autocomplete-menu">
          {suggestions.map((item) => (
            <button
              key={item.id}
              type="button"
              className="autocomplete-item"
              onClick={() => {
                setOpen(false);
                onSelect?.(item);
              }}
            >
              <span style={{ color: '#0f172a' }}>
                <strong>{mode === 'route' ? item.ref : item.name}</strong>
                {mode === 'route' ? ` · ${item.name}` : ''}
              </span>
              <span className="badge badge-teal">
                {mode === 'route' ? 'Bus' : 'Stop'}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
