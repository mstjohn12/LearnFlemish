/**
 * Speech-to-text providers. IMPORTANT: every available recogniser is trained on
 * standard Dutch/Flemish, not on Waregem dialect. They tell us whether the phrase
 * was *intelligible* and which words were recognised – they cannot judge dialect vowels.
 */
export interface Transcript { text: string; confidence?: number }
export interface RecognitionSession { stop(): void; result: Promise<Transcript[]> }
export interface SpeechRecognizerProvider {
  id: 'browser' | 'server';
  label: string;
  available(): Promise<boolean>;
}

type SR = {
  lang: string; interimResults: boolean; maxAlternatives: number; continuous: boolean;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string; confidence: number }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

function SRCtor(): (new () => SR) | null {
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const browserRecognizer = {
  id: 'browser' as const,
  label: 'Browser speech recognition (nl-BE)',
  async available() { return !!SRCtor(); },
  /** Start live recognition; resolves with alternatives when stopped/ended. */
  start(lang = 'nl-BE'): RecognitionSession {
    const C = SRCtor();
    if (!C) return { stop() {}, result: Promise.resolve([]) };
    const r = new C();
    r.lang = lang; r.interimResults = false; r.maxAlternatives = 5; r.continuous = false;
    let alts: Transcript[] = [];
    const result = new Promise<Transcript[]>((res, rej) => {
      r.onresult = (e) => {
        const all: Transcript[] = [];
        for (let i = 0; i < e.results.length; i++) {
          const res = e.results[i];
          for (let j = 0; j < res.length; j++) all.push({ text: res[j].transcript, confidence: res[j].confidence });
        }
        alts = all;
      };
      r.onerror = (e) => (e.error === 'no-speech' || e.error === 'aborted' ? res([]) : rej(new Error(e.error)));
      r.onend = () => res(alts);
    });
    try { r.start(); } catch { /* already started */ }
    return { stop: () => { try { r.stop(); } catch { /* noop */ } }, result };
  },
};

let serverCaps: { transcribe: boolean; assess: boolean } | null = null;
export async function serverCapabilities() {
  if (serverCaps) return serverCaps;
  try {
    const r = await fetch('/api/health', { signal: AbortSignal.timeout(1500) });
    serverCaps = r.ok ? await r.json() : { transcribe: false, assess: false };
  } catch {
    serverCaps = { transcribe: false, assess: false };
  }
  return serverCaps!;
}

/** Server STT (OpenAI transcription via server/index.mjs). Keys stay on the server. */
export async function serverTranscribe(wav: Blob, prompt?: string): Promise<Transcript[]> {
  const fd = new FormData();
  fd.append('audio', wav, 'speech.wav');
  if (prompt) fd.append('prompt', prompt);
  const r = await fetch('/api/transcribe', { method: 'POST', body: fd });
  if (!r.ok) throw new Error(`transcribe ${r.status}`);
  const j = await r.json();
  return [{ text: j.text ?? '' }];
}

export interface PhonemeAssessment {
  accuracy: number; fluency: number; completeness: number; prosody?: number;
  words: { word: string; accuracy: number; error?: string; phonemes?: { phoneme: string; accuracy: number }[] }[];
}

/** Azure pronunciation assessment via server. Phoneme model is standard Dutch (nl-NL). */
export async function serverAssess(wav: Blob, referenceText: string): Promise<PhonemeAssessment> {
  const fd = new FormData();
  fd.append('audio', wav, 'speech.wav');
  fd.append('reference', referenceText);
  const r = await fetch('/api/assess', { method: 'POST', body: fd });
  if (!r.ok) throw new Error(`assess ${r.status}`);
  return r.json();
}
