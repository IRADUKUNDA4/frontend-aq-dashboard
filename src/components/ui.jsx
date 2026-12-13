import { AlertTriangle, Loader2 } from "lucide-react";
import { pm25Aqi, pm25Category } from "../lib/aqi";
import { HORIZONS } from "../config";

export function Card({ title, subtitle, actions, children, className = "" }) {
  return (
    <section className={"card " + className}>
      {(title || actions) && (
        <header className="card-head">
          <div>
            {title && <h2>{title}</h2>}
            {subtitle && <p className="muted">{subtitle}</p>}
          </div>
          {actions && <div className="card-actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function StatCard({ label, value, unit, sub, accent, children }) {
  return (
    <div className="stat" style={accent ? { borderTopColor: accent } : undefined}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">
        {value}
        {unit && <small>{unit}</small>}
      </span>
      {sub && <span className="stat-sub">{sub}</span>}
      {children}
    </div>
  );
}

export function AqiBadge({ value, label, showIndex = false }) {
  const c = pm25Category(value);
  const aqi = pm25Aqi(value);
  const text = label ?? c.short;
  return (
    <span className="aqi-badge" style={{ background: c.color, color: c.text }}
      title={aqi == null ? c.label : `AQI ${aqi} · ${c.label}`}>
      {showIndex && aqi != null ? `AQI ${aqi} · ${text}` : text}
    </span>
  );
}

export function Select({ label, value, onChange, options, disabled }) {
  return (
    <label className="select">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}

export function HorizonSelect({ value, onChange, disabled }) {
  return (
    <Select label="Horizon" value={value} disabled={disabled} onChange={(v) => onChange(Number(v))}
      options={HORIZONS.map((h) => ({ value: h, label: `${h} h ahead` }))} />
  );
}

export function Loading({ label = "Loading…" }) {
  return (
    <div className="state" role="status">
      <Loader2 className="spin" size={18} /> {label}
    </div>
  );
}

export function ErrorBox({ error }) {
  return (
    <div className="state state-error" role="alert">
      <AlertTriangle size={18} /> Could not load data: {String(error?.message || error)}
    </div>
  );
}

export function Notice({ children }) {
  return (
    <div className="notice" role="note">
      <AlertTriangle size={16} /> <span>{children}</span>
    </div>
  );
}

/** Renders loading / error states, or the children with the loaded data. */
export function Query({ q, children, label }) {
  if (q.isPending) return <Loading label={label} />;
  if (q.isError) return <ErrorBox error={q.error} />;
  return children(q.data);
}
