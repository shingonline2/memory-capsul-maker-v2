# Memory Capsul — Product Roadmap

Index of milestone build plans. Each `plan/NN-slug.md` is forward-looking
and small; `ARCHITECTURE.md` describes what's already built. `PRD.md` is
the SSOT for intent. `CHANGELOG.md` is the SSOT for history.

| Phase | Theme | Status | Plan |
|---|---|---|---|
| 0 | Repo + Cloud bootstrap | ✅ shipped | (logged in CHANGELOG) |
| 1 | Schema + auth | ✅ shipped | — |
| 2 | Trip CRUD + AppShell | ✅ shipped | — |
| 3 | Capture (photo/voice/text) | ✅ shipped | — |
| 4 | AI enrichment (Gemini + Open-Meteo + Nominatim) | ✅ shipped | — |
| 5 | Library + selection | ✅ shipped | — |
| 6 | Chapter generation + MapLibre | ✅ shipped | — |
| 7 | Design re-skin, animated heroes, delete actions | ✅ shipped | — |
| 8 | i18n, member avatars, MapTiler, language switcher | ✅ shipped | — |
| 9 | Identity grounding + face matching | ✅ shipped | — |
| 10 | Tablet fill, i18n hardening, trip cover from memory | ✅ shipped | — |
| 11 | Floating action bars, image downsampling, retry backoff | ✅ shipped (retry reverted in Phase 12) | — |
| 12 | Edit slot, fail-loud AI, i18n race fix | ✅ shipped | [plan/12-edit-i18n-fail-loud.md](plan/12-edit-i18n-fail-loud.md) |
| 13 | Deterministic i18n, visible chapter Edit, readable long subtitle | ✅ shipped | [plan/13-edit-i18n-proof.md](plan/13-edit-i18n-proof.md) |

Open carry-over deviations to ratify or revert:
- _(none — Phase 13 finalised i18n & chapter Edit; caches confirmed server-only)_
