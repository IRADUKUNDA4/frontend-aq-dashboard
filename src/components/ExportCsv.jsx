import { useState } from "react";
import { api } from "../api/client";
import { Card, Select } from "./ui";

const RANGES = [
  { value: "1d", label: "Last 24 hours" },
  { value: "1w", label: "Last week" },
  { value: "1m", label: "Last month" },
  { value: "all", label: "Everything" },
];

/** Hands the browser a Blob under the filename the server chose.
 *
 *  A plain link to the endpoint would be shorter, but it cannot report a failure: a
 *  404 or a cold-start timeout arrives as a downloaded file containing an error page,
 *  which is worse than no file at all. Fetching first means a failure is a message on
 *  the page. The object URL is revoked straight after the click — without that, every
 *  export holds its blob in memory until the tab is closed. */
function save(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function ExportCsv() {
  const [range, setRange] = useState("1d");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);

  async function run() {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const { blob, filename } = await api.exportReadings(range);
      save(blob, filename);
      setDone(filename);
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Export readings"
      subtitle="Every reading the device sent over the chosen window, as CSV"
      actions={<Select label="Range" value={range} onChange={setRange} options={RANGES} disabled={busy} />}>
      <div className="row-gap" data-testid="export-csv">
        <button type="button" className="btn" onClick={run} disabled={busy}>
          {busy ? "Preparing…" : "Download CSV"}
        </button>
        {done && <span className="muted small">Saved {done}</span>}
        {error && <span className="error-text small">Could not export: {error}</span>}
      </div>
      <p className="muted small">
        The rows as the device sent them, before the quality checks the charts apply — so a reading the
        dashboard left out is still in the file. Times appear twice: <code>datetime</code> in UTC, as stored,
        and <code>datetime_kigali</code> beside it.
      </p>
    </Card>
  );
}
