/** Text utilities for comparing learner answers / transcripts with dialect targets. */

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // strip accents: ë è à → e e a
    .replace(/[’`´]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/'/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokens(s: string): string[] {
  return normalize(s).split(' ').filter(Boolean);
}

/** Display tokens keep apostrophes/accents (for word-bank tiles). */
export function displayTokens(s: string): string[] {
  return s.replace(/[!?.,]/g, '').split(/\s+/).filter(Boolean);
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

/** 0..1 character similarity */
export function similarity(a: string, b: string): number {
  const A = normalize(a), B = normalize(b);
  if (!A && !B) return 1;
  return 1 - levenshtein(A, B) / Math.max(A.length, B.length);
}

export type WordStatus = 'ok' | 'close' | 'wrong' | 'missing' | 'extra';
export interface AlignedWord { target?: string; heard?: string; status: WordStatus; sim: number }

/**
 * Align target words with heard words (Needleman–Wunsch style, cost = 1 - sim).
 * Used both for typed answers and for speech-recognition transcripts.
 */
export function alignWords(target: string, heard: string): AlignedWord[] {
  const T = displayTokens(target);
  const Tn = T.map(normalize);
  const H = tokens(heard);
  const m = Tn.length, n = H.length;
  const sim = (i: number, j: number) => {
    const a = Tn[i], b = H[j];
    return 1 - levenshtein(a, b) / Math.max(a.length, b.length, 1);
  };
  const GAP = 0.7;
  const D: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  const P: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 1; i <= m; i++) { D[i][0] = i * GAP; P[i][0] = 1; }
  for (let j = 1; j <= n; j++) { D[0][j] = j * GAP; P[0][j] = 2; }
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++) {
      const diag = D[i - 1][j - 1] + (1 - sim(i - 1, j - 1));
      const up = D[i - 1][j] + GAP;
      const left = D[i][j - 1] + GAP;
      const best = Math.min(diag, up, left);
      D[i][j] = best;
      P[i][j] = best === diag ? 0 : best === up ? 1 : 2;
    }
  const out: AlignedWord[] = [];
  let i = m, j = n;
  while (i > 0 || j > 0) {
    const p = i === 0 ? 2 : j === 0 ? 1 : P[i][j];
    if (p === 0) {
      const s = sim(i - 1, j - 1);
      out.push({ target: T[i - 1], heard: H[j - 1], sim: s, status: s >= 0.999 ? 'ok' : s >= 0.6 ? 'close' : 'wrong' });
      i--; j--;
    } else if (p === 1) {
      out.push({ target: T[i - 1], status: 'missing', sim: 0 }); i--;
    } else {
      out.push({ heard: H[j - 1], status: 'extra', sim: 0 }); j--;
    }
  }
  return out.reverse();
}

export interface AnswerCheck { correct: boolean; almost: boolean; matched?: string; sim: number }

/** Check a typed answer against accepted forms. A ≥ 88% match counts (typo) but is flagged. */
export function checkAnswer(answer: string, accepted: string[]): AnswerCheck {
  let best = { sim: 0, form: '' };
  for (const f of accepted) {
    const s = similarity(answer, f);
    if (s > best.sim) best = { sim: s, form: f };
  }
  if (best.sim >= 0.999) return { correct: true, almost: false, matched: best.form, sim: best.sim };
  if (best.sim >= 0.88) return { correct: true, almost: true, matched: best.form, sim: best.sim };
  return { correct: false, almost: best.sim >= 0.6, matched: best.form, sim: best.sim };
}

export function shuffle<T>(arr: T[], rnd: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Deterministic PRNG for reproducible lessons/tests */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
