import { useTranslation } from "@/lib/i18n";
import { Languages } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { setAppLanguage, type AppLanguage } from "@/lib/i18n";

const LANGS: { code: AppLanguage; label: string }[] = [
  { code: "en", label: "English" },
  { code: "zh-Hant", label: "繁體中文" },
];

export function LanguageSwitcher({ variant = "icon" }: { variant?: "icon" | "inline" }) {
  const { i18n } = useTranslation();
  const current = (i18n.resolvedLanguage ?? i18n.language ?? "en") as AppLanguage;
  const currentLabel = LANGS.find((l) => l.code === current)?.label ?? "English";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Switch language"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors",
            variant === "icon"
              ? "bg-background/85 text-foreground shadow-soft backdrop-blur hover:bg-background"
              : "bg-secondary text-muted-foreground hover:text-foreground",
          )}
        >
          <Languages className="h-3.5 w-3.5" strokeWidth={2} />
          <span className="hidden sm:inline">{currentLabel}</span>
          <span className="sm:hidden">{current === "zh-Hant" ? "中" : "EN"}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        {LANGS.map((l) => (
          <DropdownMenuItem
            key={l.code}
            onClick={() => setAppLanguage(l.code)}
            className={cn(l.code === current && "font-semibold text-primary")}
          >
            {l.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
