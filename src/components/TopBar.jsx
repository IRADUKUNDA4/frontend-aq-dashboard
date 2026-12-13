import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { REFRESH } from "../config";
import { deviceStatus } from "../lib/status";
import { timeAgo } from "../lib/time";

export default function TopBar({ page }) {
  const status = useQuery({ queryKey: ["deviceStatus"], queryFn: api.deviceStatus, refetchInterval: REFRESH.readings });
  const s = status.data ? deviceStatus(status.data.seconds_since) : null;
  return (
    <header className="topbar">
      <div>
        <h1>{page?.title}</h1>
        <p className="muted">{page?.desc}</p>
      </div>
      <div className="topbar-right">
        {status.data && (
          <span className={"status-pill status-" + s} data-testid="device-status">
            <span className="dot" />
            {status.data.device_id} · {s} · {timeAgo(status.data.seconds_since)}
          </span>
        )}
      </div>
    </header>
  );
}
