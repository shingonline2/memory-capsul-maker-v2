import { ReactNode } from "react";
import { Link, useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "@/lib/i18n";
import {
  ChevronLeft,
  LogOut,
  MoreHorizontal,
  Home,
  FolderOpen,
  BookOpen,
  Camera,
  Plus,
  Languages,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuPortal,
} from "@/components/ui/dropdown-menu";
import { BottomNav } from "@/components/bottom-nav";
import { cn } from "@/lib/utils";
import { setAppLanguage, type AppLanguage } from "@/lib/i18n";

const LANGS: { code: AppLanguage; label: string }[] = [
  { code: "en", label: "English" },
  { code: "zh-Hant", label: "繁體中文" },
];

export function AppShell({
  children,
  email,
  back,
  tripId,
  tabBar = true,
  topAffordances = true,
  headerAction,
}: {
  children: ReactNode;
  email?: string | null;
  back?: { to: string; label?: string };
  tripId?: string;
  tabBar?: boolean;
  topAffordances?: boolean;
  /**
   * Route-level top-right action (e.g. chapter "Edit"). Rendered next to
   * the `⋯` account menu on mobile and on the right of the Back-pill row
   * on desktop. Routes MUST use this slot instead of absolutely-positioned
   * pills — see PRD D11. Plan 12.
   */
  headerAction?: ReactNode;
}) {
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t, i18n } = useTranslation();

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    router.invalidate();
    await navigate({ to: "/auth", replace: true });
  }

  const currentLang = (i18n.resolvedLanguage ?? i18n.language ?? "en") as AppLanguage;

  return (
    <div className="min-h-screen w-full bg-background lg:flex">
      {/* Sidebar — lg+ only */}
      <Sidebar email={email} tripId={tripId} onSignOut={signOut} />

      <div className="relative mx-auto w-full flex-1 lg:px-8 lg:pt-6">
        {topAffordances && (back || email || headerAction) && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),0.75rem)] lg:hidden">
            {back ? (
              <button
                type="button"
                onClick={() => router.navigate({ href: back.to })}
                aria-label={back.label ?? t("common.back")}
                className="pointer-events-auto grid h-9 w-9 place-items-center rounded-full bg-background/85 text-foreground shadow-soft backdrop-blur transition-colors hover:bg-background"
              >
                <ChevronLeft className="h-5 w-5" strokeWidth={2.2} />
              </button>
            ) : (
              <span />
            )}
            <div className="pointer-events-auto flex items-center gap-2">
              {headerAction}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="pointer-events-auto h-9 w-9 rounded-full bg-background/85 text-foreground shadow-soft backdrop-blur hover:bg-background"
                    aria-label={t("nav.account")}
                  >
                    <MoreHorizontal className="h-5 w-5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  {email && (
                    <>
                      <DropdownMenuItem disabled className="text-xs text-muted-foreground">
                        {email}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                    </>
                  )}

                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>
                      <Languages className="mr-2 h-4 w-4" />
                      {t("common.language")}
                    </DropdownMenuSubTrigger>
                    <DropdownMenuPortal>
                      <DropdownMenuSubContent>
                        {LANGS.map((l) => (
                          <DropdownMenuItem
                            key={l.code}
                            onClick={() => setAppLanguage(l.code)}
                            className={cn(l.code === currentLang && "font-semibold text-primary")}
                          >
                            {l.label}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuSubContent>
                    </DropdownMenuPortal>
                  </DropdownMenuSub>

                  {email && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={signOut}>
                        <LogOut className="mr-2 h-4 w-4" />
                        {t("nav.signOut")}
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        )}

        {(back || headerAction) && (
          <div className="mb-4 hidden items-center justify-between gap-3 lg:flex">
            {back ? (
              <button
                type="button"
                onClick={() => router.navigate({ href: back.to })}
                className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-sm font-medium text-muted-foreground shadow-soft transition-colors hover:text-foreground"
              >
                <ChevronLeft className="h-4 w-4" />
                {back.label ?? t("common.back")}
              </button>
            ) : (
              <span />
            )}
            {headerAction && <div className="flex items-center gap-2">{headerAction}</div>}
          </div>
        )}

        <main className={cn(tabBar ? "pb-28" : "pb-6", "lg:pb-12")}>{children}</main>
      </div>

      {tabBar && (
        <div className="lg:hidden">
          <BottomNav tripId={tripId} />
        </div>
      )}
    </div>
  );
}

function Sidebar({
  email,
  tripId,
  onSignOut,
}: {
  email?: string | null;
  tripId?: string;
  onSignOut: () => void;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { t, i18n } = useTranslation();

  const currentLang = (i18n.resolvedLanguage ?? i18n.language ?? "en") as "en" | "zh-Hant";

  const items = [
    {
      to: "/trips",
      label: t("nav.home"),
      icon: Home,
      match: (p: string) =>
        p === "/trips" ||
        (p.startsWith("/trips/") &&
          !p.includes("/library") &&
          !p.includes("/chapters") &&
          !p.includes("/capture") &&
          !p.includes("/resources/")),
    },
    ...(tripId
      ? [
          {
            to: `/trips/${tripId}/library`,
            label: t("nav.library"),
            icon: FolderOpen,
            match: (p: string) => p.endsWith("/library"),
          },
          {
            to: `/trips/${tripId}/chapters`,
            label: t("nav.chapters"),
            icon: BookOpen,
            match: (p: string) => p.includes("/chapters"),
          },
        ]
      : []),
  ];

  const captureTo = tripId ? `/trips/${tripId}/capture` : "/trips/new";
  const captureLabel = tripId ? t("nav.capture") : t("nav.newTrip");

  return (
    <aside className="hidden w-64 shrink-0 flex-col gap-1 border-r border-border/60 bg-card/40 p-5 lg:flex">
      <Link to="/trips" className="mb-6 inline-block">
        <span className="block font-script text-4xl leading-none text-foreground">Memory</span>
        <span className="block font-script text-4xl leading-none text-foreground">Capsul</span>
      </Link>

      <Link
        to={captureTo as "/trips/new"}
        className="mb-4 flex items-center justify-center gap-2 rounded-2xl bg-gradient-capture px-4 py-3 text-sm font-semibold text-white shadow-glow transition-transform active:scale-[0.98]"
      >
        {tripId ? <Camera className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
        {captureLabel}
      </Link>

      <nav aria-label="Primary" className="flex flex-col gap-1">
        {items.map((it) => {
          const active = it.match(pathname);
          return (
            <Link
              key={it.to}
              to={it.to as "/trips"}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                active
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground",
              )}
            >
              <it.icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.8} />
              {it.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto flex flex-col gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex w-full items-center gap-3 rounded-xl bg-secondary px-3 py-2.5 text-left text-sm font-medium text-foreground transition-colors hover:bg-secondary/80"
            >
              <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-primary text-xs font-bold text-white">
                {(email?.[0] ?? "U").toUpperCase()}
              </span>
              <span className="min-w-0 flex-1 truncate text-xs">{email || t("nav.account")}</span>
              <MoreHorizontal className="h-4 w-4 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <Languages className="mr-2 h-4 w-4" />
                {t("common.language")}
              </DropdownMenuSubTrigger>
              <DropdownMenuPortal>
                <DropdownMenuSubContent>
                  {LANGS.map((l) => (
                    <DropdownMenuItem
                      key={l.code}
                      onClick={() => setAppLanguage(l.code)}
                      className={cn(l.code === currentLang && "font-semibold text-primary")}
                    >
                      {l.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuPortal>
            </DropdownMenuSub>
            {email && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onSignOut}>
                  <LogOut className="mr-2 h-4 w-4" />
                  {t("nav.signOut")}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </aside>
  );
}
