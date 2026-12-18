import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildContent } from '../content/loader';
import { alignWords, checkAnswer, normalize, seeded } from './text';
import { review, retention, newRecord } from './srs';
import { generate, review as reviewGen } from './lessonGen';
import { lessonXp, liveStreak, regenHearts, touchStreak, level, dayKey } from './gamification';
import { assess } from '../speech/assess';

const lex = JSON.parse(readFileSync('public/content/lexicon.json', 'utf8'));
const cur = JSON.parse(readFileSync('public/content/curriculum.json', 'utf8'));
const src = JSON.parse(readFileSync('public/content/sources.json', 'utf8')).sources;
const content = buildContent(lex, cur, src);

describe('content integrity', () => {
  it('every lesson entry exists and every entry cites a known source', () => {
    for (const n of content.nodes) for (const id of n.entries ?? []) expect(content.byId[id], `${n.id}:${id}`).toBeTruthy();
    for (const e of content.lexicon.entries) {
      expect(e.sources.length).toBeGreaterThan(0);
      for (const s of e.sources) expect(content.sources[s], `${e.id}:${s}`).toBeTruthy();
      expect(e.english && e.dutch && e.respelling).toBeTruthy();
      for (const f of e.focus) expect(lex.features[f], `${e.id}:${f}`).toBeTruthy();
    }
  });
  it('scenarios reference real entries', () => {
    for (const sc of Object.values(cur.scenarios) as { steps: { type: string; entry?: string; options?: { entry?: string }[] }[] }[])
      for (const st of sc.steps) {
        if (st.entry) expect(content.byId[st.entry]).toBeTruthy();
        for (const o of st.options ?? []) if (o.entry) expect(content.byId[o.entry], o.entry).toBeTruthy();
      }
  });
});

describe('text', () => {
  it('normalises accents and apostrophes', () => {
    expect(normalize("'t Es skwoan wèrë!")).toBe('t es skwoan were');
  });
  it('accepts typos but flags them', () => {
    expect(checkAnswer('oastebief', ['oasteblief']).correct).toBe(true);
    expect(checkAnswer('oastebief', ['oasteblief']).almost).toBe(true);
    expect(checkAnswer('alstublieft', ['oasteblief']).correct).toBe(false);
  });
  it('aligns words with missing tail', () => {
    const a = alignWords("'t es skwoan were", 'tes skwoan');
    expect(a.some((w) => w.status === 'missing')).toBe(true);
  });
});

describe('srs', () => {
  it('grows intervals on success and resets on failure', () => {
    const t = 0;
    let r = review(undefined, 5, t);
    expect(r.interval).toBe(1);
    r = review(r, 5, t); expect(r.interval).toBe(3);
    r = review(r, 4, t); expect(r.interval).toBeGreaterThan(3);
    r = review(r, 1, t); expect(r.interval).toBe(0); expect(r.lapses).toBe(1);
  });
  it('retention decays with time', () => {
    const r = review(newRecord(0), 5, 0);
    expect(retention(r, 1000)).toBeGreaterThan(retention(r, 30 * 86_400_000));
  });
});

describe('lesson generator', () => {
  const rnd = seeded(42);
  it('introduces new words with flashcards first', () => {
    const node = content.nodes.find((n) => n.id === 'hello-1')!;
    const ex = generate(content, node, { srs: {}, rnd });
    expect(ex[0].type).toBe('flashcard');
    expect(ex.length).toBeGreaterThan(6);
    for (const e of ex) if ('options' in e && e.type !== 'fill') expect(new Set(e.options).size).toBe(e.options.length);
  });
  it('speaking nodes are mostly speak exercises', () => {
    const node = content.nodes.find((n) => n.id === 'sound-speak-1')!;
    const ex = generate(content, node, { srs: {}, rnd });
    expect(ex.filter((e) => e.type === 'speak').length).toBeGreaterThanOrEqual(3);
  });
  it('review prioritises weak items', () => {
    const now = 10 * 86_400_000;
    const srs = { 'goenda|recognize': review(review(undefined, 1, 0), 1, 0), 'oasteblief|recognize': review(review(undefined, 5, now), 5, now) };
    const ex = reviewGen(content, [content.byId.goenda, content.byId.oasteblief], { srs, now, rnd }, 1);
    expect(ex[0].entry).toBe('goenda');
  });
});

describe('gamification', () => {
  it('streak continues on consecutive days and breaks after a gap', () => {
    const d1 = new Date('2026-12-01T10:00:00').getTime();
    let s = touchStreak({ count: 0, lastDay: null, best: 0 }, d1);
    s = touchStreak(s, d1 + 86_400_000);
    expect(s.count).toBe(2);
    expect(liveStreak(s, d1 + 4 * 86_400_000)).toBe(0);
    expect(s.lastDay).toBe(dayKey(d1 + 86_400_000));
  });
  it('hearts regenerate', () => {
    expect(regenHearts({ count: 2, updatedAt: 0 }, 61 * 60_000).count).toBe(4);
  });
  it('rewards finishing even with mistakes', () => {
    expect(lessonXp({ correct: 3, total: 10, kind: 'lesson', streak: 0, firstTime: true })).toBeGreaterThanOrEqual(10);
    expect(level(0).level).toBe(1);
    expect(level(1000).level).toBeGreaterThan(3);
  });
});

describe('assessment', () => {
  const features = lex.features;
  const e = content.byId.skwoanwere;
  it('text-only is labelled as intelligibility, not dialect accuracy', () => {
    const a = assess({ entry: e, features, transcripts: [{ text: 'het is schoon weer' }], acoustic: null, recognizerUsed: true, referenceKind: 'synthetic' });
    expect(a.method).toBe('text');
    expect(a.matchedAs).toBe('dutch');
    expect(a.score).toBeGreaterThan(70);
    expect(a.methodNote).toMatch(/not dialect vowels/);
    expect(a.meters.find((m) => m.id === 'sound')!.value).toBeNull();
  });
  it('flags missing words', () => {
    const a = assess({ entry: e, features, transcripts: [{ text: 'tes skwoan' }], acoustic: null, recognizerUsed: true, referenceKind: 'none' });
    expect(a.words.some((w) => w.status === 'missing')).toBe(true);
  });
  it('uses acoustic localisation when a native reference exists', () => {
    const a = assess({
      entry: content.byId.taayd, features, transcripts: [], recognizerUsed: false, referenceKind: 'family',
      acoustic: { similarity: 40, rhythm: 70, intonation: 60, tempoRatio: 1, syllablesRef: 1, syllablesUser: 1, stressRef: 0, stressUser: 0, segments: [0.8], overall: 50, tooQuiet: false },
    });
    expect(a.method).toBe('acoustic');
    expect(a.feedback.join(' ')).toMatch(/taayd/);
  });
  it('falls back to self assessment', () => {
    const a = assess({ entry: e, features, transcripts: [], acoustic: null, recognizerUsed: false, referenceKind: 'none' });
    expect(a.method).toBe('self');
  });
});
