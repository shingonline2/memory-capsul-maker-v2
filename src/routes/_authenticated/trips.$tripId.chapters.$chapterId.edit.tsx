import { createFileRoute, notFound, useNavigate } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { getChapter, updateChapter } from "@/lib/chapters.functions";

const chapterQuery = (chapterId: string) =>
  queryOptions({
    queryKey: ["chapter", chapterId],
    queryFn: () => getChapter({ data: { chapterId } }),
  });

export const Route = createFileRoute("/_authenticated/trips/$tripId/chapters/$chapterId/edit")({
  loader: async ({ context, params }) => {
    const c = await context.queryClient.ensureQueryData(chapterQuery(params.chapterId));
    if (!c) throw notFound();
    return c;
  },
  component: ChapterEdit,
});

function ChapterEdit() {
  const { user } = Route.useRouteContext();
  const { tripId, chapterId } = Route.useParams();
  const { data: chapter } = useSuspenseQuery(chapterQuery(chapterId));
  const navigate = useNavigate();
  const update = useServerFn(updateChapter);

  const spec = chapter!.spec;
  const [title, setTitle] = useState(spec.title);
  const [subtitle, setSubtitle] = useState(spec.subtitle ?? "");
  const [days, setDays] = useState(spec.days.map((d) => ({ date: d.date, summary: d.summary })));
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!title.trim()) {
      toast.error("Title can't be empty");
      return;
    }
    setSaving(true);
    try {
      await update({
        data: {
          chapterId,
          title: title.trim(),
          subtitle: subtitle.trim() ? subtitle.trim() : null,
          daySummaries: days,
        },
      });
      toast.success("Chapter updated");
      await navigate({
        to: "/trips/$tripId/chapters/$chapterId",
        params: { tripId, chapterId },
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Update failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      email={user.email}
      back={{ to: `/trips/${tripId}/chapters/${chapterId}`, label: "Back" }}
      tripId={tripId}
    >
      <div className="px-5 pb-40 pt-16 md:px-0 md:pb-32 md:pt-0">
        <header>
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            Edit chapter
          </p>
          <h1 className="mt-1 font-display text-2xl md:text-3xl">Refine the story</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Polish the title, subtitle, and each day's narrative. Photos, map, and insights stay
            untouched.
          </p>
        </header>

        <section className="mt-6 space-y-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground">Title</label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              className="mt-1"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Subtitle</label>
            <Textarea
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              rows={8}
              maxLength={2000}
              className="mt-1"
              placeholder="A paragraph introduction to the chapter"
            />
          </div>
        </section>

        <section className="mt-7 space-y-5">
          <h2 className="font-display text-lg">Day summaries</h2>
          {days.map((d, i) => (
            <div key={d.date} className="rounded-2xl border border-border bg-card p-4 shadow-soft">
              <p className="font-display text-sm">
                {new Date(d.date).toLocaleDateString(undefined, {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                })}
              </p>
              <Textarea
                value={d.summary}
                onChange={(e) => {
                  const next = [...days];
                  next[i] = { ...d, summary: e.target.value };
                  setDays(next);
                }}
                rows={5}
                maxLength={2000}
                className="mt-2"
              />
            </div>
          ))}
        </section>
      </div>

      {/* Floating Save bar — visible above BottomNav on mobile, clears
          the sidebar on desktop. Matches the Library/Chapter selection pill. */}
      <div className="fixed inset-x-0 z-40 px-3 bottom-[calc(env(safe-area-inset-bottom)+5rem)] lg:bottom-6 lg:left-64">
        <div className="mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-foreground p-3 text-background shadow-card md:max-w-2xl lg:max-w-3xl">
          <p className="min-w-0 flex-1 truncate font-display text-sm">
            {title.trim() || "Untitled chapter"}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-background hover:bg-background/10"
            onClick={() =>
              navigate({
                to: "/trips/$tripId/chapters/$chapterId",
                params: { tripId, chapterId },
              })
            }
            disabled={saving}
          >
            Cancel
          </Button>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-capture px-4 py-2 text-sm font-semibold text-white shadow-glow disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save
          </button>
        </div>
      </div>
    </AppShell>
  );
}
