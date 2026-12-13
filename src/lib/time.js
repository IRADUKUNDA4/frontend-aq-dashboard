import { TIMEZONE } from "../config";

const fmt = (opts) => new Intl.DateTimeFormat("en-GB", { timeZone: TIMEZONE, ...opts });
const timeFmt = fmt({ hour: "2-digit", minute: "2-digit" });
const dateTimeFmt = fmt({ day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const hourParts = fmt({ hour: "numeric", minute: "numeric", hourCycle: "h23" });

export const toDate = (t) => (t instanceof Date ? t : new Date(t));
export const formatTime = (t) => (t ? timeFmt.format(toDate(t)) : "–");
export const formatDateTime = (t) => (t ? dateTimeFmt.format(toDate(t)) : "–");

/** Local (Kigali) hour as a decimal, e.g. 15.5 for 15:30. */
export function kigaliHour(t) {
  const parts = Object.fromEntries(hourParts.formatToParts(toDate(t)).map((p) => [p.type, p.value]));
  return Number(parts.hour) + Number(parts.minute) / 60;
}

export function timeAgo(seconds) {
  if (seconds === null || seconds === undefined) return "–";
  if (seconds < 60) return `${Math.round(seconds)} s ago`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min ago`;
  if (seconds < 86400) return `${(seconds / 3600).toFixed(1)} h ago`;
  return `${(seconds / 86400).toFixed(1)} days ago`;
}

export const fmtNum = (v, d = 1) => (v === null || v === undefined || Number.isNaN(v) ? "–" : Number(v).toFixed(d));
