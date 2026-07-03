import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const resourceIdInput = z.object({ resourceId: z.string().uuid() });

/**
 * Owner-gated: verifies the caller owns the resource, then runs the
 * enrichment orchestrator inline. The client may call this without
 * awaiting — Cloudflare Workers keep the request alive after the
 * client disconnects, so enrichment completes regardless.
 *
 * On success: resource flips to `succeeded`, enrichment row written.
 * On failure: resource flips to `failed` with `enrichment_error`;
 * caller surfaces a Retry button (PRD D5).
 */
export const enrichResourceFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => resourceIdInput.parse(input))
  .handler(async ({ data, context }) => {
    // Ownership check via RLS-scoped select — fails for unowned rows.
    const { data: own, error } = await context.supabase
      .from("resources")
      .select("id")
      .eq("id", data.resourceId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!own) throw new Error("Resource not found");

    // Lazy import so the server-only module never leaks into client chunks.
    const { enrichResource } = await import("./enrichment.server");
    try {
      await enrichResource(data.resourceId);
      return { ok: true as const };
    } catch (err) {
      // Status is already flipped to 'failed' inside enrichResource.
      return {
        ok: false as const,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  });

/**
 * Resets a failed resource and re-runs enrichment. Owner-gated.
 */
export const retryEnrichmentFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => resourceIdInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: own, error } = await context.supabase
      .from("resources")
      .select("id, enrichment_status")
      .eq("id", data.resourceId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!own) throw new Error("Resource not found");

    await context.supabase
      .from("resources")
      .update({ enrichment_status: "pending", enrichment_error: null })
      .eq("id", data.resourceId);

    const { enrichResource } = await import("./enrichment.server");
    try {
      await enrichResource(data.resourceId);
      return { ok: true as const };
    } catch (err) {
      return {
        ok: false as const,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  });

/**
 * Recent captures for a trip — feeds the trip-home "Recent" strip so the
 * user sees enrichment progress without opening Library (Phase 5).
 */
export const listRecentResources = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({ tripId: z.string().uuid(), limit: z.number().int().min(1).max(20).default(6) })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("resources")
      .select(
        "id, kind, sub_type, captured_at, enrichment_status, enrichment_error, storage_path, resource_enrichments(title, summary, city)",
      )
      .eq("trip_id", data.tripId)
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (error) throw new Error(error.message);
    return (rows ?? []).map((r) => {
      const enr = Array.isArray(r.resource_enrichments)
        ? r.resource_enrichments[0]
        : r.resource_enrichments;
      return {
        id: r.id,
        kind: r.kind,
        sub_type: r.sub_type,
        captured_at: r.captured_at,
        enrichment_status: r.enrichment_status,
        enrichment_error: r.enrichment_error,
        title: enr?.title ?? null,
        summary: enr?.summary ?? null,
        city: enr?.city ?? null,
      };
    });
  });
