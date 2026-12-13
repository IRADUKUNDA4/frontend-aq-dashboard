import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip } from "react-leaflet";
import { api } from "../api/client";
import { CORRIDOR_NAMES, REFRESH } from "../config";
import { AQI_CATEGORIES, NO_DATA, pm25Aqi, pm25Category } from "../lib/aqi";
import { fmtNum, formatDateTime, formatTime } from "../lib/time";
import { locationLabel } from "../lib/status";
import { Card, HorizonSelect, Notice, Query, Select } from "../components/ui";

function Legend({ mode }) {
  return (
    <div className="map-legend" aria-label="Map legend">
      <strong>PM2.5 (µg/m³)</strong>
      {AQI_CATEGORIES.slice(0, 5).map((c) => (
        <span key={c.key}><i style={{ background: c.line }} />{c.short}</span>
      ))}
      <span><i style={{ background: NO_DATA.line }} />No data</span>
      <span className="muted">{mode === "forecast" ? "Dashed = forecast · thick = device here" : "Solid = measured average"}</span>
    </div>
  );
}

export default function MapView() {
  const [mode, setMode] = useState("observed");
  const [horizon, setHorizon] = useState(1);
  const [corridor, setCorridor] = useState("all");
  const segs = useQuery({ queryKey: ["segments"], queryFn: api.segments, staleTime: REFRESH.slow });
  const fmap = useQuery({ queryKey: ["forecastMap", horizon], queryFn: () => api.forecastMap(horizon),
    enabled: mode === "forecast", refetchInterval: REFRESH.forecasts });
  const status = useQuery({ queryKey: ["deviceStatus"], queryFn: api.deviceStatus, refetchInterval: REFRESH.readings });
  const readings = useQuery({ queryKey: ["readings"], queryFn: () => api.latestReadings(60), refetchInterval: REFRESH.readings });
  const live = readings.data?.readings?.at(-1);

  const fcById = useMemo(() => Object.fromEntries((fmap.data?.segments || []).map((s) => [s.segment_id, s])), [fmap.data]);
  // Forecasts are shown only for the route where the device is (that is where they are made)
  const deviceCorridor = status.data?.corridor_id;
  const isForecast = mode === "forecast";
  const activeCorridor = isForecast ? deviceCorridor || "all" : corridor;

  return (
    <Card
      className="map-card"
      actions={
        <div className="controls">
          <Select label="Show" value={mode} onChange={setMode}
            options={[{ value: "observed", label: "Measured" }, { value: "forecast", label: "Forecast" }]} />
          <HorizonSelect value={horizon} onChange={setHorizon} disabled={mode !== "forecast"} />
          <Select label="Corridor" value={activeCorridor} onChange={setCorridor} disabled={isForecast}
            options={[{ value: "all", label: "All corridors" }, ...Object.entries(CORRIDOR_NAMES).map(([k, v]) => ({ value: k, label: `${k} · ${v}` }))]} />
        </div>
      }
      title={isForecast ? `Forecast ${horizon} h ahead · ${deviceCorridor ? `${deviceCorridor} ${CORRIDOR_NAMES[deviceCorridor]}` : "device route"}` : "Average measured PM2.5"}
      subtitle={isForecast && fmap.data
        ? `Route where the device is · for ${formatDateTime(fmap.data.target_time)} · generated ${formatDateTime(fmap.data.generated_at)}`
        : "Mean of all passes over each 250 m road segment"}
    >
      {mode === "forecast" && fmap.data && !fmap.data.in_observed_hours && <Notice>{fmap.data.note}</Notice>}
      <Query q={segs} label="Loading roads…">
        {({ segments }) => {
          const shown = segments.filter((s) => activeCorridor === "all" || s.corridor_id === activeCorridor);
          const all = shown.flatMap((s) => s.coords);
          const bounds = [[Math.min(...all.map((c) => c[0])), Math.min(...all.map((c) => c[1]))],
                          [Math.max(...all.map((c) => c[0])), Math.max(...all.map((c) => c[1]))]];
          return (
            <div className="map-wrap">
              <MapContainer key={`${mode}-${activeCorridor}`} bounds={bounds} boundsOptions={{ padding: [24, 24] }} zoomSnap={0.25} zoomDelta={0.5} scrollWheelZoom className="map">
                <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                {shown.map((s) => {
                  const f = fcById[s.segment_id];
                  const value = mode === "forecast" ? f?.predicted_pm25 : s.observed_mean;
                  const c = pm25Category(value);
                  const here = isForecast && s.segment_id === status.data?.segment_id;   // segment nearest the device
                  return (
                    <Polyline key={s.segment_id} positions={s.coords}
                      pathOptions={{ color: c.line, weight: here ? 12 : 7, opacity: 0.9, dashArray: isForecast && !here ? "8 6" : null }}>
                      <Tooltip sticky>
                        <strong>{s.segment_id}</strong> · {s.corridor_name}<br />
                        {mode === "forecast"
                          ? <>Forecast: {fmtNum(value)} µg/m³{f?.lower != null && ` (95%: ${fmtNum(f.lower, 0)}–${fmtNum(f.upper, 0)})`}</>
                          : <>Measured: {fmtNum(value)} µg/m³ · {s.observed_n} passes</>}
                        <br />{value != null && <>AQI {pm25Aqi(value)} · </>}{c.label}{here && <><br /><em>Nearest segment to the device</em></>}
                      </Tooltip>
                    </Polyline>
                  );
                })}
                {/* lat/lon are null until the device has a GPS fix; Leaflet throws on a null centre. */}
                {status.data?.lat != null && status.data?.lon != null && (
                  <CircleMarker center={[status.data.lat, status.data.lon]} radius={9}
                    pathOptions={{ color: "#0f3b2a", weight: 3, fillColor: "#34d399", fillOpacity: 1 }}>
                    <Tooltip direction="top" offset={[0, -8]}>
                      <strong>{status.data.device_id}</strong> · {locationLabel(status.data)}<br />
                      {live ? <>Live PM2.5: <strong>{fmtNum(live.pm25)} µg/m³</strong> (AQI {pm25Aqi(live.pm25) ?? "–"}, {pm25Category(live.pm25).label}) · {formatTime(live.datetime)}</>
                        : "No recent reading"}
                      {isForecast && fcById[status.data.segment_id] && (
                        <><br />Forecast +{horizon} h: <strong>{fmtNum(fcById[status.data.segment_id].predicted_pm25)} µg/m³</strong></>
                      )}
                    </Tooltip>
                  </CircleMarker>
                )}
              </MapContainer>
              <Legend mode={mode} />
            </div>
          );
        }}
      </Query>
    </Card>
  );
}
