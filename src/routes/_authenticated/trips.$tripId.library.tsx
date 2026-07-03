import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { z } from "zod";
import {
  Camera,
  Mic,
  NotebookPen,
  ScanLine,
  Loader2,
  AlertCircle,
  Check,
  Sparkles,
  Pencil,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { getTrip } from "@/lib/trips.functions";
import { listFilterFacets, listResources, type ResourceListItem } from "@/lib/library.functions";
import { deleteResource } from "@/lib/resources.functions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

// URL-state schema — only filters survive reload. Selection is local state so
// toggling a memory does not push history nor scroll the page to top.
const searchSchema = z.object({
  day: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  kind: z.enum(["photo", "voice", "text"]).optional(),
  sub: z.enum(["photo", "receipt", "ticket", "screenshot"]).optional(),
  tag: z.string().optional(),
  mood: z.string().optional(),
  city: z.string().optional(),
});

type LibrarySearch = z.infer<typeof searchSchema>;

const tripQuery = (tripId: string) =>
  queryOptions({
    queryKey: ["trip", tripId],
    queryFn: () => getTrip({ data: { tripId } }),
  });

const facetsQuery = (tripId: string) =>
  queryOptions({
    queryKey: ["library_facets", tripId],
    queryFn: () => listFilterFacets({ data: { tripId } }),
  });

const resourcesQuery = (tripId: string, filters: LibrarySearch) =>
  queryOptions({
    queryKey: ["library_resources", tripId, normaliseFilters(filters)],
    queryFn: () =>
      listResources({
        data: {
          tripId,
          filters: {
            day: filters.day,
            kinds: filters.kind ? [filters.kind] : undefined,
            subTypes: filters.sub ? [filters.sub] : undefined,
            tags: filters.tag ? [filters.tag as never] : undefined,
            moods: filters.mood ? [filters.mood as never] : undefined,
            city: filters.city,
          },
          pageSize: 50,
        },
      }),
    refetchInterval: (q) => {
      const data = q.state.data?.items;
      const anyPending = Array.isArray(data)
        ? data.some((r) => r.enrichment_status === "pending")
        : false;
      return anyPending ? 4000 : false;
    },
  });

function normaliseFilters(f: LibrarySearch) {
  return {
    day: f.day ?? null,
    kind: f.kind ?? null,
    sub: f.sub ?? null,
    tag: f.tag ?? null,
    mood: f.mood ?? null,
    city: f.city ?? null,
  };
}

export const Route = createFileRoute("/_authenticated/trips/$tripId/library")({
  validateSearch: (s) => searchSchema.parse(s),
  loader: async ({ context, params }) => {
    const trip = await context.queryClient.ensureQueryData(tripQuery(params.tripId));
    if (!trip) throw notFound();
    await context.queryClient.ensureQueryData(facetsQuery(params.tripId));
    return trip;
  },
  component: LibraryPage,
  notFoundComponent: () => (
    <AppShell back={{ to: "/trips" }}>
      <p className="px-6 pt-28 font-display text-2xl">Trip not found.</p>
    </AppShell>
  ),
  errorComponent: ({ error }) => (
    <AppShell back={{ to: "/trips" }}>
      <p className="px-6 pt-28 text-sm text-destructive">{error.message}</p>
    </AppShell>
  ),
});

function LibraryPage() {
  const { user } = Route.useRouteContext();
  const { tripId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: trip } = useSuspenseQuery(tripQuery(tripId));
  const { data: facets } = useSuspenseQuery(facetsQuery(tripId));
  const { data: page } = useSuspenseQuery(resourcesQuery(tripId, search));

  // Local selection state — does not affect URL or trigger refetch/scroll jump.
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pendingDelete, setPendingDelete] = useState<ResourceListItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  if (!trip) return null;

  function updateSearch(patch: Partial<LibrarySearch>) {
    void navigate({
      to: "/trips/$tripId/library",
      params: { tripId },
      search: (prev: LibrarySearch) => ({ ...prev, ...patch }),
      replace: true,
      resetScroll: false,
    });
  }

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function clearAll() {
    updateSearch({
      day: undefined,
      kind: undefined,
      sub: undefined,
      tag: undefined,
      mood: undefined,
      city: undefined,
    });
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteResource({ data: { resourceId: pendingDelete.id } });
      setSelected((prev) => {
        const next = new Set(prev);
        next.delete(pendingDelete.id);
        return next;
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["library_resources", tripId] }),
        queryClient.invalidateQueries({ queryKey: ["library_facets", tripId] }),
        queryClient.invalidateQueries({ queryKey: ["recent_resources", tripId] }),
      ]);
      toast.success("Memory deleted");
      setPendingDelete(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete");
    } finally {
      setDeleting(false);
    }
  }

  const pendingSelected = page.items.filter(
    (r) => selected.has(r.id) && r.enrichment_status === "pending",
  ).length;
  const failedSelected = page.items.filter(
    (r) => selected.has(r.id) && r.enrichment_status === "failed",
  ).length;

  return (
    <AppShell email={user.email} back={{ to: `/trips/${tripId}` }} tripId={tripId}>
      <div className="px-5 pt-[max(env(safe-area-inset-top),4.5rem)] md:px-0 md:pt-0">
        <header>
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-primary">Library</p>
          <h1 className="mt-1 font-display text-2xl">{trip.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {page.items.length} {page.items.length === 1 ? "memory" : "memories"} shown
            {page.nextCursor ? " · more available" : ""}
          </p>
        </header>

        {/* Filter bar — opaque so floating action icons from cards underneath
            do not bleed through (was bg-background/85 + backdrop-blur). */}
        <div className="sticky top-0 z-20 -mx-5 mt-5 bg-background px-5 pb-3 pt-2 md:mx-0 md:px-0">
          <div className="flex flex-wrap items-center gap-2">
            <FilterChipSet
              label="Day"
              values={facets.days.map((d) => ({
                v: d,
                l: new Date(d + "T00:00:00Z").toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                }),
              }))}
              value={search.day}
              onChange={(v) => updateSearch({ day: v })}
            />
            <FilterChipSet
              label="Kind"
              values={facets.kinds.map((k) => ({ v: k, l: cap(k) }))}
              value={search.kind}
              onChange={(v) => updateSearch({ kind: v as LibrarySearch["kind"] })}
            />
            {facets.subTypes.length > 0 && (
              <FilterChipSet
                label="Type"
                values={facets.subTypes.map((s) => ({ v: s, l: cap(s) }))}
                value={search.sub}
                onChange={(v) => updateSearch({ sub: v as LibrarySearch["sub"] })}
              />
            )}
            {facets.tags.length > 0 && (
              <FilterChipSet
                label="Tag"
                values={facets.tags.map((t) => ({ v: t, l: cap(t) }))}
                value={search.tag}
                onChange={(v) => updateSearch({ tag: v })}
              />
            )}
            {facets.moods.length > 0 && (
              <FilterChipSet
                label="Mood"
                values={facets.moods.map((m) => ({ v: m, l: cap(m) }))}
                value={search.mood}
                onChange={(v) => updateSearch({ mood: v })}
              />
            )}
            {facets.cities.length > 0 && (
              <FilterChipSet
                label="City"
                values={facets.cities.map((c) => ({ v: c, l: c }))}
                value={search.city}
                onChange={(v) => updateSearch({ city: v })}
              />
            )}
            {(search.day ||
              search.kind ||
              search.sub ||
              search.tag ||
              search.mood ||
              search.city) && (
              <button
                type="button"
                onClick={clearAll}
                className="text-xs font-medium text-muted-foreground underline-offset-4 hover:underline"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Cards */}
        {page.items.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-border bg-card/60 px-6 py-12 text-center shadow-soft">
            <p className="font-display text-lg">No memories here yet.</p>
            <p className="mt-2 text-sm text-muted-foreground">
              {facets.days.length === 0
                ? "Capture your first memory from the trip home."
                : "Try fewer filters."}
            </p>
            <Link
              to="/trips/$tripId/capture"
              params={{ tripId }}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-capture px-4 py-2.5 text-sm font-semibold text-white shadow-glow"
            >
              <Camera className="h-4 w-4" />
              Capture Memory
            </Link>
          </div>
        ) : (
          <ul className="mt-5 grid grid-cols-2 gap-3 pb-32 md:grid-cols-3 md:pb-12 lg:grid-cols-4">
            {page.items.map((r) => (
              <li key={r.id} className="overflow-hidden rounded-2xl">
                <ResourceCard
                  item={r}
                  selected={selected.has(r.id)}
                  onToggle={() => toggleSelect(r.id)}
                  onDelete={() => setPendingDelete(r)}
                  tripId={tripId}
                />
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Selection bar — floats above BottomNav on mobile */}
      {selected.size > 0 && (
        <div className="fixed inset-x-0 z-40 px-3 bottom-[calc(env(safe-area-inset-bottom)+5rem)] md:bottom-6 md:left-64">
          <div className="mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-foreground p-3 text-background shadow-card md:max-w-3xl">
            <div className="flex-1">
              <p className="font-display text-base">{selected.size} selected</p>
              <p className="text-[11px] opacity-80">
                {pendingSelected > 0
                  ? `${pendingSelected} still enriching`
                  : failedSelected > 0
                    ? `${failedSelected} enrichment failed`
                    : "Ready to compose"}
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="text-background hover:bg-background/10"
              onClick={() => setSelected(new Set())}
            >
              Clear
            </Button>
            <Link
              to="/trips/$tripId/chapters/new"
              params={{ tripId }}
              search={{ ids: Array.from(selected) }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold shadow-glow",
                pendingSelected > 0
                  ? "pointer-events-none cursor-not-allowed bg-background/30 text-background/60"
                  : "bg-gradient-capture text-white",
              )}
              aria-disabled={pendingSelected > 0}
            >
              <Sparkles className="h-4 w-4" />
              Generate Chapter
            </Link>
          </div>
        </div>
      )}

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && !deleting && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this memory?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete?.title ?? "Untitled"} will be removed permanently, including its photo,
              audio, and enrichment. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void confirmDelete();
              }}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}

function FilterChipSet({
  label,
  values,
  value,
  onChange,
}: {
  label: string;
  values: { v: string; l: string }[];
  value?: string;
  onChange: (v: string | undefined) => void;
}) {
  if (values.length === 0) return null;
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      <div className="flex flex-wrap gap-1">
        {values.map(({ v, l }) => {
          const active = value === v;
          return (
            <button
              key={v}
              type="button"
              onClick={() => onChange(active ? undefined : v)}
              className={cn(
                "rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                active
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-muted-foreground hover:text-foreground",
              )}
            >
              {l}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ResourceCard({
  item,
  selected,
  onToggle,
  onDelete,
  tripId,
}: {
  item: ResourceListItem;
  selected: boolean;
  onToggle: () => void;
  onDelete: () => void;
  tripId: string;
}) {
  const Icon =
    item.kind === "voice"
      ? Mic
      : item.kind === "text"
        ? NotebookPen
        : item.sub_type === "screenshot"
          ? ScanLine
          : Camera;

  const captured = new Date(item.captured_at);

  return (
    <div
      className={cn(
        "group flex w-full flex-col overflow-hidden rounded-2xl border bg-card text-left shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-card",
        selected ? "border-primary ring-2 ring-primary/40" : "border-border",
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={selected}
        className="flex w-full flex-col text-left"
      >
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-secondary">
          {item.thumb_url ? (
            <img src={item.thumb_url} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="grid h-full w-full place-items-center bg-gradient-to-br from-secondary to-secondary/40">
              <Icon className="h-8 w-8 text-muted-foreground/60" strokeWidth={1.5} />
            </div>
          )}
          {selected && (
            <span className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground shadow-glow">
              <Check className="h-3.5 w-3.5" strokeWidth={3} />
            </span>
          )}
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-background/80 px-2 py-0.5 text-[10px] font-semibold text-foreground backdrop-blur">
            <Icon className="h-3 w-3" strokeWidth={2} />
            {item.sub_type ?? item.kind}
          </span>
        </div>
        <div className="space-y-1 p-3">
          <p className="line-clamp-2 font-display text-sm leading-tight">
            {item.title ?? (
              <span className="italic text-muted-foreground">
                {item.enrichment_status === "pending"
                  ? "Enriching…"
                  : item.enrichment_status === "failed"
                    ? "Enrichment failed"
                    : "Untitled"}
              </span>
            )}
          </p>
          <p className="truncate text-[11px] text-muted-foreground">
            {item.city ? `${item.city} · ` : ""}
            {captured.toLocaleDateString(undefined, { month: "short", day: "numeric" })}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {item.enrichment_status === "pending" && (
              <span className="inline-flex items-center gap-1 text-[10px] text-primary">
                <Loader2 className="h-3 w-3 animate-spin" /> Enriching
              </span>
            )}
            {item.enrichment_status === "failed" && (
              <span className="inline-flex items-center gap-1 text-[10px] text-destructive">
                <AlertCircle className="h-3 w-3" /> Failed
              </span>
            )}
            {item.mood && (
              <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                {item.mood}
              </span>
            )}
          </div>
        </div>
      </button>
      {/* Action row — sits below content so icons never overlap tags */}
      <div className="flex items-center justify-end gap-1 border-t border-border/60 bg-card px-2 py-1.5">
        <button
          type="button"
          onClick={onDelete}
          aria-label="Delete memory"
          className="grid h-7 w-7 place-items-center rounded-full text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
        <Link
          to="/trips/$tripId/resources/$resourceId"
          params={{ tripId, resourceId: item.id }}
          aria-label="Open memory detail"
          className="grid h-7 w-7 place-items-center rounded-full text-muted-foreground transition hover:bg-secondary hover:text-foreground"
        >
          <Pencil className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
