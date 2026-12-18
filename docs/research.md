# Waregem dialect – research notes (December 2026)

## Method
Web searches (server-side) over dialect dictionaries, Ghent University dialectology resources and local
blogs. Direct page fetches to mijnwoordenboek.nl, e-wvd.be and dialectloket.be were blocked by the build
sandbox's network allowlist, so several entries were read from search excerpts; `sources.json` notes this.

## Findings
1. **Classification** – Waregems is a *transitional dialect* (“overgangstaal”) on the border with East
   Flanders, roughly halfway between Kortrijk and Deinze (mijnwoordenboek.nl; SeniorenNet dialect blog).
   Locals describe it as “not as broad as real West Flemish” (9lives forum). Beveren-Leie, a Waregem
   borough near Harelbeke, reportedly sounds more West Flemish.
2. **Over-diphthongisation** is the primary distinguishing feature (Het Dialectenboek 7, 2003):
   Middle Dutch long ij → “aei”, uu (huis) → “oi”. Kathy Rys (Ghent, Taal en Tongval 55) found most Waregem
   informants realise the typical over-diphthongisation of the vowel in *broek* – a local shibboleth.
   Contrast (blog): Waregem *taayd, ooys, kouwsn, brieëd, buuëm* vs. West Flemish *tied, uus, koesen, brèèd, booëm*.
3. **Other features** (community sources): long oo is “almost never a pure oo” (brooëd); aa → oa/oaë
   (boaërd, koaërt'n); g pronounced like h; no standard “sch” (→ sk); h-dropping; conjugated yes/no
   (joak, jojie… / neenik, neenie…), where Kortrijk and the Westhoek use *nink*.
4. **Academic resources specific to Waregem**: HIDD (hidd.ugent.be/waregem, Kloeke O080p) with Blancquaert
   survey sentences; scanned phonetic transcriptions dialectzinnen.ugent.be O080_Waregem.pdf;
   “Stemmen uit het verleden” recordings on dialectloket.be (not checked for a Waregem tape).
5. **Largest lexical source**: mijnwoordenboek.nl Waregems (~1,959 words, ~921 sayings), user-contributed.

## Gaps (honest)
No verified Waregem forms found yet for: numbers, question words, everyday verbs (hebben/zijn/gaan),
greetings like “hoe gaat het / tot ziens”, partner and in-law terms, shopping, days/time.
No licensed authentic audio. No native-speaker validation yet → Family Lab.

## Sources
- https://nederlandsedialecten.org/wp-content/uploads/2015/09/2003_het-dialectenboek-7.pdf
- https://www.dbnl.org/tekst/_taa007200301_01/_taa007200301_01_0003.php
- https://www.hidd.ugent.be/waregem
- https://www.dialectzinnen.ugent.be/wp-content/uploads/2016/05/O080_Waregem.pdf
- https://www.mijnwoordenboek.nl/dialect/Waregems
- https://www.woorden.org/spreekwoord.php?woord=woorden
- https://www.frankdeboosere.be/vragen/vraag232a.php
- https://blog.seniorennet.be/waasland_dialect/1715265-harelbeke-harelbeeks-dialect
- https://www.9lives.be/forum/algemene-discussies/900795-mooiste-dialect-vlaanderen-6.html
- https://www.dialectbachtendekupe.be/files/cms/schrijfwijzer(1).pdf (comparison only)

## Vocabulary expansion – 18 Dec 2026

The full Waregems list on mijnwoordenboek.nl (1,959 words, 921 sayings) was read directly and matched against
~230 high-frequency spoken Dutch words plus three topics (around the house, casual conversation, daily activities).
187 entries were added (community tier, `nativeVerified: false`), each traceable to its Dutch headword in the notes,
in 7 new units: Little words, Everyday things, Doing words, Around the house, Days & times, Casual conversation,
Daily activities.

What could **not** be attested and is left for the family (Family Lab / awaiting nodes), rather than invented:
- the commonest function words as standalone forms: ik, je/gij, het, niet, wat, wie, wanneer, waarom, misschien,
  natuurlijk, oké, ook, nog (they occur only inside phrases, which the app teaches instead);
- vrijdag; clock times; numbers; 'hoe gaat het', 'tot ziens', 'sorry', 'smakelijk';
- house words: keuken, slaapkamer, badkamer, trap, deur (as a noun alone), stoel, bed, lamp, sleutel, gordijn,
  handdoek, zeep, wasmachine, stofzuiger; verbs kuisen/poetsen/afwassen/strijken/koken;
- daily: opstaan, ontbijt, avondeten, tv kijken, lezen, bellen, werken.
Skipped on purpose: joke or crude entries and items that look like sayings mis-filed as words.

## Verbs – 18 Dec 2026

189 more entries from the same Waregems list: 106 verbs listed as headwords, 37 high-frequency verbs whose
infinitive appears verbatim inside a listed phrase (that phrase is stored as the entry's `example`, and the note
says the form was taken from it), 42 verb phrases and 4 conjugation tables (zouden; past of hebben; tert'n; durven).
Not attested in any form, so left for the family: kopen, kijken (on its own), werken, wachten, horen, lopen
(as distinct from tert'n), denken in the 'peizn' sense is attested; moeten, willen, mogen as full paradigms.
