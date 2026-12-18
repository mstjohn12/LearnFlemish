---
name: dialect-research
description: Research, verify and add Waregem (West Flanders) dialect content for the Taayd app – vocabulary, phrases, pronunciation, sayings, sources and confidence ratings in public/content/lexicon.json and sources.json. Use this skill whenever anyone adds or edits a dialect word, phrase, example sentence, respelling, scenario line or lesson content, asks "how do you say X in Waregems/West Flemish", imports Family Lab exports, or mentions dialect sources (mijnwoordenboek, e-WVD, HIDD, Blancquaert, dialectloket) – even if they only ask for "more lessons" or "a new unit".
---

# Waregem Dialect Researcher

The app's whole promise is *authentic Waregem dialect*. A single invented phrase, or a generic West Flemish
(Bruges/Westhoek) form presented as Waregems, quietly teaches the learner something their in-laws will
never say. So the job is as much about saying "we don't know yet" as about finding words.

## What makes Waregem different (know this before judging a source)

- Waregem is a **transitional dialect** on the border with East Flanders, between Kortrijk and Deinze.
- Its hallmark is **over-diphthongisation** (Het Dialectenboek 7; Rys, Taal en Tongval 55):
  `taayd` (tijd) not West Flemish `tied`; `ooys` (huis) not `uus`; `brouwk` (broek) – a local shibboleth.
- Long vowels break: `brooëd`, `buuëm`, `brieëd`; aa → `oa` (`boaërd`). g ≈ h; initial h often dropped; sch → sk.
- Beveren-Leie (a Waregem borough near Harelbeke) is reported to sound more West Flemish – variation
  *inside* the municipality is real. Record the speaker's village.

If a source gives `tied`/`uus`-type forms for Waregem, be suspicious: it is probably generic West Flemish.

## Rules for an entry

1. **Only attested forms go in `dialect`.** A source must attribute the form to Waregem (or a Waregem
   borough). Forms from Kortrijk, Izegem, Bachten de Kupe etc. go only in `compare.westFlemish`.
2. **Copy spelling verbatim** from the source. Put alternative spellings in `variants` with a note.
3. **Never compose new dialect sentences** from attested words. Grammar/word order cannot be inferred
   safely. A scenario may chain attested phrases with English narration in between.
4. **Mark your own inferences** as such in `notes` ("our inference – check with family").
5. **Confidence tier** (`confidence`): `academic` (university dialectology naming Waregem) >
   `community` (Waregem-labelled community dictionary, e.g. mijnwoordenboek.nl – user-contributed) >
   `anecdotal` (forum/blog). `family` = added/confirmed in the in-app Family Lab by a native speaker.
   `nativeVerified` stays `false` until a native Waregem speaker confirms.
6. **Respelling** is an English-speaker approximation derived from the source spelling. Keep it consistent
   (CAPS = stressed syllable) and never present it as verified.
7. **asrHints**: standard-Dutch strings a recogniser is likely to output when the phrase is said correctly
   (the speech engine uses them for intelligibility, not dialect accuracy).
8. **Avoid offensive items** (e.g. words built on historical slurs) unless clearly flagged; skip by default.
9. If no reliable source exists, add an `awaiting` node in curriculum.json with a concrete `need` question
   for the family instead of content.

## Entry template (public/content/lexicon.json)

```json
{ "id": "skwoanwere", "dialect": "'t es skwoan were", "english": "it's nice weather", "dutch": "het is mooi weer",
  "respelling": "tuss SKWAHN WAY-ruh", "category": "weather", "pos": "sentence",
  "notes": "'Skwoan' = schoon: sch → sk and oo → oa.", "variants": [{ "form": "Tes skwoan were", "note": "spelling as submitted" }],
  "example": null, "sources": ["deboosere"], "confidence": "community", "nativeVerified": false,
  "audio": [], "focus": ["sk", "aa-oa"], "asrHints": ["het is schoon weer"] }
```
Every `sources` id must exist in `public/content/sources.json` and every `focus` id in `lexicon.features`
– `npm test` enforces this.

## Where to look (most to least authoritative)

- Ghent University: HIDD `hidd.ugent.be/waregem` (Kloeke O080p), Blancquaert sentences
  `dialectzinnen.ugent.be` (O080_Waregem.pdf), e-WVD `e-wvd.be`, recordings on `dialectloket.be`
  ("Stemmen uit het verleden"). Check licence before shipping any audio.
- Rys (2003) Taal en Tongval 55 – phonology/levelling in Waregem.
- mijnwoordenboek.nl/dialect/Waregems – large but user-contributed; spellings unvetted.
- The learner's family via the Family Lab – the only route to `nativeVerified: true`.

Note: the build sandbox may block some of these hosts; WebSearch excerpts work but say in `sources.note`
when an entry was read via excerpt rather than the full page.

## Merging Family Lab exports

Exports (`taayd-family-v1` JSON) carry entries + base64 audio. To publish: write audio to
`public/audio/<id>.<ext>`, replace `idb:` srcs with `/audio/...`, keep `verifiedBy`/origin, set
`confidence: "family"` for new words, keep the original source ids for confirmed base entries.
