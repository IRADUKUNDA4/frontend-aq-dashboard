// Runtime settings (from .env / Render environment variables)
export const API_URL = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
// MODE === "test" first: a local .env sets VITE_API_URL for development, and Vitest loads
// that .env over its own `test.env`, so without this line the suite quietly runs against the
// deployed API. Tests then fail whenever Render is cold or the device's data moves, which is
// a failure about the weather rather than about the code.
export const USE_MOCK = import.meta.env.MODE === "test" || !API_URL || import.meta.env.VITE_USE_MOCK === "true";
export const DEVICE_ID = import.meta.env.VITE_DEVICE_ID || "MOBILE_001";
export const TIMEZONE = "Africa/Kigali";
export const HORIZONS = [1, 6, 12, 24];
export const REFRESH = { readings: 30_000, forecasts: 5 * 60_000, slow: 10 * 60_000 };
export const CORRIDOR_NAMES = {
  C1: "Nyabugogo – Gikomero",
  C2: "Kimironko – Remera",
  C3: "Downtown – Kicukiro",
  C4: "Nyamirambo – Nyarugenge",
  C5: "Kicukiro – Masaka",
};
