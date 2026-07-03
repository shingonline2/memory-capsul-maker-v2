import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";
import maplibregl from "maplibre-gl";
import type { Feature, LineString } from "geojson";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  Camera,
  Mic,
  NotebookPen,
  Receipt,
  Ticket,
  ImageIcon,
  CloudSun,
  MapPin,
  Heart,
  Footprints,
  Users,
  Pencil,
} from "lucide-react";
import { useTranslation } from "@/lib/i18n";
import { AppShell } from "@/components/app-shell";
import { getChapter } from "@/lib/chapters.functions";

const chapterQuery = (chapterId: string) =>
  queryOptions({
    queryKey: ["chapter", chapterId],
    queryFn: () => getChapter({ data: { chapterId } }),
  });

export const Route = createFileRoute("/_authenticated/trips/$tripId/chapters/$chapterId")({
  loader: async ({ context, params }) => {
    const c = await context.queryClient.ensureQueryData(chapterQuery(params.chapterId));
    if (!c) throw notFound();
    return c;
  },
  component: ChapterView,
});

const KIND_ICON: Record<string, typeof Camera> = {
  photo: Camera,
  voice: Mic,
  text: NotebookPen,
  receipt: Receipt,
  ticket: Ticket,
  screenshot: ImageIcon,
  weather: CloudSun,
  place: MapPin,
  memory: NotebookPen,
};

function ChapterView() {
  const { user } = Route.useRouteContext();
  const { tripId } = Route.useParams();
  const { chapterId } = Route.useParams();
  const { data: chapter } = useSuspenseQuery(chapterQuery(chapterId));
  const { t } = useTranslation();
  const spec = chapter?.spec;

  // Aggregate every day's path for fitBounds + a single coloured route layer.
  const features = useMemo(() => {
    return (spec?.days ?? [])
      .filter((d) => d.pathSegment.length >= 2)
      .map((d) => ({
        type: "Feature" as const,
        properties: { color: d.color, date: d.date },
        geometry: {
          type: "LineString" as const,
          // GeoJSON is [lng, lat]; spec stores [lat, lng].
          coordinates: d.pathSegment.map(([lat, lng]) => [lng, lat]),
        },
      }));
  }, [spec]);

  const markers = useMemo(() => {
    const out: { lat: number; lng: number; color: string; title: string }[] = [];
    for (const d of spec?.days ?? []) {
      for (const c of d.cards) {
        if (c.lat !== null && c.lng !== null) {
          out.push({ lat: c.lat, lng: c.lng, color: d.color, title: c.title });
        }
      }
    }
    return out;
  }, [spec]);

  if (!chapter || !spec) return null;

  return (
    <AppShell
      email={user.email}
      back={{ to: `/trips/${tripId}/chapters` }}
      tripId={tripId}
      headerAction={
        <Link
          to="/trips/$tripId/chapters/$chapterId/edit"
          params={{ tripId, chapterId }}
          aria-label={t("chapters.edit")}
          className="inline-flex items-center gap-1.5 rounded-full bg-foreground px-3 py-1.5 text-xs font-semibold text-background shadow-soft transition-colors hover:bg-foreground/90"
        >
          <Pencil className="h-3.5 w-3.5" strokeWidth={2.4} />
          <span className="hidden sm:inline">{t("chapters.edit")}</span>
        </Link>
      }
    >
      {/* Hero cover — title only. Subtitle moves below into a readable block. */}
      <div
        className="relative h-72 w-full md:h-96"
        style={{
          background: chapter.cover_url
            ? `url(${chapter.cover_url}) center/cover no-repeat`
            : "linear-gradient(135deg,#7c3aed,#ec4899)",
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-black/10 to-background" />
        <div className="absolute inset-x-0 bottom-0 px-6 pb-6 text-white md:px-10">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-white/80">
            {t("chapters.eyebrow")}
          </p>
          <h1 className="mt-1 font-display text-3xl leading-tight md:text-5xl">{spec.title}</h1>
        </div>
      </div>

      <div className="px-6 pb-20 md:px-10">
        {/* Chapter intro — subtitle rendered as a readable prose block on the
            page background, with a secondary Edit affordance so the action
            never hides behind top chrome. */}
        <section className="mt-8 max-w-2xl">
          {spec.subtitle && (
            <p className="whitespace-pre-wrap font-display text-lg leading-relaxed text-foreground/90 md:text-xl md:leading-relaxed">
              {spec.subtitle}
            </p>
          )}
          <div className="mt-3">
            <Link
              to="/trips/$tripId/chapters/$chapterId/edit"
              params={{ tripId, chapterId }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              <Pencil className="h-3 w-3" />
              {t("chapters.edit")}
            </Link>
          </div>
        </section>

        {/* Insights strip */}
        <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
          <Insight icon={Camera} label="Photos" value={spec.insights.photoCount} />
          <Insight icon={Mic} label="Voice" value={spec.insights.audioCount} />
          <Insight
            icon={Footprints}
            label="Steps"
            value={spec.insights.stepsTotal.toLocaleString()}
          />
          {spec.insights.topEmotion && (
            <Insight icon={Heart} label="Mood" value={spec.insights.topEmotion} />
          )}
          {spec.insights.weatherSummary && (
            <Insight icon={CloudSun} label="Weather" value={spec.insights.weatherSummary} />
          )}
          {spec.insights.topPeople.length > 0 && (
            <Insight
              icon={Users}
              label="People"
              value={spec.insights.topPeople.slice(0, 3).join(", ")}
            />
          )}
        </section>

        {spec.insights.placeCategories.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {spec.insights.placeCategories.map((t) => (
              <span
                key={t}
                className="rounded-full bg-secondary px-2.5 py-1 text-xs text-secondary-foreground"
              >
                #{t}
              </span>
            ))}
          </div>
        )}

        {/* Map */}
        {features.length > 0 && (
          <section className="mt-8">
            <h2 className="font-display text-lg">Route</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Each day is coloured separately. Markers show each placed memory.
            </p>
            <ChapterMap features={features} markers={markers} />
            <div className="mt-3 flex flex-wrap gap-3 text-xs">
              {spec.days.map((d) => (
                <span key={d.date} className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-4 rounded-sm" style={{ background: d.color }} />
                  {new Date(d.date).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })}
                </span>
              ))}
            </div>
          </section>
        )}

        {/* Days */}
        {spec.days.map((day) => (
          <section key={day.date} className="mt-10">
            <div className="flex items-center gap-3">
              <span className="h-3 w-3 rounded-full" style={{ background: day.color }} />
              <h2 className="font-display text-2xl">
                {new Date(day.date).toLocaleDateString(undefined, {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                })}
              </h2>
            </div>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-foreground/90 md:text-base">
              {day.summary}
            </p>

            <ul className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              {day.cards.map((card, i) => {
                const Icon = KIND_ICON[card.kind] ?? Camera;
                const detailHref =
                  card.resourceId && `/trips/${tripId}/resources/${card.resourceId}`;
                const inner = (
                  <article className="overflow-hidden rounded-2xl border border-border bg-card shadow-soft transition-shadow hover:shadow-card">
                    {card.mediaUrl && (
                      <div className="aspect-[4/3] w-full bg-muted">
                        <img
                          src={card.mediaUrl}
                          alt=""
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      </div>
                    )}
                    <div className="p-4">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span
                          className="grid h-6 w-6 place-items-center rounded-full"
                          style={{ background: day.color + "33", color: day.color }}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                        <span className="capitalize">{card.kind}</span>
                        {card.capturedAt && (
                          <span>
                            ·{" "}
                            {new Date(card.capturedAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2 font-display text-lg leading-tight">{card.title}</h3>
                      {card.summary && (
                        <p className="mt-2 whitespace-pre-wrap text-sm text-foreground/90">
                          {card.summary}
                        </p>
                      )}
                      {card.ocrSnippet && (
                        <p className="mt-3 rounded-md bg-secondary/60 p-2 font-mono text-[11px] text-muted-foreground">
                          {card.ocrSnippet}
                        </p>
                      )}
                      <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
                        {card.place && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" />
                            {card.place}
                          </span>
                        )}
                        {card.weatherLabel && (
                          <span className="inline-flex items-center gap-1">
                            <CloudSun className="h-3 w-3" />
                            {card.weatherLabel}
                          </span>
                        )}
                        {card.mood && (
                          <span className="inline-flex items-center gap-1">
                            <Heart className="h-3 w-3" />
                            {card.mood}
                          </span>
                        )}
                      </div>
                      {card.tags.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {card.tags.map((t) => (
                            <span
                              key={t}
                              className="rounded-full bg-secondary px-2 py-0.5 text-[10px] text-secondary-foreground"
                            >
                              #{t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </article>
                );
                return (
                  <li key={`${day.date}-${i}`}>
                    {detailHref ? <Link to={detailHref}>{inner}</Link> : inner}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </AppShell>
  );
}

function Insight({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Camera;
  label: string;
  value: string | number;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-3 shadow-soft">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <p className="mt-1 line-clamp-2 font-display text-base tabular-nums">{value}</p>
    </div>
  );
}

function ChapterMap({
  features,
  markers,
}: {
  features: Feature<LineString, { color: string; date: string }>[];
  markers: { lat: number; lng: number; color: string; title: string }[];
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);

  useEffect(() => {
    if (!ref.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: ref.current,
      style: {
        version: 8,
        sources: {
          osm: {
            type: "raster",
            tiles: [
              "https://a.tile.openstreetmap.org/{z}/{x}/{y}.png",
              "https://b.tile.openstreetmap.org/{z}/{x}/{y}.png",
              "https://c.tile.openstreetmap.org/{z}/{x}/{y}.png",
            ],
            tileSize: 256,
            attribution: "© OpenStreetMap contributors",
          },
        },
        layers: [{ id: "osm", type: "raster", source: "osm" }],
      },
      center: [0, 0],
      zoom: 1,
    });
    mapRef.current = map;

    map.on("load", () => {
      map.addSource("routes", {
        type: "geojson",
        data: { type: "FeatureCollection", features },
      });
      map.addLayer({
        id: "routes-line",
        type: "line",
        source: "routes",
        paint: {
          "line-color": ["get", "color"],
          "line-width": 4,
          "line-opacity": 0.85,
        },
        layout: { "line-cap": "round", "line-join": "round" },
      });
      for (const m of markers) {
        new maplibregl.Marker({ color: m.color })
          .setLngLat([m.lng, m.lat])
          .setPopup(new maplibregl.Popup({ offset: 12 }).setText(m.title))
          .addTo(map);
      }
      // Fit bounds
      const coords: [number, number][] = [
        ...features.flatMap((f) => f.geometry.coordinates as [number, number][]),
        ...markers.map((m) => [m.lng, m.lat] as [number, number]),
      ];
      if (coords.length > 0) {
        const bounds = coords.reduce(
          (b, c) => b.extend(c),
          new maplibregl.LngLatBounds(coords[0], coords[0]),
        );
        map.fitBounds(bounds, { padding: 40, maxZoom: 14, duration: 0 });
      }
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [features, markers]);

  return (
    <div
      ref={ref}
      className="mt-3 h-72 w-full overflow-hidden rounded-2xl border border-border md:h-96"
    />
  );
}
