import { useQuery } from "@tanstack/react-query";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { MapPin } from "lucide-react";
import { api } from "../api/client";
import { REFRESH } from "../config";
import { pm25Aqi, pm25Category } from "../lib/aqi";
import { fmtNum, formatDateTime, formatTime } from "../lib/time";
import { locationLabel } from "../lib/status";
import { AqiBadge, Card, Notice, Query, StatCard } from "../components/ui";

const GASES = [
  ["co", "CO", 2], ["no2", "NO₂", 3], ["so2", "SO₂", 2], ["co2", "CO₂", 0],
];

export function ForecastCards({ data }) {
  return (
    <div className="forecast-grid">
      {data.forecasts.map((f) => {
        const c = pm25Category(f.predicted_pm25);
        return (
          <div key={f.horizon_h} className={"forecast-card" + (f.in_observed_hours ? "" : " low-confidence")}
            style={{ borderLeftColor: f.in_observed_hours ? c.line : undefined }} data-testid={`forecast-${f.horizon_h}`}>
            <div className="fc-head">
              <strong>{f.horizon_h} h ahead</strong>
              <span className="muted">{formatDateTime(f.target_time)}</span>
            </div>
            <div className="fc-value">{fmtNum(f.predicted_pm25)}<small>µg/m³</small></div>
            <div className="fc-meta">
              <AqiBadge value={f.predicted_pm25} showIndex />
              {f.lower != null && <span className="muted">95%: {fmtNum(f.lower, 0)}–{fmtNum(f.upper, 0)}</span>}
            </div>
            {!f.in_observed_hours && <p className="fc-note">{f.note}</p>}
            <span className="fc-model muted">{f.model}</span>
          </div>
        );
      })}
    </div>
  );
}

export default function Live() {
  const readings = useQuery({ queryKey: ["readings"], queryFn: () => api.latestReadings(60), refetchInterval: REFRESH.readings });
  const status = useQuery({ queryKey: ["deviceStatus"], queryFn: api.deviceStatus, refetchInterval: REFRESH.readings });
  const fc = useQuery({ queryKey: ["forecastAll"], queryFn: api.forecastAll, refetchInterval: REFRESH.forecasts });

  return (
    <div className="stack">
      <Query q={readings} label="Loading readings…">
        {({ readings: rs }) => {
          const last = rs.at(-1);
          if (!last) return <Notice>No readings in the last hour.</Notice>;
          const cat = pm25Category(last.pm25);
          const chart = rs.map((r) => ({ time: formatTime(r.datetime), pm25: r.pm25, pm10: r.pm10 }));
          // the gases are null for the first 10 minutes while the MOX sensors warm up
          const gasesReady = GASES.some(([k]) => last[k] != null);
          return (
            <>
              {status.data && (
                <div className="location-line">
                  <MapPin size={16} /> {locationLabel(status.data)}
                  {status.data.segment_id ? (
                    <> · nearest road {status.data.segment_id} ({status.data.corridor_name},{" "}
                      {fmtNum(status.data.dist_to_segment_m, 0)} m away)
                      {status.data.dist_to_segment_m > 150 && <span className="tag">outside monitored corridors</span>}
                    </>
                  ) : (
                    <span className="tag">waiting for a GPS fix</span>
                  )}
                </div>
              )}
              <div className="stat-grid">
                <StatCard label="AQI (PM2.5)" value={pm25Aqi(last.pm25) ?? "–"} accent={cat.line}
                  sub={<AqiBadge value={last.pm25} label={cat.label} />} />
                <StatCard label="PM2.5" value={fmtNum(last.pm25)} unit="µg/m³" accent={cat.line} sub={`Updated ${formatTime(last.datetime)}`} />
                <StatCard label="PM10" value={fmtNum(last.pm10)} unit="µg/m³" sub={`Corridor ${last.corridor ?? "–"}`} />
                <StatCard label="Temperature" value={fmtNum(last.temperature)} unit="°C" sub={`Pressure ${fmtNum(last.pressure, 0)} hPa`} />
                <StatCard label="Humidity" value={fmtNum(last.humidity, 0)} unit="%" />
              </div>
              <div className="grid-2-1">
                <Card title="Last hour" subtitle="30-second readings">
                  <div className="chart">
                    <ResponsiveContainer width="100%" height={260}>
                      <LineChart data={chart} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                        <CartesianGrid stroke="var(--grid)" vertical={false} />
                        <XAxis dataKey="time" minTickGap={40} tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 12 }} unit="" />
                        <Tooltip formatter={(v) => `${fmtNum(v)} µg/m³`} />
                        <Legend />
                        <Line type="monotone" dataKey="pm25" name="PM2.5" stroke="var(--primary)" dot={false} strokeWidth={2} isAnimationActive={false} />
                        <Line type="monotone" dataKey="pm10" name="PM10" stroke="var(--accent-2)" dot={false} strokeWidth={1.5} isAnimationActive={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
                <Card title="Gases" subtitle={gasesReady ? "Uncalibrated low-cost sensors" : "Sensors warming up (first 10 min)"}>
                  <table className="table">
                    <tbody>
                      {GASES.map(([k, label, d]) => (
                        <tr key={k}>
                          <td>{label}</td>
                          <td className="num">{last[k] == null ? <span className="muted">{gasesReady ? "fault" : "warming up"}</span> : `${fmtNum(last[k], d)} ppm`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>
              </div>
            </>
          );
        }}
      </Query>
      <Card title="Forecasts at this location" subtitle={fc.data ? `Generated ${formatDateTime(fc.data.generated_at)} · refreshed every 5 minutes` : null}>
        <Query q={fc} label="Loading forecasts…">{(d) => <ForecastCards data={d} />}</Query>
      </Card>
    </div>
  );
}
