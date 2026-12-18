import type { Feature, LexEntry } from '../content/types';
import { alignWords, displayTokens, normalize, similarity, type AlignedWord } from '../engine/text';
import type { AcousticResult } from './dsp';
import type { PhonemeAssessment, Transcript } from './recognizer';

export type Method = 'acoustic+text' | 'acoustic' | 'text' | 'self';

export interface WordMark { word: string; status: 'ok' | 'close' | 'wrong' | 'missing' | 'unknown'; note?: string }
export interface Meter { id: string; label: string; value: number | null; hint: string }

export interface Assessment {
  score: number;               // 0..100 overall
  method: Method;
  methodNote: string;          // what was actually measured
  words: WordMark[];
  meters: Meter[];
  feedback: string[];          // specific, actionable lines
  heard?: string;
  matchedAs?: 'dialect' | 'dutch' | 'none';
  textScore?: number;
  acousticScore?: number;
}

const pct = (v: number) => Math.round(Math.max(0, Math.min(100, v)));

/** Which words of the target contain a given feature (very rough grapheme cues). */
const FEATURE_CUES: Record<string, RegExp> = {
  aai: /aa?y|aai|ij/i, ooi: /oo?y|ooi|uij|uy/i, 'oe-ouw': /ouw/i, 'oo-diph': /ooë|uuë|oo/i, 'ee-diph': /ieë/i,
  'aa-oa': /oa/i, 'g-h': /^g|g/i, 'h-drop': /^'?(ij|em|ier|oo)/i, sk: /sk|sch/i, 'reduced-en': /[^aeiou]'?n$/i, french: /./,
};

export function wordsWithFeature(entry: LexEntry, feature: string): string[] {
  const re = FEATURE_CUES[feature];
  if (!re) return [];
  return displayTokens(entry.dialect).filter((w) => re.test(w));
}

interface Input {
  entry: LexEntry;
  features: Record<string, Feature>;
  transcripts: Transcript[];          // may be empty (no recogniser / nothing heard)
  acoustic: AcousticResult | null;    // null when no native reference recording
  phonemes?: PhonemeAssessment | null;
  recognizerUsed: boolean;
  referenceKind: 'family' | 'curated' | 'synthetic' | 'none';
}

export function assess(inp: Input): Assessment {
  const { entry, transcripts, acoustic } = inp;
  const targetWords = displayTokens(entry.dialect);
  const feedback: string[] = [];
  const meters: Meter[] = [];

  // ---------- 1. Text / intelligibility ----------
  let textScore: number | undefined;
  let words: WordMark[] = targetWords.map((w) => ({ word: w, status: 'unknown' as const }));
  let matchedAs: Assessment['matchedAs'];
  let heard: string | undefined;
  if (inp.recognizerUsed) {
    const dialectForms = [entry.dialect, ...entry.variants.map((v) => v.form)];
    let best = { sim: -1, alt: '', ref: '', kind: 'none' as 'dialect' | 'dutch' | 'none' };
    for (const t of transcripts) {
      for (const f of dialectForms) { const s = similarity(t.text, f); if (s > best.sim) best = { sim: s, alt: t.text, ref: f, kind: 'dialect' }; }
      for (const h of [...entry.asrHints, entry.dutch]) {
        const s = similarity(t.text, h) * 0.97; // tiny preference for the dialect spelling
        if (s > best.sim) best = { sim: s, alt: t.text, ref: h, kind: 'dutch' };
      }
    }
    heard = best.alt || transcripts[0]?.text;
    if (!transcripts.length || best.sim < 0.35) {
      textScore = transcripts.length ? pct(best.sim * 60) : 0;
      matchedAs = 'none';
      if (!transcripts.length) feedback.push('The speech recogniser did not catch any words. Speak a little louder and closer to the microphone.');
      else feedback.push(`The recogniser heard “${heard}”, which doesn’t match the phrase yet. Listen again and copy the rhythm first, then the sounds.`);
    } else {
      matchedAs = best.kind;
      textScore = pct(best.sim * 100);
      const al: AlignedWord[] = alignWords(best.ref, best.alt);
      if (best.kind === 'dialect') {
        words = mapAlignment(targetWords, al);
      } else {
        // recognised as its standard-Dutch equivalent: we know which *meaning-words* came through,
        // but cannot map vowel quality. Mark proportionally.
        const okRatio = al.filter((a) => a.status === 'ok' || a.status === 'close').length / Math.max(1, al.filter((a) => a.target).length);
        words = targetWords.map((w) => ({ word: w, status: okRatio > 0.8 ? 'ok' : okRatio > 0.4 ? 'close' : 'wrong' }));
        feedback.push(`Recognised as the Dutch equivalent “${heard}” – your phrase was understandable. Note: the recogniser is a standard-Dutch model, so it can’t tell a Waregem vowel from a standard one.`);
      }
      const first = words[0], last = words[words.length - 1];
      if (words.length > 1 && first.status === 'ok') feedback.push('Your first word was correct.');
      if (words.length > 1 && (last.status === 'missing' || last.status === 'wrong')) feedback.push(`The end of the phrase (“${last.word}”) didn’t come through – don’t let your voice fade out.`);
      const missing = words.filter((w) => w.status === 'missing').map((w) => w.word);
      if (missing.length && missing.length < words.length) feedback.push(`Missing: ${missing.map((m) => `“${m}”`).join(', ')}.`);
    }
    meters.push({ id: 'intel', label: 'Word accuracy', value: textScore ?? 0, hint: 'How well a speech recogniser understood your words (standard-Dutch model).' });
  } else {
    meters.push({ id: 'intel', label: 'Word accuracy', value: null, hint: 'No speech recogniser available in this browser.' });
  }

  // ---------- 2. Acoustic comparison with native reference ----------
  let acousticScore: number | undefined;
  if (acoustic) {
    acousticScore = pct(acoustic.overall);
    meters.push({ id: 'sound', label: 'Sound match', value: pct(acoustic.similarity), hint: 'Spectral similarity to the native recording over time (MFCC + DTW).' });
    meters.push({ id: 'rhythm', label: 'Rhythm & syllables', value: pct(acoustic.rhythm), hint: 'Syllable count and timing vs. the native recording.' });
    meters.push({ id: 'into', label: 'Intonation', value: acoustic.intonation === null ? null : pct(acoustic.intonation), hint: 'Pitch-contour shape vs. the native recording (speaker-normalised).' });
    if (acoustic.tooQuiet) feedback.push('Your recording was very quiet – move closer to the microphone.');
    // localise the weakest part onto words
    const worst = acoustic.segments.indexOf(Math.max(...acoustic.segments));
    if (acoustic.segments[worst] > 0.45 && targetWords.length) {
      const wi = Math.min(targetWords.length - 1, Math.floor(((worst + 0.5) / acoustic.segments.length) * targetWords.length));
      const w = targetWords[wi];
      words = words.map((m, i) => (i === wi && m.status !== 'missing' ? { ...m, status: m.status === 'ok' ? 'close' : m.status === 'unknown' ? 'close' : m.status, note: 'sounds differ most here' } : m));
      const feat = entry.focus.find((f) => wordsWithFeature(entry, f).includes(w));
      if (feat && inp.features[feat]) feedback.push(`Your sounds differed most from the native speaker around “${w}”. Focus: ${inp.features[feat].label} – ${inp.features[feat].tip}`);
      else feedback.push(`Your sounds differed most from the native speaker around “${w}”. Replay the recording slowly and copy that part.`);
    } else if (acoustic.similarity >= 70) {
      feedback.push('Your sounds are close to the native recording.');
    }
    if (acoustic.syllablesUser < acoustic.syllablesRef) feedback.push('It sounds like you dropped a syllable – Waregem diphthongs often add a glide (e.g. brooëd = “broh-uhd”).');
    else if (acoustic.syllablesUser > acoustic.syllablesRef + 1) feedback.push('You may have added syllables – try saying it more smoothly, in one breath.');
    if (acoustic.syllablesRef > 1 && acoustic.syllablesUser === acoustic.syllablesRef && acoustic.stressRef !== acoustic.stressUser)
      feedback.push(`The stress fell on a different syllable: the native speaker stresses syllable ${acoustic.stressRef + 1}.`);
    if (acoustic.tempoRatio > 1.6) feedback.push('You spoke much slower than the native speaker – fine while learning; speed up as it gets easier.');
    else if (acoustic.tempoRatio < 0.7) feedback.push('You spoke faster than the native speaker – slow down a little so each vowel gets its glide.');
    if (acoustic.intonation !== null && acoustic.intonation < 45) feedback.push('Your melody differs from the native speaker – listen to where the voice rises and falls.');
  } else {
    meters.push({ id: 'sound', label: 'Sound match', value: null, hint: inp.referenceKind === 'synthetic' ? 'Only a synthetic voice exists for this phrase – comparing to it would teach the wrong sounds.' : 'Needs a native recording (add one in the Family Lab).' });
  }

  // ---------- 3. Optional server phoneme assessment ----------
  if (inp.phonemes) {
    meters.push({ id: 'phon', label: 'Phoneme score (std-Dutch model)', value: pct(inp.phonemes.accuracy), hint: 'Azure assessment of phonemes derived from the spelling with Dutch rules – approximate for dialect.' });
    const weak = inp.phonemes.words.filter((w) => w.accuracy < 60).map((w) => w.word);
    if (weak.length) feedback.push(`Phoneme model flagged: ${weak.map((w) => `“${w}”`).join(', ')}.`);
  }

  // ---------- 4. Dialect-specific coaching ----------
  for (const f of entry.focus.slice(0, 2)) {
    const feat = inp.features[f];
    if (!feat) continue;
    const ws = wordsWithFeature(entry, f);
    const already = feedback.some((l) => l.includes(feat.label));
    if (!already) feedback.push(`Check ${ws.length && f !== 'french' ? `“${ws[0]}”` : 'this phrase'}: ${feat.label}. ${feat.tip}`);
  }

  // ---------- combine ----------
  let score: number, method: Method, methodNote: string;
  const recogniserSilent = inp.recognizerUsed && !transcripts.length;
  if (acousticScore !== undefined && recogniserSilent && !acoustic?.tooQuiet) {
    score = acousticScore; method = 'acoustic';
    methodNote = 'Compared with a native recording (sound, rhythm, intonation). The speech recogniser returned nothing, so word accuracy is not counted.';
  } else if (acousticScore !== undefined && textScore !== undefined) {
    score = pct(acousticScore * 0.65 + textScore * 0.35);
    method = 'acoustic+text';
    methodNote = 'Compared with a native recording (sound, rhythm, intonation) and checked word recognition.';
  } else if (acousticScore !== undefined) {
    score = acousticScore; method = 'acoustic';
    methodNote = 'Compared with a native recording (sound, rhythm, intonation). No speech recogniser was used.';
  } else if (textScore !== undefined) {
    score = textScore; method = 'text';
    methodNote = 'Word recognition only (standard-Dutch recogniser). This checks intelligibility, not dialect vowels – add a native recording to unlock sound comparison.';
  } else {
    score = 0; method = 'self';
    methodNote = 'No recogniser and no native recording: compare your recording with the model by ear and rate yourself.';
  }
  if (inp.phonemes && method !== 'self') score = pct(score * 0.85 + inp.phonemes.accuracy * 0.15);
  if (method !== 'self') {
    if (score >= 85) feedback.unshift('Excellent – that sounded great!');
    else if (score >= 60) feedback.unshift('Good – your pronunciation is getting closer!');
    else feedback.unshift('Not quite yet – listen once more and try again.');
  }
  return { score, method, methodNote, words, meters, feedback: dedupe(feedback).slice(0, 6), heard, matchedAs, textScore, acousticScore };
}

function mapAlignment(target: string[], al: AlignedWord[]): WordMark[] {
  const out: WordMark[] = [];
  let ti = 0;
  for (const a of al) {
    if (a.target === undefined) continue;
    const w = target[ti++] ?? a.target;
    out.push({ word: w, status: a.status === 'extra' ? 'unknown' : (a.status as WordMark['status']), note: a.heard && a.status !== 'ok' ? `heard “${a.heard}”` : undefined });
  }
  while (out.length < target.length) out.push({ word: target[out.length], status: 'missing' });
  return out;
}

function dedupe(a: string[]) { return Array.from(new Set(a)); }

export function scoreToQuality(score: number) {
  return score >= 85 ? 5 : score >= 70 ? 4 : score >= 55 ? 3 : score >= 35 ? 2 : 1;
}

export const isDialectMatch = (heard: string, entry: LexEntry) => normalize(heard) === normalize(entry.dialect);
