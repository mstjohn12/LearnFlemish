# Development plan

| Phase | Status | Notes |
|---|---|---|
| 1 Research & planning | ✅ v1 | docs/research.md; architecture below; API needs in README |
| 2 Design | ✅ v1 | identity (taayd, Koers the horse, Leie palette), path, lesson & exercise UIs |
| 3 Core | ✅ v1 | curriculum JSON, exercise engine, SRS per skill, gamification, local + Supabase storage |
| 4 Voice | ✅ v1 / ⏳ data | recording, Web Speech, server STT/Azure, acoustic DSP, feedback. Needs native recordings |
| 5 QA | ✅ v1 | 22 unit tests, 18-check Playwright e2e on mobile + desktop, fake mic |
| 6 Polish | ongoing | animations, sfx, celebrations, reduced-motion |

Architecture: Vite + React 18 + TypeScript + Tailwind; content as JSON in /public (editable without rebuild);
storage adapter (localStorage default, Supabase when configured); IndexedDB for audio; optional Node speech
proxy so no API key reaches the browser; interchangeable audio providers (family → curated → synthetic).

Next iterations: Family Lab session → merge recordings → recalibrate acoustic scoring on real pairs; add HIDD
and Blancquaert sentences; Supabase Storage upload for family audio; PWA/offline install; streak reminders.
