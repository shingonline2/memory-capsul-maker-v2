import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const BUCKET = "resources";

const kindEnum = z.enum(["photo", "voice", "text"]);
const subTypeEnum = z.enum(["photo", "receipt", "ticket", "screenshot"]);
const tagEnum = z.enum([
  "food",
  "attraction",
  "transport",
  "shopping",
  "hotel",
  "nature",
  "people",
  "art",
  "other",
]);
const moodEnum = z.enum([
  "joyful",
  "calm",
  "excited",
  "neutral",
  "tired",
  "melancholy",
  "wonder",
  "stressed",
]);

const listInput = z.object({
  tripId: z.string().uuid(),
  filters: z
    .object({
      day: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
      kinds: z.array(kindEnum).optional(),
      subTypes: z.array(subTypeEnum).optional(),
      tags: z.array(tagEnum).optional(),
      moods: z.array(moodEnum).optional(),
      city: z.string().min(1).max(80).optional(),
      memberId: z.string().uuid().optional(),
    })
    .default({}),
  cursor: z.string().datetime().optional(),
  pageSize: z.number().int().min(1).max(100).default(50),
});

export type ResourceListItem = {
  id: string;
  kind: "photo" | "voice" | "text";
  sub_type: string | null;
  storage_path: string | null;
  captured_at: string;
  lat: number | null;
  lng: number | null;
  enrichment_status: "pending" | "succeeded" | "failed";
  enrichment_error: string | null;
  thumb_url: string | null;
  title: string | null;
  summary: string | null;
  city: string | null;
  place_name: string | null;
  tags: string[];
  mood: string | null;
  ocr_text: string | null;
  tagged_member_ids: string[];
};

export const listResources = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => listInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: trip, error: tripErr } = await context.supabase
      .from("trips")
      .select("id")
      .eq("id", data.tripId)
      .maybeSingle();
    if (tripErr) throw new Error(tripErr.message);
    if (!trip) throw new Error("Trip not found");

    let q = context.supabase
      .from("resources")
      .select(
        "id, kind, sub_type, storage_path, captured_at, lat, lng, tagged_member_ids, enrichment_status, enrichment_error, resource_enrichments(title, summary, city, place_name, tags, mood, ocr_text)",
      )
      .eq("trip_id", data.tripId)
      .order("captured_at", { ascending: false })
      .limit(data.pageSize + 1);

    if (data.cursor) q = q.lt("captured_at", data.cursor);
    if (data.filters.kinds && data.filters.kinds.length > 0) q = q.in("kind", data.filters.kinds);
    if (data.filters.subTypes && data.filters.subTypes.length > 0)
      q = q.in("sub_type", data.filters.subTypes);
    if (data.filters.day) {
      const start = `${data.filters.day}T00:00:00Z`;
      const end = `${data.filters.day}T23:59:59Z`;
      q = q.gte("captured_at", start).lte("captured_at", end);
    }
    if (data.filters.memberId) {
      q = q.contains("tagged_member_ids", [data.filters.memberId]);
    }

    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);

    type Row = NonNullable<typeof rows>[number];
    const raw = (rows ?? []) as Row[];

    const wantTags = new Set(data.filters.tags ?? []);
    const wantMoods = new Set(data.filters.moods ?? []);
    const wantCity = data.filters.city?.toLowerCase();

    const filtered = raw.filter((r) => {
      const enr = Array.isArray(r.resource_enrichments)
        ? r.resource_enrichments[0]
        : r.resource_enrichments;
      if (wantTags.size > 0) {
        const tags: string[] = enr?.tags ?? [];
        if (!tags.some((t) => wantTags.has(t as never))) return false;
      }
      if (wantMoods.size > 0) {
        if (!enr?.mood || !wantMoods.has(enr.mood as never)) return false;
      }
      if (wantCity) {
        if (!enr?.city || enr.city.toLowerCase() !== wantCity) return false;
      }
      return true;
    });

    const hasMore = filtered.length > data.pageSize;
    const page = hasMore ? filtered.slice(0, data.pageSize) : filtered;

    const items: ResourceListItem[] = await Promise.all(
      page.map(async (r): Promise<ResourceListItem> => {
        const enr = Array.isArray(r.resource_enrichments)
          ? r.resource_enrichments[0]
          : r.resource_enrichments;
        let thumb: string | null = null;
        if (r.kind === "photo" && r.storage_path) {
          const { data: signed } = await context.supabase.storage
            .from(BUCKET)
            .createSignedUrl(r.storage_path, 300);
          thumb = signed?.signedUrl ?? null;
        }
        return {
          id: r.id,
          kind: r.kind,
          sub_type: r.sub_type,
          storage_path: r.storage_path,
          captured_at: r.captured_at,
          lat: r.lat,
          lng: r.lng,
          enrichment_status: r.enrichment_status,
          enrichment_error: r.enrichment_error,
          thumb_url: thumb,
          title: enr?.title ?? null,
          summary: enr?.summary ?? null,
          city: enr?.city ?? null,
          place_name: enr?.place_name ?? null,
          tags: enr?.tags ?? [],
          mood: enr?.mood ?? null,
          ocr_text: enr?.ocr_text ?? null,
          tagged_member_ids: (r.tagged_member_ids ?? []) as string[],
        };
      }),
    );

    return {
      items,
      nextCursor: hasMore ? page[page.length - 1].captured_at : null,
    };
  });

export const listFilterFacets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ tripId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("resources")
      .select(
        "captured_at, kind, sub_type, tagged_member_ids, resource_enrichments(city, tags, mood)",
      )
      .eq("trip_id", data.tripId);
    if (error) throw new Error(error.message);

    type Row = NonNullable<typeof rows>[number];
    const cities = new Set<string>();
    const tags = new Set<string>();
    const moods = new Set<string>();
    const days = new Set<string>();
    const kinds = new Set<string>();
    const subTypes = new Set<string>();
    const memberIds = new Set<string>();

    for (const r of (rows ?? []) as Row[]) {
      days.add(r.captured_at.slice(0, 10));
      if (r.kind) kinds.add(r.kind);
      if (r.sub_type) subTypes.add(r.sub_type);
      for (const m of (r.tagged_member_ids ?? []) as string[]) memberIds.add(m);
      const enr = Array.isArray(r.resource_enrichments)
        ? r.resource_enrichments[0]
        : r.resource_enrichments;
      if (enr?.city) cities.add(enr.city);
      if (enr?.mood) moods.add(enr.mood);
      for (const t of (enr?.tags ?? []) as string[]) tags.add(t);
    }
    return {
      days: Array.from(days).sort(),
      kinds: Array.from(kinds).sort(),
      subTypes: Array.from(subTypes).sort(),
      cities: Array.from(cities).sort(),
      tags: Array.from(tags).sort(),
      moods: Array.from(moods).sort(),
      memberIds: Array.from(memberIds),
    };
  });

/**
 * Fetch a specific set of resources by id (selection from the Library), with
 * the same RLS-scoped trip ownership check and signed thumbnails. Capped at
 * 80 ids per PRD §7 (chapter generation limit).
 */
const byIdsInput = z.object({
  tripId: z.string().uuid(),
  ids: z.array(z.string().uuid()).min(1).max(80),
});

export const getResourcesByIds = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => byIdsInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: trip, error: tripErr } = await context.supabase
      .from("trips")
      .select("id")
      .eq("id", data.tripId)
      .maybeSingle();
    if (tripErr) throw new Error(tripErr.message);
    if (!trip) throw new Error("Trip not found");

    const { data: rows, error } = await context.supabase
      .from("resources")
      .select(
        "id, kind, sub_type, storage_path, captured_at, lat, lng, tagged_member_ids, enrichment_status, enrichment_error, resource_enrichments(title, summary, city, place_name, tags, mood, ocr_text)",
      )
      .eq("trip_id", data.tripId)
      .in("id", data.ids)
      .order("captured_at", { ascending: true });
    if (error) throw new Error(error.message);

    type Row = NonNullable<typeof rows>[number];
    const items: ResourceListItem[] = await Promise.all(
      ((rows ?? []) as Row[]).map(async (r): Promise<ResourceListItem> => {
        const enr = Array.isArray(r.resource_enrichments)
          ? r.resource_enrichments[0]
          : r.resource_enrichments;
        let thumb: string | null = null;
        if (r.kind === "photo" && r.storage_path) {
          const { data: signed } = await context.supabase.storage
            .from(BUCKET)
            .createSignedUrl(r.storage_path, 300);
          thumb = signed?.signedUrl ?? null;
        }
        return {
          id: r.id,
          kind: r.kind,
          sub_type: r.sub_type,
          storage_path: r.storage_path,
          captured_at: r.captured_at,
          lat: r.lat,
          lng: r.lng,
          enrichment_status: r.enrichment_status,
          enrichment_error: r.enrichment_error,
          thumb_url: thumb,
          title: enr?.title ?? null,
          summary: enr?.summary ?? null,
          city: enr?.city ?? null,
          place_name: enr?.place_name ?? null,
          tags: enr?.tags ?? [],
          mood: enr?.mood ?? null,
          ocr_text: enr?.ocr_text ?? null,
          tagged_member_ids: (r.tagged_member_ids ?? []) as string[],
        };
      }),
    );
    return { items };
  });

/**
 * Lightweight: just return geotagged pins for a trip's map. No signed URLs,
 * no enrichment join — keeps the trip-home query fast and snappy.
 */
export const getTripMapPins = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ tripId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: trip, error: tripErr } = await context.supabase
      .from("trips")
      .select("id")
      .eq("id", data.tripId)
      .maybeSingle();
    if (tripErr) throw new Error(tripErr.message);
    if (!trip) throw new Error("Trip not found");
    const { data: rows, error } = await context.supabase
      .from("resources")
      .select("id, lat, lng, captured_at, resource_enrichments(title, place_name)")
      .eq("trip_id", data.tripId)
      .not("lat", "is", null)
      .not("lng", "is", null)
      .order("captured_at", { ascending: true });
    if (error) throw new Error(error.message);
    type Row = NonNullable<typeof rows>[number];
    const pins = ((rows ?? []) as Row[]).map((r) => {
      const enr = Array.isArray(r.resource_enrichments)
        ? r.resource_enrichments[0]
        : r.resource_enrichments;
      return {
        id: r.id,
        lat: r.lat as number,
        lng: r.lng as number,
        label: enr?.title ?? enr?.place_name ?? null,
        thumbUrl: null,
      };
    });
    return { pins };
  });
