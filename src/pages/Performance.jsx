import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api/client";
import { HORIZONS, REFRESH } from "../config";
import { fmtNum, formatTime } from "../lib/time";
import { Card, HorizonSelect, Notice, Query, Select } from "../components/ui";

const METRICS = [
  { key: "RMSE", label: "RMSE (µg/m³)", fmt: (v) => fmtNum(v, 2), hint: "lower is better" },
  { key: "MAE", label: "MAE (µg/m³)", fmt: (v) => fmtNum(v, 2), hint: "lower is better" },
  { key: "R2", label: "R²", fmt: (v) => fmtNum(v, 3), hint: "higher is better" },
  { key: "MAPE", label: "MAPE (%)", fmt: (v) => fmtNum(v, 1), hint: "lower is better" },
  { key: "sMAPE", label: "sMAPE (%)", fmt: (v) => fmtNum(v, 1), hint: "lower is better" },
  { key: "MBE", label: "Mean bias error (µg/m³)", fmt: (v) => fmtNum(v, 2), hint: "closer to 0 is better" },
  { key: "skill_vs_persistence", label: "Skill vs persistence (%)", fmt: (v) => fmtNum(100 * v, 0), scale: 100, hint: "higher is better" },
  { key: "AQI_accuracy", label: "AQI category accuracy (%)", fmt: (v) => fmtNum(100 * v, 0), scale: 100, hint: "higher is better" },
  { key: "AQI_macro_F1", label: "AQI macro-F1", fmt: (v) => fmtNum(v, 2), hint: "higher is better" },
  { key: "PI_coverage", label: "95% interval coverage (%)", fmt: (v) => fmtNum(100 * v, 0), scale: 100, hint: "closest to 95% is best" },
];
const MODELS = ["Persistence", "SARIMAX", "XGBoost", "SVR", "BSTS", "GPR"];
const BASELINES = ["Persistence"];
const COLORS = { Persistence: "#9aa8a0", SARIMAX: "#1565c0", XGBoost: "#d69e2e", SVR: "#2f855a", BSTS: "#00838f", GPR: "#6b46c1" };
const SHORT = Object.fromEntries(MODELS.map((m) => [m, m]));
// older model cards call it PI90_coverage
const coverage = (t) => t?.PI_coverage ?? t?.PI90_coverage;

export default function Performance() {
  const [horizon, setHorizon] = useState(1);
  const [metric, setMetric] = useState("RMSE");
  const m = METRICS.find((x) => x.key === metric);
  const q = useQuery({ queryKey: ["metricsModels"], queryFn: api.metricsModels, staleTime: REFRESH.slow });
  const card = useQuery({ queryKey: ["model"], queryFn: api.model, staleTime: REFRESH.slow });
  const live = useQuery({ queryKey: ["metricsLive"], queryFn: api.metricsLive, refetchInterval: REFRESH.forecasts });
  const test = useMemo(() => (q.data?.models || []).filter((r) => r.split === "test"), [q.data]);
  const scale = (v) => (v == null ? null : m.scale ? v * m.scale : v);

  return (
    <div className="stack">
      <Card title="Test-period comparison" subtitle={`${m.label}: ${m.hint}. Models chosen on validation data only; test used once.`}
        actions={<div className="controls"><HorizonSelect value={horizon} onChange={setHorizon} />
          <Select label="Metric" value={metric} onChange={setMetric} options={METRICS.map((x) => ({ value: x.key, label: x.label }))} /></div>}>
        <Query q={q} label="Loading metrics…">
          {() => {
            const bars = MODELS.map((name) => {
              const r = test.find((x) => x.model === name && x.horizon_h === horizon);
              return { model: name, short: SHORT[name], value: scale(r?.[metric]), chosen: r?.chosen };
            }).filter((b) => b.value != null);
            const lines = HORIZONS.map((h) => ({ h: `${h} h`, ...Object.fromEntries(MODELS.map((name) =>
              [name, scale(test.find((x) => x.model === name && x.horizon_h === h)?.[metric])])) }));
            return (
              <div className="grid-2">
                <div className="chart">
                  <h3>{horizon} h ahead</h3>
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={bars} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                      <CartesianGrid stroke="var(--grid)" vertical={false} />
                      <XAxis dataKey="short" tick={{ fontSize: 11 }} interval={0} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip formatter={(v) => fmtNum(v, 2)} />
                      <Bar dataKey="value" name={m.label} isAnimationActive={false}>
                        {bars.map((b) => <Cell key={b.model} fill={COLORS[b.model]} stroke={b.chosen ? "#0f3b2a" : "none"} strokeWidth={b.chosen ? 3 : 0} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                  <p className="muted small">Outlined bar = model chosen on validation for this horizon.</p>
                </div>
                <div className="chart">
                  <h3>Across horizons</h3>
                  <ResponsiveContainer width="100%" height={260}>
                    <LineChart data={lines} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                      <CartesianGrid stroke="var(--grid)" vertical={false} />
                      <XAxis dataKey="h" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip formatter={(v) => fmtNum(v, 2)} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      {MODELS.map((name) => (
                        <Line key={name} dataKey={name} stroke={COLORS[name]} strokeWidth={BASELINES.includes(name) ? 1.5 : 2.5}
                          strokeDasharray={BASELINES.includes(name) ? "5 4" : null} dot={!BASELINES.includes(name)} isAnimationActive={false} />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            );
          }}
        </Query>
      </Card>

      <div className="grid-2">
        <Card title="Deployed model per horizon" subtitle={card.data ? `Version ${card.data.model_version}` : null}>
          <Query q={card}>
            {(c) => (
              <table className="table">
                <thead><tr><th>Horizon</th><th>Model</th><th className="num">RMSE</th><th className="num">MAE</th><th className="num">95% coverage</th></tr></thead>
                <tbody>
                  {Object.entries(c.chosen).map(([h, v]) => (
                    <tr key={h}><td>{h} h</td><td>{v.model}</td><td className="num">{fmtNum(v.test.RMSE, 2)}</td>
                      <td className="num">{fmtNum(v.test.MAE, 2)}</td><td className="num">{coverage(v.test) != null ? `${fmtNum(100 * coverage(v.test), 0)}%` : "–"}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </Query>
        </Card>
        <Card title="Recent forecast accuracy" subtitle="1-hour forecasts compared with what was then measured">
          <Query q={live} label="Loading…">
            {(d) => !d.pairs?.length ? (
              <Notice>No checked forecasts yet. They appear once the live device has been sending data for over an hour.</Notice>
            ) : (
              <>
                <div className="chart">
                  <ResponsiveContainer width="100%" height={200}>
                    <LineChart data={d.pairs.map((p) => ({ ...p, time: formatTime(p.target_time) }))} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                      <CartesianGrid stroke="var(--grid)" vertical={false} />
                      <XAxis dataKey="time" tick={{ fontSize: 12 }} minTickGap={30} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip formatter={(v) => `${fmtNum(v)} µg/m³`} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Line dataKey="observed" name="Measured" stroke="var(--primary)" isAnimationActive={false} />
                      <Line dataKey="predicted" name="Forecast" stroke="var(--accent-2)" strokeDasharray="5 4" isAnimationActive={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <p className="muted small">{d.summary.n} checked forecasts · MAE {fmtNum(d.summary.MAE, 1)} µg/m³. Longer horizons: see the test-period results above.</p>
              </>
            )}
          </Query>
        </Card>
      </div>

    </div>
  );
}
