import { useEffect, useMemo, useRef } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { MapPin } from "lucide-react";

type Pin = {
  id: string;
  lat: number;
  lng: number;
  label?: string | null;
  thumbUrl?: string | null;
};

/**
 * Lightweight map for the trip home. Shows pins for every geotagged memory.
 * Uses MapTiler vector style via `VITE_MAPTILER_API_KEY`. If the key is
 * missing we render a hint card instead of a broken map.
 *
 * The key is publishable; restrict by HTTP referrer in the MapTiler dashboard.
 */
export function TripMap({ pins, className = "" }: { pins: Pin[]; className?: string }) {
  const key = import.meta.env.VITE_MAPTILER_API_KEY as string | undefined;
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);

  const validPins = useMemo(
    () => pins.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng)),
    [pins],
  );

  useEffect(() => {
    if (!key || !containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: `https://api.maptiler.com/maps/streets-v2/style.json?key=${key}`,
      center: validPins.length ? [validPins[0].lng, validPins[0].lat] : [0, 20],
      zoom: validPins.length ? 9 : 1.5,
      attributionControl: { compact: true },
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const map = mapRef.current;
    if (!map || validPins.length === 0) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    const bounds = new maplibregl.LngLatBounds();
    for (const p of validPins) {
      const el = document.createElement("div");
      el.className =
        "grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full bg-primary text-primary-foreground shadow-glow ring-2 ring-background";
      el.innerHTML =
        '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/></svg>';
      const popup = new maplibregl.Popup({ offset: 18, closeButton: false }).setHTML(
        `<div style="font:500 12px ui-sans-serif,system-ui;max-width:180px">${escapeHtml(p.label ?? "Memory")}</div>`,
      );
      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([p.lng, p.lat])
        .setPopup(popup)
        .addTo(map);
      markersRef.current.push(marker);
      bounds.extend([p.lng, p.lat]);
    }
    if (validPins.length > 1) {
      map.fitBounds(bounds, { padding: 48, maxZoom: 12, duration: 600 });
    }
  }, [validPins]);

  if (!key) {
    return (
      <div
        className={`rounded-2xl border border-dashed border-border bg-card/60 p-5 text-sm text-muted-foreground shadow-soft ${className}`}
      >
        <div className="flex items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
            <MapPin className="h-4 w-4" />
          </span>
          <div>
            <p className="font-display text-base text-foreground">Map unavailable</p>
            <p className="mt-1 text-xs">
              Add{" "}
              <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[10px]">
                VITE_MAPTILER_API_KEY
              </code>{" "}
              in Workspace → Secrets to enable the map view.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (validPins.length === 0) {
    return (
      <div
        className={`rounded-2xl border border-dashed border-border bg-card/60 p-5 text-sm text-muted-foreground shadow-soft ${className}`}
      >
        <p>No geotagged memories yet. Capture a photo, voice note, or text — we'll pin it here.</p>
      </div>
    );
  }

  return (
    <div className={`overflow-hidden rounded-2xl border border-border shadow-soft ${className}`}>
      <div ref={containerRef} className="h-64 w-full md:h-80" />
    </div>
  );
}

function escapeHtml(s: string) {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}
