import type { AudioClip, LexEntry } from '../content/types';
import { getBlob } from '../store/idb';

/**
 * Interchangeable audio providers, tried in order of authenticity:
 *   1. family  – native Waregem speaker recorded in the in-app Family Lab (IndexedDB / Supabase)
 *   2. curated – recorded clip shipped in /public/audio (listed in lexicon.json)
 *   3. synthetic – browser speech synthesis with a Flemish/Dutch voice. ALWAYS labelled:
 *      it reads the dialect spelling with standard-Dutch rules and is NOT Waregem pronunciation.
 * Add a provider (e.g. a cloud TTS fine-tuned on Waregem speech) by implementing AudioProvider.
 */
export type AudioKind = 'family' | 'curated' | 'synthetic';

export interface Playable {
  kind: AudioKind;
  label: string;
  speaker?: string;
  /** reference audio usable for acoustic comparison (not available for synthetic) */
  blob?: () => Promise<Blob | null>;
  play(rate?: number): Promise<void>;
  stop(): void;
}

export interface AudioProvider {
  id: AudioKind;
  resolve(entry: LexEntry): Promise<Playable | null>;
}

let current: Playable | null = null;
export function stopAll() {
  current?.stop();
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}

function elementPlayable(kind: AudioKind, clip: AudioClip, getUrl: () => Promise<string | null>, getBlobFn: () => Promise<Blob | null>): Playable {
  let el: HTMLAudioElement | null = null;
  const p: Playable = {
    kind,
    label: kind === 'family' ? `Native Waregem speaker${clip.speaker ? ` · ${clip.speaker}` : ''}` : `Recorded${clip.speaker ? ` · ${clip.speaker}` : ''}`,
    speaker: clip.speaker,
    blob: getBlobFn,
    async play(rate = 1) {
      stopAll();
      const url = await getUrl();
      if (!url) throw new Error('Audio clip missing');
      el = new Audio(url);
      el.playbackRate = rate;
      (el as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
      current = p;
      await el.play();
      await new Promise<void>((res) => { el!.onended = () => res(); el!.onerror = () => res(); el!.onpause = () => res(); });
    },
    stop() { el?.pause(); },
  };
  return p;
}

export const familyProvider: AudioProvider = {
  id: 'family',
  async resolve(entry) {
    const clip = entry.audio.find((a) => a.src.startsWith('idb:'));
    if (!clip) return null;
    const k = clip.src.slice(4);
    const blob = await getBlob(k).catch(() => null);
    if (!blob) return null;
    let url: string | null = null;
    return elementPlayable('family', clip, async () => (url ??= URL.createObjectURL(blob)), async () => blob);
  },
};

export const curatedProvider: AudioProvider = {
  id: 'curated',
  async resolve(entry) {
    const clip = entry.audio.find((a) => !a.src.startsWith('idb:'));
    if (!clip) return null;
    const url = clip.src.startsWith('/') ? import.meta.env.BASE_URL + clip.src.slice(1) : clip.src;
    return elementPlayable('curated', clip, async () => url, async () => fetch(url).then((r) => (r.ok ? r.blob() : null)).catch(() => null));
  },
};

export function pickVoice(): SpeechSynthesisVoice | null {
  if (!('speechSynthesis' in window)) return null;
  const vs = window.speechSynthesis.getVoices();
  return vs.find((v) => v.lang.replace('_', '-').toLowerCase() === 'nl-be') ?? vs.find((v) => v.lang.toLowerCase().startsWith('nl')) ?? null;
}

export const syntheticProvider: AudioProvider = {
  id: 'synthetic',
  async resolve(entry) {
    if (!('speechSynthesis' in window)) return null;
    const voice = pickVoice();
    const p: Playable = {
      kind: 'synthetic',
      label: voice ? `Synthetic ${voice.lang} voice – not Waregem pronunciation` : 'Synthetic voice – not Waregem pronunciation',
      async play(rate = 1) {
        stopAll();
        current = p;
        const u = new SpeechSynthesisUtterance(entry.dialect.replace(/'/g, ''));
        if (voice) u.voice = voice;
        u.lang = voice?.lang ?? 'nl-BE';
        u.rate = Math.max(0.5, rate * 0.95);
        await new Promise<void>((res) => { u.onend = () => res(); u.onerror = () => res(); window.speechSynthesis.speak(u); setTimeout(res, 8000); });
      },
      stop() { window.speechSynthesis.cancel(); },
    };
    return p;
  },
};

export const PROVIDERS: AudioProvider[] = [familyProvider, curatedProvider, syntheticProvider];

export async function resolveAudio(entry: LexEntry, allowSynthetic: boolean): Promise<Playable | null> {
  for (const p of PROVIDERS) {
    if (p.id === 'synthetic' && !allowSynthetic) continue;
    const r = await p.resolve(entry);
    if (r) return r;
  }
  return null;
}

// Some browsers load voices asynchronously
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  window.speechSynthesis.getVoices();
  window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices();
}
