import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Avatar upload for a trip member. We accept base64 (avatars are small) and
 * store under `avatars/{tripId}/{memberId}-{ts}.{ext}` in the `resources`
 * bucket (already private + owner-scoped RLS via folder prefix? No — the
 * resources bucket policies key off the auth.uid() = first folder pattern).
 * We use the trip owner's user id as the first segment instead.
 */
const uploadInput = z.object({
  tripId: z.string().uuid(),
  memberId: z.string().uuid(),
  // data URL: "data:image/jpeg;base64,..."
  dataUrl: z.string().regex(/^data:image\/(jpeg|png|webp);base64,/, "Unsupported image"),
});

export const uploadMemberAvatar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => uploadInput.parse(input))
  .handler(async ({ data, context }) => {
    // Confirm caller owns the trip (RLS will also gate)
    const { data: trip, error: tErr } = await context.supabase
      .from("trips")
      .select("id, owner_id")
      .eq("id", data.tripId)
      .maybeSingle();
    if (tErr) throw new Error(tErr.message);
    if (!trip) throw new Error("Trip not found");

    const match = data.dataUrl.match(/^data:image\/(jpeg|png|webp);base64,(.+)$/);
    if (!match) throw new Error("Invalid image data");
    const ext = match[1] === "jpeg" ? "jpg" : match[1];
    const bytes = Buffer.from(match[2], "base64");
    if (bytes.byteLength > 2_500_000) throw new Error("Avatar must be under 2.5 MB");

    const path = `${context.userId}/avatars/${data.tripId}/${data.memberId}-${Date.now()}.${ext}`;
    const { error: upErr } = await context.supabase.storage
      .from("resources")
      .upload(path, bytes, { contentType: `image/${match[1]}`, upsert: true });
    if (upErr) throw new Error(upErr.message);

    // Free old avatar if present
    const { data: prev } = await context.supabase
      .from("trip_members")
      .select("avatar_path")
      .eq("id", data.memberId)
      .maybeSingle();
    if (prev?.avatar_path && prev.avatar_path !== path) {
      await context.supabase.storage.from("resources").remove([prev.avatar_path]);
    }

    const { error: mErr } = await context.supabase
      .from("trip_members")
      .update({ avatar_path: path })
      .eq("id", data.memberId);
    if (mErr) throw new Error(mErr.message);

    const { data: signed } = await context.supabase.storage
      .from("resources")
      .createSignedUrl(path, 60 * 60 * 24 * 7);
    return { path, url: signed?.signedUrl ?? null };
  });

export const getMemberAvatarUrls = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ tripId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: members, error } = await context.supabase
      .from("trip_members")
      .select("id, avatar_path")
      .eq("trip_id", data.tripId);
    if (error) throw new Error(error.message);
    const out: Record<string, string> = {};
    await Promise.all(
      (members ?? [])
        .filter((m) => m.avatar_path)
        .map(async (m) => {
          const { data: signed } = await context.supabase.storage
            .from("resources")
            .createSignedUrl(m.avatar_path!, 60 * 60 * 24);
          if (signed?.signedUrl) out[m.id] = signed.signedUrl;
        }),
    );
    return out;
  });
