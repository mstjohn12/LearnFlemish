import { useEffect, useMemo, useState } from 'react';
import type { Content, LexEntry } from '../../content/types';
import type { Exercise } from '../../engine/lessonGen';
import { checkAnswer, displayTokens, normalize } from '../../engine/text';
import { resolveAudio, stopAll, type Playable } from '../../speech/audio';
import { useStore } from '../../store/useStore';
import { Button, ConfidenceBadge, Speaker } from '../ui';

export interface CheckResult { correct: boolean; almost?: boolean; answer: string; explanation?: string; userAnswer?: string }
export type SetChecker = (fn: (() => CheckResult) | null) => void;

export function useEntryAudio(entry: LexEntry | undefined) {
  const { state } = useStore();
  const [p, setP] = useState<Playable | null | undefined>(undefined);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    let live = true;
    if (entry) resolveAudio(entry, state.settings.allowSyntheticVoice).then((x) => live && setP(x));
    return () => { live = false; stopAll(); };
  }, [entry, state.settings.allowSyntheticVoice]);
  const play = async (rate = 1) => {
    if (!p) return;
    setPlaying(true);
    try { await p.play(rate * state.settings.playbackRate); } catch { /* ignore */ }
    setPlaying(false);
  };
  return { playable: p, play, playing };
}

export function AudioNote({ p }: { p: Playable | null | undefined }) {
  if (p === undefined) return null;
  if (p === null) return <span className="text-xs font-bold text-ink-500">No audio yet</span>;
  if (p.kind === 'synthetic') return <span className="text-xs font-bold text-koraal-700" title="Reads the dialect spelling with standard-Dutch rules">⚠ synthetic voice, not Waregem</span>;
  return <span className="text-xs font-bold text-pruim-700">🎧 {p.label}</span>;
}

const Title = ({ children }: { children: React.ReactNode }) => <h2 className="mb-4 text-xl font-black sm:text-2xl">{children}</h2>;

function Choice({ label, sub, selected, state, onClick, n }: { label: string; sub?: string; selected: boolean; state?: 'right' | 'wrong'; onClick: () => void; n: number }) {
  const cls = state === 'right' ? 'border-leie-500 bg-leie-50 text-leie-700' : state === 'wrong' ? 'border-koraal-500 bg-koraal-100 text-koraal-700'
    : selected ? 'border-leie-300 bg-leie-50 text-leie-700 shadow-[0_4px_0_0_#5fcdc6]' : 'border-ink-300/50 bg-white shadow-[0_4px_0_0_rgba(166,176,181,.45)] hover:bg-ink-300/10';
  return (
    <button onClick={onClick} className={`focus-ring flex w-full items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left font-bold transition active:translate-y-[2px] ${cls}`}>
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border-2 border-current/30 text-xs opacity-60">{n}</span>
      <span className="flex-1"><span className="block text-base sm:text-lg">{label}</span>{sub && <span className="block text-xs opacity-70">{sub}</span>}</span>
    </button>
  );
}

function useKeys(n: number, pick: (i: number) => void, locked: boolean) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (locked || (e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      const k = parseInt(e.key, 10);
      if (k >= 1 && k <= n) pick(k - 1);
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [n, pick, locked]);
}

// ---------------- Flashcard ----------------
export function Flashcard({ entry, content, onRate }: { entry: LexEntry; content: Content; onRate: (flag: 0 | 1 | 2) => void }) {
  const [revealed, setRevealed] = useState(false);
  const { playable, play, playing } = useEntryAudio(entry);
  useEffect(() => { setRevealed(false); }, [entry]);
  useEffect(() => { if (playable) play(0.9); }, [playable]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div>
      <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-pruim-100 px-3 py-1 text-xs font-black uppercase text-pruim-700">✨ New word</div>
      <div className="card flex flex-col items-center gap-3 p-6 text-center">
        <div className="flex gap-2"><Speaker onClick={() => play(1)} playing={playing} /><Speaker slow onClick={() => play(0.65)} /></div>
        <div className="text-3xl font-black text-leie-700 sm:text-4xl">{entry.dialect}</div>
        <div className="text-sm font-bold text-ink-500">/{entry.respelling}/</div>
        <AudioNote p={playable} />
        {!revealed ? (
          <Button variant="secondary" onClick={() => setRevealed(true)}>Reveal meaning</Button>
        ) : (
          <div className="w-full animate-pop space-y-2 text-left">
            <div className="text-center text-2xl font-black">{entry.english}</div>
            <div className="text-center text-sm font-bold text-ink-500">Standard Dutch: <span className="text-ink-700">{entry.dutch}</span>{entry.literal && <> · literally “{entry.literal}”</>}</div>
            {entry.compare?.westFlemish && <div className="text-center text-xs font-bold text-ink-500">Generic West Flemish: {entry.compare.westFlemish}</div>}
            <p className="rounded-xl bg-zon-100 p-3 text-sm font-semibold text-ink-700">💡 {entry.notes}</p>
            {entry.example && <p className="rounded-xl bg-leie-50 p-3 text-sm font-semibold"><span className="font-black text-leie-700">{entry.example.dialect}</span> — {entry.example.english}</p>}
            {entry.focus.map((f) => content.lexicon.features[f] && (
              <p key={f} className="text-xs font-bold text-ink-500">🔊 {content.lexicon.features[f].label}: {content.lexicon.features[f].tip}</p>
            ))}
            <div className="flex justify-center pt-1"><ConfidenceBadge tier={entry.confidence} verified={entry.nativeVerified} /></div>
          </div>
        )}
      </div>
      {revealed && (
        <div className="mt-4 grid grid-cols-3 gap-2">
          <Button variant="secondary" onClick={() => onRate(2)}>😵 Unfamiliar</Button>
          <Button variant="sun" onClick={() => onRate(1)}>🤔 Difficult</Button>
          <Button onClick={() => onRate(0)}>😎 Easy</Button>
        </div>
      )}
    </div>
  );
}

// ---------------- Multiple choice ----------------
export function MultipleChoice({ ex, content, setChecker, locked, result }: { ex: Extract<Exercise, { type: 'mc' }>; content: Content; setChecker: SetChecker; locked: boolean; result: CheckResult | null }) {
  const entry = content.byId[ex.entry];
  const [sel, setSel] = useState<number | null>(null);
  const { playable, play, playing } = useEntryAudio(ex.dir === 'd2e' ? entry : undefined);
  useEffect(() => { setSel(null); }, [ex]);
  useEffect(() => { if (ex.dir === 'd2e' && playable) play(); }, [playable]); // eslint-disable-line react-hooks/exhaustive-deps
  const opts = ex.options.map((id) => content.byId[id]);
  const label = (e: LexEntry) => (ex.dir === 'd2e' ? e.english : e.dialect);
  useEffect(() => {
    if (sel === null) return setChecker(null);
    setChecker(() => {
      const ok = ex.options[sel] === ex.entry;
      return {
        correct: ok, answer: label(entry), userAnswer: label(opts[sel]),
        explanation: ok ? entry.notes : `“${opts[sel].dialect}” means “${opts[sel].english}”. ${entry.dialect} = ${entry.english}.`,
      };
    });
  }, [sel]); // eslint-disable-line react-hooks/exhaustive-deps
  useKeys(opts.length, (i) => !locked && setSel(i), locked);
  return (
    <div>
      <Title>{ex.dir === 'd2e' ? 'What does this mean?' : 'How do you say this in Waregems?'}</Title>
      <div className="mb-5 flex items-center gap-3">
        {ex.dir === 'd2e' && <Speaker onClick={() => play()} playing={playing} />}
        <div className="rounded-2xl border-2 border-ink-300/40 px-4 py-3 text-xl font-black sm:text-2xl">{ex.dir === 'd2e' ? entry.dialect : entry.english}</div>
      </div>
      <div className="grid gap-3">
        {opts.map((o, i) => (
          <Choice key={o.id} n={i + 1} label={label(o)} selected={sel === i} onClick={() => !locked && setSel(i)}
            state={locked && result ? (o.id === ex.entry ? 'right' : sel === i ? 'wrong' : undefined) : undefined} />
        ))}
      </div>
    </div>
  );
}

// ---------------- Listening ----------------
export function Listen({ ex, content, setChecker, locked, result }: { ex: Extract<Exercise, { type: 'listen' }>; content: Content; setChecker: SetChecker; locked: boolean; result: CheckResult | null }) {
  const entry = content.byId[ex.entry];
  const [sel, setSel] = useState<number | null>(null);
  const { playable, play, playing } = useEntryAudio(entry);
  useEffect(() => { setSel(null); }, [ex]);
  useEffect(() => { if (playable) play(ex.rate); }, [playable]); // eslint-disable-line react-hooks/exhaustive-deps
  const opts = ex.options.map((id) => content.byId[id]);
  useEffect(() => {
    if (sel === null) return setChecker(null);
    setChecker(() => ({ correct: ex.options[sel] === ex.entry, answer: `${entry.dialect} = ${entry.english}`, userAnswer: opts[sel].english, explanation: `You heard “${entry.dialect}” (/${entry.respelling}/).` }));
  }, [sel]); // eslint-disable-line react-hooks/exhaustive-deps
  useKeys(opts.length, (i) => !locked && setSel(i), locked);
  return (
    <div>
      <Title>Listen: what did you hear?</Title>
      <div className="mb-5 flex flex-col items-center gap-2">
        <div className="flex items-center gap-3"><Speaker size="lg" onClick={() => play(ex.rate)} playing={playing} /><Speaker slow onClick={() => play(0.6)} /></div>
        <div className="text-xs font-bold text-ink-500">Speed {Math.round(ex.rate * 100)}% {ex.rate < 1 ? '– speeds up as you improve' : '– natural speed'}</div>
        <AudioNote p={playable} />
        {playable === null && <div className="rounded-xl bg-zon-100 p-2 text-sm font-bold">No audio available – read instead: <span className="text-leie-700">{entry.dialect}</span></div>}
        {locked && <div className="animate-pop text-2xl font-black text-leie-700">{entry.dialect}</div>}
      </div>
      <div className="grid gap-3">
        {opts.map((o, i) => (
          <Choice key={o.id} n={i + 1} label={o.english} selected={sel === i} onClick={() => !locked && setSel(i)}
            state={locked && result ? (o.id === ex.entry ? 'right' : sel === i ? 'wrong' : undefined) : undefined} />
        ))}
      </div>
    </div>
  );
}

// ---------------- Translate (type it) ----------------
export function Translate({ ex, content, setChecker, locked }: { ex: Extract<Exercise, { type: 'translate' }>; content: Content; setChecker: SetChecker; locked: boolean }) {
  const entry = content.byId[ex.entry];
  const [val, setVal] = useState('');
  const [hint, setHint] = useState(false);
  useEffect(() => { setVal(''); setHint(false); }, [ex]);
  const accepted = [entry.dialect, ...entry.variants.map((v) => v.form)];
  useEffect(() => {
    if (!val.trim()) return setChecker(null);
    setChecker(() => {
      const c = checkAnswer(val, accepted);
      const isStd = checkAnswer(val, [entry.dutch, ...entry.dutch.split(/[,/]/)]).sim > 0.85;
      return {
        correct: c.correct, almost: c.almost, answer: entry.dialect, userAnswer: val,
        explanation: c.correct
          ? c.almost ? `Accepted, but watch the spelling: “${c.matched}”.` : accepted.length > 1 ? `Also accepted: ${accepted.filter((a) => normalize(a) !== normalize(val)).join(', ')}` : entry.notes
          : isStd ? `That’s standard Dutch (“${entry.dutch}”). In Waregem: “${entry.dialect}”.` : c.almost ? `Close! The Waregem form is “${entry.dialect}”.` : `The Waregem form is “${entry.dialect}” (/${entry.respelling}/).`,
      };
    });
  }, [val]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div>
      <Title>Write this in Waregems</Title>
      <div className="mb-4 rounded-2xl border-2 border-ink-300/40 px-4 py-3 text-xl font-black">{entry.english}</div>
      <textarea value={val} disabled={locked} onChange={(e) => setVal(e.target.value)} rows={3} autoFocus
        placeholder="Type in Waregem dialect…" aria-label="Your translation"
        className="focus-ring w-full resize-none rounded-2xl border-2 border-ink-300/50 bg-ink-300/10 p-4 text-lg font-bold" />
      <div className="mt-2 flex items-center gap-3 text-sm font-bold text-ink-500">
        <button className="focus-ring underline" onClick={() => setHint(true)}>Hint</button>
        {hint && <span>Starts with “{entry.dialect.slice(0, Math.max(2, Math.ceil(entry.dialect.length / 4)))}…” · /{entry.respelling}/</span>}
      </div>
      <p className="mt-2 text-xs font-semibold text-ink-500">Spelling is forgiving: accents and apostrophes don’t matter, small typos are accepted.</p>
    </div>
  );
}

// ---------------- Sentence building ----------------
export function Build({ ex, content, setChecker, locked }: { ex: Extract<Exercise, { type: 'build' }>; content: Content; setChecker: SetChecker; locked: boolean }) {
  const entry = content.byId[ex.entry];
  const [picked, setPicked] = useState<number[]>([]);
  useEffect(() => { setPicked([]); }, [ex]);
  useEffect(() => {
    if (!picked.length) return setChecker(null);
    setChecker(() => {
      const ans = picked.map((i) => ex.bank[i]).join(' ');
      const ok = [entry.dialect, ...entry.variants.map((v) => v.form)].some((f) => normalize(f) === normalize(ans));
      return { correct: ok, answer: entry.dialect, userAnswer: ans, explanation: ok ? entry.notes : `Word order: ${displayTokens(entry.dialect).join(' → ')}. ${entry.notes}` };
    });
  }, [picked]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div>
      <Title>Build the sentence</Title>
      <div className="mb-4 rounded-2xl border-2 border-ink-300/40 px-4 py-3 text-xl font-black">{entry.english}</div>
      <div className="mb-5 flex min-h-[64px] flex-wrap gap-2 border-b-2 border-t-2 border-ink-300/40 py-3" aria-label="Your sentence">
        {picked.map((i, k) => (
          <button key={k} disabled={locked} onClick={() => setPicked(picked.filter((_, j) => j !== k))}
            className="focus-ring animate-pop rounded-xl border-2 border-ink-300/50 bg-white px-3 py-2 text-lg font-bold shadow-chunky-sm">{ex.bank[i]}</button>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {ex.bank.map((t, i) => {
          const used = picked.includes(i);
          return (
            <button key={i} disabled={used || locked} onClick={() => setPicked([...picked, i])}
              className={`focus-ring rounded-xl border-2 px-3 py-2 text-lg font-bold ${used ? 'border-ink-300/30 bg-ink-300/20 text-transparent' : 'border-ink-300/50 bg-white shadow-chunky-sm active:translate-y-[2px]'}`}>{t}</button>
          );
        })}
      </div>
    </div>
  );
}

// ---------------- Fill in the blank ----------------
export function Fill({ ex, content, setChecker, locked, result }: { ex: Extract<Exercise, { type: 'fill' }>; content: Content; setChecker: SetChecker; locked: boolean; result: CheckResult | null }) {
  const entry = content.byId[ex.entry];
  const toks = useMemo(() => displayTokens(entry.dialect), [entry]);
  const answer = toks[ex.blank];
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => { setSel(null); }, [ex]);
  useEffect(() => {
    if (sel === null) return setChecker(null);
    setChecker(() => ({ correct: normalize(ex.options[sel]) === normalize(answer), answer: entry.dialect, userAnswer: ex.options[sel], explanation: `${entry.dialect} — ${entry.english}` }));
  }, [sel]); // eslint-disable-line react-hooks/exhaustive-deps
  useKeys(ex.options.length, (i) => !locked && setSel(i), locked);
  return (
    <div>
      <Title>Fill in the missing word</Title>
      <div className="mb-2 text-sm font-bold text-ink-500">{entry.english}</div>
      <div className="mb-6 flex flex-wrap items-center gap-2 text-2xl font-black">
        {toks.map((t, i) => i === ex.blank ? (
          <span key={i} className={`min-w-[80px] rounded-lg border-b-4 px-2 text-center ${locked && result ? (result.correct ? 'border-leie-500 text-leie-700' : 'border-koraal-500 text-koraal-700') : 'border-ink-300 text-leie-700'}`}>{sel !== null ? ex.options[sel] : '\u00a0'}</span>
        ) : <span key={i}>{t}</span>)}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {ex.options.map((o, i) => (
          <Choice key={i} n={i + 1} label={o} selected={sel === i} onClick={() => !locked && setSel(i)}
            state={locked && result ? (normalize(o) === normalize(answer) ? 'right' : sel === i ? 'wrong' : undefined) : undefined} />
        ))}
      </div>
    </div>
  );
}
