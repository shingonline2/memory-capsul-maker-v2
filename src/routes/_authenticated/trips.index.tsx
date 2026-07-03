import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { Plus, MapPin } from "lucide-react";
import { listTrips } from "@/lib/trips.functions";
import { AppShell } from "@/components/app-shell";
import { coverGradient } from "@/lib/cover-gradient";

const tripsQuery = queryOptions({
  queryKey: ["trips"],
  queryFn: () => listTrips(),
});

export const Route = createFileRoute("/_authenticated/trips/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(tripsQuery),
  component: TripsIndex,
  errorComponent: ({ error }) => (
    <AppShell>
      <p className="px-6 pt-16 text-sm text-destructive">{error.message}</p>
    </AppShell>
  ),
});

function TripsIndex() {
  const { user } = Route.useRouteContext();
  const { data: trips } = useSuspenseQuery(tripsQuery);

  return (
    <AppShell email={user.email} topAffordances={false}>
      <div className="px-6 pt-[max(env(safe-area-inset-top),1.25rem)] md:px-0 md:pt-0">
        <header className="flex items-start justify-between md:hidden">
          <div>
            <h1 className="font-script text-5xl leading-none text-foreground">Memory</h1>
            <h1 className="font-script text-5xl leading-none text-foreground">Capsul</h1>
            <p className="mt-3 text-sm text-muted-foreground">
              Your journeys, beautifully bottled.
            </p>
          </div>
          {user.email && (
            <span className="rounded-full bg-secondary px-3 py-1 text-[10px] font-medium uppercase tracking-[0.15em] text-primary">
              {(user.email[0] ?? "?").toUpperCase()}
            </span>
          )}
        </header>

        {/* Desktop heading (sidebar already shows the wordmark) */}
        <div className="hidden md:mb-8 md:block">
          <h1 className="font-display text-3xl">Your Trips</h1>
          <p className="mt-1 text-sm text-muted-foreground">Your journeys, beautifully bottled.</p>
        </div>

        <Link
          to="/trips/new"
          className="mt-8 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-primary px-5 py-4 text-base font-semibold text-white shadow-glow transition-transform active:scale-[0.98] md:hidden"
        >
          <Plus className="h-5 w-5" strokeWidth={2.4} />
          New Trip
        </Link>

        <h2 className="mt-10 font-display text-lg md:hidden">Your Trips</h2>

        {trips.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-border bg-card/60 px-6 py-12 text-center shadow-soft">
            <p className="font-display text-xl">No trips yet.</p>
            <p className="mt-2 text-sm text-muted-foreground">Start one — even a weekend counts.</p>
            <Link
              to="/trips/new"
              className="mt-5 hidden md:inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-primary px-4 py-2.5 text-sm font-semibold text-white shadow-glow"
            >
              <Plus className="h-4 w-4" /> New Trip
            </Link>
          </div>
        ) : (
          <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {trips.map((t) => (
              <li key={t.id}>
                <Link
                  to="/trips/$tripId"
                  params={{ tripId: t.id }}
                  className="group block overflow-hidden rounded-2xl bg-card shadow-card transition-transform active:scale-[0.99] hover:-translate-y-0.5"
                >
                  <div
                    className="relative aspect-[16/9] w-full"
                    style={{
                      background: t.cover_url
                        ? `url(${t.cover_url}) center/cover no-repeat`
                        : coverGradient(t.id),
                    }}
                  >
                    <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                      <h3 className="font-display text-2xl leading-tight drop-shadow-sm">
                        {t.title}
                      </h3>
                      <p className="mt-1 text-xs font-medium opacity-95">
                        {formatRange(t.start_date, t.end_date)}
                      </p>
                      {t.cities.length > 0 && (
                        <p className="mt-1 flex items-center gap-1.5 text-xs opacity-90">
                          <MapPin className="h-3 w-3" />
                          {t.cities.join(", ")}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-between px-5 py-3 text-xs text-muted-foreground">
                    <span className="tabular-nums">{daySpan(t.start_date, t.end_date)} days</span>
                    <span className="tabular-nums">
                      {t.resource_count} {t.resource_count === 1 ? "memory" : "memories"}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </AppShell>
  );
}

function daySpan(start: string, end: string): number {
  const s = new Date(start).getTime();
  const e = new Date(end).getTime();
  return Math.round((e - s) / 86_400_000) + 1;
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
