# taayd — learn the Waregem dialect

A Duolingo-style app for learning **Waregems**, the dialect of Waregem (West Flanders, Belgium), with
speaking practice at its core. *Taayd* is Waregems for *tijd* (time); its wide "aai" vowel is the
sound that sets Waregem apart from generic West Flemish (*tied*).

```bash
npm install
npm run dev          # http://localhost:5173  (mic needs localhost or https)
npm test             # 22 unit tests (content integrity, SRS, scoring, DSP…)
npm run e2e          # Playwright end-to-end with a fake microphone (dev server must be running)
npm run server       # optional speech backend for OpenAI / Azure (see below)
```

## What's in it

- **Learning path**: 6 levels, 12 units, 49 nodes. Lessons, speaking drills, reviews, checkpoints (you can
  jump ahead by passing one), conversation scenarios, milestone chests, and honest “awaiting content” nodes.
- **8 exercise types**: flashcards (easy/difficult/unfamiliar), multiple choice both directions, listening
  (gets faster as you improve), typed translation (forgiving of accents and typos, accepts variants, spots
  standard-Dutch answers), sentence building, fill-in-the-blank, speaking, interactive conversations.
- **Speaking practice**: native audio (when recorded), slow replay, microphone recording, speech recognition,
  **acoustic comparison with the native recording** (MFCC + DTW sound match localised to words,
  syllable rhythm, stress, speaker-normalised intonation, tempo), word highlights, score ring, specific feedback,
  your-voice vs. model playback, unlimited retries. Falls back gracefully (self-assessment) when there's no
  recogniser and no reference.
- **Adaptive review**: spaced repetition per word *and per skill* (understand / produce / listen / speak),
  so words you understand but can't say come back as speaking drills.
- **Gamification**: XP, levels, streaks, 10-minute daily goal (5–30 adjustable), hearts (never lost while
  speaking or practising), 13 badges, daily and weekly challenges, celebrations.
- **Dialect database** (Words tab): every entry has English, standard Dutch, respelling, notes, variants,
  West Flemish comparison, sound features, confidence tier, sources and your personal stats.
- **Family Lab**: native speakers confirm/correct entries, record reference audio (stored with speaker name,
  birth year and village), add new words (they form a “Family words” unit), and export/import everything as JSON.

## Authenticity: what was verified and what was not

Research found ~50 forms that sources attribute to Waregem. Every one is in `public/content/lexicon.json`
with its source and a confidence tier:

| Tier | Meaning | Count |
|---|---|---|
| academic | Ghent University dialectology / peer-reviewed work naming Waregem | 5 |
| community | Waregem-labelled community dictionaries (mijnwoordenboek.nl, woorden.org, Deboosere) | 43 |
| anecdotal | forum/blog remarks by locals | 4 |
| family | confirmed in the Family Lab by a native speaker | 0 so far |

**No entry is native-verified yet, and there is no authentic Waregem audio yet.** The app labels the
browser's synthetic voice as “not Waregem pronunciation”. Topics with no reliable Waregem source (numbers,
questions, in-laws vocabulary, shopping, time, introductions, work, feelings, jokes, invitations, past/future)
appear as **awaiting** nodes that ask your family a concrete question instead of inventing content.

Key finding used throughout: dialectologists describe Waregem as a transitional dialect between Kortrijk and
Deinze, distinguished from non-diphthongising West Flemish by *over-diphthongisation* (*taayd*, *ooys*,
*brouwk*) — see `docs/research.md`.

## Speech technology — what is measured, honestly

| Signal | Source | Needs |
|---|---|---|
| Word accuracy / intelligibility | Browser Web Speech (nl-BE) or OpenAI transcription | Chrome/Edge/Safari; or `OPENAI_API_KEY` on the server |
| Sound match, rhythm, stress, intonation, tempo | In-browser DSP vs. native recording | A Family Lab or curated recording of the phrase |
| Phoneme scores | Azure Pronunciation Assessment (nl-NL model) | `AZURE_SPEECH_KEY` on the server |

All recognisers are trained on standard Dutch. A transcript match proves you were understood, not that your
vowel was the Waregem one; the app says so in its feedback. Acoustic scores are heuristic (calibrated on
synthetic speech) until there are real native/learner recordings to fit them on.

## Optional services (paid / credentials)

- **OpenAI** (`OPENAI_API_KEY`, ~$0.006/min audio): server transcription, useful on browsers without Web Speech (Firefox).
- **Azure Speech** (`AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`; free tier 5 h/month): phoneme-level assessment.
- **Supabase** (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`; free tier): accounts (magic-link email) and
  cloud sync. Apply `supabase/schema.sql`. Without it, everything is stored locally in the browser.

Copy `.env.example` to `.env`. Secrets are read only by `server/index.mjs`; never prefix them with `VITE_`.

## Project layout

```
public/content/   lexicon.json · curriculum.json · sources.json   ← edit content without rebuilding
public/audio/     curated recordings referenced from lexicon.json
src/engine/       srs, lessonGen, gamification, text matching (pure, unit-tested)
src/speech/       audio providers, recorder, recognisers, dsp, assess
src/store/        state, storage adapters (local / Supabase), IndexedDB audio
src/screens/      Path, Lesson, Scenario, Practice, Words, FamilyLab, Profile
server/           optional speech proxy (keys stay server-side)
supabase/         database schema with row-level security
.claude/skills/   6 project skills (dialect research, curriculum, speech, UI, gamification, QA)
docs/             research notes and development plan
```

## Next steps

1. **Sit with your family in the Family Lab**: verify the 52 entries, record each one, and answer the
   “awaiting” questions. That one session turns on acoustic scoring everywhere and unlocks new units.
2. Read the Ghent University sources the sandbox couldn't reach (HIDD Waregem page, Blancquaert O080
   transcriptions, dialectloket recordings) and add their sentences.
3. Merge Family Lab exports into `public/content` so recordings ship with the app.
