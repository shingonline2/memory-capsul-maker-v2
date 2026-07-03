import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

/**
 * Lists daily step counts the owner has entered for a trip. Empty array if
 * none yet; the trip-home Days strip pairs this with the trip's date range.
 */
export const listDailySteps = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { tripId: string }) =>
    z.object({ tripId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("daily_steps")
      .select("date, steps")
      .eq("trip_id", data.tripId)
      .order("date", { ascending: true });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

/**
 * Upsert a step count for one (trip, date). Date must fall inside the trip's
 * range (server-verified). PRD D2: manual entry per day, end-of-day.
 */
export const upsertDailySteps = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        tripId: z.string().uuid(),
        date: isoDate,
        steps: z.number().int().min(0).max(200000),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    // Verify date falls within the trip's range AND the caller owns the trip
    // (the select is RLS-scoped so unowned trips return null).
    const { data: trip, error: tErr } = await context.supabase
      .from("trips")
      .select("start_date, end_date")
      .eq("id", data.tripId)
      .maybeSingle();
    if (tErr) throw new Error(tErr.message);
    if (!trip) throw new Error("Trip not found");
    if (data.date < trip.start_date || data.date > trip.end_date) {
      throw new Error("Date is outside the trip's range");
    }

    const { error } = await context.supabase
      .from("daily_steps")
      .upsert(
        { trip_id: data.tripId, date: data.date, steps: data.steps },
        { onConflict: "trip_id,date" },
      );
    if (error) throw new Error(error.message);
    return { ok: true };
  });
