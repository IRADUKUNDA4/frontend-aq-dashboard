import { NavLink } from "react-router-dom";
import { Activity, BarChart3, HeartPulse, History, Leaf, Map, TrendingUp } from "lucide-react";

export const NAV = [
  { to: "/live", label: "Live", icon: Activity, title: "Live monitoring", desc: "Latest readings and forecasts from the device" },
  { to: "/map", label: "Map", icon: Map, title: "Road map", desc: "PM2.5 along the monitored corridors" },
  { to: "/forecasts", label: "Forecasts", icon: TrendingUp, title: "Forecasts", desc: "1, 6, 12 and 24 hours ahead, with uncertainty" },
  { to: "/performance", label: "Model performance", icon: BarChart3, title: "Model performance", desc: "How the models compare on the test period" },
  { to: "/history", label: "History", icon: History, title: "History", desc: "Patterns by hour, day and road segment" },
  { to: "/health", label: "System health", icon: HeartPulse, title: "System health", desc: "Device, network and model status" },
];

export default function Sidebar({ modelVersion }) {
  return (
    <aside className="sidebar" aria-label="Main navigation">
      <div className="brand">
        <span className="brand-icon"><Leaf size={20} /></span>
        <div className="brand-text">
          <strong>Kigali AQ</strong>
          <span>Mobile air-quality monitoring</span>
        </div>
      </div>
      <nav>
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => "nav-item" + (isActive ? " active" : "")}>
            <Icon size={18} aria-hidden="true" />
            <span className="nav-label">{label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-footer">
        {modelVersion && <span className="version" title="Model version">Model {modelVersion}</span>}
      </div>
    </aside>
  );
}
