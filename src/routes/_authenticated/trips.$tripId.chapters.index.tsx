import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { BookOpen, Sparkles, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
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
import { deleteChapter, listChapters, type ChapterSummary } from "@/lib/chapters.functions";
import { getTrip } from "@/lib/trips.functions";

const tripQuery = (tripId: string) =>
  queryOptions({
    queryKey: ["trip", tripId],
    queryFn: () => getTrip({ data: { tripId } }),
  });

const chaptersQuery = (tripId: string) =>
  queryOptions({
    queryKey: ["chapters", tripId],
    queryFn: () => listChapters({ data: { tripId } }),
  });

export const Route = createFileRoute("/_authenticated/trips/$tripId/chapters/")({
  loader: async ({ context, params }) => {
    const trip = await context.queryClient.ensureQueryData(tripQuery(params.tripId));
    if (!trip) throw notFound();
    await context.queryClient.ensureQueryData(chaptersQuery(params.tripId));
  },
  component: ChaptersIndex,
});

function ChaptersIndex() {
  const { user } = Route.useRouteContext();
  const { tripId } = Route.useParams();
  const { data: chapters } = useSuspenseQuery(chaptersQuery(tripId));
  const queryClient = useQueryClient();

  const [pendingDelete, setPendingDelete] = useState<ChapterSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteChapter({ data: { chapterId: pendingDelete.id } });
      await queryClient.invalidateQueries({ queryKey: ["chapters", tripId] });
      toast.success("Chapter deleted");
      setPendingDelete(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <AppShell email={user.email} back={{ to: `/trips/${tripId}` }} tripId={tripId}>
      <div className="px-6 pt-[max(env(safe-area-inset-top),4.5rem)] md:px-0 md:pt-0">
        <header className="flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-primary">Chapters</p>
            <h1 className="mt-1 font-display text-2xl">
              {chapters.length} {chapters.length === 1 ? "chapter" : "chapters"}
            </h1>
          </div>
          <Button asChild size="sm">
            <Link to="/trips/$tripId/library" params={{ tripId }}>
              <Plus className="mr-1 h-4 w-4" />
              New
            </Link>
          </Button>
        </header>

        {chapters.length === 0 ? (
          <div className="mt-10 rounded-3xl border border-dashed border-border bg-card p-10 text-center shadow-soft">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-gradient-capture text-white shadow-glow">
              <Sparkles className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-xl">No chapters yet</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              Open your library, multi-select the memories you want to weave together, then tap
              "Generate chapter."
            </p>
            <Button asChild className="mt-5">
              <Link to="/trips/$tripId/library" params={{ tripId }}>
                Browse library
              </Link>
            </Button>
          </div>
        ) : (
          <ul className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
            {chapters.map((c) => (
              <li key={c.id} className="relative">
                <Link
                  to="/trips/$tripId/chapters/$chapterId"
                  params={{ tripId, chapterId: c.id }}
                  className="group block overflow-hidden rounded-3xl border border-border bg-card shadow-soft transition-shadow hover:shadow-card"
                >
                  <div className="relative aspect-[16/9] w-full bg-muted">
                    {c.cover_url ? (
                      <img
                        src={c.cover_url}
                        alt=""
                        className="h-full w-full object-cover transition-transform group-hover:scale-[1.02]"
                      />
                    ) : (
                      <div className="grid h-full w-full place-items-center bg-gradient-to-br from-violet-500 to-pink-500 text-white">
                        <BookOpen className="h-8 w-8" />
                      </div>
                    )}
                  </div>
                  <div className="p-4 pr-12">
                    <p className="font-display text-lg leading-tight">{c.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {c.day_count} {c.day_count === 1 ? "day" : "days"} · {c.resource_count}{" "}
                      memories · {new Date(c.created_at).toLocaleDateString()}
                    </p>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => setPendingDelete(c)}
                  className="absolute bottom-3 right-3 grid h-9 w-9 place-items-center rounded-full bg-background/95 text-destructive shadow-soft transition hover:bg-destructive hover:text-destructive-foreground"
                  aria-label={`Delete chapter ${c.title}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && !deleting && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this chapter?</AlertDialogTitle>
            <AlertDialogDescription>
              "{pendingDelete?.title}" will be removed. The underlying memories stay in your library
              and can be used again.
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
