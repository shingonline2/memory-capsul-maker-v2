import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { z } from "zod";
import { Sparkles, ArrowLeft, Loader2, AlertCircle, X, BookOpen, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { getTrip } from "@/lib/trips.functions";
import { getResourcesByIds } from "@/lib/library.functions";
import { generateChapterFn } from "@/lib/chapters.functions";
import { ChapterCelebrationHero } from "@/components/chapter-hero";
import { cn } from "@/lib/utils";

type ChapterMode = "grounded_story" | "magazine_style";
const searchSchema = z.object({
  ids: z.array(z.string().uuid()).default([]),
  mode: z.enum(["grounded_story", "magazine_style"]).default("magazine_style"),
});

const tripQuery = (tripId: string) =>
  queryOptions({
    queryKey: ["trip", tripId],
    queryFn: () => getTrip({ data: { tripId } }),
  });

// Fetch exactly the selected ids (selection capped at 80 per PRD §7).
const selectedQuery = (tripId: string, ids: string[]) =>
  queryOptions({
    queryKey: ["chapter_new_selection", tripId, [...ids].sort()],
    queryFn: () =>
      ids.length === 0
        ? Promise.resolve({ items: [] as Awaited<ReturnType<typeof getResourcesByIds>>["items"] })
        : getResourcesByIds({ data: { tripId, ids } }),
  });

export const Route = createFileRoute("/_authenticated/trips/$tripId/chapters/new")({
  validateSearch: (s) => searchSchema.parse(s),
  loaderDeps: ({ search }) => ({ ids: search.ids }),
  loader: async ({ context, params, deps }) => {
    const trip = await context.queryClient.ensureQueryData(tripQuery(params.tripId));
    if (!trip) throw notFound();
    await context.queryClient.ensureQueryData(selectedQuery(params.tripId, deps.ids));
    return trip;
  },
  component: NewChapter,
});

function NewChapter() {
  const { user } = Route.useRouteContext();
  const { tripId } = Route.useParams();
  const { ids, mode } = Route.useSearch();
  const navigate = useNavigate();
  const { data: trip } = useSuspenseQuery(tripQuery(tripId));
  const { data: lib } = useSuspenseQuery(selectedQuery(tripId, ids));
  const [busy, setBusy] = useState(false);

  const selected = useMemo(() => lib.items.filter((r) => ids.includes(r.id)), [lib.items, ids]);
  const missingCount = ids.length - selected.length;
  const pending = selected.filter((r) => r.enrichment_status === "pending");
  const failed = selected.filter((r) => r.enrichment_status === "failed");
  const ready = selected.filter((r) => r.enrichment_status === "succeeded");

  const daySet = new Set(selected.map((r) => r.captured_at.slice(0, 10)));
  const dayCount = daySet.size;

  function removeId(id: string) {
    const next = ids.filter((x: string) => x !== id);
    navigate({
      to: "/trips/$tripId/chapters/new",
      params: { tripId },
      search: { ids: next, mode },
      replace: true,
    });
  }

  function setMode(m: ChapterMode) {
    navigate({
      to: "/trips/$tripId/chapters/new",
      params: { tripId },
      search: { ids, mode: m },
      replace: true,
    });
  }

  async function generate() {
    if (selected.length === 0) {
      toast.error("Select at least one memory first");
      return;
    }
    if (pending.length > 0) {
      toast.error(`${pending.length} memories are still enriching`);
      return;
    }
    setBusy(true);
    try {
      const { id } = await generateChapterFn({
        data: { tripId, resourceIds: selected.map((r) => r.id), mode },
      });
      toast.success("Chapter created");
      await navigate({
        to: "/trips/$tripId/chapters/$chapterId",
        params: { tripId, chapterId: id },
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Generation failed");
    } finally {
      setBusy(false);
    }
  }

  if (!trip) return null;

  return (
    <AppShell email={user.email} back={{ to: `/trips/${tripId}/library` }} tripId={tripId}>
      <div className="px-6 pb-40 pt-[max(env(safe-area-inset-top),4.5rem)] md:px-0 md:pb-32 md:pt-0">
        {/* Animated hero — sets the tone for "we're authoring something" */}
        <section className="relative grid gap-6 overflow-hidden rounded-3xl bg-gradient-to-br from-primary/12 via-accent/10 to-background p-5 md:grid-cols-[1fr_auto] md:items-center md:p-7">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-primary">
              Generate chapter
            </p>
            <h1 className="mt-1 font-display text-2xl md:text-3xl">
              {selected.length} {selected.length === 1 ? "memory" : "memories"} · {dayCount}{" "}
              {dayCount === 1 ? "day" : "days"}
            </h1>
            <p className="mt-2 max-w-md text-sm text-muted-foreground">
              Review your selection. We'll weave it into a magazine-style chapter with a route map
              and per-day summaries.
            </p>
          </div>
          <div className="mx-auto w-32 md:w-44">
            <ChapterCelebrationHero />
          </div>
        </section>

        {/* Mode toggle — grounded story vs magazine style */}
        <section className="mt-6 max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Writing mode
          </p>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <ModeCard
              active={mode === "grounded_story"}
              onClick={() => setMode("grounded_story")}
              icon={BookOpen}
              title="Grounded story"
              desc="Warm, readable storytelling — facts from your memories only."
            />
            <ModeCard
              active={mode === "magazine_style"}
              onClick={() => setMode("magazine_style")}
              icon={Wand2}
              title="Magazine style"
              desc="More expressive travel-magazine prose, same facts."
            />
          </div>
        </section>

        {missingCount > 0 && (
          <p className="mt-4 inline-flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <AlertCircle className="h-3.5 w-3.5" />
            {missingCount} selected {missingCount === 1 ? "item is" : "items are"} not available and
            were skipped.
          </p>
        )}

        {/* Status panel */}
        <section className="mt-6 grid grid-cols-3 gap-3 max-w-2xl">
          <Stat label="Ready" value={ready.length} tone="ok" />
          <Stat label="Enriching" value={pending.length} tone="warn" />
          <Stat label="Failed" value={failed.length} tone="muted" />
        </section>

        {/* Selection preview grid */}
        <section className="mt-6 max-w-3xl">
          <h2 className="font-display text-base">Selection</h2>
          {selected.length === 0 ? (
            <div className="mt-3 rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              No memories selected. Head to the{" "}
              <Link
                to="/trips/$tripId/library"
                params={{ tripId }}
                className="text-primary underline"
              >
                library
              </Link>{" "}
              to pick some.
            </div>
          ) : (
            <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {selected
                .slice()
                .sort(
                  (a, b) => new Date(a.captured_at).getTime() - new Date(b.captured_at).getTime(),
                )
                .map((r) => (
                  <li
                    key={r.id}
                    className="group relative overflow-hidden rounded-xl border border-border bg-card shadow-soft"
                  >
                    <div className="aspect-square w-full bg-muted">
                      {r.thumb_url ? (
                        <img
                          src={r.thumb_url}
                          alt=""
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="grid h-full w-full place-items-center text-xs text-muted-foreground">
                          {r.kind}
                        </div>
                      )}
                    </div>
                    <div className="p-2">
                      <p className="line-clamp-1 text-xs font-medium">{r.title ?? "Untitled"}</p>
                      <p className="mt-0.5 text-[10px] text-muted-foreground">
                        {new Date(r.captured_at).toLocaleDateString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeId(r.id)}
                      className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-background/90 text-foreground shadow-sm opacity-0 transition group-hover:opacity-100"
                      aria-label="Remove from selection"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </section>
      </div>

      {/* Floating action bar — mirrors the Library selection pill so it sits
          above the mobile BottomNav and clears the desktop sidebar. */}
      <div className="fixed inset-x-0 z-40 px-3 bottom-[calc(env(safe-area-inset-bottom)+5rem)] lg:bottom-6 lg:left-64">
        <div className="mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-foreground p-3 text-background shadow-card md:max-w-2xl lg:max-w-3xl">
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-base">
              {selected.length} selected · {dayCount} {dayCount === 1 ? "day" : "days"}
            </p>
            <p className="truncate text-[11px] opacity-80">
              {pending.length > 0
                ? `${pending.length} still enriching`
                : failed.length > 0
                  ? `${failed.length} enrichment failed`
                  : ready.length > 0
                    ? "Ready to compose"
                    : "Pick some memories first"}
            </p>
          </div>
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="text-background hover:bg-background/10"
          >
            <Link to="/trips/$tripId/library" params={{ tripId }}>
              <ArrowLeft className="mr-1 h-4 w-4" />
              Back
            </Link>
          </Button>
          <button
            type="button"
            onClick={generate}
            disabled={busy || selected.length === 0 || pending.length > 0}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold shadow-glow",
              busy || selected.length === 0 || pending.length > 0
                ? "cursor-not-allowed bg-background/30 text-background/60"
                : "bg-gradient-capture text-white",
            )}
          >
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Composing…
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Generate
              </>
            )}
          </button>
        </div>
      </div>
    </AppShell>
  );
}

function ModeCard({
  active,
  onClick,
  icon: Icon,
  title,
  desc,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof BookOpen;
  title: string;
  desc: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "rounded-2xl border p-4 text-left shadow-soft transition-all",
        active
          ? "border-primary bg-primary/5 ring-2 ring-primary/30"
          : "border-border bg-card hover:border-primary/40",
      )}
    >
      <div className="flex items-center gap-2">
        <span
          className={cn(
            "grid h-7 w-7 place-items-center rounded-full",
            active ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground",
          )}
        >
          <Icon className="h-3.5 w-3.5" />
        </span>
        <span className="font-display text-sm">{title}</span>
      </div>
      <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">{desc}</p>
    </button>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "ok" | "warn" | "muted";
}) {
  const ring =
    tone === "ok"
      ? "bg-emerald-50 text-emerald-700"
      : tone === "warn"
        ? "bg-amber-50 text-amber-800"
        : "bg-secondary text-muted-foreground";
  return (
    <div className="rounded-2xl border border-border bg-card p-3 shadow-soft">
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
      <p
        className={`mt-2 inline-flex rounded-full px-2 py-0.5 font-display text-lg tabular-nums ${ring}`}
      >
        {value}
      </p>
    </div>
  );
}
