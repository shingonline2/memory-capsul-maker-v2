import { createFileRoute, notFound, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Camera, Mic, NotebookPen, Loader2, X, Sparkles } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { getTrip } from "@/lib/trips.functions";
import { createResource, createUploadUrl } from "@/lib/resources.functions";
import { enrichResourceFn } from "@/lib/enrichment.functions";
import { PhotoInput, type PhotoPayload, type PhotoSubType } from "@/components/capture/photo-input";
import { VoiceRecorder, type VoicePayload } from "@/components/capture/voice-recorder";
import { TextNote, type TextPayload } from "@/components/capture/text-note";
import { MemberTagger } from "@/components/capture/member-tagger";

const tripQuery = (tripId: string) =>
  queryOptions({
    queryKey: ["trip", tripId],
    queryFn: () => getTrip({ data: { tripId } }),
  });

type CardKind = "photo" | "voice" | "text";

const CARDS: {
  id: CardKind;
  label: string;
  hint: string;
  icon: typeof Camera;
  tint: string;
  chips?: string[];
}[] = [
  {
    id: "photo",
    label: "Photo / Receipt / Ticket / Screenshot",
    hint: "Use camera or photo library",
    icon: Camera,
    tint: "from-sky-400 to-blue-600",
    chips: ["Photo", "Receipt", "Ticket", "Screenshot"],
  },
  {
    id: "voice",
    label: "Voice Note",
    hint: "Record audio",
    icon: Mic,
    tint: "from-rose-400 to-pink-600",
  },
  {
    id: "text",
    label: "Text Note",
    hint: "Write something",
    icon: NotebookPen,
    tint: "from-amber-300 to-orange-500",
  },
];

export const Route = createFileRoute("/_authenticated/trips/$tripId/capture")({
  loader: async ({ context, params }) => {
    const trip = await context.queryClient.ensureQueryData(tripQuery(params.tripId));
    if (!trip) throw notFound();
    return trip;
  },
  component: CapturePage,
  notFoundComponent: () => (
    <AppShell back={{ to: "/trips" }}>
      <p className="px-6 pt-24 font-display text-2xl">Trip not found.</p>
    </AppShell>
  ),
  errorComponent: ({ error }) => (
    <AppShell back={{ to: "/trips" }}>
      <p className="px-6 pt-24 text-sm text-destructive">{error.message}</p>
    </AppShell>
  ),
});

function CapturePage() {
  const { user } = Route.useRouteContext();
  const { tripId } = Route.useParams();
  const { data: trip } = useSuspenseQuery(tripQuery(tripId));
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [kind, setKind] = useState<CardKind | null>(null);
  const [subType, setSubType] = useState<PhotoSubType>("photo");
  const [photo, setPhoto] = useState<PhotoPayload | null>(null);
  const [voice, setVoice] = useState<VoicePayload | null>(null);
  const [text, setText] = useState<TextPayload | null>(null);
  const [taggedMembers, setTaggedMembers] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  if (!trip) return null;

  const canSubmit =
    !busy &&
    ((kind === "photo" && photo) || (kind === "voice" && voice) || (kind === "text" && text));

  function reset() {
    setKind(null);
    setSubType("photo");
    setPhoto(null);
    setVoice(null);
    setText(null);
    setTaggedMembers([]);
  }

  async function uploadBlob(blob: Blob, ext: string, contentType: string) {
    const { signedUrl, storagePath } = await createUploadUrl({ data: { tripId, ext } });
    const res = await fetch(signedUrl, {
      method: "PUT",
      body: blob,
      headers: { "content-type": contentType },
    });
    if (!res.ok) {
      throw new Error(`Upload failed: ${res.status} ${await res.text().catch(() => "")}`);
    }
    return storagePath;
  }

  async function submit() {
    if (!canSubmit || !kind) return;
    setBusy(true);
    const deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    try {
      let resourceId: string | null = null;
      if (kind === "photo" && photo) {
        const storagePath = await uploadBlob(photo.file, photo.ext, photo.contentType);
        const r = await createResource({
          data: {
            tripId,
            kind: "photo",
            subType,
            storagePath,
            capturedAt: photo.capturedAt,
            lat: photo.lat,
            lng: photo.lng,
            deviceTz,
            rawText: null,
            durationMs: null,
            taggedMemberIds: taggedMembers,
          },
        });
        resourceId = r.id;
      } else if (kind === "voice" && voice) {
        const storagePath = await uploadBlob(voice.blob, voice.ext, voice.contentType);
        const r = await createResource({
          data: {
            tripId,
            kind: "voice",
            subType: null,
            storagePath,
            capturedAt: new Date(voice.startedAtMs).toISOString(),
            lat: voice.lat,
            lng: voice.lng,
            deviceTz,
            rawText: null,
            durationMs: voice.durationMs,
            taggedMemberIds: taggedMembers,
          },
        });
        resourceId = r.id;
      } else if (kind === "text" && text) {
        const r = await createResource({
          data: {
            tripId,
            kind: "text",
            subType: null,
            storagePath: null,
            capturedAt: new Date(text.startedAtMs).toISOString(),
            lat: text.lat,
            lng: text.lng,
            deviceTz,
            rawText: text.rawText,
            durationMs: null,
            taggedMemberIds: taggedMembers,
          },
        });
        resourceId = r.id;
      }

      if (resourceId) {
        void enrichResourceFn({ data: { resourceId } }).catch(() => {});
      }

      await queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
      await queryClient.invalidateQueries({ queryKey: ["trips"] });
      await queryClient.invalidateQueries({ queryKey: ["recent_resources", tripId] });
      await queryClient.invalidateQueries({ queryKey: ["library_resources", tripId] });
      await queryClient.invalidateQueries({ queryKey: ["library_facets", tripId] });
      toast.success("Captured — enriching in the background.");
      await navigate({ to: "/trips/$tripId", params: { tripId } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Capture failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell email={user.email} back={{ to: `/trips/${tripId}` }} tripId={tripId}>
      <div className="px-5 pt-[max(env(safe-area-inset-top),4.5rem)] md:px-0 md:pt-0">
        <header className="relative text-center md:text-left">
          <button
            type="button"
            onClick={() =>
              kind ? reset() : navigate({ to: "/trips/$tripId", params: { tripId } })
            }
            aria-label="Close"
            className="absolute right-4 top-[max(env(safe-area-inset-top),0.75rem)] grid h-9 w-9 place-items-center rounded-full bg-background/85 text-foreground shadow-soft backdrop-blur md:hidden"
          >
            <X className="h-5 w-5" />
          </button>
          <h1 className="font-display text-2xl">Capture Memory</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {kind ? trip.title : "What would you like to add?"}
          </p>
        </header>

        {!kind ? (
          <>
            <section className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {CARDS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setKind(c.id)}
                  className="group flex flex-col items-start gap-3 rounded-2xl border border-border bg-card p-4 text-left shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-card"
                >
                  <div
                    className={`grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br ${c.tint} text-white shadow-glow`}
                  >
                    <c.icon className="h-7 w-7" strokeWidth={2} />
                  </div>
                  <div>
                    <p className="font-display text-sm leading-tight">{c.label}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{c.hint}</p>
                  </div>
                  {c.chips && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {c.chips.map((ch) => (
                        <span
                          key={ch}
                          className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700"
                        >
                          {ch}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              ))}
            </section>

            <div className="mt-6 flex items-start gap-3 rounded-2xl bg-secondary p-4">
              <div className="grid h-8 w-8 place-items-center rounded-full bg-gradient-primary text-white">
                <Sparkles className="h-4 w-4" strokeWidth={2.4} />
              </div>
              <div>
                <p className="text-sm font-semibold text-primary">All memories are auto-enriched</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Place, weather, people, mood and more — in your original language.
                </p>
              </div>
            </div>
          </>
        ) : (
          <section className="mt-8 space-y-6">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={reset}
                disabled={busy}
                className="text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                ← Change type
              </button>
              <span className="font-display text-xs uppercase tracking-[0.2em] text-primary">
                {CARDS.find((c) => c.id === kind)!.label}
              </span>
            </div>

            {kind === "photo" && (
              <PhotoInput
                subType={subType}
                onSubTypeChange={setSubType}
                onChange={setPhoto}
                disabled={busy}
              />
            )}
            {kind === "voice" && <VoiceRecorder onChange={setVoice} disabled={busy} />}
            {kind === "text" && <TextNote onChange={setText} disabled={busy} />}

            <MemberTagger
              members={trip.members}
              selected={taggedMembers}
              onChange={setTaggedMembers}
              disabled={busy}
              className="rounded-2xl border border-border bg-card/60 p-4"
            />

            <div className="flex gap-2 pt-2">
              <Button
                onClick={submit}
                disabled={!canSubmit}
                className="flex-1 bg-gradient-capture text-white shadow-glow hover:opacity-95"
                size="lg"
              >
                {busy ? (
                  <>
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    Saving…
                  </>
                ) : (
                  "Save capture"
                )}
              </Button>
              <Button type="button" variant="ghost" onClick={reset} disabled={busy}>
                Cancel
              </Button>
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}
