"use client";
import { useEffect, useRef, useState } from "react";
import exifr from "exifr";
import { Camera, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDeviceLocation } from "@/hooks/use-device-location";

export type PhotoSubType = "photo" | "receipt" | "ticket" | "screenshot";

export type PhotoPayload = {
  file: File;
  ext: string;
  contentType: string;
  capturedAt: string; // ISO
  lat: number | null;
  lng: number | null;
  /** Where the GPS came from. EXIF is preferred; device is a fallback. */
  gpsSource: "exif" | "device" | "none";
  previewUrl: string;
};

const SUB_TYPES: { id: PhotoSubType; label: string }[] = [
  { id: "photo", label: "Photo" },
  { id: "receipt", label: "Receipt" },
  { id: "ticket", label: "Ticket" },
  { id: "screenshot", label: "Screenshot" },
];

/**
 * Downscale large images on the client. Returns a JPEG File (~quality 0.78)
 * sized to fit `maxDim` on the long edge. If the source is already smaller,
 * still re-encodes when it's a JPEG/HEIC over `reencodeOverBytes` so we don't
 * ship 10 MB phone-camera originals untouched to storage + Gemini.
 */
async function downsampleImage(
  file: File,
  maxDim: number,
  quality = 0.78,
  reencodeOverBytes = 700_000,
): Promise<File | null> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return null;
  const { width, height } = bitmap;
  const long = Math.max(width, height);
  const needsScale = long > maxDim;
  const needsReencode = !needsScale && file.size > reencodeOverBytes;
  if (!needsScale && !needsReencode) {
    bitmap.close?.();
    return null;
  }
  const scale = needsScale ? maxDim / long : 1;
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close?.();
    return null;
  }
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  const blob: Blob | null = await new Promise((resolve) =>
    canvas.toBlob((b) => resolve(b), "image/jpeg", quality),
  );
  if (!blob) return null;
  // If re-encoding somehow grew the file, keep the original.
  if (!needsScale && blob.size >= file.size) return null;
  const base = file.name.replace(/\.[^.]+$/, "") || "photo";
  return new File([blob], `${base}.jpg`, { type: "image/jpeg", lastModified: Date.now() });
}

export function PhotoInput({
  subType,
  onSubTypeChange,
  onChange,
  disabled,
}: {
  subType: PhotoSubType;
  onSubTypeChange: (s: PhotoSubType) => void;
  onChange: (p: PhotoPayload | null) => void;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [payload, setPayload] = useState<PhotoPayload | null>(null);
  const [reading, setReading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { get: getDeviceLocation } = useDeviceLocation();

  useEffect(() => {
    return () => {
      if (payload) URL.revokeObjectURL(payload.previewUrl);
    };
  }, [payload]);

  async function handleFile(f: File | null) {
    setErr(null);
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      setErr("Not an image file.");
      return;
    }
    setReading(true);
    try {
      // Read EXIF from the ORIGINAL file before any re-encoding strips it.
      const exif = await exifr
        .parse(f, { gps: true, pick: ["DateTimeOriginal", "CreateDate", "latitude", "longitude"] })
        .catch(() => null);
      const capturedAt =
        (exif?.DateTimeOriginal as Date | undefined)?.toISOString() ??
        (exif?.CreateDate as Date | undefined)?.toISOString() ??
        new Date(f.lastModified || Date.now()).toISOString();
      let lat = typeof exif?.latitude === "number" ? exif.latitude : null;
      let lng = typeof exif?.longitude === "number" ? exif.longitude : null;
      let gpsSource: PhotoPayload["gpsSource"] = lat !== null && lng !== null ? "exif" : "none";

      if (lat === null || lng === null) {
        const loc = await getDeviceLocation();
        if (loc) {
          lat = loc.lat;
          lng = loc.lng;
          gpsSource = "device";
        }
      }

      // Downsample camera shots aggressively. Photos cap at 1600px / q0.78
      // (~250-400 KB typical); receipts/tickets keep more pixel density at
      // 2000px / q0.82 because OCR depends on it.
      const maxDim = subType === "photo" ? 1600 : 2000;
      const quality = subType === "photo" ? 0.78 : 0.82;
      const resized = await downsampleImage(f, maxDim, quality).catch(() => f);
      const file = resized ?? f;

      const ext = "jpg";
      const next: PhotoPayload = {
        file,
        ext,
        contentType: file.type || "image/jpeg",
        capturedAt,
        lat,
        lng,
        gpsSource,
        previewUrl: URL.createObjectURL(file),
      };
      if (payload) URL.revokeObjectURL(payload.previewUrl);
      setPayload(next);
      onChange(next);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to read image");
    } finally {
      setReading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {SUB_TYPES.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => {
              onSubTypeChange(s.id);
              setPayload(null);
              onChange(null);
              if (inputRef.current) inputRef.current.value = "";
            }}
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
              subType === s.id
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            }`}
            disabled={disabled}
          >
            {s.label}
          </button>
        ))}
      </div>

      <label
        htmlFor="photo-file"
        className="relative flex aspect-[4/3] cursor-pointer items-center justify-center overflow-hidden rounded-2xl border border-dashed border-border bg-card shadow-soft transition-colors hover:bg-secondary/40"
      >
        {payload ? (
          <img src={payload.previewUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="text-center">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-primary text-white shadow-glow">
              <Camera className="h-7 w-7" strokeWidth={2} />
            </div>
            <p className="mt-3 font-display text-sm">Take or pick a {subType}</p>
            <p className="mt-1 text-xs text-muted-foreground">Camera or photo library</p>
          </div>
        )}
      </label>
      {/* No `capture` attr → iOS shows native sheet with Camera / Photo Library / Choose File. */}
      <input
        ref={inputRef}
        id="photo-file"
        type="file"
        accept="image/*"
        className="sr-only"
        disabled={disabled}
        onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
      />

      {reading && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Reading EXIF…
        </p>
      )}
      {err && <p className="text-xs text-destructive">{err}</p>}
      {payload && (
        <dl className="grid grid-cols-2 gap-y-1 rounded-xl bg-secondary/50 p-3 text-xs text-muted-foreground">
          <dt>Captured</dt>
          <dd className="text-right tabular-nums text-foreground/80">
            {new Date(payload.capturedAt).toLocaleString()}
          </dd>
          <dt>Location</dt>
          <dd className="text-right tabular-nums text-foreground/80">
            {payload.lat !== null && payload.lng !== null
              ? `${payload.lat.toFixed(4)}, ${payload.lng.toFixed(4)}${
                  payload.gpsSource === "device"
                    ? " · device"
                    : payload.gpsSource === "exif"
                      ? " · EXIF"
                      : ""
                }`
              : "—"}
          </dd>
        </dl>
      )}
      {payload && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => inputRef.current?.click()}
          disabled={disabled}
        >
          Replace
        </Button>
      )}
    </div>
  );
}
