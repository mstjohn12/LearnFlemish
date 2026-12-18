import type { Content, LexEntry, PathNode } from '../content/types';
import { key, weakness, type Skill, type SrsRecord } from './srs';
import { displayTokens, shuffle } from './text';

export type Exercise =
  | { type: 'flashcard'; entry: string }
  | { type: 'mc'; entry: string; dir: 'd2e' | 'e2d'; options: string[] }
  | { type: 'listen'; entry: string; options: string[]; rate: number }
  | { type: 'translate'; entry: string }
  | { type: 'build'; entry: string; bank: string[] }
  | { type: 'fill'; entry: string; blank: number; options: string[] }
  | { type: 'speak'; entry: string; rate: number };

export const SKILL_OF: Record<Exercise['type'], Skill | null> = {
  flashcard: null, mc: 'recognize', listen: 'listen', translate: 'recall', build: 'recall', fill: 'recall', speak: 'speak',
};
export const skillFor = (ex: Exercise): Skill | null => (ex.type === 'mc' && ex.dir === 'e2d' ? 'recall' : SKILL_OF[ex.type]);

interface GenOpts {
  srs: Record<string, SrsRecord>;
  now?: number;
  rnd?: () => number;
  speaking?: boolean;
  /** adaptive boosts from recommendations() */
  boost?: { speak?: boolean; listen?: boolean };
}

const words = (e: LexEntry) => displayTokens(e.dialect).length;

function distractors(c: Content, e: LexEntry, n: number, rnd: () => number): LexEntry[] {
  const pool = c.lexicon.entries.filter((x) => x.id !== e.id && x.english !== e.english && x.dialect !== e.dialect);
  const same = shuffle(pool.filter((x) => x.category === e.category), rnd);
  const other = shuffle(pool.filter((x) => x.category !== e.category), rnd);
  // prefer similar length (believable) within category
  const byLen = (a: LexEntry, b: LexEntry) => Math.abs(words(a) - words(e)) - Math.abs(words(b) - words(e));
  return [...same.sort(byLen), ...other.sort(byLen)].slice(0, n);
}

export function listenRate(srs: Record<string, SrsRecord>, id: string): number {
  const r = srs[key(id, 'listen')];
  if (!r || r.seen < 2) return 0.8;
  const acc = r.correct / r.seen;
  return acc > 0.85 && r.seen >= 4 ? 1.0 : acc > 0.6 ? 0.9 : 0.8;
}

function mc(c: Content, e: LexEntry, dir: 'd2e' | 'e2d', rnd: () => number): Exercise {
  return { type: 'mc', entry: e.id, dir, options: shuffle([e.id, ...distractors(c, e, 3, rnd).map((d) => d.id)], rnd) };
}
function listen(c: Content, e: LexEntry, o: GenOpts, rnd: () => number): Exercise {
  return { type: 'listen', entry: e.id, options: shuffle([e.id, ...distractors(c, e, 3, rnd).map((d) => d.id)], rnd), rate: listenRate(o.srs, e.id) };
}
function production(c: Content, e: LexEntry, rnd: () => number): Exercise {
  const toks = displayTokens(e.dialect);
  if (toks.length >= 3) {
    if (rnd() < 0.55) {
      const extra = shuffle(distractors(c, e, 4, rnd).flatMap((d) => displayTokens(d.dialect)), rnd)
        .filter((t) => !toks.includes(t)).slice(0, Math.min(3, toks.length));
      return { type: 'build', entry: e.id, bank: shuffle([...toks, ...extra], rnd) };
    }
    // fill: blank the longest content word
    let blank = 0;
    toks.forEach((t, i) => { if (t.replace(/'/g, '').length > toks[blank].replace(/'/g, '').length) blank = i; });
    const answer = toks[blank];
    const others = shuffle(c.lexicon.entries.filter((x) => x.id !== e.id).flatMap((x) => displayTokens(x.dialect)), rnd)
      .filter((t) => t !== answer && t.replace(/'/g, '').length >= 3);
    const uniq = Array.from(new Set(others)).slice(0, 3);
    return { type: 'fill', entry: e.id, blank, options: shuffle([answer, ...uniq], rnd) };
  }
  return toks.length <= 2 && rnd() < 0.5 ? mc(c, e, 'e2d', rnd) : { type: 'translate', entry: e.id };
}

export function generate(c: Content, node: PathNode, o: GenOpts): Exercise[] {
  const rnd = o.rnd ?? Math.random;
  const now = o.now ?? Date.now();
  const entries = (node.entries ?? []).map((id) => c.byId[id]).filter(Boolean);
  const isNew = (e: LexEntry) => !['recognize', 'recall', 'listen', 'speak'].some((s) => o.srs[key(e.id, s as Skill)]);
  const speaking = o.speaking !== false;

  if (node.kind === 'speaking') {
    const seq: Exercise[] = [];
    for (const e of entries) {
      if (isNew(e)) seq.push({ type: 'flashcard', entry: e.id });
      seq.push({ type: 'speak', entry: e.id, rate: 0.8 });
    }
    // second round at natural speed for the weakest two
    const weakest = [...entries].sort((a, b) => weakness(o.srs[key(b.id, 'speak')], now) - weakness(o.srs[key(a.id, 'speak')], now)).slice(0, 2);
    for (const e of weakest) seq.push({ type: 'speak', entry: e.id, rate: 1 });
    return seq;
  }

  if (node.kind === 'checkpoint') {
    return shuffle(entries, rnd).map((e, i) => {
      const k = i % 4;
      if (k === 0) return listen(c, e, o, rnd);
      if (k === 1) return production(c, e, rnd);
      if (k === 2) return speaking && words(e) <= 6 ? ({ type: 'speak', entry: e.id, rate: 1 } as Exercise) : mc(c, e, 'e2d', rnd);
      return mc(c, e, rnd() < 0.5 ? 'd2e' : 'e2d', rnd);
    });
  }

  if (node.kind === 'review') return review(c, entries, o);

  // regular lesson
  const intro: Exercise[] = [];
  const pool: Exercise[] = [];
  for (const e of entries) {
    if (isNew(e)) { intro.push({ type: 'flashcard', entry: e.id }); intro.push(mc(c, e, 'd2e', rnd)); }
    else pool.push(mc(c, e, 'd2e', rnd));
    pool.push(rnd() < 0.5 || o.boost?.listen ? listen(c, e, o, rnd) : mc(c, e, 'e2d', rnd));
    pool.push(production(c, e, rnd));
  }
  if (speaking) {
    const nSpeak = o.boost?.speak ? 3 : 1;
    for (const e of shuffle(entries, rnd).slice(0, nSpeak)) pool.push({ type: 'speak', entry: e.id, rate: 0.9 });
  }
  return [...intro, ...shuffle(pool, rnd)].slice(0, 16);
}

/**
 * Personalised review: pick the weakest/overdue entries and drill their weakest skill.
 * With no entry list, draws from everything the learner has seen.
 */
export function review(c: Content, entries: LexEntry[], o: GenOpts, size = 10): Exercise[] {
  const rnd = o.rnd ?? Math.random;
  const now = o.now ?? Date.now();
  const candidates = entries.length ? entries : c.lexicon.entries.filter((e) => o.srs[key(e.id, 'recognize')] || o.srs[key(e.id, 'speak')]);
  const scored = candidates.map((e) => {
    const sk: Skill[] = ['recognize', 'recall', 'listen', 'speak'];
    const per = sk.map((s) => ({ s, w: weakness(o.srs[key(e.id, s)], now) }));
    per.sort((a, b) => b.w - a.w);
    return { e, w: per.reduce((a, b) => a + b.w, 0), weakest: per[0].s };
  });
  scored.sort((a, b) => b.w - a.w);
  const out: Exercise[] = [];
  for (const { e, weakest } of scored.slice(0, size)) {
    const s: Skill = o.boost?.speak && rnd() < 0.4 ? 'speak' : weakest;
    if (s === 'speak' && o.speaking !== false) out.push({ type: 'speak', entry: e.id, rate: 0.9 });
    else if (s === 'listen') out.push(listen(c, e, o, rnd));
    else if (s === 'recall') out.push(production(c, e, rnd));
    else out.push(mc(c, e, 'd2e', rnd));
  }
  return shuffle(out, rnd);
}

/** Global practice modes used by the Practice tab. */
export function practiceSession(c: Content, mode: 'review' | 'speak' | 'listen', o: GenOpts): Exercise[] {
  const seen = c.lexicon.entries.filter((e) => o.srs[key(e.id, 'recognize')] || o.srs[key(e.id, 'speak')] || o.srs[key(e.id, 'listen')]);
  const now = o.now ?? Date.now();
  const rnd = o.rnd ?? Math.random;
  if (mode === 'review') return review(c, [], o);
  const skill: Skill = mode;
  const pool = (seen.length >= 3 ? seen : c.lexicon.entries.slice(0, 8))
    .sort((a, b) => weakness(o.srs[key(b.id, skill)], now) - weakness(o.srs[key(a.id, skill)], now))
    .slice(0, 8);
  return pool.map((e) => (mode === 'speak' ? ({ type: 'speak', entry: e.id, rate: 0.9 } as Exercise) : listen(c, e, o, rnd)));
}
