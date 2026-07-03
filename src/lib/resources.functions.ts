import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const BUCKET = "resources";
const SIGN_URL_TTL = 60; // seconds

const tripIdSchema = z.object({ tripId: z.string().uuid() });

const extSchema = z
  .string()
  .regex(/^[a-z0-9]{2,5}$/i, "Invalid extension")
  .transform((s) => s.toLowerCase());

const kindSchema = z.enum(["photo", "voice", "text"]);
const subTypeSchema = z.enum(["photo", "receipt", "ticket", "screenshot"]).nullable();

const createResourceSchema = z
  .object({
    tripId: z.string().uuid(),
    kind: kindSchema,
    subType: subTypeSchema.default(null),
    storagePath: z.string().min(1).max(512).nullable().default(null),
    capturedAt: z.string().datetime(),
    lat: z.number().gte(-90).lte(90).nullable().default(null),
    lng: z.number().gte(-180).lte(180).nullable().default(null),
    deviceTz: z.string().min(1).max(64),
    rawText: z.string().max(8000, "Note exceeds 8000 character limit").nullable().default(null),
    durationMs: z.number().int().nonnegative().nullable().default(null),
    taggedMemberIds: z.array(z.string().uuid()).max(20).default([]),
  })
  .superRefine((d, ctx) => {
    if (d.kind === "text") {
      if (!d.rawText || d.rawText.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Text note requires raw_text",
          path: ["rawText"],
        });
      }
      if (d.storagePath) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Text note must not have storage_path",
          path: ["storagePath"],
        });
      }
    } else {
      if (!d.storagePath) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${d.kind} requires storage_path`,
          path: ["storagePath"],
        });
      }
    }
    if (d.kind === "voice" && d.subType !== null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Voice has no sub_type",
        path: ["subType"],
      });
    }
    if (d.kind === "photo" && d.subType === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Photo requires a sub_type",
        path: ["subType"],
      });
    }
  });

/**
 * Verifies the caller owns the trip, then returns a signed upload URL.
 */
export const createUploadUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ tripId: z.string().uuid(), ext: extSchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: trip, error: tripErr } = await context.supabase
      .from("trips")
      .select("id")
      .eq("id", data.tripId)
      .maybeSingle();
    if (tripErr) throw new Error(tripErr.message);
    if (!trip) throw new Error("Trip not found");

    const uuid = crypto.randomUUID();
    const storagePath = `${context.userId}/${data.tripId}/${uuid}.${data.ext}`;
    const { data: signed, error } = await context.supabase.storage
      .from(BUCKET)
      .createSignedUploadUrl(storagePath);
    if (error) throw new Error(error.message);

    return {
      signedUrl: signed.signedUrl,
      token: signed.token,
      storagePath,
      expiresInSeconds: SIGN_URL_TTL,
    };
  });

type AnyClient = {
  from: (t: string) => {
    select: (s: string) => {
      eq: (
        k: string,
        v: string,
      ) => {
        in: (
          k: string,
          vs: string[],
        ) => Promise<{ data: { id: string }[] | null; error: { message: string } | null }>;
      };
    };
  };
};

async function validateMemberIds(
  supabase: AnyClient,
  tripId: string,
  ids: string[],
): Promise<void> {
  if (ids.length === 0) return;
  const { data: members, error } = await supabase
    .from("trip_members")
    .select("id")
    .eq("trip_id", tripId)
    .in("id", ids);
  if (error) throw new Error(error.message);
  if ((members?.length ?? 0) !== ids.length) {
    throw new Error("Member tag does not belong to this trip");
  }
}

/**
 * Inserts a resources row with `enrichment_status='pending'`.
 */
export const createResource = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => createResourceSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: trip, error: tripErr } = await context.supabase
      .from("trips")
      .select("id")
      .eq("id", data.tripId)
      .maybeSingle();
    if (tripErr) throw new Error(tripErr.message);
    if (!trip) throw new Error("Trip not found");

    if (data.storagePath) {
      if (!data.storagePath.startsWith(`${context.userId}/${data.tripId}/`)) {
        throw new Error("storage_path not in caller's folder");
      }
      const folder = data.storagePath.slice(0, data.storagePath.lastIndexOf("/"));
      const name = data.storagePath.slice(data.storagePath.lastIndexOf("/") + 1);
      const { data: list, error: listErr } = await context.supabase.storage
        .from(BUCKET)
        .list(folder, { search: name, limit: 1 });
      if (listErr) throw new Error(listErr.message);
      if (!list || list.length === 0) throw new Error("Uploaded object not found");
    }

    await validateMemberIds(context.supabase as never, data.tripId, data.taggedMemberIds);

    const { data: row, error } = await context.supabase
      .from("resources")
      .insert({
        owner_id: context.userId,
        trip_id: data.tripId,
        kind: data.kind,
        sub_type: data.subType,
        storage_path: data.storagePath,
        captured_at: data.capturedAt,
        lat: data.lat,
        lng: data.lng,
        device_tz: data.deviceTz,
        raw_text: data.rawText,
        duration_ms: data.durationMs,
        tagged_member_ids: data.taggedMemberIds,
        enrichment_status: "pending",
      })
      .select("id")
      .single();
    if (error) {
      if (data.storagePath) {
        await context.supabase.storage.from(BUCKET).remove([data.storagePath]);
      }
      throw new Error(error.message);
    }
    return { id: row.id };
  });

export const countResources = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => tripIdSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { count, error } = await context.supabase
      .from("resources")
      .select("id", { head: true, count: "exact" })
      .eq("trip_id", data.tripId);
    if (error) throw new Error(error.message);
    return { count: count ?? 0 };
  });

export type ResourceDetail = {
  id: string;
  trip_id: string;
  kind: "photo" | "voice" | "text";
  sub_type: "photo" | "receipt" | "ticket" | "screenshot" | null;
  storage_path: string | null;
  signed_url: string | null;
  captured_at: string;
  lat: number | null;
  lng: number | null;
  device_tz: string;
  raw_text: string | null;
  duration_ms: number | null;
  tagged_member_ids: string[];
  enrichment_status: "pending" | "succeeded" | "failed";
  enrichment_error: string | null;
  enrichment: {
    title: string | null;
    summary: string | null;
    place_name: string | null;
    city: string | null;
    people: string[];
    tags: string[];
    mood: string | null;
    ocr_text: string | null;
    weather_json: {
      temperature_c: number | null;
      weather_code: number | null;
      summary: string;
    } | null;
    generated_at: string | null;
  } | null;
};

/** Single-resource detail for the memory detail/edit page. */
export const getResource = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ resourceId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: r, error } = await context.supabase
      .from("resources")
      .select(
        "id, trip_id, kind, sub_type, storage_path, captured_at, lat, lng, device_tz, raw_text, duration_ms, tagged_member_ids, enrichment_status, enrichment_error, resource_enrichments(title, summary, place_name, city, people, tags, mood, ocr_text, weather_json, generated_at)",
      )
      .eq("id", data.resourceId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!r) return null as ResourceDetail | null;

    let signed: string | null = null;
    if (r.storage_path) {
      const ttl = r.kind === "voice" ? 900 : 600;
      const { data: s } = await context.supabase.storage
        .from(BUCKET)
        .createSignedUrl(r.storage_path, ttl);
      signed = s?.signedUrl ?? null;
    }
    const enr = Array.isArray(r.resource_enrichments)
      ? r.resource_enrichments[0]
      : r.resource_enrichments;
    const detail: ResourceDetail = {
      id: r.id,
      trip_id: r.trip_id,
      kind: r.kind,
      sub_type: r.sub_type as ResourceDetail["sub_type"],
      storage_path: r.storage_path,
      signed_url: signed,
      captured_at: r.captured_at,
      lat: r.lat,
      lng: r.lng,
      device_tz: r.device_tz,
      raw_text: r.raw_text,
      duration_ms: r.duration_ms,
      tagged_member_ids: (r.tagged_member_ids ?? []) as string[],
      enrichment_status: r.enrichment_status,
      enrichment_error: r.enrichment_error,
      enrichment: enr
        ? {
            title: enr.title,
            summary: enr.summary,
            place_name: enr.place_name,
            city: enr.city,
            people: (enr.people ?? []) as string[],
            tags: (enr.tags ?? []) as string[],
            mood: enr.mood,
            ocr_text: enr.ocr_text,
            weather_json: (enr.weather_json ?? null) as ResourceDetail["enrichment"] extends infer E
              ? E extends { weather_json: infer W }
                ? W
                : never
              : never,
            generated_at: enr.generated_at,
          }
        : null,
    };
    return detail;
  });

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

const updateSchema = z.object({
  resourceId: z.string().uuid(),
  title: z.string().trim().min(1).max(120).nullable(),
  summary: z.string().trim().min(1).max(600).nullable(),
  placeName: z.string().trim().max(160).nullable(),
  city: z.string().trim().max(120).nullable(),
  people: z.array(z.string().trim().min(1).max(80)).max(20),
  tags: z.array(tagEnum).max(8),
  mood: moodEnum.nullable(),
  ocrText: z.string().max(8000).nullable(),
  rawText: z.string().max(8000).nullable(),
  taggedMemberIds: z.array(z.string().uuid()).max(20),
});

/**
 * Owner edits to a memory. Upserts the enrichment row, never touches
 * weather / captured_at / GPS / storage_path (immutable per PRD §4).
 */
export const updateResource = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => updateSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: r, error } = await context.supabase
      .from("resources")
      .select("id, trip_id, kind")
      .eq("id", data.resourceId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!r) throw new Error("Resource not found");

    await validateMemberIds(context.supabase as never, r.trip_id, data.taggedMemberIds);

    const { error: rErr } = await context.supabase
      .from("resources")
      .update({
        raw_text: r.kind === "text" ? data.rawText : null,
        tagged_member_ids: data.taggedMemberIds,
      })
      .eq("id", data.resourceId);
    if (rErr) throw new Error(rErr.message);

    const { error: eErr } = await context.supabase.from("resource_enrichments").upsert(
      {
        resource_id: data.resourceId,
        title: data.title,
        summary: data.summary,
        place_name: data.placeName,
        city: data.city,
        people: data.people,
        tags: data.tags,
        mood: data.mood,
        ocr_text: data.ocrText,
      },
      { onConflict: "resource_id" },
    );
    if (eErr) throw new Error(eErr.message);

    return { ok: true };
  });

/**
 * Owner-only memory delete. Removes the storage object first (if any), then
 * deletes the row (resource_enrichments cascades). RLS already scopes to owner.
 */
export const deleteResource = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ resourceId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: r, error } = await context.supabase
      .from("resources")
      .select("id, storage_path")
      .eq("id", data.resourceId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!r) throw new Error("Resource not found");

    if (r.storage_path) {
      await context.supabase.storage.from(BUCKET).remove([r.storage_path]);
    }
    const { error: dErr } = await context.supabase
      .from("resources")
      .delete()
      .eq("id", data.resourceId);
    if (dErr) throw new Error(dErr.message);
    return { ok: true };
  });
