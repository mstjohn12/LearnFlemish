---
name: curriculum-design
description: Design and extend Taayd's learning path – levels, units, lessons, speaking nodes, reviews, checkpoints, conversation scenarios, exercise mix, spaced repetition and adaptive review (public/content/curriculum.json, src/engine/lessonGen.ts, src/engine/srs.ts). Use whenever someone wants new lessons or units, a different lesson length or exercise balance, review/SRS tuning, a new exercise type, scenario dialogues, or asks why the app shows certain words – even phrased as "make the lessons harder" or "I keep forgetting words".
---

# Language Learning Curriculum Designer

Goal: a learner who can sit at a Waregem family table and follow/join the conversation. Optimise for
**listening comprehension and speaking**, not spelling.

## Structure

`curriculum.json` → levels (L1 Foundations … L6 Local fluency) → units → nodes. Node kinds:
- `lesson` – 3–4 entries; generator introduces new ones (flashcard + immediate recognition), then mixes
  recognition, recall (translate/build/fill), listening and 1 speaking item. Max 16 exercises.
- `speaking` – listen + repeat each entry (80% speed), then the 2 weakest again at natural speed.
- `review` – weakest/overdue entries from the unit, drilling each one's weakest skill.
- `checkpoint` – no flashcards, one hard item per entry, hearts apply; passing ≥80% unlocks earlier nodes.
- `scenario` – dialogue from `scenarios` (lines, narration, choices with feedback).
- `awaiting` – an honest placeholder with a `need` question for the Family Lab. Doesn't block progress.

Unit order inside a unit: 2 lessons → speaking → lesson → review/checkpoint. Put `grammar` notes on the node
where a pattern first appears (e.g. conjugated yes/no on hello-yesno) and an `intro` on units with a big idea.

## Principles (and why)

- **Active recall over recognition**: recognition gets words in; production/speaking makes them usable.
- **Interleave and re-queue**: mistakes come back at the end of the lesson; reviews mix units.
- **Per-skill SRS** (`recognize`, `recall`, `listen`, `speak`, SM-2 style): a learner can understand a word
  and still be unable to say it – the review engine targets the weakest skill per entry.
- **Adaptive boosts** (`recommendations()`): speak accuracy ≪ recognise → more speaking; listen ≪ recognise
  → more audio-only; scenarios ≪ words → suggest conversations.
- **Listening speed rises** with listen accuracy (0.8 → 0.9 → 1.0).
- **Only attested content** – coordinate with the `dialect-research` skill. Scenarios may only chain attested
  phrases; English narration fills gaps. Never write new dialect sentences.

## Adding a unit (example)

```json
{ "id": "u-shop", "title": "In the shop", "subtitle": "Bakker & beenhouwer",
  "nodes": [
    { "id": "shop-1", "kind": "lesson", "title": "At the bakery", "entries": ["brooed", "mesluinie", "oasteblief"] },
    { "id": "shop-speak", "kind": "speaking", "title": "Order out loud", "entries": ["mesluinie", "oasteblief"] },
    { "id": "await-prices", "kind": "awaiting", "title": "Paying", "need": "'Hoeveel is 't?' and numbers as the family says them." }
  ] }
```
Then run `npm test` – it checks every referenced entry exists. Family Lab words automatically form a
"Family words" unit at the end of the path (src/content/loader.ts).
