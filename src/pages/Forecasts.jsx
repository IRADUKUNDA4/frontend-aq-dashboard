import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CartesianGrid, ComposedChart, ErrorBar, Line, LineChart, ReferenceArea, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis,
} from "recharts";
import { api } from "../api/client";
import { REFRESH } from "../config";
import { AQI_CATEGORIES, pm25Aqi, pm25Category } from "../lib/aqi";
import { fmtNum, formatDateTime, formatTime } from "../lib/time";
import { locationLabel } from "../lib/status";
import { AqiBadge, Card, HorizonSelect, Notice, Query } from "../components/ui";
import ForecastHistory from "../components/ForecastHistory";

const COLOR = { measured: "#1d7a4f", forecast: "#d97706", low: "#9aa8a0" };

/** Point shape: measured now (green), forecast (orange), low confidence (grey); selected one larger. */
function Dot({ cx, cy, payload }) {
  if (cx == null || cy == null) return null;
  const fill = payload.kind === "measured" ? COLOR.measured : payload.inside ? COLOR.forecast : COLOR.low;
  const r = payload.selected ? 9 : 6;
  return <circle cx={cx} cy={cy} r={r} fill={fill} stroke="#fff" strokeWidth={payload.selected ? 3 : 2} />;
}

function PathTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="chart-tip">
      <strong>{p.kind === "measured" ? "Measured now" : `${p.h} h ahead`}</strong> · {formatDateTime(p.time)}
      <br />{fmtNum(p.value)} µg/m³{p.lo != null && p.kind !== "measured" && ` (95%: ${fmtNum(p.lo, 0)}–${fmtNum(p.hi, 0)})`}
      {p.kind !== "measured" && !p.inside && <><br /><em>Outside measured hours: low confidence</em></>}
    </div>
  );
}

function ForecastDetail({ f }) {
  const c = pm25Category(f.predicted_pm25);
  return (
    <div className={"fc-detail" + (f.in_observed_hours ? "" : " low-confidence")} data-testid="forecast-detail"
      style={{ borderTopColor: f.in_observed_hours ? c.line : undefined }}>
      <span className="stat-label">{f.horizon_h} h ahead</span>
      <span className="muted small">{formatDateTime(f.target_time)}</span>
      <span className="fc-value">{fmtNum(f.predicted_pm25)}<small>µg/m³</small></span>
      <AqiBadge value={f.predicted_pm25} label={c.label} />
      {f.lower != null && <span className="muted">95% interval: {fmtNum(f.lower, 0)}–{fmtNum(f.upper, 0)} µg/m³</span>}
      <span className="muted">Model: {f.model}</span>
      {!f.in_observed_hours && <p className="fc-note">{f.note}</p>}
    </div>
  );
}

export default function Forecasts() {
  const [horizon, setHorizon] = useState(1);
  const readings = useQuery({ queryKey: ["readings"], queryFn: () => api.latestReadings(60), refetchInterval: REFRESH.readings });
  const fc = useQuery({ queryKey: ["forecastAll"], queryFn: api.forecastAll, refetchInterval: REFRESH.forecasts });

  return (
    <div className="stack">
      <Card title="Forecast for the next 24 hours" actions={<HorizonSelect value={horizon} onChange={setHorizon} />}
        subtitle={fc.data ? `${locationLabel(fc.data.location)} · nearest road ${fc.data.location.segment_id} (${fc.data.location.corridor_name})` : null}>
        <Query q={fc} label="Loading forecasts…">
          {(d) => {
            const f = d.forecasts.find((x) => x.horizon_h === horizon);
            const rs = readings.data?.readings || [];
            const recent = rs.slice(-30);                      // last 15 minutes
            const nowValue = recent.length ? recent.reduce((s, r) => s + (r.pm25 ?? 0), 0) / recent.length : null;
            const points = [
              { label: `Now · ${formatTime(d.generated_at)}`, time: d.generated_at, value: nowValue, err: [0, 0], kind: "measured" },
              ...d.forecasts.map((x) => ({
                label: `+${x.horizon_h} h · ${formatTime(x.target_time)}`, time: x.target_time, h: x.horizon_h, kind: "forecast",
                value: x.predicted_pm25, lo: x.lower, hi: x.upper, inside: x.in_observed_hours, selected: x.horizon_h === horizon,
                err: x.lower != null ? [x.predicted_pm25 - x.lower, x.upper - x.predicted_pm25] : [0, 0],
              })),
            ];
            const yMax = Math.max(60, ...points.map((p) => p.hi ?? p.value ?? 0)) * 1.08;
            return (
              <>
                {!f.in_observed_hours && <Notice>{f.horizon_h} h ahead: {f.note}</Notice>}
                <div className="forecast-layout">
                  <div className="chart" data-testid="forecast-path">
                    <ResponsiveContainer width="100%" height={320}>
                      <ComposedChart data={points} margin={{ top: 10, right: 30, left: -6, bottom: 0 }}>
                        {AQI_CATEGORIES.slice(0, 4).map((c, i, arr) => (
                          <ReferenceArea key={c.key} y1={i ? arr[i - 1].max : 0} y2={Math.min(c.max, yMax)}
                            fill={c.color} fillOpacity={0.08} ifOverflow="hidden" />
                        ))}
                        <CartesianGrid stroke="var(--grid)" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 12 }} interval={0} padding={{ left: 30, right: 30 }} />
                        <YAxis domain={[0, Math.ceil(yMax / 10) * 10]} tick={{ fontSize: 12 }} />
                        <Tooltip content={<PathTooltip />} />
                        <Line dataKey="value" stroke="#9aa8a0" strokeDasharray="5 5" dot={false} activeDot={false} isAnimationActive={false} />
                        <Scatter dataKey="value" shape={<Dot />} isAnimationActive={false}>
                          <ErrorBar dataKey="err" width={14} strokeWidth={2} stroke="#b45309" direction="y" />
                        </Scatter>
                      </ComposedChart>
                    </ResponsiveContainer>
                    <p className="muted small">
                      Vertical bars: 95% interval. Shaded bands: AQI categories. Grey points fall outside the hours the device
                      measures. "Now" is the mean of the last 15 minutes.
                    </p>
                  </div>
                  <ForecastDetail f={f} />
                </div>
              </>
            );
          }}
        </Query>
      </Card>

      <Card title="Measured, last hour" subtitle="30-second PM2.5 readings at the device">
        <Query q={readings} label="Loading readings…">
          {({ readings: rs }) => !rs.length ? <Notice>No readings in the last hour.</Notice> : (
            <div className="chart">
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={rs.map((r) => ({ time: formatTime(r.datetime), pm25: r.pm25 }))} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                  <CartesianGrid stroke="var(--grid)" vertical={false} />
                  <XAxis dataKey="time" tick={{ fontSize: 12 }} minTickGap={40} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(v) => `${fmtNum(v)} µg/m³`} />
                  <Line dataKey="pm25" name="PM2.5" stroke="var(--primary)" dot={false} strokeWidth={2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Query>
      </Card>

      <Card title="All horizons">
        <Query q={fc}>
          {(d) => (
            <>
              <table className="table" data-testid="forecast-table">
                <thead>
                  <tr><th>Horizon</th><th>Target time</th><th className="num">Forecast</th><th className="num">95% interval</th><th className="num">AQI</th><th>AQI category</th><th>Model</th><th>Confidence</th></tr>
                </thead>
                <tbody>
                  {d.forecasts.map((f) => (
                    <tr key={f.horizon_h} className={(f.in_observed_hours ? "" : "row-muted") + (f.horizon_h === horizon ? " row-selected" : "")}>
                      <td>{f.horizon_h} h</td>
                      <td>{formatDateTime(f.target_time)}</td>
                      <td className="num">{fmtNum(f.predicted_pm25)} µg/m³</td>
                      <td className="num">{f.lower != null ? `${fmtNum(f.lower, 0)}–${fmtNum(f.upper, 0)}` : "–"}</td>
                      <td className="num">{pm25Aqi(f.predicted_pm25) ?? "–"}</td>
                      <td><AqiBadge value={f.predicted_pm25} /></td>
                      <td>{f.model}</td>
                      <td>{f.in_observed_hours ? "Normal" : <span className="tag" title={f.note}>Outside measured hours</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="muted small">
                Generated {formatDateTime(d.generated_at)} · latest reading {fmtNum(d.input_age_min, 1)} min old · model {d.model_version}
              </p>
            </>
          )}
        </Query>
      </Card>

      <ForecastHistory horizon={horizon} />
    </div>
  );
}
