// Mock backend built from the real ML artifacts (scripts/build_mock_data.py). Times in the
// mock file are offsets from the newest reading; here they are shifted so "now" is the real
// current time, and the readings rotate every 30 s so the Live tab visibly updates.
import data from "../mocks/mockData.json";
import { kigaliHour } from "../lib/time";

const SAMPLE_S = 30;
const delay = (v) => new Promise((resolve) => setTimeout(() => resolve(structuredClone(v)), 120));
const iso = (ms) => new Date(ms).toISOString();
const card = data.model_card;
const [H0, H1] = card.observed_hours_local || [8, 21];

export function hourFlag(targetMs) {
  const h = kigaliHour(targetMs);
  const inside = h >= H0 && h < H1;
  return {
    in_observed_hours: inside,
    note: inside ? "" : `Target time is outside the hours the device measures (${String(H0).padStart(2, "0")}:00-${H1}:00); low confidence.`,
  };
}

function readingsNow(now = Date.now()) {
  const src = data.live_readings;
  const n = src.length;
  const k = Math.floor(now / (SAMPLE_S * 1000)) % n;          // rotate values every 30 s
  const newest = now - 20_000;
  return src.map((_, i) => {
    const r = src[(i + k) % n];
    return { ...r, t: undefined, datetime: iso(newest - (n - 1 - i) * SAMPLE_S * 1000), device_id: data.device_id };
  });
}

export const health = () =>
  delay({ status: "ok", model_version: card.model_version, supabase: "ok", time: iso(Date.now()) });

export const model = () => delay(card);

export function deviceStatus() {
  const rows = readingsNow();
  const last = rows.at(-1);
  // The newest row is not always the newest *fix*: the synthetic data contains stretches
  // where the GPS lost lock and latitude/longitude are null, and the rotating window puts
  // one of those last often enough to blank the map marker on a whim of the clock. The API
  // answers the same question the same way -- newest usable position, not newest row.
  const fix = rows.filter((r) => r.latitude != null).at(-1) ?? {};
  const loc = data.venue_forecast.location;
  return delay({
    device_id: data.device_id, status: "online", last_seen: last.datetime,
    seconds_since: (Date.now() - Date.parse(last.datetime)) / 1000,
    lat: fix.latitude ?? null, lon: fix.longitude ?? null,
    position_source: fix.latitude == null ? null : "gps", location_name: data.venue.name,
    segment_id: loc.segment_id, corridor_id: loc.corridor_id,
    corridor_name: data.corridor_names[loc.corridor_id], dist_to_segment_m: loc.dist_to_segment_m,
  });
}

export function latestReadings(minutes = 60) {
  const cut = Date.now() - minutes * 60_000;
  return delay({ device_id: data.device_id, readings: readingsNow().filter((r) => Date.parse(r.datetime) >= cut) });
}

export const segments = () => delay({ segments: data.segments });

function generatedAt() {
  const now = Date.now();
  return now - (now % (5 * 60_000));                          // forecasts refresh every 5 minutes
}

export function forecastAll() {
  const g = generatedAt();
  const vf = data.venue_forecast;
  return delay({
    generated_at: iso(g), model_version: card.model_version, input_age_min: vf.input_age_min,
    location: { ...vf.location, corridor_name: data.corridor_names[vf.location.corridor_id], location_name: data.venue.name },
    forecasts: vf.forecasts.map((f) => {
      const target = g + f.horizon_h * 3_600_000;
      return { ...f, target_time: iso(target), ...hourFlag(target) };
    }),
  });
}

export function forecastMap(horizon = 1) {
  const g = generatedAt();
  const target = g + horizon * 3_600_000;
  return delay({
    horizon_h: horizon, generated_at: iso(g), target_time: iso(target), model_version: card.model_version,
    ...hourFlag(target), segments: data.segment_forecasts[String(horizon)],
  });
}

export const metricsModels = () => delay(data.metrics);

export function metricsLive() {
  const now = generatedAt();
  const pairs = data.live_accuracy.map((p) => ({ ...p, target_time: iso(now + p.t * 1000) }));
  const mae = pairs.reduce((s, p) => s + Math.abs(p.predicted - p.observed), 0) / pairs.length;
  return delay({ device_id: data.device_id, pairs, summary: { n: pairs.length, MAE: mae } });
}

// ---- recorded forecasts vs. measurements ----
// Shaped from the corridor's own diurnal profile so the measured line has a realistic daily
// swing, with each horizon drifting further from it. Deterministic: no random numbers, so the
// chart does not jump between renders.
const BUCKET_MS = 5 * 60_000;
const wobble = (ms, period, amp) => amp * Math.sin(ms / period);
const round1 = (v) => Math.round(v * 10) / 10;

function diurnalCurve() {
  const prof = data.diurnal[data.venue_forecast.location.corridor_id] || Object.values(data.diurnal)[0];
  const byHour = Object.fromEntries(prof.map((p) => [p.hour, p.median]));
  const fallback = prof.reduce((s, p) => s + p.median, 0) / prof.length;
  const hours = [...Array(24)].map((_, h) => byHour[h] ?? fallback);
  return (ms) => {
    const h = kigaliHour(ms);
    const i = Math.floor(h);
    return hours[i % 24] + (hours[(i + 1) % 24] - hours[i % 24]) * (h % 1);
  };
}

export function forecastHistory(hours = 24, ahead = 24) {
  const now = Math.floor(Date.now() / BUCKET_MS) * BUCKET_MS;
  const curve = diurnalCurve();
  const measured = (ms) => Math.max(1, round1(curve(ms) + wobble(ms, 4.2e5, 2.6) + wobble(ms, 1.7e6, 3.1)));
  // a forecast made h hours earlier: the shape it saw then, plus an error that grows with h
  const predict = (ms, h) => Math.max(1, round1(curve(ms) + wobble(ms - h * 36e5, 3.6e6 + h * 9e5, 1.4 + 0.5 * h)));
  // the measured line follows the device's own cadence on short windows and is averaged
  // down on long ones; forecasts stay on the 5-minute bucket they are recorded at
  const bin = hours <= 1 ? "30s" : hours <= 6 ? "1min" : "5min";
  const binMs = { "30s": 30_000, "1min": 60_000, "5min": 300_000 }[bin];

  const observed = [];
  for (let t = now - hours * 36e5; t <= now; t += binMs) observed.push({ time: iso(t), pm25: measured(t) });

  const series = (card.horizons_h || [1, 6, 12, 24]).map((h) => {
    const points = [];
    for (let t = now - hours * 36e5; t <= now + Math.min(ahead, h) * 36e5; t += BUCKET_MS) {
      const predicted = predict(t, h);
      const obs = t <= now ? measured(t) : null;
      const spread = 4 + 1.3 * h;
      points.push({
        target_time: iso(t), generated_at: iso(t - h * 36e5), predicted, horizon_h: h, lead_h: h,
        lower: round1(Math.max(0, predicted - spread)), upper: round1(predicted + spread),
        observed: obs, error: obs === null ? null : round1(predicted - obs),
      });
    }
    return { horizon_h: h, points };
  });

  // one forecast per target time, shortest lead first — the same rule the API applies
  const best = new Map();
  for (const p of series.flatMap((s) => s.points)) {
    const cur = best.get(p.target_time);
    if (!cur || p.lead_h < cur.lead_h) best.set(p.target_time, p);
  }
  const track = [...best.values()].sort((a, b) => a.target_time.localeCompare(b.target_time));

  return delay({
    device_id: data.device_id, generated_at: iso(now), hours, ahead_h: ahead, bin, observed, series, track,
    track_scores: score(track),
    summary: series.map((s) => ({ horizon_h: s.horizon_h, ...score(s.points) })),
  });
}

function score(points) {
  const e = points.filter((p) => p.error !== null).map((p) => p.error);
  const pending = points.filter((p) => p.observed === null).length;
  if (!e.length) return { n: 0, pending, MAE: null, RMSE: null, bias: null, PI_coverage: null };
  const scored = points.filter((p) => p.observed !== null);
  const covered = scored.filter((p) => p.lower <= p.observed && p.observed <= p.upper).length;
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  return {
    n: e.length, pending, MAE: round1(mean(e.map(Math.abs))), RMSE: round1(Math.sqrt(mean(e.map((v) => v * v)))),
    bias: round1(mean(e)), PI_coverage: covered / scored.length,
  };
}

export const diurnal = () => delay({ corridors: data.diurnal });
export const dailyHistory = () => delay({ rows: data.daily });
export const topSegments = (limit = 10) => delay({ segments: data.top_segments.slice(0, limit) });

export function systemHealth() {
  const rs = readingsNow().slice(-120);
  const last = rs.at(-1);
  // Completeness is measured the way the API measures it: how many of the readings that
  // should have arrived in each 5-minute block did arrive. The mock series has the same
  // dead-zone gaps the real one does, so the chart is not artificially flat.
  const perBlock = 300 / SAMPLE_S;
  const blocks = new Map();
  for (const r of rs) {
    const b = Math.floor(Date.parse(r.datetime) / 300_000) * 300_000;
    blocks.set(b, (blocks.get(b) ?? 0) + 1);
  }
  const series = [...blocks.entries()].sort((a, b) => a[0] - b[0])
    .map(([t, n]) => ({ time: iso(t), completeness: Math.round(Math.min(100, (100 * n) / perBlock) * 10) / 10 }));
  const span = (Date.parse(last.datetime) - Date.parse(rs[0].datetime)) / 1000;
  const expected = Math.round(span / SAMPLE_S) + 1;
  return delay({
    device_id: data.device_id, freshness_s: (Date.now() - Date.parse(last.datetime)) / 1000,
    completeness_pct: Math.round((1000 * rs.length) / expected) / 10,
    expected_rows: expected, observed_rows: rs.length,
    gap_count: data.gap_count ?? 0, missing_rows: expected - rs.length,
    longest_gap_s: data.longest_gap_s ?? null,
    completeness_series: series,
    gps_valid_rate: rs.filter((r) => r.latitude != null).length / rs.length,
    // The mock device is the mobile one: every position it has is one it measured, so
    // the two rates agree here. They diverge only for a station filled in from its
    // known location, which this data never is.
    position_fix_rate: rs.filter((r) => r.latitude != null).length / rs.length,
    flags_last_hour: {
      pm_invalid: rs.filter((r) => r.pm25 == null).length,
      gps_invalid: rs.filter((r) => r.latitude == null).length,
      weather_invalid: rs.filter((r) => r.temperature == null).length,
    },
    api_version: "1.0.0", model_version: card.model_version,
  });
}

/** The CSV the export button downloads, in mock mode. Same columns and the same two
 *  clocks as the API, so the button can be exercised with no backend running. */
export function exportReadings(range = "1d") {
  const COLS = ["device_id", "datetime", "datetime_kigali", "corridor", "latitude", "longitude",
    "pm25", "pm10", "so2", "co2", "co", "no2", "temperature", "humidity", "pressure"];
  const days = { "1d": 1, "1w": 7, "1m": 31, all: 180 }[range] ?? 1;
  const kigali = (iso_) => new Date(Date.parse(iso_) + 2 * 3_600_000).toISOString().slice(0, 19).replace("T", " ");
  const rows = [];
  for (let d = 0; d < Math.min(days, 3); d++) {              // a few days is enough to demonstrate
    readingsNow(Date.now() - d * 86_400_000).forEach((r) =>
      rows.push({ ...r, corridor: r.corridor ?? "C4", datetime_kigali: kigali(r.datetime) }));
  }
  const body = rows.map((r) => COLS.map((c) => (r[c] ?? "")).join(",")).join("\n");
  const csv = `${COLS.join(",")}\n${body}\n`;
  return delay({ blob: new Blob([csv], { type: "text/csv" }), filename: `mock_${range}.csv` });
}
