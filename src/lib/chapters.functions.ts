import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { ChapterSpec } from "./chapters.server";

const generateInput = z.object({
  tripId: z.string().uuid(),
  resourceIds: z.array(z.string().uuid()).min(1).max(80),
  mode: z.enum(["grounded_story", "magazine_style"]).default("magazine_style"),
});

/** Generate a chapter from a frozen resource selection. Owner-only. */
export const generateChapterFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => generateInput.parse(input))
  .handler(async ({ data, context }) => {
    // Owner check
    const { data: trip, error } = await context.supabase
      .from("trips")
      .select("id")
      .eq("id", data.tripId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!trip) throw new Error("Trip not found");

    // Refuse if any selected resource is still pending or doesn't belong to caller
    const { data: rs, error: rErr } = await context.supabase
      .from("resources")
      .select("id, enrichment_status")
      .in("id", data.resourceIds);
    if (rErr) throw new Error(rErr.message);
    if ((rs?.length ?? 0) !== data.resourceIds.length) {
      throw new Error("Some resources are missing or not yours");
    }
    const pending = rs!.filter((r) => r.enrichment_status === "pending");
    if (pending.length > 0) {
      throw new Error(`${pending.length} memories are still enriching`);
    }

    const { generateChapter } = await import("./chapters.server");
    const chapterId = await generateChapter({
      tripId: data.tripId,
      ownerId: context.userId,
      resourceIds: data.resourceIds,
      mode: data.mode,
    });
    return { id: chapterId };
  });

/** Owner-only chapter delete. RLS scopes to owner. */
export const deleteChapter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ chapterId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("chapters").delete().eq("id", data.chapterId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Patch the editable surface of a chapter: title, subtitle, day summaries. */
export const updateChapter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        chapterId: z.string().uuid(),
        title: z.string().min(1).max(200),
        subtitle: z.string().max(2000).nullable(),
        daySummaries: z.array(z.object({ date: z.string(), summary: z.string().max(2000) })),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("chapters")
      .select("spec_json")
      .eq("id", data.chapterId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Chapter not found");

    const spec = row.spec_json as unknown as ChapterSpec;
    const byDate = new Map(data.daySummaries.map((d) => [d.date, d.summary]));
    const nextSpec: ChapterSpec = {
      ...spec,
      title: data.title,
      subtitle: data.subtitle ?? spec.subtitle ?? null,
      days: spec.days.map((d) => ({
        ...d,
        summary: byDate.get(d.date) ?? d.summary,
      })),
    };

    const { error: upErr } = await context.supabase
      .from("chapters")
      .update({
        title: data.title,
        spec_json: nextSpec as never,
      })
      .eq("id", data.chapterId);
    if (upErr) throw new Error(upErr.message);
    return { ok: true };
  });

export type ChapterSummary = {
  id: string;
  title: string;
  cover_url: string | null;
  created_at: string;
  resource_count: number;
  day_count: number;
};

export const listChapters = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ tripId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<ChapterSummary[]> => {
    const { data: rows, error } = await context.supabase
      .from("chapters")
      .select("id, title, cover_url, created_at, resource_ids, spec_json")
      .eq("trip_id", data.tripId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (rows ?? []).map((c) => {
      const spec = c.spec_json as unknown as ChapterSpec | null;
      return {
        id: c.id,
        title: c.title,
        cover_url: c.cover_url,
        created_at: c.created_at,
        resource_count: (c.resource_ids ?? []).length,
        day_count: spec?.days?.length ?? 0,
      };
    });
  });

export type ChapterDetail = {
  id: string;
  trip_id: string;
  title: string;
  cover_url: string | null;
  created_at: string;
  spec: ChapterSpec;
};

export const getChapter = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ chapterId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<ChapterDetail | null> => {
    const { data: row, error } = await context.supabase
      .from("chapters")
      .select("id, trip_id, title, cover_url, created_at, spec_json")
      .eq("id", data.chapterId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) return null;
    return {
      id: row.id,
      trip_id: row.trip_id,
      title: row.title,
      cover_url: row.cover_url,
      created_at: row.created_at,
      spec: row.spec_json as unknown as ChapterSpec,
    };
  });
