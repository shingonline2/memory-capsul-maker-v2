import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { useTranslation } from "@/lib/i18n";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ChipInput } from "@/components/chip-input";
import { MembersEditor, type MemberDraft } from "@/components/members-editor";
import { createTrip } from "@/lib/trips.functions";

export const Route = createFileRoute("/_authenticated/trips/new")({
  component: NewTrip,
});

function NewTrip() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [title, setTitle] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [cities, setCities] = useState<string[]>([]);
  const [members, setMembers] = useState<MemberDraft[]>([]);
  const [language, setLanguage] = useState<"en" | "zh-Hant">("en");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const cleanMembers = members
        .filter((m) => m.name.trim().length > 0)
        .map((m) => ({ name: m.name.trim(), relationship: m.relationship.trim() }));
      const { id } = await createTrip({
        data: {
          title,
          startDate,
          endDate,
          cities,
          members: cleanMembers,
          defaultLanguage: language,
        },
      });
      toast.success("Trip created");
      await navigate({ to: "/trips/$tripId", params: { tripId: id } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create trip");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell email={user.email} back={{ to: "/trips" }}>
      <div className="px-6 pt-[max(env(safe-area-inset-top),4.5rem)] lg:pt-0">
        <p className="font-display text-xs font-semibold uppercase tracking-[0.25em] text-primary">
          {t("trip.newHeader")}
        </p>
        <h1 className="mt-1 font-display text-3xl">{t("trip.newTitle")}</h1>

        <form onSubmit={submit} className="mt-8 space-y-5">
          <div>
            <Label htmlFor="title">{t("trip.title")}</Label>
            <Input
              id="title"
              required
              maxLength={80}
              placeholder={t("trip.titlePlaceholder")}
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
            <Label htmlFor="cities">{t("trip.cities")}</Label>
            <div className="mt-1.5">
              <ChipInput
                id="cities"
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

          <div className="flex gap-2 pt-2">
            <Button
              type="submit"
              disabled={busy}
              className="flex-1 bg-gradient-primary text-white shadow-glow hover:opacity-95"
              size="lg"
            >
              {busy ? t("trip.creating") : t("trip.create")}
            </Button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}
