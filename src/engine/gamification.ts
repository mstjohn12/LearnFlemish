import type { Content } from '../content/types';
import { HEART_REFILL_MS, MAX_HEARTS, type DayCounters, type ProgressState } from '../store/state';
import { skillAccuracy } from './srs';

export const dayKey = (t: number | Date = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const emptyDay = (): DayCounters => ({ speak: 0, listenCorrect: 0, reviewed: 0, lessons: 0, perfect: 0, xp: 0, seconds: 0 });

export function today(s: ProgressState, now = Date.now()): DayCounters {
  return s.days[dayKey(now)] ?? emptyDay();
}

/** Mark activity for streak purposes. Returns new streak object. */
export function touchStreak(streak: ProgressState['streak'], now = Date.now()): ProgressState['streak'] {
  const t = dayKey(now);
  if (streak.lastDay === t) return streak;
  const y = dayKey(now - 86_400_000);
  const count = streak.lastDay === y ? streak.count + 1 : 1;
  return { count, lastDay: t, best: Math.max(streak.best, count) };
}

/** Streak shown to the user: broken if last activity older than yesterday. */
export function liveStreak(streak: ProgressState['streak'], now = Date.now()): number {
  if (!streak.lastDay) return 0;
  if (streak.lastDay === dayKey(now) || streak.lastDay === dayKey(now - 86_400_000)) return streak.count;
  return 0;
}

export function regenHearts(h: ProgressState['hearts'], now = Date.now()): ProgressState['hearts'] {
  if (h.count >= MAX_HEARTS) return { count: MAX_HEARTS, updatedAt: now };
  const gained = Math.floor((now - h.updatedAt) / HEART_REFILL_MS);
  if (gained <= 0) return h;
  const count = Math.min(MAX_HEARTS, h.count + gained);
  return { count, updatedAt: count >= MAX_HEARTS ? now : h.updatedAt + gained * HEART_REFILL_MS };
}

export function msToNextHeart(h: ProgressState['hearts'], now = Date.now()) {
  if (h.count >= MAX_HEARTS) return 0;
  return HEART_REFILL_MS - ((now - h.updatedAt) % HEART_REFILL_MS);
}

/**
 * XP rewards consistency over perfection: every finished lesson gets a solid base,
 * accuracy adds a bit, and streak days add a small bonus.
 */
export function lessonXp(opts: { correct: number; total: number; kind: string; streak: number; firstTime: boolean }) {
  const base = opts.kind === 'checkpoint' ? 20 : opts.kind === 'scenario' ? 15 : 10;
  const acc = opts.total ? opts.correct / opts.total : 0;
  const accuracyBonus = Math.round(acc * 5);
  const perfect = acc === 1 && opts.total > 0 ? 5 : 0;
  const streakBonus = Math.min(5, Math.floor(opts.streak / 3));
  const replay = opts.firstTime ? 0 : -3;
  return Math.max(5, base + accuracyBonus + perfect + streakBonus + replay);
}

export function level(xp: number) {
  // gentle curve: level n requires 60*n^1.4 cumulative-ish
  let lvl = 1, need = 60;
  let rest = xp;
  while (rest >= need) { rest -= need; lvl++; need = Math.round(60 * Math.pow(lvl, 1.4)); }
  return { level: lvl, into: rest, need };
}

export interface Badge { id: string; title: string; desc: string; icon: string; test: (s: ProgressState, c: Content) => boolean }

export const BADGES: Badge[] = [
  { id: 'first-steps', title: 'Eerste stap', desc: 'Finish your first lesson', icon: '👣', test: (s) => s.totals.lessons >= 1 },
  { id: 'goenda', title: 'Goenda!', desc: 'Complete the Hello, Waregem unit', icon: '👋', test: (s, c) => unitDone(s, c, 'u-hello') },
  { id: 'shibboleth', title: 'Brouwk master', desc: 'Score 80%+ saying "brouwk"', icon: '👖', test: (s) => s.attempts.some((a) => a.entryId === 'brouwk' && a.score >= 80) },
  { id: 'loudmouth', title: 'Klappen', desc: '25 speaking attempts', icon: '🎙️', test: (s) => s.totals.speak >= 25 },
  { id: 'streak-3', title: '3-day streak', desc: 'Practise 3 days in a row', icon: '🔥', test: (s) => s.streak.best >= 3 },
  { id: 'streak-7', title: 'Week warrior', desc: '7-day streak', icon: '🏅', test: (s) => s.streak.best >= 7 },
  { id: 'streak-30', title: 'Echte Waregemnaar', desc: '30-day streak', icon: '🐎', test: (s) => s.streak.best >= 30 },
  { id: 'perfect', title: 'Foutloos', desc: 'A perfect lesson', icon: '💎', test: (s) => s.totals.perfect >= 1 },
  { id: 'scenario', title: 'Zondag bij de schoonouders', desc: 'Finish a conversation scenario', icon: '🍺', test: (s) => s.totals.scenarios >= 1 },
  { id: 'checkpoint', title: 'Checkpoint!', desc: 'Pass a checkpoint', icon: '🚩', test: (s, c) => c.nodes.some((n) => n.kind === 'checkpoint' && s.nodes[n.id]) },
  { id: 'family', title: 'Familiehulp', desc: 'Add a word in the Family Lab', icon: '👪', test: (s) => s.totals.familyAdded >= 1 },
  { id: 'recorder', title: 'Echte stem', desc: 'Save a native recording', icon: '📼', test: (s) => s.totals.recordings >= 1 },
  { id: 'xp-500', title: '500 XP', desc: 'Earn 500 XP', icon: '⭐', test: (s) => s.xp >= 500 },
];

function unitDone(s: ProgressState, c: Content, unitId: string) {
  const ns = c.nodes.filter((n) => n.unitId === unitId && n.kind !== 'awaiting');
  return ns.length > 0 && ns.every((n) => s.nodes[n.id]);
}

export function newBadges(s: ProgressState, c: Content): Badge[] {
  return BADGES.filter((b) => !s.badges[b.id] && b.test(s, c));
}

/** Daily challenge rotates through the week. */
export function dailyChallenge(now = Date.now()) {
  const list = [
    { id: 'speak5', title: 'Speak 5 phrases', metric: 'speak' as const, target: 5, xp: 15 },
    { id: 'listen8', title: 'Get 8 listening answers right', metric: 'listenCorrect' as const, target: 8, xp: 15 },
    { id: 'review10', title: 'Review 10 words', metric: 'reviewed' as const, target: 10, xp: 15 },
    { id: 'lessons2', title: 'Finish 2 lessons', metric: 'lessons' as const, target: 2, xp: 20 },
    { id: 'perfect1', title: 'One perfect lesson', metric: 'perfect' as const, target: 1, xp: 20 },
  ];
  const d = new Date(now);
  const idx = (d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate()) % list.length;
  return list[idx];
}

export function weekKeys(now = Date.now()) {
  const d = new Date(now);
  const dow = (d.getDay() + 6) % 7; // Monday=0
  return Array.from({ length: 7 }, (_, i) => dayKey(now - (dow - i) * 86_400_000));
}

export function weeklyChallenge(s: ProgressState, now = Date.now()) {
  const keys = weekKeys(now);
  const xp = keys.reduce((a, k) => a + (s.days[k]?.xp ?? 0), 0);
  const speak = keys.reduce((a, k) => a + (s.days[k]?.speak ?? 0), 0);
  const activeDays = keys.filter((k) => (s.days[k]?.xp ?? 0) > 0).length;
  return [
    { id: 'wk-xp', title: 'Earn 250 XP this week', value: xp, target: 250 },
    { id: 'wk-speak', title: 'Speak 30 phrases this week', value: speak, target: 30 },
    { id: 'wk-days', title: 'Practise on 5 different days', value: activeDays, target: 5 },
  ];
}

/** Personalised focus recommendations (adaptive learning). */
export function recommendations(s: ProgressState) {
  const rec = skillAccuracy(s.srs, 'recognize');
  const speak = skillAccuracy(s.srs, 'speak');
  const listen = skillAccuracy(s.srs, 'listen');
  const out: { id: string; text: string; mode: 'speak' | 'listen' | 'conversation' | 'review' }[] = [];
  if (speak.seen >= 4 && rec.seen >= 4 && speak.acc + 0.15 < rec.acc)
    out.push({ id: 'speak', text: 'You understand more than you can say yet – extra speaking practice added.', mode: 'speak' });
  if (listen.seen >= 4 && listen.acc + 0.15 < rec.acc)
    out.push({ id: 'listen', text: 'Reading is ahead of listening – more audio-only drills added.', mode: 'listen' });
  const conv = s.totals.scenarioSeen ? s.totals.scenarioCorrect / s.totals.scenarioSeen : 1;
  if (s.totals.scenarioSeen >= 4 && conv < rec.acc - 0.1)
    out.push({ id: 'conv', text: 'Words are fine, conversations are harder – replay a scenario.', mode: 'conversation' });
  return out;
}
