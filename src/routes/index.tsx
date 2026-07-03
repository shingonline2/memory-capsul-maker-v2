import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { CapsulHero } from "@/components/capsul-hero";

export const Route = createFileRoute("/")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session) throw redirect({ to: "/trips" });
  },
  head: () => ({
    meta: [
      { title: "Memory Capsul — your journeys, beautifully bottled" },
      {
        name: "description",
        content:
          "Capture photos, voice notes, scraps. We restore the weather, the place, the people — and stitch it into one chapter you can revisit.",
      },
      { property: "og:title", content: "Memory Capsul" },
      {
        property: "og:description",
        content: "Your journeys, beautifully bottled.",
      },
    ],
  }),
  component: Landing,
});

function Landing() {
  return (
    <main className="relative mx-auto flex min-h-screen w-full max-w-md flex-col overflow-hidden bg-background px-6 pb-12 pt-[max(env(safe-area-inset-top),1.5rem)] md:max-w-5xl md:px-12">
      <header className="flex items-center justify-between">
        <span className="font-script text-3xl leading-none text-foreground">Memory Capsul</span>
        <Link
          to="/auth"
          className="text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          Sign in
        </Link>
      </header>

      <section className="mt-8 grid flex-1 grid-cols-1 gap-8 md:mt-16 md:grid-cols-2 md:items-center md:gap-12">
        {/* Animated hero illustration */}
        <div className="relative order-1 mx-auto w-full max-w-sm md:order-2 md:max-w-none">
          <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_60%_40%,rgba(124,58,237,0.18),transparent_55%)]" />
          <CapsulHero className="w-full" />
        </div>

        <div className="order-2 md:order-1">
          <p className="animate-capsul-rise font-display text-xs font-semibold uppercase tracking-[0.25em] text-primary">
            A field journal for travelers
          </p>
          <h1
            className="animate-capsul-rise mt-4 font-display text-4xl leading-[1.05] md:text-5xl"
            style={{ animationDelay: "80ms" }}
          >
            Turn a camera roll into a <span className="text-gradient-capture">chapter</span>.
          </h1>
          <p
            className="animate-capsul-rise mt-5 max-w-sm text-base text-muted-foreground"
            style={{ animationDelay: "160ms" }}
          >
            Drop in photos, voice notes, ticket stubs. We restore the weather, the place, and the
            people — then stitch it into one quiet, revisitable page.
          </p>

          <div
            className="animate-capsul-rise mt-8 flex flex-col gap-3 sm:flex-row"
            style={{ animationDelay: "240ms" }}
          >
            <Link
              to="/auth"
              className="inline-flex w-full items-center justify-center rounded-2xl bg-gradient-capture px-6 py-4 text-base font-semibold text-white shadow-glow transition-transform active:scale-[0.98] md:w-auto md:px-10"
            >
              Start a trip
            </Link>
            <Link
              to="/demo"
              className="inline-flex w-full items-center justify-center rounded-2xl border border-border bg-card px-6 py-4 text-base font-semibold shadow-soft transition-colors hover:bg-secondary md:w-auto"
            >
              Explore public demo
            </Link>
          </div>

          <div className="mt-12 space-y-5">
            {[
              { n: "01", t: "Capture", d: "Photos, voice, text, screenshots, receipts." },
              { n: "02", t: "Enrich", d: "Place, weather, people, mood — restored automatically." },
              { n: "03", t: "Revisit", d: "A magazine-style chapter with a route map." },
            ].map((s, i) => (
              <div
                key={s.n}
                className="animate-capsul-rise flex gap-4"
                style={{ animationDelay: `${320 + i * 80}ms` }}
              >
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-secondary font-display text-sm font-bold text-primary">
                  {s.n}
                </div>
                <div>
                  <h3 className="font-display text-lg">{s.t}</h3>
                  <p className="mt-0.5 text-sm text-muted-foreground">{s.d}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
