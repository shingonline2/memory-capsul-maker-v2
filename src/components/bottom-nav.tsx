import { Link, useRouterState } from "@tanstack/react-router";
import { useTranslation } from "@/lib/i18n";
import { Home, FolderOpen, BookOpen, MoreHorizontal, Plus, Camera } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Persistent mobile + tablet tab bar (≤lg). Context-aware: when a `tripId`
 * is provided, the Capture FAB deep-links into that trip's capture flow and
 * Library/Chapters link into the trip; otherwise the FAB links to "New
 * trip" and trip-specific tabs are disabled.
 */
export function BottomNav({ tripId }: { tripId?: string }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { t } = useTranslation();
  const isHome = pathname === "/trips" || pathname.startsWith("/trips/");

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-30 bg-background pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.18)] lg:hidden"
    >
      <div className="mx-auto flex w-full max-w-md items-end justify-between gap-1 border-t border-border/60 px-4 pb-3 pt-2 sm:max-w-xl">
        <TabItem
          icon={Home}
          label={t("nav.home")}
          to="/trips"
          active={
            isHome &&
            !pathname.includes("/capture") &&
            !pathname.includes("/library") &&
            !pathname.includes("/chapters") &&
            !pathname.includes("/resources/")
          }
        />
        {tripId ? (
          <TabLink
            icon={FolderOpen}
            label={t("nav.library")}
            to={`/trips/${tripId}/library`}
            active={pathname.endsWith("/library")}
          />
        ) : (
          <TabItemDisabled icon={FolderOpen} label={t("nav.library")} />
        )}

        <FabCapture tripId={tripId} />

        {tripId ? (
          <TabLink
            icon={BookOpen}
            label={t("nav.chapters")}
            to={`/trips/${tripId}/chapters`}
            active={pathname.includes("/chapters")}
          />
        ) : (
          <TabItemDisabled icon={BookOpen} label={t("nav.chapters")} />
        )}
        <TabItemDisabled icon={MoreHorizontal} label={t("nav.more")} />
      </div>
    </nav>
  );
}

function TabLink({
  icon: Icon,
  label,
  to,
  active,
}: {
  icon: typeof Home;
  label: string;
  to: string;
  active: boolean;
}) {
  return (
    <Link
      to={to as "/trips"}
      className={cn(
        "flex w-14 flex-col items-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-medium transition-colors",
        active ? "text-primary" : "text-muted-foreground hover:text-foreground",
      )}
    >
      <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.8} />
      <span>{label}</span>
    </Link>
  );
}

function TabItem({
  icon: Icon,
  label,
  to,
  active,
}: {
  icon: typeof Home;
  label: string;
  to: "/trips";
  active: boolean;
}) {
  return (
    <Link
      to={to}
      className={cn(
        "flex w-14 flex-col items-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-medium transition-colors",
        active ? "text-primary" : "text-muted-foreground hover:text-foreground",
      )}
    >
      <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.8} />
      <span>{label}</span>
    </Link>
  );
}

function TabItemDisabled({ icon: Icon, label }: { icon: typeof Home; label: string }) {
  return (
    <button
      type="button"
      disabled
      aria-disabled
      className="flex w-14 cursor-not-allowed flex-col items-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-medium text-muted-foreground/50"
    >
      <Icon className="h-5 w-5" strokeWidth={1.8} />
      <span>{label}</span>
    </button>
  );
}

function FabCapture({ tripId }: { tripId?: string }) {
  if (tripId) {
    return (
      <Link
        to="/trips/$tripId/capture"
        params={{ tripId }}
        aria-label="Capture memory"
        className="-mt-6 grid h-14 w-14 place-items-center rounded-full bg-gradient-capture text-white shadow-glow transition-transform active:scale-95"
      >
        <Camera className="h-6 w-6" strokeWidth={2.2} />
      </Link>
    );
  }
  return (
    <Link
      to="/trips/new"
      aria-label="New trip"
      className="-mt-6 grid h-14 w-14 place-items-center rounded-full bg-gradient-capture text-white shadow-glow transition-transform active:scale-95"
    >
      <Plus className="h-6 w-6" strokeWidth={2.4} />
    </Link>
  );
}
