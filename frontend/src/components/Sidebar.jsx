import React from 'react';
import {
  LayoutDashboard,
  Navigation,
  Bus,
  Radio,
  MapPin,
  CalendarClock,
  Info,
  Settings
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'journey', label: 'Journey Planner', icon: Navigation },
  { id: 'routes', label: 'Find Buses', icon: Bus },
  { id: 'live', label: 'Live Tracking', icon: Radio },
  { id: 'stops', label: 'Bus Stops', icon: MapPin },
  { id: 'schedules', label: 'Schedules', icon: CalendarClock }
];

const SECONDARY_ITEMS = [
  { id: 'about', label: 'About ZTransit', icon: Info },
  { id: 'settings', label: 'Settings', icon: Settings }
];

export default function Sidebar({ activePage, onNavigate }) {
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="sidebar-logo">
          <Bus size={21} />
        </div>
        <div>
          <h1>ZTransit</h1>
          <p>Move through the city. Smarter.</p>
        </div>
      </div>

      <nav className="sidebar-nav">
        <div className="nav-section-label">Transit Assistant</div>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${activePage === item.id ? 'active' : ''}`}
              onClick={() => onNavigate(item.id)}
            >
              <Icon size={17} />
              <span>{item.label}</span>
            </button>
          );
        })}

        <div className="nav-section-label">Platform & Docs</div>
        {SECONDARY_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${activePage === item.id ? 'active' : ''}`}
              onClick={() => onNavigate(item.id)}
            >
              <Icon size={17} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <span className="status-dot" />
        <span>Open-Source APIs Connected</span>
      </div>
    </aside>
  );
}
