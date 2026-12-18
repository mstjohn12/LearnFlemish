---
name: ui-ux-design
description: Design or restyle Taayd's mobile-first, Duolingo-inspired interface – the winding learning path, lesson player, exercise cards, feedback sheets, mascot, colours, typography, animations, accessibility and responsive layout (src/components, src/screens, tailwind.config.js). Use for any visual or interaction change, new screen, layout bug on phone/desktop, "make it prettier/more fun", animation, or accessibility issue.
---

# UI/UX Design Specialist

Taayd should feel like a friendly game, not a textbook – and be usable one-handed on a phone at the
in-laws' kitchen table.

## Visual identity

- Name **taayd** (Waregems for "tijd/time" – the signature aai sound). Mascot **Koers**, a little racehorse
  (Waregem Koerse) – `components/Mascot.tsx`, moods: happy, cheer, think, sad, listen.
- Palette (Tailwind): `leie` teal (primary, the river Leie), `zon` sunflower (XP, rewards), `koraal` (errors,
  hearts, recording), `pruim` purple (new/family features), `ink` neutrals. Font: Nunito 700–900.
- Shape language: rounded-2xl cards, chunky 3D buttons (`btn3d` + coloured bottom shadow that collapses on
  press), 2px borders `ink-300/40`.

## Patterns to reuse (components/ui.tsx)

`Button` (primary/secondary/ghost/danger/sun/plum), `ProgressBar`, `Ring`, `Modal` (bottom sheet on mobile),
`Speaker` (normal / 🐢 slow), `ConfidenceBadge` (always show dialect confidence next to content).
Exercise screens: title (“What does this mean?”) → prompt card → options; sticky bottom bar with **Check**,
then a green/red feedback sheet with explanation and **Continue**.

## Principles

- Mobile first: design at 390×844, then `lg:` adds left nav + right side panel. Bottom nav on mobile.
  Respect `env(safe-area-inset-bottom)`.
- Large touch targets (≥44px), keyboard shortcuts 1–4 for choices, visible `focus-ring`.
- Feedback within 100 ms: sfx + colour + motion (`animate-pop`, `animate-shake`); celebrate completions
  (Confetti, mascot cheer) but keep `prefers-reduced-motion` support (index.css).
- Honesty is part of UX: label synthetic audio ⚠, unmeasured meters "n/a" with a reason, awaiting nodes with a
  dashed outline – never hide uncertainty to look polished.
- Reward consistency: messaging after a rough lesson stays encouraging.
- Every button must do something; no placeholders.

## Checklist before shipping a UI change

1. Screenshot at 390px and 1366px (`npm run e2e` writes screenshots; or Playwright ad hoc).
2. Check contrast of text on coloured backgrounds and that icons have `aria-label`s.
3. Check the dark side: errors (mic denied), empty states (no words seen yet), out of hearts.
