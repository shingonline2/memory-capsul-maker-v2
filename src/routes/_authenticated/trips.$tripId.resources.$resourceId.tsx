import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  ArrowLeft,
  Pencil,
  Save,
  X,
  MapPin,
  CloudSun,
  Heart,
  Mic,
  NotebookPen,
  Camera,
  Receipt,
  Ticket,
  ImageIcon,
  Users,
  Tag as TagIcon,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { deleteResource, getResource, updateResource } from "@/lib/resources.functions";
import { getTrip, setTripCover } from "@/lib/trips.functions";
import { ChipInput } from "@/components/chip-input";
import { MemberTagger } from "@/components/capture/member-tagger";
import { ImagePlus } from "lucide-react";

const resourceQuery = (resourceId: string) =>
  queryOptions({
    queryKey: ["resource", resourceId],
    queryFn: () => getResource({ data: { resourceId } }),
  });

const tripQuery = (tripId: string) =>
  queryOptions({
    queryKey: ["trip", tripId],
    queryFn: () => getTrip({ data: { tripId } }),
  });

export const Route = createFileRoute("/_authenticated/trips/$tripId/resources/$resourceId")({
  loader: async ({ context, params }) => {
    const [r, t] = await Promise.all([
      context.queryClient.ensureQueryData(resourceQuery(params.resourceId)),
      context.queryClient.ensureQueryData(tripQuery(params.tripId)),
    ]);
    if (!r || !t) throw notFound();
  },
  component: ResourceDetail,
});

const KIND_ICON = {
  photo: Camera,
  voice: Mic,
  text: NotebookPen,
  receipt: Receipt,
  ticket: Ticket,
  screenshot: ImageIcon,
} as const;

function ResourceDetail() {
  const { user } = Route.useRouteContext();
  const { tripId, resourceId } = Route.useParams();
  const { data: resource } = useSuspenseQuery(resourceQuery(resourceId));
  const { data: trip } = useSuspenseQuery(tripQuery(tripId));
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const enr = resource?.enrichment;

  // Local edit state, hydrated from the loaded resource
  const [title, setTitle] = useState(enr?.title ?? "");
  const [summary, setSummary] = useState(enr?.summary ?? "");
  const [placeName, setPlaceName] = useState(enr?.place_name ?? "");
  const [city, setCity] = useState(enr?.city ?? "");
  const [mood, setMood] = useState(enr?.mood ?? "");
  const [tags, setTags] = useState<string[]>(enr?.tags ?? []);
  const [people, setPeople] = useState<string[]>(enr?.people ?? []);
  const [rawText, setRawText] = useState(resource?.raw_text ?? "");
  const [taggedMemberIds, setTaggedMemberIds] = useState<string[]>(
    resource?.tagged_member_ids ?? [],
  );

  if (!resource || !trip) return null;

  const Icon =
    KIND_ICON[(resource.sub_type as keyof typeof KIND_ICON) ?? resource.kind] ??
    KIND_ICON[resource.kind] ??
    Camera;

  async function save() {
    if (!resource) return;
    setBusy(true);
    try {
      await updateResource({
        data: {
          resourceId,
          title: title.trim() || null,
          summary: summary.trim() || null,
          placeName: placeName.trim() || null,
          city: city.trim() || null,
          mood: (mood.trim() || null) as never,
          tags: tags as never,
          people,
          ocrText: enr?.ocr_text ?? null,
          rawText: resource.kind === "text" ? rawText : null,
          taggedMemberIds,
        },
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["resource", resourceId] }),
        queryClient.invalidateQueries({ queryKey: ["library_resources", tripId] }),
        queryClient.invalidateQueries({ queryKey: ["recent_resources", tripId] }),
      ]);
      toast.success("Saved");
      setEditing(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setBusy(false);
    }
  }

  async function doDelete() {
    setDeleting(true);
    try {
      await deleteResource({ data: { resourceId } });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["library_resources", tripId] }),
        queryClient.invalidateQueries({ queryKey: ["recent_resources", tripId] }),
        queryClient.invalidateQueries({ queryKey: ["library_facets", tripId] }),
      ]);
      toast.success("Memory deleted");
      await navigate({ to: "/trips/$tripId/library", params: { tripId } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete");
      setDeleting(false);
    }
  }

  return (
    <AppShell email={user.email} back={{ to: `/trips/${tripId}/library` }} tripId={tripId}>
      <div className="px-6 pt-[max(env(safe-area-inset-top),4.5rem)] pb-20 md:px-10 md:pt-0">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/trips/$tripId/library"
            params={{ tripId }}
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Library
          </Link>
          {editing ? (
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => setEditing(false)} disabled={busy}>
                <X className="mr-1 h-4 w-4" />
                Cancel
              </Button>
              <Button size="sm" onClick={save} disabled={busy}>
                <Save className="mr-1 h-4 w-4" />
                {busy ? "Saving…" : "Save"}
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
                <Pencil className="mr-1 h-4 w-4" />
                Edit
              </Button>
              {resource.kind === "photo" && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    try {
                      await setTripCover({ data: { tripId, resourceId } });
                      await queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
                      await queryClient.invalidateQueries({ queryKey: ["trips"] });
                      toast.success("Set as trip cover");
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : "Failed");
                    }
                  }}
                >
                  <ImagePlus className="mr-1 h-4 w-4" />
                  Set as cover
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setConfirmDelete(true)}
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 className="mr-1 h-4 w-4" />
                Delete
              </Button>
            </div>
          )}
        </div>

        {/* Hero media */}
        {resource.kind === "photo" && resource.signed_url && (
          <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-muted">
            <img
              src={resource.signed_url}
              alt={enr?.title ?? "Memory"}
              className="max-h-[70vh] w-full object-contain"
            />
          </div>
        )}
        {resource.kind === "voice" && resource.signed_url && (
          <div className="mt-4 rounded-2xl border border-border bg-card p-4 shadow-soft">
            <audio src={resource.signed_url} controls className="w-full" />
          </div>
        )}

        <header className="mt-5">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-secondary text-primary">
              <Icon className="h-3.5 w-3.5" />
            </span>
            <span className="capitalize">{resource.sub_type ?? resource.kind}</span>
            <span>·</span>
            <span>
              {new Date(resource.captured_at).toLocaleString([], {
                year: "numeric",
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
            {typeof resource.duration_ms === "number" && (
              <span>· {Math.round(resource.duration_ms / 1000)}s</span>
            )}
            {resource.enrichment_status !== "succeeded" && (
              <span
                className={
                  resource.enrichment_status === "pending"
                    ? "rounded-full bg-amber-50 px-2 py-0.5 text-amber-800"
                    : "rounded-full bg-rose-50 px-2 py-0.5 text-rose-700"
                }
              >
                {resource.enrichment_status}
              </span>
            )}
          </div>

          {editing ? (
            <div className="mt-3">
              <Label htmlFor="title">Title</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1.5 font-display text-xl"
              />
            </div>
          ) : (
            <h1 className="mt-3 font-display text-3xl leading-tight">
              {enr?.title ?? "Untitled memory"}
            </h1>
          )}
        </header>

        {/* Body */}
        <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="md:col-span-2 space-y-5">
            {resource.kind === "text" && (
              <Field label="Note">
                {editing ? (
                  <Textarea
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    rows={8}
                    maxLength={8000}
                  />
                ) : (
                  <p className="whitespace-pre-wrap text-sm leading-relaxed">
                    {resource.raw_text ?? "—"}
                  </p>
                )}
              </Field>
            )}

            <Field label="Summary">
              {editing ? (
                <Textarea
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  rows={4}
                  maxLength={2000}
                />
              ) : (
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
                  {enr?.summary ?? "—"}
                </p>
              )}
            </Field>

            {enr?.ocr_text && (
              <Field label="OCR text">
                <p className="whitespace-pre-wrap rounded-md bg-secondary/60 p-3 font-mono text-xs">
                  {enr.ocr_text}
                </p>
              </Field>
            )}

            <Field
              label={
                <>
                  <TagIcon className="mr-1 inline h-3.5 w-3.5" />
                  Tags
                </>
              }
            >
              {editing ? (
                <ChipInput values={tags} onChange={setTags} placeholder="Add tag" />
              ) : tags.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {(enr?.tags ?? []).map((t) => (
                    <span
                      key={t}
                      className="rounded-full bg-secondary px-2.5 py-1 text-xs text-secondary-foreground"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">—</p>
              )}
            </Field>

            <Field
              label={
                <>
                  <Users className="mr-1 inline h-3.5 w-3.5" />
                  People AI detected
                </>
              }
            >
              {editing ? (
                <ChipInput values={people} onChange={setPeople} placeholder="Add person" />
              ) : (enr?.people ?? []).length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {(enr?.people ?? []).map((p) => (
                    <span key={p} className="rounded-full bg-secondary px-2.5 py-1 text-xs">
                      {p}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">—</p>
              )}
            </Field>

            <Field label="Tagged trip members">
              {editing ? (
                <MemberTagger
                  members={trip.members}
                  selected={taggedMemberIds}
                  onChange={setTaggedMemberIds}
                />
              ) : taggedMemberIds.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {trip.members
                    .filter((m) => taggedMemberIds.includes(m.id))
                    .map((m) => (
                      <span
                        key={m.id}
                        className="inline-flex items-center gap-1.5 rounded-full bg-secondary py-1 pl-1 pr-3 text-xs font-medium"
                      >
                        <span className="grid h-5 w-5 place-items-center rounded-full bg-gradient-primary text-[10px] font-bold text-white">
                          {(m.display_name[0] ?? "?").toUpperCase()}
                        </span>
                        {m.display_name}
                      </span>
                    ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">—</p>
              )}
            </Field>
          </div>

          <aside className="space-y-4">
            <SideField
              icon={MapPin}
              label="Place"
              editing={editing}
              renderRead={() => <p className="text-sm">{enr?.place_name ?? enr?.city ?? "—"}</p>}
              renderEdit={() => (
                <div className="space-y-2">
                  <Input
                    placeholder="Place name"
                    value={placeName}
                    onChange={(e) => setPlaceName(e.target.value)}
                  />
                  <Input
                    placeholder="City"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                  />
                </div>
              )}
            />
            <SideField
              icon={Heart}
              label="Mood"
              editing={editing}
              renderRead={() => <p className="text-sm">{enr?.mood ?? "—"}</p>}
              renderEdit={() => (
                <Input
                  placeholder="e.g. nostalgic"
                  value={mood}
                  onChange={(e) => setMood(e.target.value)}
                />
              )}
            />
            <SideField
              icon={CloudSun}
              label="Weather"
              editing={false}
              renderRead={() => (
                <p className="text-sm">
                  {enr?.weather_json
                    ? `${enr.weather_json.summary}${
                        typeof enr.weather_json.temperature_c === "number"
                          ? `, ${enr.weather_json.temperature_c}°C`
                          : ""
                      }`
                    : "—"}
                </p>
              )}
              renderEdit={() => null}
            />
            <SideField
              icon={MapPin}
              label="GPS"
              editing={false}
              renderRead={() => (
                <p className="text-xs tabular-nums text-muted-foreground">
                  {typeof resource.lat === "number" && typeof resource.lng === "number"
                    ? `${resource.lat.toFixed(5)}, ${resource.lng.toFixed(5)}`
                    : "—"}
                </p>
              )}
              renderEdit={() => null}
            />
          </aside>
        </div>
      </div>

      <AlertDialog
        open={confirmDelete}
        onOpenChange={(open) => !open && !deleting && setConfirmDelete(false)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this memory?</AlertDialogTitle>
            <AlertDialogDescription>
              {enr?.title ?? "This memory"} will be removed permanently, including its file and
              enrichment. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void doDelete();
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

function Field({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

function SideField({
  icon: Icon,
  label,
  editing,
  renderRead,
  renderEdit,
}: {
  icon: typeof MapPin;
  label: string;
  editing: boolean;
  renderRead: () => React.ReactNode;
  renderEdit: () => React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-3 shadow-soft">
      <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
        <Icon className="h-3 w-3" />
        {label}
      </p>
      <div className="mt-1.5">{editing ? renderEdit() : renderRead()}</div>
    </div>
  );
}
