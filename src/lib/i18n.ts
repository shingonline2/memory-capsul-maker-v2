/**
 * App UI translation store — deterministic, synchronous, dependency-free.
 *
 * Why this exists (Phase 13, ADR-0051): repeated user-facing `nav.home` /
 * `trip.members` leaks proved that the react-i18next hook path was racing
 * across route chunks — the hook returned raw keys because a second i18next
 * singleton mounted before `init` bound resources. This module removes the
 * async surface entirely. Translations come from an in-module dictionary,
 * the current language lives in `localStorage["mc.lang"]` (PRD D8 SSOT),
 * and every subscriber is a `useSyncExternalStore` reader.
 *
 * Migration note: this file also exports a `useTranslation` shim so
 * existing `import { useTranslation } from "react-i18next"` call sites can
 * be flipped to `from "@/lib/i18n"` without changing their bodies.
 */
import { useSyncExternalStore } from "react";

const STORAGE_KEY = "mc.lang";
const EVENT = "mc:languagechange";

const dictionaries = {
  en: {
    nav: {
      home: "Home",
      library: "Library",
      chapters: "Chapters",
      capture: "Capture",
      newTrip: "New Trip",
      signOut: "Sign out",
      signIn: "Sign in",
      more: "More",
      account: "Account",
    },
    common: {
      save: "Save",
      saving: "Saving…",
      cancel: "Cancel",
      delete: "Delete",
      edit: "Edit",
      clear: "Clear",
      back: "Back",
      loading: "Loading…",
      language: "Language",
      retry: "Retry",
      add: "Add",
      change: "Change",
      remove: "Remove",
      close: "Close",
      replace: "Replace",
    },
    auth: {
      title: "Welcome to Memory Capsul",
      subtitle: "Turn your trip's media into one revisitable, shareable chapter.",
      google: "Continue with Google",
      email: "Email",
      password: "Password",
      signIn: "Sign in",
      signUp: "Create account",
      switchToSignUp: "New here? Create an account",
      switchToSignIn: "Have an account? Sign in",
    },
    tripsList: {
      title: "Your Trips",
      subtitle: "Each trip becomes a revisitable chapter.",
      empty: "No trips yet.",
      emptyHint: "Start a trip to begin capturing memories.",
      startFirst: "Start your first trip",
      newTrip: "New trip",
      resourceCount_one: "{{count}} resource",
      resourceCount_other: "{{count}} resources",
    },
    trip: {
      newHeader: "New chapter",
      newTitle: "Start a trip",
      editHeader: "Edit trip",
      title: "Title",
      titlePlaceholder: "Hokkaido in February",
      start: "Start",
      end: "End",
      cities: "Cities",
      citiesPlaceholder: "Sapporo, Otaru… (Enter to add)",
      members: "Travel companions",
      memberNamePlaceholder: "Name",
      memberRelationshipPlaceholder: "Relationship (e.g. Dad, friend)",
      addMember: "Add companion",
      membersHint:
        "Free-text labels — no accounts needed. A relationship label helps the AI tell people apart.",
      profilePhotos: "Profile photos",
      profilePhotosHint: "Saving here uploads immediately — separate from the rest of the form.",
      defaultLanguage: "Chapter language",
      defaultLanguageHint:
        "Chapters use this language. Individual memories keep their original language.",
      create: "Create trip",
      creating: "Creating…",
      saveChanges: "Save changes",
      deleteConfirmTitle: "Delete this trip?",
      deleteConfirmBody:
        "This removes the trip and all its captures, enrichments, and chapters. This cannot be undone.",
      deleteTrip: "Delete trip",
      days_one: "{{count}} day",
      days_other: "{{count}} days",
      route: "Route",
      pins_one: "{{count}} pin",
      pins_other: "{{count}} pins",
      daysAndSteps: "Days & Steps",
      stepsPrompt: "How many steps did you walk?",
      steps: "Steps",
      stepsPlaceholder: "e.g. 8,912",
      recentCaptures: "Recent captures",
      captureMemory: "Capture Memory",
      libraryTile: "Library",
      chaptersTile: "Chapters",
      browse: "Browse →",
      open: "Open →",
      resourceCount_one: "{{count}} resource",
      resourceCount_other: "{{count}} resources",
      chapterCount_one: "{{count}} chapter",
      chapterCount_other: "{{count}} chapters",
    },
    capture: {
      title: "Capture Memory",
      ask: "What would you like to add?",
      photo: "Photo / Receipt / Ticket / Screenshot",
      photoHint: "Use camera or photo library",
      voice: "Voice Note",
      voiceHint: "Record audio",
      text: "Text Note",
      textHint: "Write something",
      subPhoto: "Photo",
      subReceipt: "Receipt",
      subTicket: "Ticket",
      subScreenshot: "Screenshot",
      changeType: "← Change type",
      autoEnriched: "All memories are auto-enriched",
      autoEnrichedHint: "Place, weather, people, mood and more — in your original language.",
      save: "Save capture",
      saving: "Saving…",
      captured: "Captured",
      location: "Location",
      readingExif: "Reading EXIF…",
      takeOrPick: "Take or pick a {{kind}}",
      cameraOrLibrary: "Camera or photo library",
      tagMembers: "Tag members",
      tagMembersEmpty: "Add members to this trip first to tag them in your memories.",
      textPlaceholder: "What happened just now? What did it feel like?",
      voiceStart: "Record",
      voiceStop: "Stop",
      voiceDiscard: "Discard",
      voiceDuration: "Duration",
      capturedToast: "Captured — enriching in the background.",
    },
    library: {
      title: "Library",
      empty: "Nothing here yet.",
      emptyHint: "Captured memories show up here once enriched.",
      filterDay: "Day",
      filterKind: "Type",
      filterTag: "Tag",
      filterMood: "Mood",
      filterCity: "City",
      filterMember: "Tagged",
      filterAll: "All",
      clearFilters: "Clear filters",
      selected_one: "{{count}} selected",
      selected_other: "{{count}} selected",
      generateChapter: "Generate chapter",
      stillEnriching: "{{processing}} of {{total}} still processing",
      cancelSelection: "Cancel",
    },
    chapters: {
      title: "Chapters",
      empty: "No chapters yet.",
      emptyHint: "Pick memories in the Library and generate one.",
      newChapter: "New chapter",
      generating: "Generating chapter…",
      mode: "Mode",
      modeGroundedStory: "Grounded story",
      modeMagazineStyle: "Magazine",
      modeGroundedStoryHint: "Warm journal voice, sticks tight to your facts.",
      modeMagazineStyleHint: "Expressive prose; richer atmosphere, same facts.",
      generate: "Generate",
      edit: "Edit chapter",
      deleteConfirm: "Delete this chapter?",
      eyebrow: "Chapter",
    },
    resource: {
      edit: "Edit memory",
      titleField: "Title",
      summary: "Summary",
      placeName: "Place",
      city: "City",
      people: "People",
      tags: "Tags",
      mood: "Mood",
      ocrText: "OCR / Transcript",
      rawText: "Note",
      capturedAt: "Captured at",
      weather: "Weather",
      gps: "Location",
      tagMembers: "Tagged members",
      delete: "Delete memory",
      deleteConfirm: "Delete this memory? This cannot be undone.",
      enriching: "Enriching…",
      enrichmentFailed: "Enrichment unavailable",
      retryEnrichment: "Retry",
    },
  },
  "zh-Hant": {
    nav: {
      home: "首頁",
      library: "資料庫",
      chapters: "篇章",
      capture: "捕捉",
      newTrip: "新旅程",
      signOut: "登出",
      signIn: "登入",
      more: "更多",
      account: "帳號",
    },
    common: {
      save: "儲存",
      saving: "儲存中…",
      cancel: "取消",
      delete: "刪除",
      edit: "編輯",
      clear: "清除",
      back: "返回",
      loading: "載入中…",
      language: "語言",
      retry: "重試",
      add: "新增",
      change: "更換",
      remove: "移除",
      close: "關閉",
      replace: "重新選擇",
    },
    auth: {
      title: "歡迎使用 Memory Capsul",
      subtitle: "把旅程的相片與聲音，編成可重溫、可分享的篇章。",
      google: "使用 Google 繼續",
      email: "電郵",
      password: "密碼",
      signIn: "登入",
      signUp: "建立帳號",
      switchToSignUp: "第一次使用？建立帳號",
      switchToSignIn: "已有帳號？登入",
    },
    tripsList: {
      title: "你的旅程",
      subtitle: "每段旅程都會變成可重溫的篇章。",
      empty: "還沒有旅程。",
      emptyHint: "建立旅程，開始記錄回憶。",
      startFirst: "建立第一段旅程",
      newTrip: "新旅程",
      resourceCount_one: "{{count}} 個資源",
      resourceCount_other: "{{count}} 個資源",
    },
    trip: {
      newHeader: "新篇章",
      newTitle: "建立旅程",
      editHeader: "編輯旅程",
      title: "標題",
      titlePlaceholder: "二月北海道",
      start: "開始",
      end: "結束",
      cities: "城市",
      citiesPlaceholder: "札幌、小樽…（按 Enter 加入）",
      members: "同行旅伴",
      memberNamePlaceholder: "名字",
      memberRelationshipPlaceholder: "關係（例如 爸爸、朋友）",
      addMember: "新增旅伴",
      membersHint: "純粹文字標籤，不需註冊。輸入「關係」可讓 AI 分辨人物身份。",
      profilePhotos: "個人照片",
      profilePhotosHint: "在這裡儲存會立即上傳，與下方表單分開。",
      defaultLanguage: "篇章語言",
      defaultLanguageHint: "此旅程的篇章將以此語言生成，個別回憶保持原本語言。",
      create: "建立旅程",
      creating: "建立中…",
      saveChanges: "儲存變更",
      deleteConfirmTitle: "確定刪除此旅程？",
      deleteConfirmBody: "將會刪除此旅程及其所有回憶、AI 內容與篇章，且無法復原。",
      deleteTrip: "刪除旅程",
      days_one: "{{count}} 天",
      days_other: "{{count}} 天",
      route: "路線",
      pins_one: "{{count}} 個地點",
      pins_other: "{{count}} 個地點",
      daysAndSteps: "每日步數",
      stepsPrompt: "今天走了多少步？",
      steps: "步數",
      stepsPlaceholder: "例如 8,912",
      recentCaptures: "最近的回憶",
      captureMemory: "捕捉回憶",
      libraryTile: "資料庫",
      chaptersTile: "篇章",
      browse: "瀏覽 →",
      open: "開啟 →",
      resourceCount_one: "{{count}} 個資源",
      resourceCount_other: "{{count}} 個資源",
      chapterCount_one: "{{count}} 個篇章",
      chapterCount_other: "{{count}} 個篇章",
    },
    capture: {
      title: "捕捉回憶",
      ask: "想新增甚麼？",
      photo: "相片／收據／票據／截圖",
      photoHint: "使用相機或相簿",
      voice: "語音筆記",
      voiceHint: "錄製音訊",
      text: "文字筆記",
      textHint: "寫些甚麼",
      subPhoto: "相片",
      subReceipt: "收據",
      subTicket: "票據",
      subScreenshot: "截圖",
      changeType: "← 更換類型",
      autoEnriched: "所有回憶都會自動分析",
      autoEnrichedHint: "地點、天氣、人物、情緒等資訊，以原本語言整理。",
      save: "儲存回憶",
      saving: "儲存中…",
      captured: "拍攝時間",
      location: "位置",
      readingExif: "讀取 EXIF…",
      takeOrPick: "拍攝或選擇{{kind}}",
      cameraOrLibrary: "相機或相簿",
      tagMembers: "標記人物",
      tagMembersEmpty: "先在旅程中加入旅伴，才可在回憶中標記他們。",
      textPlaceholder: "剛剛發生了甚麼？感覺如何？",
      voiceStart: "開始錄音",
      voiceStop: "停止",
      voiceDiscard: "捨棄",
      voiceDuration: "長度",
      capturedToast: "已儲存，AI 正在背景分析。",
    },
    library: {
      title: "資料庫",
      empty: "資料庫是空的。",
      emptyHint: "捕捉的回憶分析完成後會出現在這裡。",
      filterDay: "日期",
      filterKind: "類型",
      filterTag: "標籤",
      filterMood: "情緒",
      filterCity: "城市",
      filterMember: "標記",
      filterAll: "全部",
      clearFilters: "清除篩選",
      selected_one: "已選 {{count}} 項",
      selected_other: "已選 {{count}} 項",
      generateChapter: "生成篇章",
      stillEnriching: "{{processing}} / {{total}} 項仍在分析",
      cancelSelection: "取消",
    },
    chapters: {
      title: "篇章",
      empty: "還沒有篇章。",
      emptyHint: "到資料庫挑選回憶，再生成篇章。",
      newChapter: "新篇章",
      generating: "生成篇章中…",
      mode: "風格",
      modeGroundedStory: "紀實旅誌",
      modeMagazineStyle: "雜誌風格",
      modeGroundedStoryHint: "貼近事實、溫暖的日記語調。",
      modeMagazineStyleHint: "意象豐富的雜誌文筆，事實相同。",
      generate: "生成",
      edit: "編輯篇章",
      deleteConfirm: "確定刪除此篇章？",
      eyebrow: "篇章",
    },
    resource: {
      edit: "編輯回憶",
      titleField: "標題",
      summary: "摘要",
      placeName: "地點",
      city: "城市",
      people: "人物",
      tags: "標籤",
      mood: "情緒",
      ocrText: "OCR／逐字稿",
      rawText: "筆記",
      capturedAt: "拍攝時間",
      weather: "天氣",
      gps: "位置",
      tagMembers: "標記人物",
      delete: "刪除回憶",
      deleteConfirm: "確定刪除此回憶？無法復原。",
      enriching: "AI 分析中…",
      enrichmentFailed: "AI 分析失敗",
      retryEnrichment: "重試",
    },
  },
} as const;

export type AppLanguage = "en" | "zh-Hant";

function normaliseLang(raw: string | null | undefined): AppLanguage {
  if (!raw) return "en";
  return raw.toLowerCase().startsWith("zh") ? "zh-Hant" : "en";
}

// --- Store ----------------------------------------------------------------

let currentLang: AppLanguage = (() => {
  if (typeof window === "undefined") return "en";
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored) return normaliseLang(stored);
  } catch {
    /* localStorage unavailable */
  }
  if (typeof navigator !== "undefined" && navigator.language) {
    return normaliseLang(navigator.language);
  }
  return "en";
})();

if (typeof document !== "undefined") {
  document.documentElement.lang = currentLang;
}

const listeners = new Set<() => void>();

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function getSnapshot(): AppLanguage {
  return currentLang;
}

function getServerSnapshot(): AppLanguage {
  return "en";
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEY) {
      currentLang = normaliseLang(e.newValue);
      if (typeof document !== "undefined") document.documentElement.lang = currentLang;
      listeners.forEach((l) => l());
    }
  });
  window.addEventListener(EVENT, () => {
    listeners.forEach((l) => l());
  });
}

export function setAppLanguage(code: AppLanguage): void {
  currentLang = code;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, code);
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new Event(EVENT));
  }
  if (typeof document !== "undefined") {
    document.documentElement.lang = code;
  }
  listeners.forEach((l) => l());
}

export function getAppLanguage(): AppLanguage {
  return currentLang;
}

// --- Translation ----------------------------------------------------------

function lookup(lang: AppLanguage, key: string): string | undefined {
  const parts = key.split(".");
  let node: unknown = dictionaries[lang];
  for (const p of parts) {
    if (node && typeof node === "object" && p in (node as Record<string, unknown>)) {
      node = (node as Record<string, unknown>)[p];
    } else {
      return undefined;
    }
  }
  return typeof node === "string" ? node : undefined;
}

function interpolate(template: string, params?: Record<string, unknown>): string {
  if (!params) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const v = params[name];
    return v === undefined || v === null ? "" : String(v);
  });
}

function translate(lang: AppLanguage, key: string, params?: Record<string, unknown>): string {
  // Plural handling — reuse i18next-style `_one`/`_other` suffixes so the
  // dictionary above stays familiar.
  if (params && typeof params.count === "number") {
    const suffix = params.count === 1 ? "_one" : "_other";
    const pluralHit = lookup(lang, key + suffix);
    if (pluralHit !== undefined) return interpolate(pluralHit, params);
  }
  const hit = lookup(lang, key);
  if (hit !== undefined) return interpolate(hit, params);
  // Fallback: try English before returning the key so a missing zh string
  // still shows readable text instead of `nav.home`.
  if (lang !== "en") {
    const enHit =
      params && typeof params.count === "number"
        ? lookup("en", key + (params.count === 1 ? "_one" : "_other"))
        : undefined;
    const anyEn = enHit ?? lookup("en", key);
    if (anyEn !== undefined) return interpolate(anyEn, params);
  }
  return key;
}

// --- React hook (react-i18next compatible) --------------------------------

type TFunction = (key: string, params?: Record<string, unknown>) => string;

export function useAppLanguage(): AppLanguage {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/**
 * Drop-in replacement for `useTranslation` from `react-i18next`. Returns
 * `t` bound to the current language and an `i18n`-shaped object exposing
 * `language`, `resolvedLanguage`, and a `changeLanguage` method. Kept
 * intentionally minimal — only the surface actually used in this app.
 */
export function useTranslation(): {
  t: TFunction;
  i18n: {
    language: AppLanguage;
    resolvedLanguage: AppLanguage;
    changeLanguage: (code: AppLanguage) => Promise<void>;
  };
} {
  const lang = useAppLanguage();
  const t: TFunction = (key, params) => translate(lang, key, params);
  return {
    t,
    i18n: {
      language: lang,
      resolvedLanguage: lang,
      changeLanguage: async (code: AppLanguage) => {
        setAppLanguage(code);
      },
    },
  };
}

// Legacy default export: some modules read `i18n.language` from a default
// import. Provide a live-reading shim rather than a stale snapshot.
const i18nShim = {
  get language() {
    return currentLang;
  },
  get resolvedLanguage() {
    return currentLang;
  },
  changeLanguage: async (code: AppLanguage) => {
    setAppLanguage(code);
  },
};

export default i18nShim;
