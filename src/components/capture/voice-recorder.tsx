"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, Loader2, Trash2, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDeviceLocation } from "@/hooks/use-device-location";

export type VoicePayload = {
  blob: Blob;
  ext: string;
  contentType: string;
  durationMs: number;
  /** Wall-clock ms when recording started (PRD: captured_at = start of recording, not save) */
  startedAtMs: number;
  lat: number | null;
  lng: number | null;
  previewUrl: string;
};

// MediaRecorder native format preferences in order. WebM/Opus first per PRD §9;
// falls back to platform-native MIME on Safari (mp4) so iOS users aren't locked
// out. Transcription model accepts all three.
const MIME_CANDIDATES = [
  { mime: "audio/webm;codecs=opus", ext: "webm" },
  { mime: "audio/webm", ext: "webm" },
  { mime: "audio/mp4", ext: "m4a" },
  { mime: "audio/ogg;codecs=opus", ext: "ogg" },
];

function pickMime() {
  if (typeof MediaRecorder === "undefined") return null;
  for (const c of MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(c.mime)) return c;
  }
  return null;
}

export function VoiceRecorder({
  onChange,
  disabled,
}: {
  onChange: (p: VoicePayload | null) => void;
  disabled?: boolean;
}) {
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef<number>(0);
  const locRef = useRef<{ lat: number; lng: number } | null>(null);
  const [state, setState] = useState<"idle" | "recording" | "ready">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [payload, setPayload] = useState<VoicePayload | null>(null);
  const [err, setErr] = useState<string | null>(null);
  // 24 ticks driven by the meter for a tasteful waveform stand-in
  const [bars, setBars] = useState<number[]>(() => Array(24).fill(0.2));
  const { get: getDeviceLocation } = useDeviceLocation();

  useEffect(() => {
    if (state !== "recording") return;
    const t = setInterval(() => setElapsed(Date.now() - startedAtRef.current), 100);
    return () => clearInterval(t);
  }, [state]);

  useEffect(
    () => () => {
      if (payload) URL.revokeObjectURL(payload.previewUrl);
    },
    [payload],
  );

  async function start() {
    setErr(null);
    const pick = pickMime();
    if (!pick) {
      setErr("Your browser can't record audio.");
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setErr("Microphone permission denied.");
      return;
    }
    // Request device location in parallel — silent if previously granted.
    // Result is recorded in locRef so onstop can attach it.
    void getDeviceLocation().then((loc) => {
      if (loc) locRef.current = { lat: loc.lat, lng: loc.lng };
    });

    // Optional live meter via the WebAudio API for the bar visualisation.
    let cancelMeter = () => {};
    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx: AudioContext = new AudioCtor();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      let raf = 0;
      const tick = () => {
        analyser.getByteFrequencyData(buf);
        const next: number[] = [];
        const step = Math.max(1, Math.floor(buf.length / 24));
        for (let i = 0; i < 24; i++) {
          const idx = i * step;
          next.push(Math.max(0.15, Math.min(1, buf[idx] / 200)));
        }
        setBars(next);
        raf = requestAnimationFrame(tick);
      };
      tick();
      cancelMeter = () => {
        cancelAnimationFrame(raf);
        ctx.close().catch(() => {});
      };
    } catch {
      // Meter is decorative; ignore if unavailable.
    }

    const rec = new MediaRecorder(stream, { mimeType: pick.mime });
    chunksRef.current = [];
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
    };
    rec.onstop = () => {
      cancelMeter();
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(chunksRef.current, { type: pick.mime });
      const next: VoicePayload = {
        blob,
        ext: pick.ext,
        contentType: pick.mime,
        durationMs: Date.now() - startedAtRef.current,
        startedAtMs: startedAtRef.current,
        lat: locRef.current?.lat ?? null,
        lng: locRef.current?.lng ?? null,
        previewUrl: URL.createObjectURL(blob),
      };
      if (payload) URL.revokeObjectURL(payload.previewUrl);
      setPayload(next);
      onChange(next);
      setState("ready");
    };
    recRef.current = rec;
    startedAtRef.current = Date.now();
    setElapsed(0);
    rec.start();
    setState("recording");
  }

  function stop() {
    recRef.current?.stop();
    recRef.current = null;
  }

  function discard() {
    if (payload) URL.revokeObjectURL(payload.previewUrl);
    setPayload(null);
    onChange(null);
    setState("idle");
    setBars(Array(24).fill(0.2));
  }

  return (
    <div className="space-y-6">
      {/* Waveform area */}
      <div className="rounded-3xl bg-secondary/60 p-8">
        <div className="flex h-28 items-end justify-center gap-1">
          {bars.map((h, i) => (
            <span
              key={i}
              className="w-1.5 rounded-full bg-gradient-to-t from-primary to-fuchsia-500 transition-[height] duration-100"
              style={{
                height: `${Math.round((state === "recording" ? h : 0.18) * 100)}%`,
                opacity: state === "idle" ? 0.35 : 1,
              }}
            />
          ))}
        </div>
        <p className="mt-6 text-center font-display text-4xl tabular-nums text-foreground">
          {formatMs(state === "ready" && payload ? payload.durationMs : elapsed)}
        </p>
        <p className="mt-1 text-center text-sm font-medium text-muted-foreground">
          {state === "recording"
            ? "Recording…"
            : state === "ready"
              ? "Ready to save"
              : "Tap to record"}
        </p>
        {state === "ready" && payload && (
          <audio src={payload.previewUrl} controls className="mx-auto mt-5 w-full max-w-xs" />
        )}
      </div>

      {/* Controls */}
      <div className="flex items-center justify-center gap-6">
        {state === "ready" ? (
          <>
            <Button type="button" variant="outline" size="lg" onClick={discard} disabled={disabled}>
              <Trash2 className="mr-1.5 h-4 w-4" />
              Re-record
            </Button>
            <div className="grid h-16 w-16 place-items-center rounded-full bg-emerald-500/15 text-emerald-600">
              <Check className="h-7 w-7" strokeWidth={3} />
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={state === "recording" ? stop : start}
            disabled={disabled}
            aria-label={state === "recording" ? "Stop recording" : "Start recording"}
            className={`grid h-20 w-20 place-items-center rounded-full shadow-glow transition-transform active:scale-95 ${
              state === "recording" ? "bg-white ring-4 ring-destructive/20" : "bg-gradient-capture"
            }`}
          >
            {state === "recording" ? (
              <span className="h-7 w-7 rounded-md bg-destructive" />
            ) : (
              <Mic className="h-8 w-8 text-white" strokeWidth={2.2} />
            )}
          </button>
        )}
      </div>

      {err && <p className="text-center text-xs text-destructive">{err}</p>}
      {state === "recording" && (
        <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-pulse" />
          Will be transcribed &amp; enriched
        </p>
      )}
    </div>
  );
}

function formatMs(ms: number) {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
