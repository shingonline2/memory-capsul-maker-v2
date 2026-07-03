import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowLeft,
  Camera,
  ChevronDown,
  CloudSun,
  Footprints,
  Heart,
  MapPin,
  Mic,
  NotebookPen,
  Receipt,
  Route as RouteIcon,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";

export const Route = createFileRoute("/demo")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Memory Capsul - public demo" },
      {
        name: "description",
        content: "Explore a no-login sample of an AI-authored Memory Capsul travel chapter.",
      },
    ],
  }),
  component: Demo,
});

const DAYS = [
  {
    date: "June 14",
    color: "#7c3aed",
    summary:
      "The city arrived softly: a market breakfast, a wrong turn that became a garden, and Dad laughing before the rain.",
    cards: [
      {
        icon: Camera,
        kind: "Photo",
        time: "9:18 AM",
        title: "Steam over the morning market",
        summary:
          "Gemini matched Dad from the trip cast list and noticed him splitting a pineapple bun beside the tea stall.",
        meta: "Central Market · 24°C · joyful",
        gradient: "from-amber-200 via-orange-200 to-rose-300",
      },
      {
        icon: Mic,
        kind: "Voice",
        time: "11:42 AM",
        title: "The alley we meant to miss",
        summary:
          "“Keep this bit in. The quiet street with all the hanging plants felt more like the trip than the landmark.”",
        meta: "42 sec transcript · calm",
        gradient: "from-violet-200 via-fuchsia-200 to-pink-200",
      },
      {
        icon: Receipt,
        kind: "Receipt",
        time: "7:06 PM",
        title: "Dinner under the red awning",
        summary:
          "OCR recovered the restaurant name and total; the place and weather were restored from capture-time GPS.",
        meta: "Sheung Wan · HK$438 · light rain",
        gradient: "from-red-200 via-orange-100 to-yellow-100",
      },
    ],
  },
  {
    date: "June 15",
    color: "#0ea5e9",
    summary:
      "Blue water, a long ridge, and the tiny ferry home - one day held together from photos, a note, and a ticket stub.",
    cards: [
      {
        icon: Camera,
        kind: "Photo",
        time: "10:24 AM",
        title: "The ridge opened into sea",
        summary:
          "A wide lookout above the trail, tagged as nature and wonder. The chapter keeps the original photo private behind a signed URL.",
        meta: "Dragon's Back · 27°C · wonder",
        gradient: "from-sky-200 via-cyan-100 to-emerald-200",
      },
      {
        icon: NotebookPen,
        kind: "Text note",
        time: "1:03 PM",
        title: "Remember the cold lemon tea",
        summary:
          "A one-line field note becomes useful context without losing the traveler's own language or voice.",
        meta: "Big Wave Bay · food · tired",
        gradient: "from-lime-100 via-yellow-100 to-amber-200",
      },
      {
        icon: Receipt,
        kind: "Ticket",
        time: "5:48 PM",
        title: "Last ferry back",
        summary:
          "The ticket timestamp closes the route and gives the chapter a natural ending instead of an AI-invented one.",
        meta: "Shau Kei Wan · transport · calm",
        gradient: "from-indigo-200 via-blue-100 to-slate-200",
      },
    ],
  },
] as const;

function Demo() {
  const [expanded, setExpanded] = useState<string | null>("Steam over the morning market");
  const [showHow, setShowHow] = useState(false);

  return (
    <main className="min-h-screen bg-background pb-16 text-foreground">
      <header className="sticky top-0 z-20 border-b border-border/70 bg-background/85 px-5 py-3 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground">
            <ArrowLeft className="h-4 w-4" />
            Memory Capsul
          </Link>
          <div className="flex items-center gap-2">
            <span className="hidden rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800 sm:inline">
              No-login demo
            </span>
            <Link
              to="/auth"
              className="rounded-full bg-foreground px-4 py-2 text-xs font-semibold text-background"
            >
              Start a trip
            </Link>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden bg-gradient-to-br from-violet-700 via-fuchsia-600 to-orange-400 px-6 pb-16 pt-16 text-white">
        <div className="absolute -right-20 -top-24 h-80 w-80 rounded-full bg-white/15 blur-3xl" />
        <div className="relative mx-auto max-w-5xl">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-white/75">
            Generated chapter · Hong Kong · 2 days
          </p>
          <h1 className="mt-4 max-w-3xl font-display text-4xl leading-tight sm:text-6xl">
            The streets between the landmarks
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-white/85 sm:text-lg">
            A private field journal assembled from six mixed memories - grounded in capture time,
            location, weather, and the people the traveler named.
          </p>
          <button
            type="button"
            onClick={() => setShowHow((value) => !value)}
            className="mt-8 inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold ring-1 ring-white/30 backdrop-blur"
          >
            <Sparkles className="h-4 w-4" />
            {showHow ? "Hide agent workflow" : "See how the agents built this"}
          </button>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-5 sm:px-8">
        {showHow && (
          <section className="-mt-7 relative z-10 grid gap-3 rounded-3xl border border-border bg-card p-5 shadow-card sm:grid-cols-3">
            {[
              {
                icon: Sparkles,
                title: "1. Enrichment agent",
                text: "Understands image, audio, text, OCR, people, place, mood, and language in one structured pass.",
              },
              {
                icon: CloudSun,
                title: "2. Context tools",
                text: "Restores historical weather and reverse-geocodes GPS with server-only caching.",
              },
              {
                icon: ShieldCheck,
                title: "3. Chapter agent",
                text: "Authors only the narrative layer; routes, counts, evidence, and insights stay deterministic.",
              },
            ].map(({ icon: Icon, title, text }) => (
              <article key={title} className="rounded-2xl bg-secondary/70 p-4">
                <Icon className="h-5 w-5 text-primary" />
                <h2 className="mt-3 font-display text-base">{title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{text}</p>
              </article>
            ))}
          </section>
        )}

        <section className={`${showHow ? "mt-8" : "-mt-7 relative z-10"}`}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              [Camera, "3", "photos"],
              [Mic, "1", "voice note"],
              [Footprints, "18,642", "steps"],
              [Heart, "Wonder", "top mood"],
              [Users, "Dad", "top person"],
            ].map(([Icon, value, label]) => (
              <article
                key={String(label)}
                className="rounded-2xl border border-border bg-card p-4 shadow-soft"
              >
                <Icon className="h-4 w-4 text-primary" />
                <p className="mt-2 font-display text-lg">{String(value)}</p>
                <p className="text-xs text-muted-foreground">{String(label)}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-9 overflow-hidden rounded-3xl border border-border bg-card shadow-soft">
          <div className="grid min-h-64 place-items-center bg-[radial-gradient(circle_at_30%_70%,rgba(14,165,233,0.22),transparent_32%),radial-gradient(circle_at_65%_25%,rgba(124,58,237,0.25),transparent_30%),linear-gradient(135deg,#f8fafc,#ede9fe)] p-7">
            <div className="w-full max-w-3xl">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <RouteIcon className="h-4 w-4 text-primary" />
                Evidence-backed route
              </div>
              <svg
                viewBox="0 0 720 180"
                className="mt-4 w-full"
                role="img"
                aria-label="Two-day route map"
              >
                <path
                  d="M35 130 C140 35, 220 155, 340 70"
                  fill="none"
                  stroke="#7c3aed"
                  strokeWidth="8"
                  strokeLinecap="round"
                />
                <path
                  d="M340 70 C450 20, 540 155, 685 60"
                  fill="none"
                  stroke="#0ea5e9"
                  strokeWidth="8"
                  strokeLinecap="round"
                />
                {["35,130", "185,95", "340,70", "510,92", "685,60"].map((point, index) => {
                  const [cx, cy] = point.split(",");
                  return (
                    <circle
                      key={point}
                      cx={cx}
                      cy={cy}
                      r="10"
                      fill={index < 3 ? "#7c3aed" : "#0ea5e9"}
                      stroke="white"
                      strokeWidth="5"
                    />
                  );
                })}
              </svg>
              <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3 text-violet-600" /> June 14 · city
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3 text-sky-500" /> June 15 · coast
                </span>
              </div>
            </div>
          </div>
        </section>

        {DAYS.map((day) => (
          <section key={day.date} className="mt-12">
            <div className="flex items-center gap-3">
              <span className="h-3 w-3 rounded-full" style={{ backgroundColor: day.color }} />
              <h2 className="font-display text-2xl">{day.date}</h2>
            </div>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              {day.summary}
            </p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {day.cards.map(({ icon: Icon, ...card }) => {
                const isOpen = expanded === card.title;
                return (
                  <button
                    type="button"
                    key={card.title}
                    onClick={() => setExpanded(isOpen ? null : card.title)}
                    className="overflow-hidden rounded-3xl border border-border bg-card text-left shadow-soft transition hover:-translate-y-0.5 hover:shadow-card"
                    aria-expanded={isOpen}
                  >
                    <div className={`h-28 bg-gradient-to-br ${card.gradient} p-4`}>
                      <span className="grid h-9 w-9 place-items-center rounded-full bg-white/75 text-foreground shadow-sm backdrop-blur">
                        <Icon className="h-4 w-4" />
                      </span>
                    </div>
                    <div className="p-4">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>
                          {card.kind} · {card.time}
                        </span>
                        <ChevronDown
                          className={`h-4 w-4 transition ${isOpen ? "rotate-180" : ""}`}
                        />
                      </div>
                      <h3 className="mt-2 font-display text-lg leading-snug">{card.title}</h3>
                      {isOpen && (
                        <div className="mt-3 border-t border-border pt-3">
                          <p className="text-sm leading-relaxed text-foreground/85">
                            {card.summary}
                          </p>
                          <p className="mt-3 text-xs text-muted-foreground">{card.meta}</p>
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ))}

        <section className="mt-14 rounded-3xl bg-foreground px-6 py-10 text-background sm:px-10">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-background/60">
            Built for private memories
          </p>
          <h2 className="mt-3 max-w-2xl font-display text-3xl">
            AI does the remembering work. The traveler keeps editorial control.
          </h2>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-background/70">
            Owner-only database policies, private storage, expiring media URLs, validated model
            output, and a manual retry path keep the system useful without pretending AI is
            infallible.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              to="/auth"
              className="rounded-full bg-background px-5 py-2.5 text-sm font-semibold text-foreground"
            >
              Create your own chapter
            </Link>
            <a
              href="https://github.com/shingonline2/memory-capsul-maker-v2"
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-background/25 px-5 py-2.5 text-sm font-semibold"
            >
              View source code
            </a>
          </div>
        </section>
      </div>
    </main>
  );
}
