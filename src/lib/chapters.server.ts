/**
 * Chapter generation orchestrator — server-only. Composes a ChapterSpec from a
 * frozen set of resource ids, calls Gemini once with structured output, and
 * persists an immutable chapter row.
 */
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const GATEWAY_BASE = "https://ai.gateway.lovable.dev/v1";
const CHAT_MODEL = "google/gemini-2.5-flash";

// Palette for per-day route segments + dividers. Stable across re-renders
// because we colour by day index, not by date hash.
const DAY_PALETTE = [
  "#7c3aed",
  "#ec4899",
  "#f59e0b",
  "#10b981",
  "#0ea5e9",
  "#ef4444",
  "#6366f1",
  "#14b8a6",
];

// ---------------------------------------------------------------------------
// ChapterSpec schema — Zod (server validation) + JSON-schema (Gateway).
// ---------------------------------------------------------------------------

export const CardKindEnum = z.enum([
  "photo",
  "voice",
  "text",
  "receipt",
  "ticket",
  "screenshot",
  "weather",
  "place",
  "memory",
]);

export const CardSchema = z.object({
  kind: CardKindEnum,
  resourceId: z.string().nullable(),
  title: z.string().min(1).max(160),
  summary: z.string().max(800).nullable(),
  capturedAt: z.string().nullable(),
  mediaUrl: z.string().nullable(),
  place: z.string().nullable(),
  weatherLabel: z.string().nullable(),
  mood: z.string().nullable(),
  tags: z.array(z.string()).max(8),
  ocrSnippet: z.string().max(600).nullable(),
  lat: z.number().nullable(),
  lng: z.number().nullable(),
});

export const DaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  summary: z.string().min(1).max(400),
  color: z.string(),
  pathSegment: z.array(z.tuple([z.number(), z.number()])),
  cards: z.array(CardSchema),
});

export const InsightsSchema = z.object({
  topEmotion: z.string().nullable(),
  placeCategories: z.array(z.string()).max(8),
  stepsTotal: z.number().int().nonnegative(),
  photoCount: z.number().int().nonnegative(),
  audioCount: z.number().int().nonnegative(),
  weatherSummary: z.string().nullable(),
  topPeople: z.array(z.string()).max(8),
});

export const ChapterSpecSchema = z.object({
  title: z.string().min(1).max(160),
  subtitle: z.string().max(2000).nullable(),
  days: z.array(DaySchema).min(1),
  insights: InsightsSchema,
});
export type ChapterSpec = z.infer<typeof ChapterSpecSchema>;

// AI returns only what it has to author (title, subtitle, per-day summary,
// per-card summary tweak). Everything else (cards, path, insights) is built
// deterministically from the database. Keeps prompts small + cheap.
const AI_OUTPUT_JSON_SCHEMA = {
  name: "ChapterAuthoring",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["title", "subtitle", "daySummaries"],
    properties: {
      title: { type: "string", minLength: 1, maxLength: 160 },
      subtitle: { type: ["string", "null"], maxLength: 2000 },
      daySummaries: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["date", "summary"],
          properties: {
            date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
            summary: { type: "string", minLength: 1, maxLength: 400 },
          },
        },
      },
    },
  },
} as const;

const AiAuthoringSchema = z.object({
  title: z.string().min(1).max(160),
  subtitle: z.string().max(2000).nullable(),
  daySummaries: z.array(
    z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      summary: z.string().min(1).max(400),
    }),
  ),
});

async function callGeminiAuthoring(
  systemPrompt: string,
  userText: string,
  temperature = 0.5,
): Promise<z.infer<typeof AiAuthoringSchema>> {
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) throw new Error("LOVABLE_API_KEY not configured");

  const baseBody = {
    model: CHAT_MODEL,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userText },
    ],
    response_format: { type: "json_schema", json_schema: AI_OUTPUT_JSON_SCHEMA },
    temperature,
  };

  async function once(extra?: string): Promise<unknown> {
    const body = extra
      ? {
          ...baseBody,
          messages: [
            { role: "system", content: systemPrompt + "\n\n" + extra },
            { role: "user", content: userText },
          ],
        }
      : baseBody;
    const res = await fetch(`${GATEWAY_BASE}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`AI Gateway ${res.status}: ${text.slice(0, 400)}`);
    }
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const content = json.choices?.[0]?.message?.content;
    if (!content) throw new Error("AI returned empty content");
    try {
      return JSON.parse(content);
    } catch {
      throw new Error(`AI returned non-JSON: ${content.slice(0, 200)}`);
    }
  }

  const first = AiAuthoringSchema.safeParse(await once());
  if (first.success) return first.data;
  const errMsg = first.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
  const repaired = await once(
    `Your previous JSON failed validation: ${errMsg}. Re-emit valid JSON matching the schema.`,
  );
  const second = AiAuthoringSchema.safeParse(repaired);
  if (!second.success) throw new Error(`AI authoring failed schema twice: ${errMsg}`);
  return second.data;
}

// ---------------------------------------------------------------------------
// Generation
// ---------------------------------------------------------------------------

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
  raw_text: string | null;
  tagged_member_ids: string[] | null;
  resource_enrichments: {
    title: string | null;
    summary: string | null;
    place_name: string | null;
    city: string | null;
    people: string[] | null;
    people_actions: { member_id: string | null; name: string; action: string | null }[] | null;
    tags: string[] | null;
    mood: string | null;
    ocr_text: string | null;
    weather_json: {
      temperature_c: number | null;
      weather_code: number | null;
      summary: string;
    } | null;
  } | null;
};

function dayKey(iso: string): string {
  return iso.slice(0, 10);
}

function cardKindFor(r: ResourceRow): z.infer<typeof CardKindEnum> {
  if (r.kind === "voice") return "voice";
  if (r.kind === "text") return "text";
  const st = r.sub_type;
  if (st === "receipt") return "receipt";
  if (st === "ticket") return "ticket";
  if (st === "screenshot") return "screenshot";
  return "photo";
}

export async function generateChapter(opts: {
  tripId: string;
  ownerId: string;
  resourceIds: string[];
  mode?: "grounded_story" | "magazine_style";
}): Promise<string> {
  const { tripId, ownerId, resourceIds } = opts;
  const mode = opts.mode ?? "magazine_style";
  if (resourceIds.length === 0) throw new Error("No resources selected");

  // 1. Load trip + members + steps + resources (joined enrichment) — admin client
  //    is fine here, ownership is enforced by the calling server-fn.
  const [tripRes, membersRes, stepsRes, resourcesRes] = await Promise.all([
    supabaseAdmin
      .from("trips")
      .select("id, title, start_date, end_date, cities, default_language")
      .eq("id", tripId)
      .maybeSingle(),
    supabaseAdmin
      .from("trip_members")
      .select("id, display_name, relationship")
      .eq("trip_id", tripId),
    supabaseAdmin.from("daily_steps").select("date, steps").eq("trip_id", tripId),
    supabaseAdmin
      .from("resources")
      .select(
        "id, trip_id, owner_id, kind, sub_type, storage_path, captured_at, lat, lng, raw_text, tagged_member_ids, resource_enrichments(title, summary, place_name, city, people, people_actions, tags, mood, ocr_text, weather_json)",
      )
      .eq("trip_id", tripId)
      .in("id", resourceIds),
  ]);

  if (tripRes.error || !tripRes.data) throw new Error(tripRes.error?.message ?? "Trip not found");
  const trip = tripRes.data;
  const members = (membersRes.data ?? []) as {
    id: string;
    display_name: string;
    relationship: string | null;
  }[];
  const steps = (stepsRes.data ?? []) as { date: string; steps: number }[];
  const resources = ((resourcesRes.data ?? []) as unknown as ResourceRow[]).filter(
    (r) => r.owner_id === ownerId,
  );
  if (resources.length === 0) throw new Error("No accessible resources to compose");

  // 2. Sort + group by day
  resources.sort((a, b) => new Date(a.captured_at).getTime() - new Date(b.captured_at).getTime());
  const byDay = new Map<string, ResourceRow[]>();
  for (const r of resources) {
    const k = dayKey(r.captured_at);
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k)!.push(r);
  }
  const dayKeys = Array.from(byDay.keys()).sort();

  // 3. Sign media URLs for photo cards (one round-trip)
  const photoIds = resources.filter((r) => r.kind === "photo" && r.storage_path).map((r) => r);
  const signed = new Map<string, string>();
  await Promise.all(
    photoIds.map(async (r) => {
      const { data: s } = await supabaseAdmin.storage
        .from("resources")
        .createSignedUrl(r.storage_path!, 60 * 60 * 24 * 7); // 7-day for chapter view
      if (s?.signedUrl) signed.set(r.id, s.signedUrl);
    }),
  );

  // 4. Brief Gemini with a compact summary; have it author title + per-day blurbs
  const rosterLines: string[] =
    members.length > 0
      ? [
          "Trip companions (cast list — use these EXACT names; never invent companions):",
          ...members.map(
            (m) => `  • ${m.display_name}${m.relationship ? ` — ${m.relationship}` : ""}`,
          ),
        ]
      : ["Trip companions: (none recorded)"];

  const briefLines: string[] = [
    `Trip: ${trip.title} (${trip.start_date} → ${trip.end_date}, cities: ${(trip.cities ?? []).join(", ") || "—"})`,
    ...rosterLines,
    `Days in chapter: ${dayKeys.join(", ")}`,
    "Memories:",
  ];
  for (const r of resources) {
    const enr = r.resource_enrichments;
    const actions =
      enr?.people_actions && enr.people_actions.length > 0
        ? ` | who: ${enr.people_actions
            .map((p) => `${p.name}${p.action ? ` (${p.action})` : ""}`)
            .join(", ")}`
        : "";
    const tagged =
      r.tagged_member_ids && r.tagged_member_ids.length > 0
        ? ` | tagged: ${r.tagged_member_ids
            .map((id) => members.find((m) => m.id === id)?.display_name)
            .filter(Boolean)
            .join(", ")}`
        : "";
    briefLines.push(
      `- [${dayKey(r.captured_at)}] (${r.kind}${r.sub_type ? "/" + r.sub_type : ""}) ${enr?.title ?? "Untitled"} — ${enr?.summary ?? r.raw_text?.slice(0, 200) ?? ""}${enr?.place_name ? ` @ ${enr.place_name}` : ""}${enr?.mood ? ` [${enr.mood}]` : ""}${actions}${tagged}`,
    );
  }
  const tripLang = ((trip as { default_language?: string }).default_language ?? "en") as
    "en" | "zh-Hant";
  const langDirective =
    tripLang === "zh-Hant"
      ? "Write the chapter in Traditional Chinese (繁體中文)."
      : "Write the chapter in English.";

  const identityRule =
    "IDENTITY RULE — non-negotiable: when you mention a person, use ONLY a name from the cast list above. Never invent, rename, merge, or swap companions. If a memory's `who:` field is empty, do not name anyone. Treat 'Unknown' as an anonymous bystander — describe them without inventing a name.";

  // Subtitle length scales with the number of memories the chapter covers:
  // ~1.5 sentences per memory, clamped so tiny and huge chapters both stay
  // readable. See plan/13-edit-i18n-proof.md.
  const targetSentences = Math.min(24, Math.max(3, Math.ceil(resources.length * 1.5)));
  const subtitleRule = `Write a paragraph SUBTITLE of about ${targetSentences} sentences (never fewer than ${Math.max(2, targetSentences - 2)}). It should read as a flowing prose introduction to the chapter, grounded only in the brief. Prose only — no bullets, no headings, no line breaks between sentences.`;

  const sysPrompt =
    mode === "grounded_story"
      ? [
          "You author one warm, readable travel-journal chapter strictly from the facts in the brief.",
          "Storytelling is allowed — connect the moments into a coherent narrative — but every concrete claim (places, food, people, weather, feelings) must already appear in the brief.",
          "Title reuses the user's own words and concrete details. Avoid invented moods or metaphors.",
          subtitleRule,
          "Each day summary is 2–3 short sentences (≤90 words) grounded only in the brief.",
          identityRule,
          langDirective,
          "Never invent weather, names, places, or feelings not present in the brief.",
        ].join("\n")
      : [
          "You author one expressive travel-magazine chapter from the memories provided.",
          "Write the chapter title, then a paragraph subtitle, then a 2–4 sentence summary per day in confident magazine prose.",
          subtitleRule,
          "Weave atmosphere, sensory detail, and a sense of place — but do not invent factual specifics (place names, dishes, weather, or who was present) that are not in the brief.",
          identityRule,
          langDirective,
        ].join("\n");

  const ai = await callGeminiAuthoring(
    sysPrompt,
    briefLines.join("\n"),
    mode === "grounded_story" ? 0.3 : 0.75,
  );
  const summaryByDay = new Map(ai.daySummaries.map((d) => [d.date, d.summary]));

  // 5. Build the deterministic parts of the spec
  const days: ChapterSpec["days"] = dayKeys.map((d, i) => {
    const list = byDay.get(d) ?? [];
    const path: [number, number][] = list
      .filter((r) => r.lat !== null && r.lng !== null)
      .map((r) => [r.lat!, r.lng!]);
    const cards: ChapterSpec["days"][number]["cards"] = list.map((r) => {
      const enr = r.resource_enrichments;
      const weatherLabel = enr?.weather_json
        ? `${enr.weather_json.summary}${
            typeof enr.weather_json.temperature_c === "number"
              ? `, ${enr.weather_json.temperature_c}°C`
              : ""
          }`
        : null;
      return {
        kind: cardKindFor(r),
        resourceId: r.id,
        title: enr?.title ?? r.raw_text?.slice(0, 80) ?? "Untitled",
        summary: enr?.summary ?? (r.raw_text ? r.raw_text.slice(0, 400) : null),
        capturedAt: r.captured_at,
        mediaUrl: signed.get(r.id) ?? null,
        place: enr?.place_name ?? enr?.city ?? null,
        weatherLabel,
        mood: enr?.mood ?? null,
        tags: enr?.tags ?? [],
        ocrSnippet: enr?.ocr_text ? enr.ocr_text.slice(0, 600) : null,
        lat: r.lat,
        lng: r.lng,
      };
    });
    return {
      date: d,
      summary: summaryByDay.get(d) ?? "",
      color: DAY_PALETTE[i % DAY_PALETTE.length],
      pathSegment: path,
      cards,
    };
  });

  // 6. Insights — derived from the bag, not AI
  const moods = resources.map((r) => r.resource_enrichments?.mood).filter(Boolean) as string[];
  const placeCats = Array.from(
    new Set(
      resources
        .flatMap((r) => r.resource_enrichments?.tags ?? [])
        .filter((t): t is string => typeof t === "string"),
    ),
  ).slice(0, 8);
  const peopleCounts = new Map<string, number>();
  for (const r of resources) {
    const aiPeople = r.resource_enrichments?.people ?? [];
    for (const p of aiPeople) peopleCounts.set(p, (peopleCounts.get(p) ?? 0) + 1);
    for (const id of r.tagged_member_ids ?? []) {
      const m = members.find((x) => x.id === id);
      if (m) peopleCounts.set(m.display_name, (peopleCounts.get(m.display_name) ?? 0) + 2);
    }
  }
  const topPeople = Array.from(peopleCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([n]) => n);
  const photoCount = resources.filter((r) => r.kind === "photo").length;
  const audioCount = resources.filter((r) => r.kind === "voice").length;
  const stepsTotal = steps
    .filter((s) => dayKeys.includes(s.date))
    .reduce((acc, s) => acc + (s.steps ?? 0), 0);
  const weatherSummaries = resources
    .map((r) => r.resource_enrichments?.weather_json?.summary)
    .filter((s): s is string => typeof s === "string");
  const weatherSummary =
    weatherSummaries.length > 0
      ? Array.from(new Set(weatherSummaries)).slice(0, 4).join(" · ")
      : null;
  const topEmotion = mostFrequent(moods);

  const spec: ChapterSpec = {
    title: ai.title,
    subtitle: ai.subtitle,
    days,
    insights: {
      topEmotion,
      placeCategories: placeCats,
      stepsTotal,
      photoCount,
      audioCount,
      weatherSummary,
      topPeople,
    },
  };

  // 7. Validate spec end-to-end before persisting
  const parsed = ChapterSpecSchema.safeParse(spec);
  if (!parsed.success) {
    throw new Error(`ChapterSpec validation failed: ${parsed.error.message.slice(0, 400)}`);
  }

  // 8. Persist
  const coverUrl =
    days.flatMap((d) => d.cards).find((c) => c.kind === "photo" && c.mediaUrl)?.mediaUrl ?? null;

  const { data: row, error } = await supabaseAdmin
    .from("chapters")
    .insert({
      trip_id: tripId,
      owner_id: ownerId,
      title: spec.title,
      cover_url: coverUrl,
      spec_json: spec,
      resource_ids: resources.map((r) => r.id),
      mode,
    })
    .select("id")
    .single();
  if (error) throw new Error(`Persist chapter: ${error.message}`);
  return row.id;
}

function mostFrequent(arr: string[]): string | null {
  if (arr.length === 0) return null;
  const m = new Map<string, number>();
  for (const x of arr) m.set(x, (m.get(x) ?? 0) + 1);
  let best: [string, number] | null = null;
  for (const e of m) if (!best || e[1] > best[1]) best = e;
  return best?.[0] ?? null;
}
