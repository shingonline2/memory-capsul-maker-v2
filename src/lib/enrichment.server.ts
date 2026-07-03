/**
 * AI enrichment worker — server-only. Imports `supabaseAdmin` at module scope
 * which is fine because the filename ends in `.server.ts`. Client code must
 * NEVER import this file; reach it via `enrichment.functions.ts` instead.
 *
 * Contract (Phase 9, v2.5):
 *  - `enrichResource(id)` is idempotent: re-running a succeeded resource is a
 *    no-op.
 *  - LANGUAGE RULE (split by kind, ADR-0040):
 *      • photo  → title + summary in the TRIP's default_language. `ocr_text`
 *                 keeps the language of the printed/visible text.
 *      • voice  → title, summary, ocr_text (= transcript) in the SAME language
 *                 the traveler spoke.
 *      • text   → title + summary in the SAME language as the note input.
 *  - IDENTITY GROUNDING (photo only, ADR-0040):
 *      • The trip's member roster (name, relationship, signed avatar URL) is
 *        injected as a "cast list" before the photo. The model is told to
 *        match faces against the cast and report `people_actions[]` keyed
 *        back to those names. Unknown faces are reported as `name: "Unknown"`
 *        with `member_id: null`.
 *  - All AI output is validated; one repair retry.
 *  - On failure, row flips to `enrichment_status='failed'`.
 */
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const GATEWAY_BASE = "https://ai.gateway.lovable.dev/v1";
const CHAT_MODEL = "google/gemini-2.5-flash";
const BUCKET = "resources";
const MAX_REFERENCE_AVATARS = 8;

// -----------------------------------------------------------------------------
// Enrichment schema
// -----------------------------------------------------------------------------

const PeopleActionSchema = z.object({
  name: z.string().min(1).max(80),
  action: z.string().max(160).nullable(),
});

export const EnrichmentSchema = z.object({
  title: z.string().min(1).max(120),
  summary: z.string().min(1).max(600),
  place_name: z.string().max(160).nullable(),
  city: z.string().max(120).nullable(),
  people: z.array(z.string().min(1).max(80)).max(20),
  people_actions: z.array(PeopleActionSchema).max(20),
  tags: z
    .array(
      z.enum([
        "food",
        "attraction",
        "transport",
        "shopping",
        "hotel",
        "nature",
        "people",
        "art",
        "other",
      ]),
    )
    .max(8),
  mood: z.enum([
    "joyful",
    "calm",
    "excited",
    "neutral",
    "tired",
    "melancholy",
    "wonder",
    "stressed",
  ]),
  ocr_text: z.string().max(4000).nullable(),
});

export type Enrichment = z.infer<typeof EnrichmentSchema>;

const ENRICHMENT_JSON_SCHEMA = {
  name: "MemoryEnrichment",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: [
      "title",
      "summary",
      "place_name",
      "city",
      "people",
      "people_actions",
      "tags",
      "mood",
      "ocr_text",
    ],
    properties: {
      title: { type: "string", minLength: 1, maxLength: 120 },
      summary: { type: "string", minLength: 1, maxLength: 600 },
      place_name: { type: ["string", "null"], maxLength: 160 },
      city: { type: ["string", "null"], maxLength: 120 },
      people: {
        type: "array",
        items: { type: "string", minLength: 1, maxLength: 80 },
        maxItems: 20,
      },
      people_actions: {
        type: "array",
        maxItems: 20,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["name", "action"],
          properties: {
            name: { type: "string", minLength: 1, maxLength: 80 },
            action: { type: ["string", "null"], maxLength: 160 },
          },
        },
      },
      tags: {
        type: "array",
        items: {
          type: "string",
          enum: [
            "food",
            "attraction",
            "transport",
            "shopping",
            "hotel",
            "nature",
            "people",
            "art",
            "other",
          ],
        },
        maxItems: 8,
      },
      mood: {
        type: "string",
        enum: ["joyful", "calm", "excited", "neutral", "tired", "melancholy", "wonder", "stressed"],
      },
      ocr_text: { type: ["string", "null"], maxLength: 4000 },
    },
  },
} as const;

// -----------------------------------------------------------------------------
// Gemini structured call
// -----------------------------------------------------------------------------

type ChatMessageContent =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } }
  | { type: "input_audio"; input_audio: { data: string; format: string } };

async function callGeminiStructured(
  systemPrompt: string,
  userContent: ChatMessageContent[],
): Promise<Enrichment> {
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) throw new Error("LOVABLE_API_KEY not configured");

  const baseBody = {
    model: CHAT_MODEL,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userContent },
    ],
    response_format: { type: "json_schema", json_schema: ENRICHMENT_JSON_SCHEMA },
    temperature: 0.4,
  };

  async function once(extraSystem?: string): Promise<unknown> {
    const body = extraSystem
      ? {
          ...baseBody,
          messages: [
            { role: "system", content: systemPrompt + "\n\n" + extraSystem },
            { role: "user", content: userContent },
          ],
        }
      : baseBody;

    // Phase 12 — fail loud. ONE call to the gateway; the user sees the
    // real status + reason and decides whether to tap Retry. No silent
    // network-level retries: they hid root causes (524 / oversize image /
    // bad model name) behind a "took longer than expected" delay. The
    // schema-repair retry below is a deterministic correction, not a
    // transient retry, and is kept. See PRD §AI + ADR-0048.
    let res: Response;
    try {
      res = await fetch(`${GATEWAY_BASE}/chat/completions`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      throw new Error(`AI Gateway network error: ${msg}`);
    }
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      const snippet = text.slice(0, 400);
      const hint =
        res.status === 524
          ? " (upstream Gemini timed out — image likely too large or the model is overloaded; the memory is saved, tap Retry to try again)"
          : res.status === 429
            ? " (rate limited — wait a moment then tap Retry)"
            : "";
      throw new Error(`AI Gateway ${res.status}${hint}: ${snippet || res.statusText}`);
    }
    const json = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = json.choices?.[0]?.message?.content;
    if (!content) throw new Error("AI returned empty content");
    try {
      return JSON.parse(content);
    } catch {
      throw new Error(`AI returned non-JSON content: ${content.slice(0, 200)}`);
    }
  }

  const parsed = await once();
  const first = EnrichmentSchema.safeParse(parsed);
  if (first.success) return first.data;

  const errMsg = first.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
  const repaired = await once(
    `Your previous JSON failed validation: ${errMsg}. Re-emit valid JSON matching the schema. Use null for unknowns, never empty strings.`,
  );
  const second = EnrichmentSchema.safeParse(repaired);
  if (!second.success) {
    throw new Error(`AI output failed schema twice: ${errMsg}`);
  }
  return second.data;
}

// -----------------------------------------------------------------------------
// Voice helpers
// -----------------------------------------------------------------------------

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < buf.length; i += chunk) {
    bin += String.fromCharCode(...buf.subarray(i, i + chunk));
  }
  return btoa(bin);
}

// -----------------------------------------------------------------------------
// Weather + geocode
// -----------------------------------------------------------------------------

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

type WeatherSummary = {
  temperature_c: number | null;
  weather_code: number | null;
  summary: string;
};

async function fetchWeather(
  lat: number,
  lng: number,
  isoDate: string,
): Promise<WeatherSummary | null> {
  const latR = round2(lat);
  const lngR = round2(lng);

  const cached = await supabaseAdmin
    .from("weather_cache")
    .select("payload")
    .eq("lat_round", latR)
    .eq("lng_round", lngR)
    .eq("date", isoDate)
    .maybeSingle();
  if (cached.data) return cached.data.payload as WeatherSummary;

  const url = new URL("https://archive-api.open-meteo.com/v1/archive");
  url.searchParams.set("latitude", String(latR));
  url.searchParams.set("longitude", String(lngR));
  url.searchParams.set("start_date", isoDate);
  url.searchParams.set("end_date", isoDate);
  url.searchParams.set("hourly", "temperature_2m,weather_code");
  url.searchParams.set("timezone", "auto");

  const res = await fetch(url.toString());
  if (!res.ok) return null;
  const j = (await res.json()) as {
    hourly?: { temperature_2m?: number[]; weather_code?: number[] };
  };
  const temps = j.hourly?.temperature_2m ?? [];
  const codes = j.hourly?.weather_code ?? [];
  if (temps.length === 0) return null;

  const tMid = temps[Math.floor(temps.length / 2)] ?? null;
  const cMid = codes[Math.floor(codes.length / 2)] ?? null;
  const summary: WeatherSummary = {
    temperature_c: typeof tMid === "number" ? Math.round(tMid * 10) / 10 : null,
    weather_code: cMid ?? null,
    summary: weatherCodeLabel(cMid),
  };

  await supabaseAdmin
    .from("weather_cache")
    .upsert(
      { lat_round: latR, lng_round: lngR, date: isoDate, payload: summary },
      { onConflict: "lat_round,lng_round,date" },
    );

  return summary;
}

function weatherCodeLabel(code: number | null): string {
  if (code === null) return "Unknown";
  if (code === 0) return "Clear sky";
  if (code <= 3) return "Partly cloudy";
  if (code <= 48) return "Foggy";
  if (code <= 67) return "Rainy";
  if (code <= 77) return "Snowy";
  if (code <= 82) return "Showers";
  if (code <= 99) return "Thunderstorm";
  return "Mixed";
}

type Geocode = { place_name: string | null; city: string | null };

async function reverseGeocode(lat: number, lng: number): Promise<Geocode | null> {
  const latR = round2(lat);
  const lngR = round2(lng);

  const cached = await supabaseAdmin
    .from("geocode_cache")
    .select("payload")
    .eq("lat_round", latR)
    .eq("lng_round", lngR)
    .maybeSingle();
  if (cached.data) return cached.data.payload as Geocode;

  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("lat", String(latR));
  url.searchParams.set("lon", String(lngR));

  const res = await fetch(url.toString(), {
    headers: { "user-agent": "memory-capsul/0.1 (https://lovable.dev)" },
  });
  if (!res.ok) return null;
  const j = (await res.json()) as {
    display_name?: string;
    address?: {
      city?: string;
      town?: string;
      village?: string;
      municipality?: string;
      state?: string;
    };
  };
  const geo: Geocode = {
    place_name: j.display_name ?? null,
    city:
      j.address?.city ??
      j.address?.town ??
      j.address?.village ??
      j.address?.municipality ??
      j.address?.state ??
      null,
  };

  await supabaseAdmin
    .from("geocode_cache")
    .upsert(
      { lat_round: latR, lng_round: lngR, payload: geo },
      { onConflict: "lat_round,lng_round" },
    );

  return geo;
}

// -----------------------------------------------------------------------------
// Trip context (language + member roster with reference avatars)
// -----------------------------------------------------------------------------

type TripContext = {
  default_language: "en" | "zh-Hant";
  members: { id: string; name: string; relationship: string | null; avatar_url: string | null }[];
};

async function loadTripContext(tripId: string): Promise<TripContext> {
  const { data: trip } = await supabaseAdmin
    .from("trips")
    .select("default_language")
    .eq("id", tripId)
    .maybeSingle();

  const { data: members } = await supabaseAdmin
    .from("trip_members")
    .select("id, display_name, relationship, avatar_path")
    .eq("trip_id", tripId)
    .order("created_at", { ascending: true });

  const roster: TripContext["members"] = [];
  for (const m of members ?? []) {
    let url: string | null = null;
    if (m.avatar_path) {
      const signed = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(m.avatar_path, 600);
      url = signed.data?.signedUrl ?? null;
    }
    roster.push({
      id: m.id,
      name: m.display_name,
      relationship: m.relationship ?? null,
      avatar_url: url,
    });
  }

  return {
    default_language: (trip?.default_language ?? "en") as "en" | "zh-Hant",
    members: roster,
  };
}

function languageLabel(code: "en" | "zh-Hant"): string {
  return code === "zh-Hant" ? "Traditional Chinese (繁體中文)" : "English";
}

// -----------------------------------------------------------------------------
// Orchestrator
// -----------------------------------------------------------------------------

type ResourceRow = {
  id: string;
  trip_id: string;
  owner_id: string;
  kind: "photo" | "voice" | "text";
  sub_type: string | null;
  storage_path: string | null;
  captured_at: string;
  lat: number | null;
  lng: number | null;
  device_tz: string;
  raw_text: string | null;
  enrichment_status: "pending" | "succeeded" | "failed";
};

export async function enrichResource(resourceId: string): Promise<void> {
  const { data: r, error } = await supabaseAdmin
    .from("resources")
    .select(
      "id, trip_id, owner_id, kind, sub_type, storage_path, captured_at, lat, lng, device_tz, raw_text, enrichment_status",
    )
    .eq("id", resourceId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!r) throw new Error(`Resource ${resourceId} not found`);
  const resource = r as ResourceRow;

  if (resource.enrichment_status === "succeeded") return;

  try {
    const trip = await loadTripContext(resource.trip_id);

    let userContent: ChatMessageContent[];
    const sys = systemPrompt(resource, trip);

    if (resource.kind === "photo") {
      if (!resource.storage_path) throw new Error("Photo missing storage_path");
      const signed = await supabaseAdmin.storage
        .from(BUCKET)
        .createSignedUrl(resource.storage_path, 600);
      if (signed.error || !signed.data?.signedUrl) {
        throw new Error(`Storage sign failed: ${signed.error?.message ?? "no url"}`);
      }

      // Inject the roster as a "cast list": text intro + reference avatars.
      const refMembers = trip.members.filter((m) => m.avatar_url).slice(0, MAX_REFERENCE_AVATARS);
      const rosterText =
        refMembers.length > 0
          ? "CAST LIST — these reference photos are the trip companions. Match faces in the memory photo to this cast by NAME. If a face does not match anyone in the cast, label it 'Unknown'.\n" +
            refMembers
              .map((m, i) => `${i + 1}. ${m.name}${m.relationship ? ` (${m.relationship})` : ""}`)
              .join("\n")
          : "CAST LIST: (no reference photos provided — leave people_actions empty unless faces are clearly named in visible text.)";

      userContent = [{ type: "text", text: rosterText }];
      for (const m of refMembers) {
        userContent.push({
          type: "text",
          text: `Reference: ${m.name}`,
        });
        userContent.push({
          type: "image_url",
          image_url: { url: m.avatar_url! },
        });
      }
      userContent.push({
        type: "text",
        text: `MEMORY PHOTO — describe this ${resource.sub_type ?? "photo"} for a travel journal. Identify people using the cast list. Return all structured fields.`,
      });
      userContent.push({
        type: "image_url",
        image_url: { url: signed.data.signedUrl },
      });
    } else if (resource.kind === "voice") {
      if (!resource.storage_path) throw new Error("Voice missing storage_path");
      const blob = await downloadStorageBlob(resource.storage_path);
      const ext = (resource.storage_path.split(".").pop() ?? "webm").toLowerCase();
      const format =
        ext === "m4a" || ext === "mp4"
          ? "m4a"
          : ext === "ogg"
            ? "ogg"
            : ext === "wav"
              ? "wav"
              : ext === "mp3"
                ? "mp3"
                : "webm";
      const data = await blobToBase64(blob);
      userContent = [
        {
          type: "text",
          text: "A traveler recorded this voice note. Transcribe it verbatim in its original language, then extract the structured fields. Put the FULL transcript into ocr_text. Title/summary must be in the SAME language as the recording. Leave people_actions empty.",
        },
        { type: "input_audio", input_audio: { data, format } },
      ];
    } else if (resource.kind === "text") {
      if (!resource.raw_text) throw new Error("Text missing raw_text");
      userContent = [
        {
          type: "text",
          text: `A traveler jotted this note. Extract structured fields. Leave people_actions empty. Note text:\n"""${resource.raw_text}"""`,
        },
      ];
    } else {
      throw new Error(`Unknown kind: ${resource.kind}`);
    }

    const aiResult = await callGeminiStructured(sys, userContent);

    // Resolve people_actions[].name back to member IDs (photo only).
    const nameToId = new Map(trip.members.map((m) => [m.name.toLowerCase(), m.id]));
    const peopleActions = aiResult.people_actions.map((pa) => ({
      member_id: nameToId.get(pa.name.toLowerCase()) ?? null,
      name: pa.name,
      action: pa.action,
    }));

    const dayIso = resource.captured_at.slice(0, 10);
    const [weather, geo] = await Promise.all([
      resource.lat !== null && resource.lng !== null
        ? fetchWeather(resource.lat, resource.lng, dayIso).catch(() => null)
        : Promise.resolve(null),
      resource.lat !== null && resource.lng !== null
        ? reverseGeocode(resource.lat, resource.lng).catch(() => null)
        : Promise.resolve(null),
    ]);

    const enrichment = {
      resource_id: resourceId,
      title: aiResult.title,
      summary: aiResult.summary,
      place_name: aiResult.place_name ?? geo?.place_name ?? null,
      city: aiResult.city ?? geo?.city ?? null,
      people: aiResult.people,
      people_actions: peopleActions,
      tags: aiResult.tags,
      mood: aiResult.mood,
      ocr_text: aiResult.ocr_text,
      weather_json: weather,
    };

    const up = await supabaseAdmin
      .from("resource_enrichments")
      .upsert(enrichment, { onConflict: "resource_id" });
    if (up.error) throw new Error(`Upsert enrichment: ${up.error.message}`);

    await supabaseAdmin
      .from("resources")
      .update({
        enrichment_status: "succeeded",
        enrichment_error: null,
        enriched_at: new Date().toISOString(),
      })
      .eq("id", resourceId);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const cur = await supabaseAdmin
      .from("resources")
      .select("enrichment_attempts")
      .eq("id", resourceId)
      .maybeSingle();
    const attempts = (cur.data?.enrichment_attempts ?? 0) + 1;
    await supabaseAdmin
      .from("resources")
      .update({
        enrichment_status: "failed",
        enrichment_error: msg.slice(0, 1000),
        enrichment_attempts: attempts,
      })
      .eq("id", resourceId);
    throw err;
  }
}

async function downloadStorageBlob(storagePath: string): Promise<Blob> {
  const dl = await supabaseAdmin.storage.from(BUCKET).download(storagePath);
  if (dl.error || !dl.data) {
    throw new Error(`Storage download: ${dl.error?.message ?? "no data"}`);
  }
  return dl.data;
}

function systemPrompt(r: ResourceRow, trip: TripContext): string {
  const tripLang = languageLabel(trip.default_language);

  const languageRule =
    r.kind === "photo"
      ? `LANGUAGE RULE (photo) — non-negotiable:
- title and summary MUST be written in ${tripLang} (the trip's default language), regardless of any visible text.
- place_name: use the locally recognised form; do not invent a translation.
- city: always in English/Latin form (e.g. 'Tokyo', not '東京').
- ocr_text: PRESERVE the original language of the text visible in the image. Never translate it.`
      : r.kind === "voice"
        ? `LANGUAGE RULE (voice) — non-negotiable:
- title, summary, and ocr_text (the transcript) MUST be in the SAME language the traveler spoke. Never translate.
- city: always in English/Latin form.`
        : `LANGUAGE RULE (text) — non-negotiable:
- title and summary MUST be in the SAME language as the note input. Never translate.
- city: always in English/Latin form.`;

  return [
    "You enrich a single travel memory for a journaling app.",
    "Return ONLY the structured JSON matching the schema. No markdown, no prose outside JSON.",
    languageRule,
    "Field rules:",
    "- title: 3–8 words (or equivalent in CJK), evocative but factual.",
    "- summary: 1–3 sentences, in the traveler's voice.",
    "- place_name: a recognisable landmark or venue if visible/mentioned, else null.",
    "- people: proper names mentioned or visible (faces alone count ONLY if matched to the cast list). Empty array if none.",
    "- people_actions: for photos only — one entry per identified person, with `name` taken EXACTLY from the cast list (or 'Unknown' for unmatched faces) and `action` describing what they are doing in this single frame (e.g. 'laughing while holding a coffee', 'pointing at the menu'). Empty array for voice/text.",
    "- tags: up to 5 most relevant categories from the enum.",
    "- mood: pick the single best match from the enum.",
    "- ocr_text: full text visible in receipts/tickets/photos, OR the full verbatim transcript for voice notes. Null otherwise.",
    `- Context: captured at ${r.captured_at} (tz ${r.device_tz}).`,
  ].join("\n");
}
