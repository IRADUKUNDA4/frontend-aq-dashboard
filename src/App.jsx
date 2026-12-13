import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import Sidebar, { NAV } from "./components/Sidebar";
import TopBar from "./components/TopBar";
import { api } from "./api/client";
import { REFRESH } from "./config";
import Live from "./pages/Live";
import MapView from "./pages/MapView";
import Forecasts from "./pages/Forecasts";
import Performance from "./pages/Performance";
import History from "./pages/History";
import Health from "./pages/Health";

export default function App() {
  const { pathname } = useLocation();
  const page = NAV.find((n) => pathname.startsWith(n.to));
  const health = useQuery({ queryKey: ["health"], queryFn: api.health, refetchInterval: REFRESH.slow });
  return (
    <div className="app">
      <Sidebar modelVersion={health.data?.model_version} />
      <main className="main">
        <TopBar page={page} />
        <div className="content">
          <Routes>
            <Route path="/" element={<Navigate to="/live" replace />} />
            <Route path="/live" element={<Live />} />
            <Route path="/map" element={<MapView />} />
            <Route path="/forecasts" element={<Forecasts />} />
            <Route path="/performance" element={<Performance />} />
            <Route path="/history" element={<History />} />
            <Route path="/health" element={<Health />} />
            <Route path="*" element={<Navigate to="/live" replace />} />
          </Routes>
        </div>
      </main>
    </div>
  );
}
