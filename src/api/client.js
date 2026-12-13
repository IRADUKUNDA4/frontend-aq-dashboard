// One function per FastAPI endpoint (contract in README.md). In mock mode the same calls are
// answered by ./mock.js, so pages never know which source they are using.
import { API_URL, DEVICE_ID, USE_MOCK } from "../config";
import * as mock from "./mock";

async function get(path, params = {}) {
  const url = new URL(API_URL + path);
  Object.entries(params).forEach(([k, v]) => v !== undefined && v !== null && url.searchParams.set(k, v));
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} – ${path}`);
  return res.json();
}

/** A download rather than JSON. The server names the file in Content-Disposition, and
 *  the API exposes that header through CORS so it survives the trip to another origin;
 *  if anything strips it we fall back to a name built here rather than letting the
 *  browser save "readings.csv" over and over. */
async function getFile(path, params = {}) {
  const url = new URL(API_URL + path);
  Object.entries(params).forEach(([k, v]) => v !== undefined && v !== null && url.searchParams.set(k, v));
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} – ${path}`);
  const named = /filename="?([^"]+)"?/.exec(res.headers.get("content-disposition") || "");
  return { blob: await res.blob(), filename: named?.[1] || `readings_${params.range}.csv` };
}

const pick = (mockFn, realFn) => (...args) => (USE_MOCK ? mockFn(...args) : realFn(...args));

export const api = {
  health: pick(mock.health, () => get("/health")),
  model: pick(mock.model, () => get("/model")),
  deviceStatus: pick(mock.deviceStatus, () => get("/device/status", { device_id: DEVICE_ID })),
  latestReadings: pick(mock.latestReadings, (minutes = 60) => get("/readings/latest", { device_id: DEVICE_ID, minutes })),
  segments: pick(mock.segments, () => get("/segments")),
  forecastAll: pick(mock.forecastAll, () => get("/forecast/all", { device_id: DEVICE_ID })),
  forecastMap: pick(mock.forecastMap, (horizon) => get("/forecast/map", { horizon })),
  forecastHistory: pick(mock.forecastHistory,
    (hours = 24, ahead = 24) => get("/forecast/history", { device_id: DEVICE_ID, hours, ahead })),
  metricsModels: pick(mock.metricsModels, () => get("/metrics/models")),
  metricsLive: pick(mock.metricsLive, () => get("/metrics/live", { device_id: DEVICE_ID })),
  diurnal: pick(mock.diurnal, () => get("/profiles/diurnal")),
  dailyHistory: pick(mock.dailyHistory, () => get("/history/daily")),
  topSegments: pick(mock.topSegments, (limit = 10) => get("/history/top-segments", { limit })),
  systemHealth: pick(mock.systemHealth, () => get("/health/system", { device_id: DEVICE_ID })),
  exportReadings: pick(mock.exportReadings, (range = "1d") => getFile("/export/readings.csv", { device_id: DEVICE_ID, range })),
};
