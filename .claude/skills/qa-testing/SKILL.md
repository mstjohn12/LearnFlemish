---
name: qa-testing
description: Test and quality-check Taayd end to end – unit tests (Vitest), content integrity, Playwright e2e with a fake microphone, mobile/desktop screenshots, persistence, lesson progression, audio/mic flows, accessibility. Use after any feature change, before committing, when something "doesn't work", or when asked to verify lessons, scoring, Family Lab, or layouts.
---

# Full-Stack Testing & QA

Test as you build: every change should leave `npm test`, `npx tsc -p tsconfig.json` and `npm run e2e` green.

## Commands

```bash
npm test                      # Vitest: content integrity, text matching, SRS, generator, gamification, assessment, DSP
npx tsc -p tsconfig.json      # type check
npm run dev &                 # http://localhost:5173
npm run e2e                   # Playwright (Chromium, fake mic) → screenshots in test-results/ (SHOTS=dir to override)
```
Playwright is preinstalled globally; e2e.mjs loads it with `createRequire`. Don't `npx playwright install`.

## What the e2e covers (tests/e2e.mjs)

Path → lesson (flashcards, MC, listening, translate, build, fill) answered correctly via the DEV-only
`window.__taaydEx` hook with one deliberate mistake (tests re-queue) → unlock → speaking with fake mic →
scenario → dictionary detail → Family Lab add word + verify + record → family recording becomes the audio
source and acoustic comparison runs → reload persistence → desktop layout → badges → zero console errors.

## Checklist for new work

- **Content**: every lesson entry exists, sources/features resolve (engine.test.ts). Run after editing JSON.
- **Progression**: complete node → next unlocks; checkpoint ≥80% unlocks earlier nodes; awaiting nodes don't block.
- **Persistence**: localStorage key `taayd.progress.v1`, audio in IndexedDB `taayd-audio`; reload keeps state.
- **Audio/mic**: permission denied (use a context without the permission), no mic, HTTPS requirement,
  Safari mp4 – the user must always get a readable message and a "Skip for now".
- **Honesty**: synthetic audio labelled; meters `n/a` without a native reference; text-only scores say
  "intelligibility".
- **Layouts**: look at screenshots at 390px and 1366px (Read the PNGs); check nothing overlaps the bottom nav.
- **Accessibility**: buttons have names (e2e uses `getByRole`, which doubles as an a11y check), focus rings
  visible, keyboard 1–4 works.

Report results faithfully: list failing checks with their output; don't mark work done while anything fails.
Flaky? Prefer `waitFor` over fixed sleeps, and clear DEV hooks between screens.
