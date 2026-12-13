/** Name from the API if it has one, otherwise "Device location" with coordinates. */
export function locationLabel(loc) {
  if (!loc) return "Device location";
  if (loc.location_name) return loc.location_name;
  return loc.lat != null ? `Device location (${Number(loc.lat).toFixed(4)}, ${Number(loc.lon).toFixed(4)})` : "Device location";
}

// Device status thresholds agreed in the plan: online < 2 min, stale 2-15 min, offline > 15 min
export function deviceStatus(secondsSinceLastReading) {
  if (secondsSinceLastReading === null || secondsSinceLastReading === undefined) return "offline";
  if (secondsSinceLastReading < 120) return "online";
  if (secondsSinceLastReading <= 900) return "stale";
  return "offline";
}

// How much of the 30 s series actually arrived. The device reports no signal strength
// any more, so completeness is the reliability measure. The bands are a judgement call,
// declared here once so the dashboard and the write-up agree.
export function completenessQuality(pct) {
  if (pct === null || pct === undefined) return { label: "Unknown", level: 0 };
  if (pct >= 95) return { label: "Excellent", level: 4 };
  if (pct >= 85) return { label: "Good", level: 3 };
  if (pct >= 60) return { label: "Fair", level: 2 };
  return { label: "Poor", level: 1 };
}
