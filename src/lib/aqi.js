// US EPA PM2.5 AQI categories (2024 revision), concentrations in ug/m3, truncated to 0.1.
// `lo`/`max` are the concentration breakpoints and `aqiLo`/`aqiHi` the index range they map to.
// `color` is the official EPA colour (badges); `line` is a slightly deeper shade that stays
// readable as a thin line or border (pure #ffff00 is almost invisible on white or map tiles).
export const AQI_CATEGORIES = [
  { key: "good", label: "Good", short: "Good", lo: 0.0, max: 9.0, aqiLo: 0, aqiHi: 50, color: "#00e400", line: "#00b800", text: "#0b3d1a" },
  { key: "moderate", label: "Moderate", short: "Moderate", lo: 9.1, max: 35.4, aqiLo: 51, aqiHi: 100, color: "#ffff00", line: "#e3c200", text: "#3d3a00" },
  { key: "usg", label: "Unhealthy for sensitive groups", short: "USG", lo: 35.5, max: 55.4, aqiLo: 101, aqiHi: 150, color: "#ff7e00", line: "#f07400", text: "#3d1e00" },
  { key: "unhealthy", label: "Unhealthy", short: "Unhealthy", lo: 55.5, max: 125.4, aqiLo: 151, aqiHi: 200, color: "#ff0000", line: "#e00000", text: "#ffffff" },
  { key: "very", label: "Very unhealthy", short: "Very unhealthy", lo: 125.5, max: 225.4, aqiLo: 201, aqiHi: 300, color: "#8f3f97", line: "#8f3f97", text: "#ffffff" },
  // EPA's 2024 table gives the hazardous band as 225.5-325.4 -> 301-500. Above 325.4 the
  // index is "beyond the AQI"; the same slope is carried on rather than capping at 500.
  { key: "hazardous", label: "Hazardous", short: "Hazardous", lo: 225.5, max: Infinity, hi: 325.4, aqiLo: 301, aqiHi: 500, color: "#7e0023", line: "#7e0023", text: "#ffffff" },
];
export const NO_DATA = { key: "none", label: "No data", short: "No data", color: "#b8c4bd", line: "#b8c4bd", text: "#33443b" };

const valid = (v) => v !== null && v !== undefined && !Number.isNaN(v);
const truncate = (v) => Math.floor(Math.max(0, v) * 10) / 10;

export function pm25Category(value) {
  if (!valid(value)) return NO_DATA;
  const v = truncate(value);
  return AQI_CATEGORIES.find((c) => v <= c.max);
}

/**
 * AQI index for a PM2.5 concentration, by the EPA formula
 *   I = (I_hi - I_lo) / (BP_hi - BP_lo) * (C - BP_lo) + I_lo
 * with C truncated to 0.1 ug/m3 and I rounded to the nearest integer. null when C is missing.
 */
export function pm25Aqi(value) {
  if (!valid(value)) return null;
  const c = truncate(value);
  const cat = AQI_CATEGORIES.find((k) => c <= k.max);
  const bpHi = cat.hi ?? cat.max;
  return Math.round(((cat.aqiHi - cat.aqiLo) / (bpHi - cat.lo)) * (c - cat.lo) + cat.aqiLo);
}
