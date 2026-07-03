import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "@/lib/i18n";
import {
  Camera,
  FolderOpen,
  BookOpen,
  Pencil,
  Trash2,
  MapPin,
  Check,
  Plus,
  ChevronDown,
  Users,
} from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { deleteTrip, getTrip } from "@/lib/trips.functions";
import { listDailySteps, upsertDailySteps } from "@/lib/steps.functions";
import { coverGradient } from "@/lib/cover-gradient";
import { RecentCaptures, recentResourcesQuery } from "@/components/recent-captures";
import { TripMap } from "@/components/trip-map";
import { getTripMapPins } from "@/lib/library.functions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const tripQuery = (tripId: string) =>
  queryOptions({
    queryKey: ["trip", tripId],
    queryFn: () => getTrip({ data: { tripId } }),
  });

const stepsQuery = (tripId: string) =>
  queryOptions({
    queryKey: ["daily_steps", tripId],
    queryFn: () => listDailySteps({ data: { tripId } }),
  });

const mapPinsQuery = (tripId: string) =>
  queryOptions({
    queryKey: ["trip_map_pins", tripId],
    queryFn: () => getTripMapPins({ data: { tripId } }),
  });

export const Route = createFileRoute("/_authenticated/trips/$tripId/")({
  loader: async ({ context, params }) => {
    const trip = await context.queryClient.ensureQueryData(tripQuery(params.tripId));
    if (!trip) throw notFound();
    await context.queryClient.ensureQueryData(stepsQuery(params.tripId));
    await context.queryClient.ensureQueryData(recentResourcesQuery(params.tripId));
    await context.queryClient.ensureQueryData(mapPinsQuery(params.tripId));
    return trip;
  },
  component: TripHome,
  notFoundComponent: () => (
    <AppShell back={{ to: "/trips" }}>
      <div className="px-6 pt-28">
        <p className="font-display text-2xl">Trip not found.</p>
        <p className="mt-2 text-sm text-muted-foreground">
          It may have been deleted, or you don't have access.
        </p>
      </div>
    </AppShell>
  ),
  errorComponent: ({ error }) => (
    <AppShell back={{ to: "/trips" }}>
      <p className="px-6 pt-28 text-sm text-destructive">{error.message}</p>
    </AppShell>
  ),
});

function TripHome() {
  const { user } = Route.useRouteContext();
  const { tripId } = Route.useParams();
  const { data: trip } = useSuspenseQuery(tripQuery(tripId));
  const { data: steps } = useSuspenseQuery(stepsQuery(tripId));
  const { data: mapData } = useSuspenseQuery(mapPinsQuery(tripId));
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const [stepsForDate, setStepsForDate] = useState<string | null>(null);

  if (!trip) return null;

  async function onDelete() {
    try {
      await deleteTrip({ data: { tripId } });
      await queryClient.invalidateQueries({ queryKey: ["trips"] });
      toast.success("Trip deleted");
      await navigate({ to: "/trips" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete");
    }
  }

  const dates = enumerateDates(trip.start_date, trip.end_date);
  const stepsByDate = new Map(steps.map((s) => [s.date, s.steps]));

  return (
    <AppShell email={user.email} back={{ to: "/trips" }} tripId={tripId}>
      {/* Hero cover */}
      <div
        className="relative h-72 w-full"
        style={{
          background: trip.cover_url
            ? `url(${trip.cover_url}) center/cover no-repeat`
            : coverGradient(trip.id),
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-b from-black/15 via-transparent to-background" />
      </div>

      {/* Floating card with trip details */}
      <section className="relative -mt-12 px-5">
        <div className="rounded-3xl bg-card p-6 shadow-card">
          <div className="flex items-start justify-between gap-3">
            <h1 className="font-display text-3xl leading-tight">{trip.title}</h1>
            <div className="flex gap-1">
              <Button asChild variant="ghost" size="icon" className="h-9 w-9 rounded-full">
                <Link to="/trips/$tripId/edit" params={{ tripId }} aria-label={t("common.edit")}>
                  <Pencil className="h-4 w-4" />
                </Link>
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9 rounded-full text-muted-foreground hover:text-destructive"
                    aria-label={t("common.delete")}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>{t("trip.deleteConfirmTitle")}</AlertDialogTitle>
                    <AlertDialogDescription>{t("trip.deleteConfirmBody")}</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={onDelete}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      {t("trip.deleteTrip")}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>

          <p className="mt-2 text-sm text-muted-foreground">
            {formatRange(trip.start_date, trip.end_date)} ·{" "}
            <span className="tabular-nums">{t("trip.days", { count: dates.length })}</span>
          </p>
          {trip.cities.length > 0 && (
            <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
              <MapPin className="h-4 w-4" />
              {trip.cities.join(", ")}
            </p>
          )}

          {trip.members.length > 0 && (
            <>
              {/* Mobile: collapsed by default */}
              <Collapsible className="mt-5 md:hidden">
                <CollapsibleTrigger className="group flex w-full items-center justify-between rounded-xl bg-secondary/60 px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-secondary">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5" />
                    {t("trip.members")} ({trip.members.length})
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 transition-transform group-data-[state=open]:rotate-180" />
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <MemberChips members={trip.members} />
                </CollapsibleContent>
              </Collapsible>
              {/* Tablet+ : always visible */}
              <div className="hidden md:block">
                <MemberChips members={trip.members} />
              </div>
            </>
          )}
        </div>

        {/* Route map — pins for every geotagged memory */}
        <div className="mt-7">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-base">{t("trip.route")}</h2>
            <p className="text-xs text-muted-foreground tabular-nums">
              {t("trip.pins", { count: mapData.pins.length })}
            </p>
          </div>
          <TripMap
            pins={mapData.pins}
            className="mt-3 h-64 w-full overflow-hidden rounded-2xl border border-border shadow-soft sm:h-80 lg:h-96"
          />
        </div>

        {/* Days & Steps strip */}
        <div className="mt-7">
          <h2 className="font-display text-base">{t("trip.daysAndSteps")}</h2>
          <div className="-mx-5 mt-3 flex gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {dates.map((d) => {
              const v = stepsByDate.get(d);
              const has = typeof v === "number";
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setStepsForDate(d)}
                  className="flex w-[88px] shrink-0 flex-col items-center gap-2 rounded-2xl border border-border bg-card p-3 text-center shadow-soft transition-colors hover:border-primary/40"
                >
                  <div>
                    <p className="font-display text-sm leading-tight">
                      {new Date(d).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                      })}
                    </p>
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      {new Date(d).toLocaleDateString(undefined, { weekday: "short" })}
                    </p>
                  </div>
                  {has ? (
                    <>
                      <p className="font-display text-sm tabular-nums text-foreground">
                        {v!.toLocaleString()}
                      </p>
                      <span className="grid h-6 w-6 place-items-center rounded-full bg-emerald-500/15 text-emerald-600">
                        <Check className="h-3.5 w-3.5" strokeWidth={3} />
                      </span>
                    </>
                  ) : (
                    <span className="mt-1 inline-flex items-center gap-0.5 rounded-full bg-secondary px-2 py-1 text-[10px] font-semibold text-primary">
                      <Plus className="h-3 w-3" strokeWidth={3} />
                      {t("trip.steps")}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Capture Memory CTA + tiles + recent.
            md+ promotes to two-column: Capture/Tiles left, Recent right. */}
        <div className="mt-7 md:grid md:grid-cols-[1fr_1fr] md:gap-6">
          <div>
            <Link
              to="/trips/$tripId/capture"
              params={{ tripId }}
              className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-capture px-5 py-4 text-base font-semibold text-white shadow-glow transition-transform active:scale-[0.98]"
            >
              <Camera className="h-5 w-5" strokeWidth={2.2} />
              {t("trip.captureMemory")}
            </Link>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <LibraryTile tripId={tripId} count={trip.resource_count} />
              <ChaptersTile tripId={tripId} count={trip.chapter_count} />
            </div>
          </div>

          <div className="mt-7 md:mt-0">
            <RecentCaptures tripId={tripId} />
          </div>
        </div>
      </section>

      <StepsDialog
        tripId={tripId}
        date={stepsForDate}
        currentSteps={stepsForDate ? stepsByDate.get(stepsForDate) : undefined}
        onClose={() => setStepsForDate(null)}
      />
    </AppShell>
  );
}

function MemberChips({
  members,
}: {
  members: { id: string; display_name: string; relationship: string | null }[];
}) {
  return (
    <div className="mt-2 flex flex-wrap gap-2 md:mt-5">
      {members.map((m) => (
        <span
          key={m.id}
          className="inline-flex items-center gap-1.5 rounded-full bg-secondary py-1 pl-1 pr-3 text-xs font-medium text-secondary-foreground"
        >
          <span className="grid h-6 w-6 place-items-center rounded-full bg-gradient-primary text-[10px] font-bold text-white">
            {(m.display_name[0] ?? "?").toUpperCase()}
          </span>
          <span>
            {m.display_name}
            {m.relationship && (
              <span className="ml-1 text-muted-foreground">· {m.relationship}</span>
            )}
          </span>
        </span>
      ))}
    </div>
  );
}

function LibraryTile({ tripId, count }: { tripId: string; count: number }) {
  const { t } = useTranslation();
  return (
    <Link
      to="/trips/$tripId/library"
      params={{ tripId }}
      className="rounded-2xl border border-border bg-card p-4 shadow-soft transition-transform hover:-translate-y-0.5 hover:shadow-card"
    >
      <div className="grid h-10 w-10 place-items-center rounded-xl bg-secondary text-primary">
        <FolderOpen className="h-5 w-5" strokeWidth={2} />
      </div>
      <p className="mt-3 font-display text-base">{t("trip.libraryTile")}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{t("trip.resourceCount", { count })}</p>
      <p className="mt-2 text-[10px] uppercase tracking-wider text-primary/80">
        {t("trip.browse")}
      </p>
    </Link>
  );
}

function ChaptersTile({ tripId, count }: { tripId: string; count: number }) {
  const { t } = useTranslation();
  return (
    <Link
      to="/trips/$tripId/chapters"
      params={{ tripId }}
      className="rounded-2xl border border-border bg-card p-4 shadow-soft transition-transform hover:-translate-y-0.5 hover:shadow-card"
    >
      <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-capture text-white shadow-glow">
        <BookOpen className="h-5 w-5" strokeWidth={2} />
      </div>
      <p className="mt-3 font-display text-base">{t("trip.chaptersTile")}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{t("trip.chapterCount", { count })}</p>
      <p className="mt-2 text-[10px] uppercase tracking-wider text-primary/80">{t("trip.open")}</p>
    </Link>
  );
}

function StepsDialog({
  tripId,
  date,
  currentSteps,
  onClose,
}: {
  tripId: string;
  date: string | null;
  currentSteps?: number;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);

  // Reset value when opening a new date
  useState(() => {
    if (date) setValue(currentSteps?.toString() ?? "");
  });

  async function save() {
    if (!date) return;
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) {
      toast.error("Enter a positive number");
      return;
    }
    setBusy(true);
    try {
      await upsertDailySteps({ data: { tripId, date, steps: Math.floor(n) } });
      await queryClient.invalidateQueries({ queryKey: ["daily_steps", tripId] });
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save steps");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={date !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-xs">
        <DialogHeader>
          <DialogTitle className="font-display">
            {date &&
              new Date(date).toLocaleDateString(undefined, {
                weekday: "long",
                month: "long",
                day: "numeric",
              })}
          </DialogTitle>
          <DialogDescription>How many steps did you walk?</DialogDescription>
        </DialogHeader>
        <div>
          <Label htmlFor="steps">Steps</Label>
          <Input
            id="steps"
            type="number"
            inputMode="numeric"
            min={0}
            max={200000}
            placeholder="e.g. 8,912"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="mt-1.5"
            autoFocus
          />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={save} disabled={busy || value.length === 0}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function enumerateDates(start: string, end: string): string[] {
  const out: string[] = [];
  const cur = new Date(start + "T00:00:00Z");
  const last = new Date(end + "T00:00:00Z");
  while (cur <= last) {
    out.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}

function formatRange(start: string, end: string) {
  const s = new Date(start);
  const e = new Date(end);
  const fmt = (d: Date, withYear: boolean) =>
    d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      ...(withYear ? { year: "numeric" } : {}),
    });
  const sameYear = s.getFullYear() === e.getFullYear();
  return `${fmt(s, !sameYear)} – ${fmt(e, true)}`;
}
