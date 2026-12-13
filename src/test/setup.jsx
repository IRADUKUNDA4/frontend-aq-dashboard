import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

// jsdom has no layout engine: give charts a size and stub the Leaflet map
class ResizeObserver { observe() {} unobserve() {} disconnect() {} }
globalThis.ResizeObserver = ResizeObserver;

vi.mock("react-leaflet", () => {
  const Pass = ({ children }) => <div>{children}</div>;
  return {
    MapContainer: ({ children }) => <div data-testid="map">{children}</div>,
    TileLayer: () => null,
    Polyline: ({ children }) => <div data-testid="segment">{children}</div>,
    CircleMarker: ({ children }) => <div data-testid="device-marker">{children}</div>,
    Tooltip: Pass,
  };
});
