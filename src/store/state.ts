import type { LexEntry } from '../content/types';
import type { SrsRecord } from '../engine/srs';

export interface NodeProgress { completedAt: number; times: number; bestAccuracy: number }
export interface PronAttempt {
  entryId: string; ts: number; score: number; textScore?: number; acousticScore?: number;
  transcript?: string; method: string;
}
export interface DayCounters { speak: number; listenCorrect: number; reviewed: number; lessons: number; perfect: number; xp: number; seconds: number }

export interface Settings {
  name: string;
  dailyGoalMin: number;
  playbackRate: number;          // native audio speed 0.5–1
  allowSyntheticVoice: boolean;  // TTS fallback (clearly labelled)
  recognizer: 'auto' | 'browser' | 'server' | 'off';
  sound: boolean;
  speakingInLessons: boolean;
}

export interface ProgressState {
  version: 1;
  settings: Settings;
  xp: number;
  streak: { count: number; lastDay: string | null; best: number };
  hearts: { count: number; updatedAt: number };
  nodes: Record<string, NodeProgress>;
  srs: Record<string, SrsRecord>;
  attempts: PronAttempt[];
  badges: Record<string, number>;
  days: Record<string, DayCounters>;
  totals: { speak: number; lessons: number; scenarios: number; scenarioCorrect: number; scenarioSeen: number; perfect: number; familyAdded: number; recordings: number };
  familyEntries: LexEntry[];
}

export const MAX_HEARTS = 5;
export const HEART_REFILL_MS = 30 * 60_000;

export function initialState(): ProgressState {
  return {
    version: 1,
    settings: { name: '', dailyGoalMin: 10, playbackRate: 1, allowSyntheticVoice: true, recognizer: 'auto', sound: true, speakingInLessons: true },
    xp: 0,
    streak: { count: 0, lastDay: null, best: 0 },
    hearts: { count: MAX_HEARTS, updatedAt: Date.now() },
    nodes: {},
    srs: {},
    attempts: [],
    badges: {},
    days: {},
    totals: { speak: 0, lessons: 0, scenarios: 0, scenarioCorrect: 0, scenarioSeen: 0, perfect: 0, familyAdded: 0, recordings: 0 },
    familyEntries: [],
  };
}

export function migrate(raw: unknown): ProgressState {
  const base = initialState();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<ProgressState>;
  return {
    ...base, ...r,
    settings: { ...base.settings, ...(r.settings ?? {}) },
    totals: { ...base.totals, ...(r.totals ?? {}) },
    streak: { ...base.streak, ...(r.streak ?? {}) },
    hearts: { ...base.hearts, ...(r.hearts ?? {}) },
  } as ProgressState;
}
