"use client";
import { useRef, useState } from "react";
import { MapPin, X } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";

export type TextPayload = {
  rawText: string;
  lat: number | null;
  lng: number | null;
  /** Wall-clock ms when the user first started typing (PRD: captured_at = first keystroke, not save) */
  startedAtMs: number;
};

export function TextNote({
  onChange,
  disabled,
}: {
  onChange: (p: TextPayload | null) => void;
  disabled?: boolean;
}) {
  const [text, setText] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [geoBusy, setGeoBusy] = useState(false);
  const [geoErr, setGeoErr] = useState<string | null>(null);
  const startedAtRef = useRef<number | null>(null);

  function pushChange(nextText: string, nextCoords: typeof coords) {
    if (nextText.trim().length === 0) {
      onChange(null);
      return;
    }
    if (startedAtRef.current === null) startedAtRef.current = Date.now();
    onChange({
      rawText: nextText,
      lat: nextCoords?.lat ?? null,
      lng: nextCoords?.lng ?? null,
      startedAtMs: startedAtRef.current,
    });
  }

  function attachLocation() {
    setGeoErr(null);
    if (!navigator.geolocation) {
      setGeoErr("Geolocation isn't available.");
      return;
    }
    setGeoBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const c = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCoords(c);
        pushChange(text, c);
        setGeoBusy(false);
      },
      (err) => {
        setGeoErr(err.message || "Permission denied.");
        setGeoBusy(false);
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    );
  }

  function clearLocation() {
    setCoords(null);
    pushChange(text, null);
  }

  // Auto-attempt geolocation on first focus so text notes carry place data
  // by default (PRD §5). User can still clear or skip if denied.
  const triedAutoRef = useRef(false);
  function autoAttachLocationOnce() {
    if (triedAutoRef.current || coords || geoBusy) return;
    triedAutoRef.current = true;
    attachLocation();
  }

  return (
    <div className="space-y-3">
      <Textarea
        rows={8}
        maxLength={8000}
        placeholder="What's worth remembering?"
        value={text}
        disabled={disabled}
        onFocus={autoAttachLocationOnce}
        onChange={(e) => {
          setText(e.target.value);
          pushChange(e.target.value, coords);
        }}
        className="rounded-2xl bg-card font-display text-base leading-relaxed shadow-soft"
      />
      <div className="flex items-center justify-between text-xs">
        {coords ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-primary">
            <MapPin className="h-3 w-3" />
            {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
            <button
              type="button"
              onClick={clearLocation}
              className="ml-1 rounded-full hover:bg-primary/15"
              aria-label="Remove location"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={attachLocation}
            disabled={disabled || geoBusy}
            className="inline-flex items-center gap-1.5 font-medium text-primary hover:text-primary/80"
          >
            <MapPin className="h-3.5 w-3.5" />
            {geoBusy ? "Locating…" : "Attach current location"}
          </button>
        )}
        <span className="tabular-nums text-muted-foreground">{text.length}/8000</span>
      </div>
      {geoErr && <p className="text-xs text-destructive">{geoErr}</p>}
    </div>
  );
}
