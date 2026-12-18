import { useEffect, useRef, useState } from 'react';
import type { LexEntry } from '../../content/types';
import { assess, scoreToQuality, type Assessment } from '../../speech/assess';
import { resolveAudio, stopAll, type Playable } from '../../speech/audio';
import { compare, decodeToMono16k, encodeWav, type AcousticResult } from '../../speech/dsp';
import { Recorder, MIC_ERROR_TEXT, micSupport, type MicError } from '../../speech/recorder';
import { browserRecognizer, serverAssess, serverCapabilities, serverTranscribe, type PhonemeAssessment, type RecognitionSession, type Transcript } from '../../speech/recognizer';
import { useStore } from '../../store/useStore';
import { Button, ConfidenceBadge, Ring, Speaker } from '../ui';
import { Mascot } from '../Mascot';

export interface SpeakResult { score: number; quality: number; skipped?: boolean }

const STATUS_CLS: Record<string, string> = {
  ok: 'bg-leie-100 text-leie-700 border-leie-300', close: 'bg-zon-100 text-zon-700 border-zon-300',
  wrong: 'bg-koraal-100 text-koraal-700 border-koraal-400', missing: 'bg-koraal-100 text-koraal-700 border-koraal-400 line-through decoration-2',
  unknown: 'bg-white text-ink-900 border-ink-300/60',
};

export function SpeakExercise({ entry, rate = 1, onDone }: { entry: LexEntry; rate?: number; onDone: (r: SpeakResult) => void }) {
  const { state, content, logAttempt, grade, bumpDay } = useStore();
  const settings = state.settings;
  const [model, setModel] = useState<Playable | null | undefined>(undefined);
  const [phase, setPhase] = useState<'idle' | 'recording' | 'analysing' | 'result' | 'self'>('idle');
  const [err, setErr] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const [result, setResult] = useState<Assessment | null>(null);
  const [tries, setTries] = useState(0);
  const [best, setBest] = useState(0);
  const [playing, setPlaying] = useState<string | null>(null);
  const recRef = useRef<Recorder | null>(null);
  const sessRef = useRef<RecognitionSession | null>(null);
  const userBlob = useRef<Blob | null>(null);
  const userUrl = useRef<string | null>(null);
  const raf = useRef<number>(0);
  const micErr = micSupport();

  useEffect(() => {
    let live = true;
    resolveAudio(entry, settings.allowSyntheticVoice).then((p) => live && setModel(p));
    return () => { live = false; stopAll(); cancelAnimationFrame(raf.current); recRef.current?.stop(); sessRef.current?.stop(); };
  }, [entry, settings.allowSyntheticVoice]);

  const effRate = rate * settings.playbackRate;
  async function play(slow = false) {
    if (!model) return;
    setPlaying(slow ? 'slow' : 'model');
    try { await model.play(slow ? Math.max(0.5, effRate * 0.7) : effRate); } catch { /* ignore */ }
    setPlaying(null);
  }

  async function startRec() {
    setErr(null);
    stopAll();
    const rec = new Recorder();
    recRef.current = rec;
    try {
      await rec.start(9000);
    } catch (e) {
      setErr(MIC_ERROR_TEXT[((e as { code?: MicError }).code ?? 'unknown') as MicError]);
      return;
    }
    const useBrowser = (settings.recognizer === 'auto' || settings.recognizer === 'browser') && (await browserRecognizer.available());
    sessRef.current = useBrowser ? browserRecognizer.start('nl-BE') : null;
    setPhase('recording');
    const tick = () => { setLevel(rec.level()); if (rec.recording) raf.current = requestAnimationFrame(tick); else finish(); };
    raf.current = requestAnimationFrame(tick);
  }

  async function finish() {
    if (!recRef.current) return;
    cancelAnimationFrame(raf.current);
    const rec = recRef.current;
    recRef.current = null;
    setPhase('analysing');
    const blob = await rec.stop();
    sessRef.current?.stop();
    userBlob.current = blob;
    if (userUrl.current) URL.revokeObjectURL(userUrl.current);
    userUrl.current = URL.createObjectURL(blob);

    let transcripts: Transcript[] = [];
    let recognizerUsed = false;
    if (sessRef.current) {
      try { transcripts = await Promise.race([sessRef.current.result, new Promise<Transcript[]>((r) => setTimeout(() => r([]), 4000))]); recognizerUsed = true; } catch { /* fall through */ }
      sessRef.current = null;
    }
    let userPcm: Float32Array | null = null;
    try { userPcm = await decodeToMono16k(blob); } catch { /* undecodable */ }

    const caps = await serverCapabilities();
    let phonemes: PhonemeAssessment | null = null;
    if (userPcm && (settings.recognizer === 'server' || (settings.recognizer === 'auto' && !recognizerUsed)) && caps.transcribe) {
      try { transcripts = await serverTranscribe(encodeWav(userPcm), entry.dialect); recognizerUsed = true; } catch { /* ignore */ }
    }
    if (userPcm && caps.assess) {
      try { phonemes = await serverAssess(encodeWav(userPcm), entry.dialect.replace(/'/g, '')); } catch { /* ignore */ }
    }

    let acoustic: AcousticResult | null = null;
    const refBlob = model && model.kind !== 'synthetic' && model.blob ? await model.blob() : null;
    if (refBlob && userPcm) {
      try { acoustic = compare(await decodeToMono16k(refBlob), userPcm, Math.max(1, entry.dialect.split(/\s+/).length)); } catch { /* ignore */ }
    }
    const a = assess({
      entry, features: content!.lexicon.features, transcripts, acoustic, phonemes, recognizerUsed,
      referenceKind: model ? model.kind : 'none',
    });
    if (a.method === 'self') { setResult(a); setPhase('self'); return; }
    record(a.score, a);
  }

  function record(score: number, a: Assessment) {
    setResult({ ...a, score });
    setPhase('result');
    setTries((t) => t + 1);
    setBest((b) => Math.max(b, score));
    grade(entry.id, 'speak', score >= 55, scoreToQuality(score));
    logAttempt({ entryId: entry.id, ts: Date.now(), score, textScore: a.textScore, acousticScore: a.acousticScore, transcript: a.heard, method: a.method });
    bumpDay({ speak: 1 });
  }

  function selfRate(score: number) {
    if (!result) return;
    record(score, { ...result, feedback: [score >= 85 ? 'Great – you judged it a match.' : score >= 60 ? 'Close – keep refining.' : 'Keep practising – replay the model slowly.', ...result.feedback] });
  }

  async function playUser() {
    if (!userUrl.current) return;
    stopAll();
    setPlaying('you');
    const el = new Audio(userUrl.current);
    await el.play().catch(() => undefined);
    el.onended = () => setPlaying(null);
  }

  const modelBadge = model === undefined ? null : model === null ? (
    <span className="rounded-full bg-ink-300/20 px-2 py-0.5 text-xs font-bold text-ink-500">No audio yet – ask family to record it</span>
  ) : model.kind === 'synthetic' ? (
    <span className="rounded-full bg-koraal-100 px-2 py-0.5 text-xs font-bold text-koraal-700" title="The browser voice reads the dialect spelling with standard-Dutch rules.">⚠ {model.label}</span>
  ) : (
    <span className="rounded-full bg-pruim-100 px-2 py-0.5 text-xs font-bold text-pruim-700">🎧 {model.label}</span>
  );

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-xl font-black sm:text-2xl">Say this in Waregems</h2>
      <div className="card flex flex-col gap-3 p-4">
        <div className="flex items-center gap-3">
          <Speaker onClick={() => play(false)} playing={playing === 'model'} label="Play native audio" />
          <Speaker onClick={() => play(true)} slow playing={playing === 'slow'} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap gap-1.5" aria-label="Target phrase">
              {(result?.words ?? entry.dialect.split(/\s+/).map((w) => ({ word: w, status: 'unknown' as const, note: undefined as string | undefined }))).map((w, i) => (
                <span key={i} title={w.note} className={`rounded-lg border-2 px-2 py-0.5 text-xl font-black sm:text-2xl ${STATUS_CLS[w.status]}`}>{w.word}</span>
              ))}
            </div>
            <div className="mt-1 text-sm font-bold text-ink-500">/{entry.respelling}/ · {entry.english}</div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">{modelBadge}<ConfidenceBadge tier={entry.confidence} verified={entry.nativeVerified} /></div>
      </div>

      {micErr || err ? (
        <div className="rounded-2xl border-2 border-koraal-400 bg-koraal-100 p-4 text-sm font-bold text-koraal-700" role="alert">
          {err ?? MIC_ERROR_TEXT[micErr!]}
          <div className="mt-3 flex gap-2">
            {!micErr && <Button size="sm" variant="danger" onClick={startRec}>Try again</Button>}
            <Button size="sm" variant="secondary" onClick={() => onDone({ score: 0, quality: 0, skipped: true })}>Skip for now</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 py-2">
          {phase === 'recording' ? (
            <>
              <button onClick={finish} aria-label="Stop recording" className="focus-ring grid h-24 w-24 animate-pulsering place-items-center rounded-full bg-koraal-500 text-white shadow-chunky">
                <span className="h-8 w-8 rounded-md bg-white" />
              </button>
              <div className="flex h-8 items-end gap-1" aria-hidden>
                {Array.from({ length: 12 }, (_, i) => (
                  <span key={i} className="w-2 rounded-full bg-koraal-400 transition-all" style={{ height: `${8 + Math.max(0, level * 100 - Math.abs(i - 6) * 8) * 0.28}px` }} />
                ))}
              </div>
              <p className="text-sm font-bold text-ink-500">Listening… tap to stop</p>
            </>
          ) : phase === 'analysing' ? (
            <div className="flex flex-col items-center gap-2 py-4"><Mascot mood="listen" size={72} className="animate-float" /><p className="font-bold text-ink-500">Analysing your pronunciation…</p></div>
          ) : (
            <>
              <button onClick={startRec} aria-label="Start recording" className="focus-ring grid h-24 w-24 place-items-center rounded-full bg-leie-500 text-white shadow-[0_6px_0_0_#0b6e68] transition active:translate-y-1 active:shadow-none">
                <svg viewBox="0 0 24 24" className="h-10 w-10" fill="currentColor"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1A7 7 0 0 0 19 11h-2z" /></svg>
              </button>
              <p className="text-sm font-bold text-ink-500">{tries ? 'Tap to try again' : 'Tap the mic and repeat the phrase'}</p>
            </>
          )}
        </div>
      )}

      {phase === 'self' && result && (
        <div className="card animate-pop p-4">
          <p className="mb-2 text-sm font-bold text-ink-500">{result.methodNote}</p>
          <div className="mb-3 flex gap-2">
            <Button size="sm" variant="secondary" onClick={playUser}>▶ You</Button>
            {model && <Button size="sm" variant="secondary" onClick={() => play(false)}>▶ Model</Button>}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Button size="sm" variant="danger" onClick={() => selfRate(30)}>Not yet</Button>
            <Button size="sm" variant="sun" onClick={() => selfRate(65)}>Close</Button>
            <Button size="sm" onClick={() => selfRate(90)}>Nailed it</Button>
          </div>
        </div>
      )}

      {phase === 'result' && result && (
        <div className="card animate-pop p-4" aria-live="polite">
          <div className="flex items-center gap-4">
            <Ring value={result.score / 100} size={84} stroke={9} color={result.score >= 85 ? '#14a39a' : result.score >= 60 ? '#f5b400' : '#f25a44'}>
              <span className="text-2xl font-black">{result.score}</span>
            </Ring>
            <div className="flex-1">
              <div className="text-lg font-black">{result.score >= 85 ? 'Uitstekend!' : result.score >= 60 ? 'Getting closer!' : 'Keep going!'}</div>
              <div className="text-xs font-bold text-ink-500">{result.methodNote}</div>
              {result.heard && <div className="mt-1 text-xs font-bold text-ink-500">Recogniser heard: “{result.heard}”</div>}
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {result.meters.map((m) => (
              <div key={m.id} title={m.hint} className="rounded-xl bg-ink-300/10 p-2">
                <div className="flex justify-between text-[11px] font-extrabold uppercase text-ink-500"><span>{m.label}</span><span>{m.value === null ? 'n/a' : m.value}</span></div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-ink-300/30">
                  {m.value !== null && <div className="h-full rounded-full bg-leie-500" style={{ width: `${m.value}%` }} />}
                </div>
                {m.value === null && <div className="mt-1 text-[10px] font-bold leading-tight text-ink-500">{m.hint}</div>}
              </div>
            ))}
          </div>
          <ul className="mt-3 space-y-1.5">
            {result.feedback.map((f, i) => <li key={i} className="flex gap-2 text-sm font-semibold"><span aria-hidden>{i === 0 ? '💬' : '👉'}</span><span>{f}</span></li>)}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={playUser}>{playing === 'you' ? '…' : '▶ Your recording'}</Button>
            {model && <Button size="sm" variant="secondary" onClick={() => play(false)}>▶ Model</Button>}
            {tries > 1 && <span className="self-center text-xs font-bold text-ink-500">Best: {best} · Attempts: {tries}</span>}
          </div>
        </div>
      )}

      <div className="flex gap-2">
        {phase === 'result' && <Button className="flex-1" size="lg" onClick={() => onDone({ score: best, quality: scoreToQuality(best) })}>Continue</Button>}
        {phase !== 'result' && phase !== 'recording' && phase !== 'analysing' && !micErr && !err && (
          <Button variant="ghost" size="sm" onClick={() => onDone({ score: 0, quality: 0, skipped: true })}>Can’t speak now</Button>
        )}
      </div>
    </div>
  );
}
