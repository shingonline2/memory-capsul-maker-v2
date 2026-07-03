import { createFileRoute, notFound, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { useTranslation } from "@/lib/i18n";
import { Camera, Loader2 } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ChipInput } from "@/components/chip-input";
import { MembersEditor, type MemberDraft } from "@/components/members-editor";
import { getTrip, updateTrip } from "@/lib/trips.functions";
import { getMemberAvatarUrls, uploadMemberAvatar } from "@/lib/members.functions";

const tripQuery = (tripId: string) =>
  queryOptions({
    queryKey: ["trip", tripId],
    queryFn: () => getTrip({ data: { tripId } }),
  });

const avatarsQuery = (tripId: string) =>
  queryOptions({
    queryKey: ["member_avatars", tripId],
    queryFn: () => getMemberAvatarUrls({ data: { tripId } }),
  });

export const Route = createFileRoute("/_authenticated/trips/$tripId/edit")({
  loader: async ({ context, params }) => {
    const trip = await context.queryClient.ensureQueryData(tripQuery(params.tripId));
    if (!trip) throw notFound();
    await context.queryClient.ensureQueryData(avatarsQuery(params.tripId));
    return trip;
  },
  component: EditTrip,
  notFoundComponent: () => (
    <AppShell back={{ to: "/trips" }}>
      <p className="px-6 pt-24 font-display text-2xl">Trip not found.</p>
    </AppShell>
  ),
  errorComponent: ({ error }) => (
    <AppShell back={{ to: "/trips" }}>
      <p className="px-6 pt-24 text-sm text-destructive">{error.message}</p>
    </AppShell>
  ),
});

function EditTrip() {
  const { user } = Route.useRouteContext();
  const { tripId } = Route.useParams();
  const { data: trip } = useSuspenseQuery(tripQuery(tripId));
  const { data: avatars } = useSuspenseQuery(avatarsQuery(tripId));
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { t } = useTranslation();

  const [title, setTitle] = useState(trip!.title);
  const [startDate, setStartDate] = useState(trip!.start_date);
  const [endDate, setEndDate] = useState(trip!.end_date);
  const [cities, setCities] = useState<string[]>(trip!.cities);
  const [members, setMembers] = useState<MemberDraft[]>(
    trip!.members.map((m) => ({
      name: m.display_name,
      relationship: m.relationship ?? "",
    })),
  );
  const [language, setLanguage] = useState<"en" | "zh-Hant">(trip!.default_language ?? "en");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const cleanMembers = members
        .filter((m) => m.name.trim().length > 0)
        .map((m) => ({ name: m.name.trim(), relationship: m.relationship.trim() }));
      await updateTrip({
        data: {
          tripId,
          title,
          startDate,
          endDate,
          cities,
          members: cleanMembers,
          defaultLanguage: language,
        },
      });
      await queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
      await queryClient.invalidateQueries({ queryKey: ["trips"] });
      toast.success("Saved");
      await navigate({ to: "/trips/$tripId", params: { tripId } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell email={user.email} back={{ to: `/trips/${tripId}` }} tripId={tripId}>
      <div className="px-6 pt-[max(env(safe-area-inset-top),4.5rem)] lg:pt-0">
        <p className="font-display text-xs font-semibold uppercase tracking-[0.25em] text-primary">
          {t("trip.editHeader")}
        </p>
        <h1 className="mt-1 font-display text-3xl">{trip!.title}</h1>

        <form onSubmit={submit} className="mt-8 space-y-5">
          <div>
            <Label htmlFor="title">{t("trip.title")}</Label>
            <Input
              id="title"
              required
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1.5"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="start">{t("trip.start")}</Label>
              <Input
                id="start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1.5 w-full"
              />
            </div>
            <div>
              <Label htmlFor="end">{t("trip.end")}</Label>
              <Input
                id="end"
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1.5 w-full"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="language">{t("trip.defaultLanguage")}</Label>
            <select
              id="language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as "en" | "zh-Hant")}
              className="mt-1.5 flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <option value="en">English</option>
              <option value="zh-Hant">繁體中文</option>
            </select>
            <p className="mt-1.5 text-xs text-muted-foreground">{t("trip.defaultLanguageHint")}</p>
          </div>

          <div>
            <Label>{t("trip.cities")}</Label>
            <div className="mt-1.5">
              <ChipInput
                values={cities}
                onChange={setCities}
                placeholder={t("trip.citiesPlaceholder")}
                max={10}
              />
            </div>
          </div>

          <div>
            <Label>{t("trip.members")}</Label>
            <p className="mt-1 mb-2 text-xs text-muted-foreground">{t("trip.membersHint")}</p>
            <MembersEditor values={members} onChange={setMembers} max={20} />
          </div>

          {trip!.members.length > 0 && (
            <div>
              <Label>{t("trip.profilePhotos")}</Label>
              <p className="mt-1 text-xs text-muted-foreground">{t("trip.profilePhotosHint")}</p>
              <ul className="mt-3 space-y-2">
                {trip!.members.map((m) => (
                  <MemberAvatarRow
                    key={m.id}
                    tripId={tripId}
                    memberId={m.id}
                    name={m.display_name}
                    currentUrl={avatars[m.id] ?? null}
                  />
                ))}
              </ul>
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <Button
              type="submit"
              disabled={busy}
              className="flex-1 bg-gradient-primary text-white shadow-glow hover:opacity-95"
              size="lg"
            >
              {busy ? t("common.saving") : t("trip.saveChanges")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => navigate({ to: "/trips/$tripId", params: { tripId } })}
            >
              {t("common.cancel")}
            </Button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}

function MemberAvatarRow({
  tripId,
  memberId,
  name,
  currentUrl,
}: {
  tripId: string;
  memberId: string;
  name: string;
  currentUrl: string | null;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(currentUrl);
  const queryClient = useQueryClient();
  const { t } = useTranslation();

  async function onPick(file: File) {
    if (file.size > 2_500_000) {
      toast.error("Image must be under 2.5 MB");
      return;
    }
    setBusy(true);
    try {
      const dataUrl = await readAsDataURL(file);
      const res = await uploadMemberAvatar({
        data: { tripId, memberId, dataUrl },
      });
      setPreviewUrl(res.url);
      await queryClient.invalidateQueries({ queryKey: ["member_avatars", tripId] });
      toast.success(`Photo set for ${name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-soft">
      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full bg-secondary">
        {previewUrl ? (
          <img src={previewUrl} alt={name} className="h-full w-full object-cover" />
        ) : (
          <span className="grid h-full w-full place-items-center bg-gradient-primary text-sm font-bold text-white">
            {(name[0] ?? "?").toUpperCase()}
          </span>
        )}
        {busy && (
          <span className="absolute inset-0 grid place-items-center bg-background/70">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
          </span>
        )}
      </div>
      <span className="flex-1 truncate text-sm font-medium">{name}</span>
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void onPick(f);
          e.currentTarget.value = "";
        }}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => fileRef.current?.click()}
        disabled={busy}
      >
        <Camera className="mr-1.5 h-3.5 w-3.5" />
        {previewUrl ? t("common.change") : t("common.add")}
      </Button>
    </li>
  );
}

function readAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(r.error);
    r.onload = () => resolve(String(r.result));
    r.readAsDataURL(file);
  });
}
