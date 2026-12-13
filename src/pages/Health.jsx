import { useQuery } from "@tanstack/react-query";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api/client";
import { REFRESH } from "../config";
import { completenessQuality, deviceStatus } from "../lib/status";
import { fmtNum, formatDateTime, formatTime, timeAgo } from "../lib/time";
import { Card, Notice, Query, StatCard } from "../components/ui";

const STATUS_COLOR = { online: "#1d7a4f", stale: "#d69e2e", offline: "#c53030" };

export default function Health() {
  const sys = useQuery({ queryKey: ["systemHealth"], queryFn: api.systemHealth, refetchInterval: REFRESH.readings });
  const health = useQuery({ queryKey: ["health"], queryFn: api.health, refetchInterval: REFRESH.slow });
  const card = useQuery({ queryKey: ["model"], queryFn: api.model, staleTime: REFRESH.slow });

  return (
    <div className="stack">
      <Query q={sys} label="Loading system status…">
        {(s) => {
          const st = deviceStatus(s.freshness_s);
          const cq = completenessQuality(s.completeness_pct);
          const gap = s.longest_gap_s == null ? "no gaps" : `longest ${timeAgo(s.longest_gap_s)}`;
          // Fixes the device actually reported, where the API knows. Older deployments
          // answer null and only have gps_valid_rate, which counts usable positions --
          // including the ones filled in from a station's known location, so it reads
          // 100% for a receiver that has never locked. Prefer the honest number.
          const fix = s.position_fix_rate ?? s.gps_valid_rate ?? null;
          return (
            <>
              <div className="stat-grid">
                <StatCard label="Data freshness" value={timeAgo(s.freshness_s)} accent={STATUS_COLOR[st]} sub={`Device ${st}`} />
                <StatCard label="Data completeness" value={s.completeness_pct == null ? "–" : fmtNum(s.completeness_pct, 1)} unit="%"
                  accent={cq.level >= 3 ? "#1d7a4f" : cq.level === 2 ? "#d69e2e" : "#c53030"}
                  sub={`${cq.label} · ${s.observed_rows} of ${s.expected_rows} readings`} />
                <StatCard label="Gaps (last hour)" value={s.gap_count ?? "–"} unit={s.gap_count === 1 ? "gap" : "gaps"}
                  sub={s.expected_rows ? `${s.missing_rows} readings missing · ${gap}` : "No readings in the last hour"} />
                <StatCard label="Position fix (last hour)"
                  value={fix == null ? "–" : fmtNum(100 * fix, 0)} unit="%"
                  sub={s.position_fix_rate == null ? undefined
                    : s.position_fix_rate === 0 ? "No fix; placed at the station's known location"
                    : s.position_fix_rate < 1 ? `${fmtNum(100 * (1 - s.position_fix_rate), 0)}% placed at the known location`
                    : undefined} />
              </div>
              <Card title="Data completeness, last hour"
                subtitle="Readings received against the 10 a gap-free 5-minute block holds; dips are stretches with no coverage">
                  {!s.completeness_series?.length ? <Notice>No readings in the last hour: the device is not sending data.</Notice> : (
                  <div className="chart">
                    <ResponsiveContainer width="100%" height={220}>
                      <LineChart data={s.completeness_series.map((p) => ({ ...p, t: formatTime(p.time) }))} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                        <CartesianGrid stroke="var(--grid)" vertical={false} />
                        <XAxis dataKey="t" tick={{ fontSize: 12 }} minTickGap={40} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} unit="%" />
                        <Tooltip formatter={(v) => `${fmtNum(v, 0)}%`} />
                        <Line dataKey="completeness" name="Received" stroke="var(--primary)" dot={false} strokeWidth={2} isAnimationActive={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  )}
                </Card>
            </>
          );
        }}
      </Query>
      <Card title="Services">
        <table className="table">
          <tbody>
            <tr><td>API</td><td>{health.data?.status ?? "…"}</td></tr>
            <tr><td>Database</td><td>{health.data?.supabase ?? "…"}</td></tr>
            <tr><td>Model version</td><td>{card.data?.model_version ?? "…"}</td></tr>
            <tr><td>Model trained</td><td>{card.data ? formatDateTime(card.data.trained_at_utc) : "…"}</td></tr>
            <tr><td>Measured hours</td><td>{card.data?.observed_hours_local ? `${card.data.observed_hours_local[0]}:00–${card.data.observed_hours_local[1]}:00 (forecasts outside these hours are flagged)` : "…"}</td></tr>
          </tbody>
        </table>
      </Card>
    </div>
  );
}
