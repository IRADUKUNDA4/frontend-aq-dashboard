import { useQuery } from "@tanstack/react-query";
import {
  Area, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { api } from "../api/client";
import { REFRESH } from "../config";
import { fmtNum, formatDateTime, formatTime } from "../lib/time";
import { Card, Notice, Query } from "./ui";

/** One fixed view, no window picker. Twice as much future as past, so the forecast half
 *  — the part with nothing to check it against yet — has room, while the measured half
 *  still shows a working day's worth of readings. 24 h ahead is the furthest the model
 *  forecasts, so the line runs to the edge of what it can say. */
const PAST_H = 12;
const AHEAD_H = 24;

const BIN_LABEL = { "30s": "30-second readings", "1min": "1-minute means", "5min": "5-minute means" };
const FORECAST = "#d97706";

/** Measured readings and the consolidated forecast on one time axis.
 *
 *  `track` is one forecast per moment, already chosen by the API as the one made with
 *  the shortest lead. It spans the whole width: left of now it is what the model said
 *  would happen and can be read against the measured line; right of now it is what the
 *  model says will happen. Drawing it as a single series is the point — the reader
 *  follows one line across "now" and sees the forecast's past performance and its
 *  current claim in the same gesture. */
export function merge(d) {
  const rows = new Map();
  const at = (t) => {
    const k = +new Date(t);
    if (!rows.has(k)) rows.set(k, { t: k });
    return rows.get(k);
  };
  d.observed.forEach((o) => { at(o.time).measured = o.pm25; });
  (d.track || []).forEach((p) => {
    const row = at(p.target_time);
    row.forecast = p.predicted;
    row.lead = p.lead_h;
    if (p.lower != null) row.band = [p.lower, p.upper];
  });
  return [...rows.values()].sort((a, b) => a.t - b.t);
}

/** Top of the y-axis, and how many drawn values it cuts off.
 *
 *  One bad horizon can carry an interval an order of magnitude above anything the
 *  device has ever measured — a 12 h forecast of 228 µg/m³ with a 117–443 interval
 *  against a day whose highest reading was 46. Letting the axis reach that flattens
 *  the measured line and the forecast beside it into a straight line at the bottom,
 *  which is the one thing this chart exists to show. So the axis is sized to the body
 *  of the data and the outliers are clipped, with a count of what was cut, because a
 *  clipped value that nobody mentions is a lie. */
export function scaleFor(rows) {
  const measured = rows.map((r) => r.measured).filter(Number.isFinite);
  const forecast = rows.map((r) => r.forecast).filter(Number.isFinite).sort((a, b) => a - b);
  if (!measured.length && !forecast.length) return { max: 100, clipped: 0 };
  // Anchored to the measurements, with room for a forecast to be well above them. A
  // chart called "forecast against what was measured" has to keep the measured line
  // legible; a forecast that leaves the top of the frame has said something the
  // device has never come close to recording, and showing it pinned at the ceiling
  // makes that plain. With no measurements yet, fall back to the forecast's own bulk.
  const high = measured.length ? 2.5 * Math.max(...measured)
    : 1.4 * forecast[Math.floor(0.9 * forecast.length)];
  const max = Math.max(10 * Math.ceil(high / 10), 20);
  const clipped = rows.filter((r) => Math.max(r.forecast ?? 0, r.measured ?? 0, r.band?.[1] ?? 0) > max).length;
  return { max, clipped };
}

function HistoryTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload || {};
  const shown = payload.filter((p) => p.value != null && !Array.isArray(p.value));
  const band = payload.find((p) => Array.isArray(p.value))?.value;
  if (!shown.length && !band) return null;
  return (
    <div className="chart-tip">
      <strong>{formatDateTime(label)}</strong>
      {shown.map((p) => (
        <div key={p.dataKey} style={{ color: p.stroke }}>{p.name}: {fmtNum(p.value)} µg/m³</div>
      ))}
      {band && <div className="muted">95% interval: {fmtNum(band[0], 0)}–{fmtNum(band[1], 0)}</div>}
      {row.lead != null && <div className="muted">forecast made {fmtNum(row.lead, 1)} h ahead</div>}
    </div>
  );
}

/** `horizon` only marks its row in the accuracy table; the chart itself is one line. */
export default function ForecastHistory({ horizon }) {
  const q = useQuery({
    queryKey: ["forecastHistory", PAST_H, AHEAD_H],
    queryFn: () => api.forecastHistory(PAST_H, AHEAD_H),
    refetchInterval: REFRESH.forecasts,
  });

  return (
    <Card title="Forecast against what was measured"
      subtitle="What the model said would happen, over what the device measured — carrying on past now">
      <Query q={q} label="Loading recorded forecasts…">
        {(d) => {
          if (!d.track?.length) {
            return <Notice>No forecasts have been recorded yet. Each one is stored as it is made, so this
              fills in over the first few hours the service runs.</Notice>;
          }
          const rows = merge(d);
          const now = +new Date(d.generated_at);
          const s = d.track_scores || {};
          const scale = scaleFor(rows);
          return (
            <>
              <div className="chart" data-testid="forecast-history">
                <ResponsiveContainer width="100%" height={340}>
                  <ComposedChart data={rows} margin={{ top: 12, right: 20, left: -8, bottom: 0 }}>
                    <CartesianGrid stroke="var(--grid)" vertical={false} />
                    <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]}
                      tickFormatter={formatTime} tick={{ fontSize: 12 }} minTickGap={44} />
                    <YAxis tick={{ fontSize: 12 }} domain={[0, scale.max]} allowDataOverflow />
                    <Tooltip content={<HistoryTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    {/* behind the lines, and spanning the whole width: the forecast's own 95%
                        interval. connectNulls because forecasts are recorded every 5 min while
                        the measured line can be every 30 s, so most rows carry no interval and
                        the band would otherwise break into slivers. */}
                    <Area dataKey="band" name="95% interval" stroke="none" connectNulls
                      fill={FORECAST} fillOpacity={0.16} isAnimationActive={false} />
                    <ReferenceLine x={now} stroke="#5b6b63" strokeDasharray="3 3"
                      label={{ value: "now", position: "top", fontSize: 11, fill: "#5b6b63" }} />
                    <Line dataKey="measured" name="Measured" stroke="var(--primary)" strokeWidth={2.5}
                      dot={false} connectNulls isAnimationActive={false} />
                    <Line dataKey="forecast" name="Forecast" stroke={FORECAST} strokeWidth={2.5}
                      strokeDasharray="6 4" dot={false} connectNulls isAnimationActive={false} />
                  </ComposedChart>
                </ResponsiveContainer>
                <p className="muted small">
                  Dashed line is the forecast, always the shortest range available for that moment — so the
                  interval widens as the chart runs ahead. Measured values are {BIN_LABEL[d.bin] || "means"}.
                  {scale.clipped > 0 && <> Axis capped at {scale.max} µg/m³; {scale.clipped} forecast
                    {scale.clipped === 1 ? " point is" : " points are"} above it.</>}
                </p>
              </div>
              {s.n > 0 && (
                <p className="muted small" data-testid="forecast-history-track-scores">
                  Last {PAST_H} h · {s.n} checked · MAE {fmtNum(s.MAE, 2)} µg/m³ · bias {fmtNum(s.bias, 2)}
                  {s.PI_coverage != null && <> · {fmtNum(100 * s.PI_coverage, 0)}% inside the interval</>}
                  {" "}· {s.pending} pending
                </p>
              )}
              <table className="table" data-testid="forecast-history-scores">
                <thead>
                  <tr><th>Horizon</th><th className="num">Checked</th><th className="num">MAE</th>
                    <th className="num">RMSE</th><th className="num">Bias</th>
                    <th className="num">95% coverage</th><th className="num">Still pending</th></tr>
                </thead>
                <tbody>
                  {d.summary.map((x) => (
                    <tr key={x.horizon_h} className={x.horizon_h === horizon ? "row-selected" : ""}>
                      <td>{x.horizon_h} h</td>
                      <td className="num">{x.n}</td>
                      <td className="num">{x.MAE != null ? `${fmtNum(x.MAE, 2)} µg/m³` : "–"}</td>
                      <td className="num">{fmtNum(x.RMSE, 2)}</td>
                      <td className="num">{fmtNum(x.bias, 2)}</td>
                      <td className="num">{x.PI_coverage != null ? `${fmtNum(100 * x.PI_coverage, 0)}%` : "–"}</td>
                      <td className="num">{x.pending}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="muted small">
                Same record, split by how far ahead the forecast was made. Bias above zero means it ran high;
                coverage should sit near 95%. Live figures from this device, not the Performance tab's test period.
              </p>
            </>
          );
        }}
      </Query>
    </Card>
  );
}
