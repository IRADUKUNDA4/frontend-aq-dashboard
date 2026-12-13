import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api/client";
import { CORRIDOR_NAMES, REFRESH } from "../config";
import { fmtNum } from "../lib/time";
import { AqiBadge, Card, Query, Select } from "../components/ui";
import ExportCsv from "../components/ExportCsv";

export const CORRIDOR_COLORS = { C1: "#1d7a4f", C2: "#d69e2e", C3: "#2b6cb0", C4: "#805ad5", C5: "#c05621" };

export default function History() {
  const [corridor, setCorridor] = useState("all");
  const diurnal = useQuery({ queryKey: ["diurnal"], queryFn: api.diurnal, staleTime: REFRESH.slow });
  const daily = useQuery({ queryKey: ["daily"], queryFn: api.dailyHistory, staleTime: REFRESH.slow });
  const top = useQuery({ queryKey: ["topSegments"], queryFn: () => api.topSegments(10), staleTime: REFRESH.slow });
  const ids = corridor === "all" ? Object.keys(CORRIDOR_NAMES) : [corridor];

  const dailyRows = useMemo(() => {
    const by = {};
    (daily.data?.rows || []).forEach((r) => { (by[r.date] ||= { date: r.date })[r.corridor_id] = r.mean; });
    return Object.values(by).sort((a, b) => a.date.localeCompare(b.date));
  }, [daily.data]);

  const lines = (data) => ids.map((c) => (
    <Line key={c} dataKey={c} name={`${c} · ${CORRIDOR_NAMES[c]}`} stroke={CORRIDOR_COLORS[c]} dot={false} strokeWidth={2} connectNulls isAnimationActive={false} />
  ));

  return (
    <div className="stack">
      <Card title="Through the day" subtitle="Median PM2.5 of passes by local hour (device collects 08:00–21:00)"
        actions={<Select label="Corridor" value={corridor} onChange={setCorridor}
          options={[{ value: "all", label: "All corridors" }, ...Object.entries(CORRIDOR_NAMES).map(([k, v]) => ({ value: k, label: `${k} · ${v}` }))]} />}>
        <Query q={diurnal} label="Loading profile…">
          {({ corridors }) => {
            const rows = Array.from({ length: 14 }, (_, i) => 8 + i).map((h) => ({ hour: `${String(h).padStart(2, "0")}:00`,
              ...Object.fromEntries(ids.map((c) => [c, corridors[c]?.find((x) => x.hour === h)?.median ?? null])) }));
            return (
              <div className="chart">
                <ResponsiveContainer width="100%" height={280}>
                  <LineChart data={rows} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                    <CartesianGrid stroke="var(--grid)" vertical={false} />
                    <XAxis dataKey="hour" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(v) => `${fmtNum(v)} µg/m³`} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    {lines(rows)}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            );
          }}
        </Query>
      </Card>
      <div className="grid-2-1">
        <Card title="Daily averages" subtitle="Mean PM2.5 of the day's passes per corridor">
          <Query q={daily} label="Loading days…">
            {() => (
              <div className="chart">
                <ResponsiveContainer width="100%" height={260}>
                  <LineChart data={dailyRows} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                    <CartesianGrid stroke="var(--grid)" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={40} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(v) => `${fmtNum(v)} µg/m³`} />
                    {lines(dailyRows)}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </Query>
        </Card>
        <Card title="Most polluted road segments" subtitle="Highest mean PM2.5 (at least 10 passes)">
          <Query q={top}>
            {({ segments }) => (
              <table className="table" data-testid="top-segments">
                <thead><tr><th>Segment</th><th className="num">Mean</th><th className="num">Passes</th></tr></thead>
                <tbody>
                  {segments.map((s) => (
                    <tr key={s.segment_id}>
                      <td><strong>{s.segment_id}</strong><br /><span className="muted small">{s.corridor_name}</span></td>
                      <td className="num"><AqiBadge value={s.mean} label={fmtNum(s.mean)} /></td>
                      <td className="num">{s.n}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Query>
        </Card>
      </div>
      <ExportCsv />
    </div>
  );
}
