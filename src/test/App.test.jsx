import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import App from "../App";

function renderAt(path) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}><App /></MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("dashboard pages", () => {
  it("redirects to Live and shows readings, gases and four forecasts", async () => {
    renderAt("/");
    expect(await screen.findByRole("heading", { level: 1, name: "Live monitoring" })).toBeInTheDocument();
    expect(await screen.findByText("Last hour")).toBeInTheDocument();
    expect(screen.getByText("Gases")).toBeInTheDocument();
    for (const h of [1, 6, 12, 24]) expect(await screen.findByTestId(`forecast-${h}`)).toBeInTheDocument();
    expect(await screen.findByTestId("device-status")).toHaveTextContent(/DEMO_001 · online/);
    expect(screen.queryByText(/Synthetic data|placeholder|Mock data/i)).not.toBeInTheDocument();
    expect(await screen.findByText(/Device location \(-1\.94/)).toBeInTheDocument();
  });

  it("draws every road segment and the device on the map", async () => {
    renderAt("/map");
    expect(await screen.findByTestId("map")).toBeInTheDocument();
    expect(await screen.findAllByTestId("segment")).toHaveLength(226);
    expect(await screen.findByTestId("device-marker")).toHaveTextContent(/Live PM2\.5: [\d.]+ µg\/m³/);
  });

  it("filters the map by corridor; forecasts show only the device's route", async () => {
    const user = userEvent.setup();
    renderAt("/map");
    expect(await screen.findAllByTestId("segment")).toHaveLength(226);
    await user.selectOptions(screen.getByLabelText("Corridor"), "C2");
    expect((await screen.findAllByTestId("segment")).length).toBeLessThan(20);
    expect(screen.getByLabelText("Horizon")).toBeDisabled();
    await user.selectOptions(screen.getByLabelText("Show"), "forecast");
    expect(screen.getByLabelText("Horizon")).toBeEnabled();
    expect(screen.getByLabelText("Corridor")).toBeDisabled();
    expect(screen.getByLabelText("Corridor")).toHaveValue("C3");          // the device's corridor
    expect(await screen.findByRole("heading", { name: /Forecast 1 h ahead · C3/ })).toBeInTheDocument();
    const c3 = await screen.findAllByTestId("segment");
    expect(c3.length).toBeGreaterThan(20);
    expect(c3.length).toBeLessThan(226);
  });

  it("shows the forecast path, the selected horizon's detail and all horizons", async () => {
    const user = userEvent.setup();
    renderAt("/forecasts");
    const table = await screen.findByTestId("forecast-table");
    expect(within(table).getAllByRole("row")).toHaveLength(5);     // header + 4 horizons
    expect(screen.getByTestId("forecast-path")).toBeInTheDocument();
    expect(await screen.findByTestId("forecast-detail")).toHaveTextContent("1 h ahead");
    await user.selectOptions(screen.getByLabelText("Horizon"), "24");
    expect(screen.getByTestId("forecast-detail")).toHaveTextContent("24 h ahead");
  });

  it("charts one forecast line across now, with no window picker", async () => {
    renderAt("/forecasts");
    expect(await screen.findByText("Forecast against what was measured")).toBeInTheDocument();
    expect(await screen.findByTestId("forecast-history")).toBeInTheDocument();
    // one fixed view: the window dropdown is gone, and the chart is a single line
    expect(screen.queryByLabelText("Window")).not.toBeInTheDocument();
    expect(await screen.findByTestId("forecast-history-track-scores")).toBeInTheDocument();
    const scores = await screen.findByTestId("forecast-history-scores");
    expect(within(scores).getAllByRole("row")).toHaveLength(5);     // header + 4 horizons
    expect(within(scores).getByText("24 h")).toBeInTheDocument();
  });

  it("shows model comparison and deployed models (no unseen-corridor table)", async () => {
    renderAt("/performance");
    expect(await screen.findByText("Test-period comparison")).toBeInTheDocument();
    expect(await screen.findByText("Deployed model per horizon")).toBeInTheDocument();
    expect(screen.queryByText("Roads never driven")).not.toBeInTheDocument();
  });

  it("lists the most polluted segments in History", async () => {
    renderAt("/history");
    const t = await screen.findByTestId("top-segments");
    expect(within(t).getAllByRole("row").length).toBe(11);       // header + 10
  });

  it("exports readings as CSV over the chosen range", async () => {
    const saved = [];
    // jsdom has no download: capture what the anchor would have saved instead
    const createObjectURL = vi.fn(() => "blob:test");
    vi.stubGlobal("URL", { ...URL, createObjectURL, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function () { saved.push(this.download); });

    renderAt("/history");
    const panel = await screen.findByTestId("export-csv");
    const user = userEvent.setup();

    await user.selectOptions(screen.getByLabelText("Range"), "1w");
    await user.click(within(panel).getByRole("button", { name: /download csv/i }));

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toMatch(/1w.*\.csv$/);
    expect(createObjectURL).toHaveBeenCalled();
    expect(await within(panel).findByText(/Saved /)).toBeInTheDocument();
    click.mockRestore();
    vi.unstubAllGlobals();
  });

  it("shows completeness, gaps and model status in System health", async () => {
    renderAt("/health");
    expect(await screen.findByText("Data completeness")).toBeInTheDocument();
    expect(await screen.findByText("Gaps (last hour)")).toBeInTheDocument();
    expect(await screen.findByText(/forecasts outside these hours are flagged/)).toBeInTheDocument();
    // the device no longer reports any of this, so it must not be on the page
    expect(screen.queryByText("GSM signal")).not.toBeInTheDocument();
    expect(screen.queryByText("Upload queue")).not.toBeInTheDocument();
  });

  it("navigates with the left sidebar", async () => {
    const user = userEvent.setup();
    renderAt("/live");
    await user.click(screen.getByRole("link", { name: /System health/ }));
    expect(await screen.findByRole("heading", { level: 1, name: "System health" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /System health/ })).toHaveClass("active");
  });
});
