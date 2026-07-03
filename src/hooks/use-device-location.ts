import { useCallback, useRef, useState } from "react";

export type DeviceLocation = {
  lat: number;
  lng: number;
  accuracy?: number;
};

export type LocationStatus = "idle" | "pending" | "granted" | "denied" | "unavailable";

/**
 * Lazy, session-cached browser geolocation. First call prompts; later calls
 * resolve from the cache. Never throws — surface `status` for UI.
 */
export function useDeviceLocation() {
  const [status, setStatus] = useState<LocationStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const cached = useRef<DeviceLocation | null>(null);
  const inflight = useRef<Promise<DeviceLocation | null> | null>(null);

  const get = useCallback(async (): Promise<DeviceLocation | null> => {
    if (cached.current) return cached.current;
    if (inflight.current) return inflight.current;
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setStatus("unavailable");
      return null;
    }
    setStatus("pending");
    setError(null);
    inflight.current = new Promise<DeviceLocation | null>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const loc: DeviceLocation = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
          };
          cached.current = loc;
          setStatus("granted");
          resolve(loc);
        },
        (err) => {
          setStatus(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable");
          setError(err.message);
          resolve(null);
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 5 * 60_000 },
      );
    }).finally(() => {
      inflight.current = null;
    });
    return inflight.current;
  }, []);

  return { get, status, error, cached: cached.current };
}
