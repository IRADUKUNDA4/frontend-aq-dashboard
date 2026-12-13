import { describe, expect, it } from "vitest";
import * as mock from "../api/mock";
import { HORIZONS } from "../config";

describe("mock API follows the contract", () => {
  it("returns recent readings, oldest first, newest within a minute", async () => {
    const { readings } = await mock.latestReadings(60);
    expect(readings.length).toBeGreaterThan(10);
    const t = readings.map((r) => Date.parse(r.datetime));
    expect([...t].sort((a, b) => a - b)).toEqual(t);
    expect(Date.now() - t.at(-1)).toBeLessThan(60_000);
    expect(readings[0]).toHaveProperty("pm25");
    expect(readings[0]).toHaveProperty("corridor");
    expect(readings[0]).not.toHaveProperty("csq");
  });

  it("forecasts every horizon at generated_at + h, with the measured-hours flag", async () => {
    const d = await mock.forecastAll();
    expect(d.forecasts.map((f) => f.horizon_h)).toEqual(HORIZONS);
    const g = Date.parse(d.generated_at);
    d.forecasts.forEach((f) => {
      expect(Date.parse(f.target_time) - g).toBe(f.horizon_h * 3_600_000);
      expect(typeof f.in_observed_hours).toBe("boolean");
    });
  });

  it("pairs recorded forecasts with measurements, and leaves the pending ones unscored", async () => {
    const d = await mock.forecastHistory(24, 24);
    expect(d.series.map((s) => s.horizon_h)).toEqual(HORIZONS);
    const now = Date.parse(d.generated_at);
    expect(Date.parse(d.observed.at(-1).time)).toBeLessThanOrEqual(now);
    for (const s of d.series) {
      const past = s.points.filter((p) => Date.parse(p.target_time) <= now);
      const ahead = s.points.filter((p) => Date.parse(p.target_time) > now);
      expect(past.every((p) => p.observed !== null && p.error !== null)).toBe(true);
      expect(ahead.every((p) => p.observed === null && p.error === null)).toBe(true);
      expect(ahead.length).toBeGreaterThan(0);                       // the chart runs past "now"
      expect(s.points.every((p) => p.lower <= p.predicted && p.predicted <= p.upper)).toBe(true);
    }
    const s1 = d.summary.find((s) => s.horizon_h === 1);
    expect(s1.n).toBeGreaterThan(0);
    expect(s1.MAE).toBeGreaterThanOrEqual(0);
    expect(s1.PI_coverage).toBeLessThanOrEqual(1);
  });

  it("consolidates the horizons into one line, shortest lead per moment", async () => {
    const d = await mock.forecastHistory(12, 24);
    const times = d.track.map((p) => p.target_time);
    expect(times).toEqual([...times].sort());
    expect(new Set(times).size).toBe(times.length);              // one forecast per moment
    const now = Date.parse(d.generated_at);
    // in the past every horizon is available, so the shortest lead always wins
    expect(d.track.filter((p) => Date.parse(p.target_time) < now).every((p) => p.lead_h === 1)).toBe(true);
    // far ahead only the long horizons reach, so the lead grows with distance
    expect(d.track.at(-1).lead_h).toBeGreaterThan(1);
    expect(d.track_scores.n).toBeGreaterThan(0);
    expect(d.track_scores.pending).toBeGreaterThan(0);
  });

  it("keeps the 30-second cadence on a sub-hour window and averages it down on a long one", async () => {
    const short = await mock.forecastHistory(1 / 6, 1);
    expect(short.bin).toBe("30s");
    const span = Date.parse(short.observed.at(-1).time) - Date.parse(short.observed[0].time);
    expect(span).toBeLessThanOrEqual(10 * 60_000);
    expect(short.observed.length).toBeGreaterThan(10);
    expect((await mock.forecastHistory(2, 2)).bin).toBe("1min");
    expect((await mock.forecastHistory(24, 24)).bin).toBe("5min");
  });

  it("flags targets outside 08:00-21:00 Kigali time", () => {
    expect(mock.hourFlag(Date.parse("2026-11-14T08:00:00Z")).in_observed_hours).toBe(true);   // 10:00 local
    expect(mock.hourFlag(Date.parse("2026-11-14T01:46:00Z")).in_observed_hours).toBe(false);  // 03:46 local
    expect(mock.hourFlag(Date.parse("2026-11-14T19:30:00Z")).note).toMatch(/outside the hours/); // 21:30 local
  });

  it("gives a forecast for every road segment", async () => {
    const { segments } = await mock.segments();
    const fm = await mock.forecastMap(6);
    expect(segments.length).toBe(226);
    expect(fm.segments.length).toBe(segments.length);
    expect(segments[0].coords.length).toBeGreaterThanOrEqual(3);
  });

  it("reports completeness instead of GSM telemetry", async () => {
    const h = await mock.systemHealth();
    expect(h.completeness_pct).toBeGreaterThan(0);
    expect(h.completeness_pct).toBeLessThanOrEqual(100);
    expect(h.completeness_series.length).toBeGreaterThan(0);
    expect(h).not.toHaveProperty("csq");
    expect(h).not.toHaveProperty("queue_len");
  });

  it("provides model metrics for all horizons and models", async () => {
    const { models } = await mock.metricsModels();
    const test = models.filter((r) => r.split === "test");
    expect(new Set(test.map((r) => r.horizon_h))).toEqual(new Set(HORIZONS));
    expect(test.some((r) => r.chosen)).toBe(true);
  });
});
