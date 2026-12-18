/**
 * Spaced repetition (SM-2 variant) tracked per entry *and* per skill, so the app
 * knows e.g. that you recognise a word but struggle to say it.
 */
export type Skill = 'recognize' | 'recall' | 'listen' | 'speak';
export const SKILLS: Skill[] = ['recognize', 'recall', 'listen', 'speak'];

export interface SrsRecord {
  ease: number;        // 1.3 .. 3
  interval: number;    // days
  due: number;         // epoch ms
  reps: number;        // consecutive successful reps
  lapses: number;
  seen: number;        // exposures
  correct: number;
  lastReview: number;
  /** user-marked difficulty from flashcards: 0 easy, 1 difficult, 2 unfamiliar */
  flag?: 0 | 1 | 2;
}

const DAY = 86_400_000;

export function newRecord(now: number): SrsRecord {
  return { ease: 2.5, interval: 0, due: now, reps: 0, lapses: 0, seen: 0, correct: 0, lastReview: 0 };
}

/** quality: 0..5 (SM-2). <3 = failure. */
export function review(rec: SrsRecord | undefined, quality: number, now: number): SrsRecord {
  const r = { ...(rec ?? newRecord(now)) };
  r.seen += 1;
  r.lastReview = now;
  if (quality >= 3) {
    r.correct += 1;
    r.reps += 1;
    r.interval = r.reps === 1 ? 1 : r.reps === 2 ? 3 : Math.round(r.interval * r.ease);
  } else {
    r.lapses += 1;
    r.reps = 0;
    r.interval = 0; // relearn: due again within the same session / day
  }
  r.ease = Math.min(3, Math.max(1.3, r.ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))));
  // failures come back in ~10 minutes, otherwise interval days
  r.due = now + (r.interval === 0 ? 10 * 60_000 : r.interval * DAY);
  return r;
}

/** Estimated recall probability (forgetting curve), 0..1 */
export function retention(r: SrsRecord | undefined, now: number): number {
  if (!r || r.seen === 0) return 0;
  const stability = Math.max(0.5, r.interval || 0.3) * (r.ease / 2.5);
  const elapsed = (now - r.lastReview) / DAY;
  const base = Math.exp(-elapsed / (stability * 1.5));
  const acc = r.correct / r.seen;
  return Math.max(0, Math.min(1, base * (0.4 + 0.6 * acc)));
}

/** Higher = needs practice sooner. Overdue, low accuracy and lapses push weight up. */
export function weakness(r: SrsRecord | undefined, now: number): number {
  if (!r) return 0.5;
  const overdue = Math.max(0, (now - r.due) / DAY);
  const acc = r.seen ? r.correct / r.seen : 0.5;
  const flag = r.flag === 2 ? 0.6 : r.flag === 1 ? 0.3 : 0;
  return (1 - retention(r, now)) + (1 - acc) * 1.2 + Math.min(overdue, 7) * 0.1 + r.lapses * 0.15 + flag;
}

export const key = (entryId: string, skill: Skill) => `${entryId}|${skill}`;

export function entryStats(srs: Record<string, SrsRecord>, entryId: string) {
  const out: Record<Skill, { acc: number; seen: number }> = {} as never;
  for (const s of SKILLS) {
    const r = srs[key(entryId, s)];
    out[s] = { acc: r && r.seen ? r.correct / r.seen : 0, seen: r?.seen ?? 0 };
  }
  return out;
}

export function skillAccuracy(srs: Record<string, SrsRecord>, skill: Skill) {
  let seen = 0, correct = 0;
  for (const [k, r] of Object.entries(srs)) if (k.endsWith('|' + skill)) { seen += r.seen; correct += r.correct; }
  return { seen, acc: seen ? correct / seen : 0 };
}
