import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const langEnum = z.enum(["en", "zh-Hant"]).default("en");

const memberDraft = z.object({
  name: z.string().trim().min(1, "Name required").max(40),
  relationship: z
    .string()
    .trim()
    .max(40)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

const tripInput = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(80),
    startDate: isoDate,
    endDate: isoDate,
    cities: z.array(z.string().trim().min(1).max(60)).max(10).default([]),
    members: z.array(memberDraft).max(20).default([]),
    defaultLanguage: langEnum,
  })
  .refine((d) => d.startDate <= d.endDate, {
    message: "Start date must be on or before end date",
    path: ["endDate"],
  });

type CountAgg = { count: number }[] | null;
const flatCount = (c: CountAgg): number => (c && c[0]?.count) || 0;

/**
 * trips.cover_url stores either a full URL (legacy/external) or a storage
 * path relative to the `resources` bucket. Sign the path on read so the
 * hero is reachable; full URLs pass through untouched.
 */
async function signCover(
  ctx: { supabase: SupabaseClient<Database> },
  raw: string | null,
): Promise<string | null> {
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  const { data } = await ctx.supabase.storage.from("resources").createSignedUrl(raw, 60 * 60 * 24); // 24h
  return data?.signedUrl ?? null;
}

export const listTrips = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("trips")
      .select("id, title, start_date, end_date, cities, cover_url, created_at, resources(count)")
      .order("start_date", { ascending: false });
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    const signed = await Promise.all(rows.map((t) => signCover(context, t.cover_url)));
    return rows.map((t, i) => ({
      id: t.id,
      title: t.title,
      start_date: t.start_date,
      end_date: t.end_date,
      cities: t.cities,
      cover_url: signed[i],
      created_at: t.created_at,
      resource_count: flatCount(t.resources as unknown as CountAgg),
    }));
  });

export const getTrip = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { tripId: string }) =>
    z.object({ tripId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: trip, error } = await context.supabase
      .from("trips")
      .select(
        "id, title, start_date, end_date, cities, cover_url, default_language, created_at, resources(count), chapters(count)",
      )
      .eq("id", data.tripId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!trip) return null;
    const { data: members, error: mErr } = await context.supabase
      .from("trip_members")
      .select("id, display_name, relationship, avatar_path")
      .eq("trip_id", data.tripId)
      .order("created_at", { ascending: true });
    if (mErr) throw new Error(mErr.message);
    const cover_url = await signCover(context, trip.cover_url);
    return {
      id: trip.id,
      title: trip.title,
      start_date: trip.start_date,
      end_date: trip.end_date,
      cities: trip.cities,
      cover_url,
      default_language: (trip.default_language ?? "en") as "en" | "zh-Hant",
      created_at: trip.created_at,
      resource_count: flatCount(trip.resources as unknown as CountAgg),
      chapter_count: flatCount(trip.chapters as unknown as CountAgg),
      members: (members ?? []).map((m) => ({
        id: m.id,
        display_name: m.display_name,
        relationship: m.relationship ?? null,
        avatar_path: m.avatar_path ?? null,
      })),
    };
  });

export const createTrip = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => tripInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: trip, error } = await context.supabase
      .from("trips")
      .insert({
        owner_id: context.userId,
        title: data.title,
        start_date: data.startDate,
        end_date: data.endDate,
        cities: data.cities,
        default_language: data.defaultLanguage,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    const cleanMembers = data.members.filter((m) => m.name.length > 0);
    if (cleanMembers.length > 0) {
      const { error: mErr } = await context.supabase.from("trip_members").insert(
        cleanMembers.map((m) => ({
          trip_id: trip.id,
          display_name: m.name,
          relationship: m.relationship,
        })),
      );
      if (mErr) {
        await context.supabase.from("trips").delete().eq("id", trip.id);
        throw new Error(mErr.message);
      }
    }
    return { id: trip.id };
  });

export const updateTrip = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    tripInput.and(z.object({ tripId: z.string().uuid() })).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("trips")
      .update({
        title: data.title,
        start_date: data.startDate,
        end_date: data.endDate,
        cities: data.cities,
        default_language: data.defaultLanguage,
      })
      .eq("id", data.tripId);
    if (error) throw new Error(error.message);

    // Reconcile members by display_name (stable key for free-text members
    // that lack a stable client id). Existing rows with the same name get
    // their relationship updated; new names get inserted; missing names
    // get removed.
    const { data: existing, error: exErr } = await context.supabase
      .from("trip_members")
      .select("id, display_name, relationship")
      .eq("trip_id", data.tripId);
    if (exErr) throw new Error(exErr.message);

    const cleanMembers = data.members.filter((m) => m.name.length > 0);
    const want = new Map(cleanMembers.map((m) => [m.name, m.relationship]));
    const have = new Map(
      (existing ?? []).map((m) => [m.display_name, { id: m.id, relationship: m.relationship }]),
    );

    const toAdd = [...want.entries()].filter(([n]) => !have.has(n));
    const toRemove = [...have.entries()].filter(([n]) => !want.has(n)).map(([, v]) => v.id);
    const toUpdate = [...want.entries()].filter(([n, rel]) => {
      const cur = have.get(n);
      return cur && (cur.relationship ?? null) !== (rel ?? null);
    });

    if (toRemove.length > 0) {
      const { error: dErr } = await context.supabase
        .from("trip_members")
        .delete()
        .in("id", toRemove);
      if (dErr) throw new Error(dErr.message);
    }
    if (toAdd.length > 0) {
      const { error: iErr } = await context.supabase.from("trip_members").insert(
        toAdd.map(([n, rel]) => ({
          trip_id: data.tripId,
          display_name: n,
          relationship: rel,
        })),
      );
      if (iErr) throw new Error(iErr.message);
    }
    for (const [n, rel] of toUpdate) {
      const id = have.get(n)!.id;
      const { error: uErr } = await context.supabase
        .from("trip_members")
        .update({ relationship: rel })
        .eq("id", id);
      if (uErr) throw new Error(uErr.message);
    }
    return { id: data.tripId };
  });

export const deleteTrip = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { tripId: string }) =>
    z.object({ tripId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("trips").delete().eq("id", data.tripId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setTripCover = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        tripId: z.string().uuid(),
        resourceId: z.string().uuid().nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    let coverValue: string | null = null;
    if (data.resourceId) {
      const { data: r, error } = await context.supabase
        .from("resources")
        .select("storage_path, kind, trip_id")
        .eq("id", data.resourceId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!r) throw new Error("Memory not found");
      if (r.trip_id !== data.tripId) throw new Error("Memory belongs to another trip");
      if (r.kind !== "photo" || !r.storage_path) {
        throw new Error("Only photo memories can be set as the cover");
      }
      coverValue = r.storage_path;
    }
    const { error: uErr } = await context.supabase
      .from("trips")
      .update({ cover_url: coverValue })
      .eq("id", data.tripId);
    if (uErr) throw new Error(uErr.message);
    return { ok: true };
  });
