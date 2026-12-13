import { describe, expect, it } from "vitest";
import { pm25Aqi, pm25Category } from "../lib/aqi";
import { deviceStatus, completenessQuality } from "../lib/status";
import { kigaliHour, timeAgo } from "../lib/time";

describe("AQI categories (EPA 2024, truncated to 0.1)", () => {
  it.each([
    [0, "Good"], [9.0, "Good"], [9.05, "Good"], [9.1, "Moderate"], [35.4, "Moderate"],
    [35.5, "Unhealthy for sensitive groups"], [55.5, "Unhealthy"], [125.5, "Very unhealthy"], [300, "Hazardous"],
  ])("%s µg/m³ -> %s", (v, label) => expect(pm25Category(v).label).toBe(label));
  it("handles missing values", () => {
    expect(pm25Category(null).label).toBe("No data");
    expect(pm25Category(NaN).label).toBe("No data");
  });
});

describe("AQI index (EPA formula, 2024 breakpoints)", () => {
  it.each([
    // every breakpoint of Table 3.4 maps to the ends of its index range
    [0, 0], [9.0, 50], [9.1, 51], [35.4, 100], [35.5, 101], [55.4, 150], [55.5, 151],
    [125.4, 200], [125.5, 201], [225.4, 300], [225.5, 301], [325.4, 500],
    // interior points: I = (Ihi - Ilo) / (BPhi - BPlo) * (C - BPlo) + Ilo, rounded
    [4.5, 25], [20, 71], [37, 105], [9.09, 50],
  ])("%s µg/m³ -> AQI %s", (c, want) => expect(pm25Aqi(c)).toBe(want));
  it("keeps the hazardous slope above 500 instead of capping", () => expect(pm25Aqi(425.3)).toBe(699));
  it("returns null for missing values", () => {
    expect(pm25Aqi(null)).toBeNull();
    expect(pm25Aqi(undefined)).toBeNull();
    expect(pm25Aqi(NaN)).toBeNull();
  });
});

describe("device status (online < 2 min, stale <= 15 min)", () => {
  it.each([[10, "online"], [119, "online"], [120, "stale"], [900, "stale"], [901, "offline"], [null, "offline"]])(
    "%s s -> %s", (s, want) => expect(deviceStatus(s)).toBe(want));
  it("labels data completeness", () => {
    expect(completenessQuality(99).label).toBe("Excellent");
    expect(completenessQuality(88).label).toBe("Good");
    expect(completenessQuality(70).label).toBe("Fair");
    expect(completenessQuality(40).label).toBe("Poor");
    expect(completenessQuality(null).label).toBe("Unknown");
  });
});

describe("time helpers", () => {
  it("converts to Kigali local hour (UTC+2)", () => {
    expect(kigaliHour("2026-11-14T13:30:00Z")).toBe(15.5);
    expect(kigaliHour("2026-11-14T23:00:00Z")).toBe(1);
  });
  it("formats ages", () => {
    expect(timeAgo(30)).toBe("30 s ago");
    expect(timeAgo(600)).toBe("10 min ago");
  });
});

describe("forecast chart scale", () => {
  it("sizes the axis to the data and counts what it cuts off", async () => {
    const { scaleFor } = await import("../components/ForecastHistory");
    // a day measured in the 20s-40s, with one horizon forecasting ten times that
    const rows = Array.from({ length: 50 }, (_, i) => ({ measured: 25 + (i % 12), forecast: 28 + (i % 9) }));
    const calm = scaleFor(rows);
    expect(calm.max).toBeGreaterThan(40);
    expect(calm.max).toBeLessThan(100);
    expect(calm.clipped).toBe(0);

    const wild = scaleFor([...rows, { forecast: 228, band: [117, 443] }]);
    expect(wild.max).toBe(calm.max);          // one outlier must not stretch the axis
    expect(wild.clipped).toBe(1);
  });

  it("survives an empty chart", async () => {
    const { scaleFor } = await import("../components/ForecastHistory");
    expect(scaleFor([]).max).toBeGreaterThan(0);
  });
});
