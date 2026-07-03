import { useState } from "react";
import { useQueryClient, useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { useTranslation } from "@/lib/i18n";
import {
  Camera,
  Mic,
  NotebookPen,
  ScanLine,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { listRecentResources, retryEnrichmentFn } from "@/lib/enrichment.functions";
import { Button } from "@/components/ui/button";

export const recentResourcesQuery = (tripId: string) =>
  queryOptions({
    queryKey: ["recent_resources", tripId],
    queryFn: () => listRecentResources({ data: { tripId } }),
    refetchInterval: (q) => {
      const data = q.state.data;
      const anyPending = Array.isArray(data)
        ? data.some((r) => r.enrichment_status === "pending")
        : false;
      return anyPending ? 3000 : false;
    },
  });

export function RecentCaptures({ tripId }: { tripId: string }) {
  const { data: items } = useSuspenseQuery(recentResourcesQuery(tripId));
  const { t } = useTranslation();

  if (items.length === 0) return null;

  return (
    <section className="mt-7">
      <h2 className="font-display text-base">{t("trip.recentCaptures")}</h2>
      <ul className="mt-3 space-y-2">
        {items.map((r) => (
          <RecentItem key={r.id} item={r} tripId={tripId} />
        ))}
      </ul>
    </section>
  );
}

function RecentItem({
  item,
  tripId,
}: {
  item: Awaited<ReturnType<typeof listRecentResources>>[number];
  tripId: string;
}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const [retrying, setRetrying] = useState(false);

  const Icon =
    item.kind === "voice"
      ? Mic
      : item.kind === "text"
        ? NotebookPen
        : item.sub_type === "screenshot"
          ? ScanLine
          : Camera;

  async function retry() {
    setRetrying(true);
    try {
      const res = await retryEnrichmentFn({ data: { resourceId: item.id } });
      if (!res.ok) toast.error(res.error);
      else toast.success(t("resource.retryEnrichment"));
      await queryClient.invalidateQueries({ queryKey: ["recent_resources", tripId] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Retry failed");
    } finally {
      setRetrying(false);
    }
  }

  return (
    <li className="relative rounded-2xl border border-border bg-card shadow-soft transition-colors hover:bg-secondary/40">
      <Link
        to="/trips/$tripId/resources/$resourceId"
        params={{ tripId, resourceId: item.id }}
        className="flex items-center gap-3 p-3 pr-24"
      >
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
          <Icon className="h-4 w-4" strokeWidth={2} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-sm">
            {item.title ?? (
              <span className="text-muted-foreground italic">
                {item.enrichment_status === "pending" ? t("resource.enriching") : "—"}
              </span>
            )}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {item.city ? `${item.city} · ` : ""}
            {new Date(item.captured_at).toLocaleString(undefined, {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            })}
          </p>
        </div>
      </Link>
      <div className="absolute right-3 top-1/2 -translate-y-1/2">
        <StatusBadge
          status={item.enrichment_status}
          error={item.enrichment_error}
          retrying={retrying}
          onRetry={retry}
        />
      </div>
    </li>
  );
}

function StatusBadge({
  status,
  error,
  retrying,
  onRetry,
}: {
  status: "pending" | "succeeded" | "failed";
  error: string | null;
  retrying: boolean;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  if (status === "succeeded") {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-emerald-600">
        <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2.4} />
        {t("status.ready", { defaultValue: "Ready" })}
      </span>
    );
  }
  if (status === "pending") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-primary">
        <span className="h-2 w-2 rounded-full bg-primary animate-capsul-pulse" />
        {t("status.enriching", { defaultValue: "Enriching" })}
      </span>
    );
  }
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() =>
          toast.error(error || t("resource.enrichmentFailed"), {
            description: error ? undefined : t("resource.enrichmentFailed"),
            duration: 8000,
          })
        }
        className="inline-flex items-center gap-1 rounded text-xs text-destructive underline-offset-2 hover:underline"
        aria-label={error ?? t("resource.enrichmentFailed")}
      >
        <AlertCircle className="h-3.5 w-3.5" />
        {t("status.failed", { defaultValue: "Failed" })}
      </button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-6 px-2 text-[10px] font-semibold text-primary"
        onClick={onRetry}
        disabled={retrying}
      >
        {retrying ? (
          <Loader2 className="mr-1 h-3 w-3 animate-spin" />
        ) : (
          <RefreshCw className="mr-1 h-3 w-3" />
        )}
        {t("common.retry")}
      </Button>
    </div>
  );
}
