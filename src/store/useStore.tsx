import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { buildContent, fetchContent } from '../content/loader';
import type { Content, Curriculum, Lexicon, LexEntry, Source } from '../content/types';
import { dayKey, emptyDay, newBadges, regenHearts, touchStreak, type Badge } from '../engine/gamification';
import { key, review as srsReview, type Skill } from '../engine/srs';
import { initialState, MAX_HEARTS, type DayCounters, type PronAttempt, type ProgressState } from './state';
import { LocalAdapter, pickAdapter, type StorageAdapter } from './storage';

interface Ctx {
  content: Content | null;
  state: ProgressState;
  storageKind: 'local' | 'supabase';
  update: (fn: (s: ProgressState) => ProgressState) => void;
  grade: (entryId: string, skill: Skill, correct: boolean, quality?: number) => void;
  bumpDay: (patch: Partial<DayCounters>) => void;
  loseHeart: () => void;
  logAttempt: (a: PronAttempt) => void;
  pendingBadges: Badge[];
  clearBadges: () => void;
  upsertFamilyEntry: (e: LexEntry) => void;
  deleteFamilyEntry: (id: string) => void;
}

const StoreCtx = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [raw, setRaw] = useState<{ lexicon: Lexicon; curriculum: Curriculum; sources: Source[] } | null>(null);
  const [state, setState] = useState<ProgressState>(initialState);
  const [loaded, setLoaded] = useState(false);
  const [pendingBadges, setPending] = useState<Badge[]>([]);
  const adapter = useRef<StorageAdapter>(new LocalAdapter());

  useEffect(() => {
    (async () => {
      adapter.current = await pickAdapter();
      const [c, s] = await Promise.all([fetchContent(), adapter.current.load()]);
      setRaw(c);
      if (s) setState({ ...s, hearts: regenHearts(s.hearts) });
      setLoaded(true);
    })();
  }, []);

  const content = useMemo(
    () => (raw ? buildContent(raw.lexicon, raw.curriculum, raw.sources, state.familyEntries) : null),
    [raw, state.familyEntries],
  );

  // persist (debounced)
  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => adapter.current.save(state), 300);
    return () => clearTimeout(t);
  }, [state, loaded]);

  // badge detection
  useEffect(() => {
    if (!content || !loaded) return;
    const nb = newBadges(state, content);
    if (nb.length) {
      setState((s) => ({ ...s, badges: { ...s.badges, ...Object.fromEntries(nb.map((b) => [b.id, Date.now()])) } }));
      setPending((p) => [...p, ...nb]);
    }
  }, [state, content, loaded]);

  // heart regeneration tick
  useEffect(() => {
    const t = setInterval(() => setState((s) => (s.hearts.count < MAX_HEARTS ? { ...s, hearts: regenHearts(s.hearts) } : s)), 30_000);
    return () => clearInterval(t);
  }, []);

  const update = useCallback((fn: (s: ProgressState) => ProgressState) => setState(fn), []);

  const bumpDay = useCallback((patch: Partial<DayCounters>) => {
    setState((s) => {
      const k = dayKey();
      const d = { ...(s.days[k] ?? emptyDay()) };
      for (const [f, v] of Object.entries(patch)) (d as unknown as Record<string, number>)[f] += v as number;
      const streak = (patch.xp ?? 0) > 0 || (patch.seconds ?? 0) > 0 ? touchStreak(s.streak) : s.streak;
      return { ...s, days: { ...s.days, [k]: d }, xp: s.xp + (patch.xp ?? 0), streak };
    });
  }, []);

  const grade = useCallback((entryId: string, skill: Skill, correct: boolean, quality?: number) => {
    setState((s) => {
      const k = key(entryId, skill);
      return { ...s, srs: { ...s.srs, [k]: srsReview(s.srs[k], quality ?? (correct ? 4 : 1), Date.now()) } };
    });
  }, []);

  const loseHeart = useCallback(() => {
    setState((s) => {
      const h = regenHearts(s.hearts);
      return { ...s, hearts: { count: Math.max(0, h.count - 1), updatedAt: h.count >= MAX_HEARTS ? Date.now() : h.updatedAt } };
    });
  }, []);

  const logAttempt = useCallback((a: PronAttempt) => {
    setState((s) => ({ ...s, attempts: [...s.attempts.slice(-299), a], totals: { ...s.totals, speak: s.totals.speak + 1 } }));
    adapter.current.logAttempt?.(a).catch(() => undefined);
  }, []);

  const upsertFamilyEntry = useCallback((e: LexEntry) => {
    setState((s) => {
      const exists = s.familyEntries.some((f) => f.id === e.id);
      return {
        ...s,
        familyEntries: exists ? s.familyEntries.map((f) => (f.id === e.id ? e : f)) : [...s.familyEntries, e],
        totals: { ...s.totals, familyAdded: s.totals.familyAdded + (exists ? 0 : 1) },
      };
    });
  }, []);

  const deleteFamilyEntry = useCallback((id: string) => {
    setState((s) => ({ ...s, familyEntries: s.familyEntries.filter((f) => f.id !== id) }));
  }, []);

  const value: Ctx = {
    content, state, storageKind: adapter.current.kind, update, grade, bumpDay, loseHeart, logAttempt,
    pendingBadges, clearBadges: () => setPending([]), upsertFamilyEntry, deleteFamilyEntry,
  };
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('useStore outside provider');
  return c;
}
