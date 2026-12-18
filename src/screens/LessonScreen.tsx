import { useEffect, useMemo, useRef, useState } from 'react';
import type { PathNode } from '../content/types';
import { lessonXp, liveStreak, recommendations } from '../engine/gamification';
import { generate, practiceSession, skillFor, type Exercise } from '../engine/lessonGen';
import { key } from '../engine/srs';
import { go } from '../router';
import { useStore } from '../store/useStore';
import { Build, Fill, Flashcard, Listen, MultipleChoice, Translate, type CheckResult } from '../components/exercises/Exercises';
import { SpeakExercise } from '../components/exercises/SpeakExercise';
import { Button, ProgressBar } from '../components/ui';
import { Mascot } from '../components/Mascot';
import { Confetti } from '../components/Confetti';
import { sfx, setSfx } from '../components/sfx';

export function LessonScreen({ nodeId, practice }: { nodeId?: string; practice?: 'review' | 'speak' | 'listen' }) {
  const store = useStore();
  const { content, state, grade, bumpDay, loseHeart, update } = store;
  const node: (PathNode & { levelId?: string }) | undefined = nodeId ? content?.nodes.find((n) => n.id === nodeId) : undefined;
  const usesHearts = !!node && (node.kind === 'lesson' || node.kind === 'checkpoint');
  setSfx(state.settings.sound);

  const initial = useMemo(() => {
    if (!content) return [];
    const recs = recommendations(state);
    const boost = { speak: recs.some((r) => r.mode === 'speak'), listen: recs.some((r) => r.mode === 'listen') };
    if (practice) return practiceSession(content, practice, { srs: state.srs, boost, speaking: state.settings.speakingInLessons || practice === 'speak' });
    if (!node) return [];
    return generate(content, node, { srs: state.srs, boost, speaking: state.settings.speakingInLessons || node.kind === 'speaking' });
  }, [content, nodeId, practice]); // eslint-disable-line react-hooks/exhaustive-deps

  const [queue, setQueue] = useState<Exercise[]>(initial);
  const [idx, setIdx] = useState(0);
  const [checker, setChecker] = useState<(() => CheckResult) | null>(null);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [stats, setStats] = useState({ correct: 0, graded: 0, mistakes: 0 });
  const [done, setDone] = useState<null | { xp: number; acc: number; secs: number }>(null);
  const [outOfHearts, setOutOfHearts] = useState(false);
  const [quit, setQuit] = useState(false);
  const started = useRef(Date.now());
  const lastTick = useRef(Date.now());

  useEffect(() => { setQueue(initial); setIdx(0); }, [initial]);
  useEffect(() => () => { if (import.meta.env.DEV) delete (window as unknown as { __taaydEx?: unknown }).__taaydEx; }, []);

  // count active seconds toward daily goal
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState !== 'visible' || done) return;
      const now = Date.now();
      const d = Math.min(15, Math.round((now - lastTick.current) / 1000));
      lastTick.current = now;
      if (d > 0) bumpDay({ seconds: d });
    }, 10_000);
    return () => clearInterval(t);
  }, [done, bumpDay]);

  if (!content) return null;
  if (!queue.length) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 p-8 text-center">
        <Mascot mood="think" />
        <p className="font-bold">Nothing to practise here yet – finish a few lessons first.</p>
        <Button onClick={() => go('learn')}>Back to the path</Button>
      </div>
    );
  }

  const ex = queue[idx];
  const entry = content.byId[ex.entry];
  if (import.meta.env.DEV) (window as unknown as { __taaydEx?: unknown }).__taaydEx = { ex, entry, idx, total: queue.length };
  const progress = idx / queue.length;

  const setCheckerSafe = (fn: (() => CheckResult) | null) => setChecker(() => fn);

  function onCheck() {
    if (!checker) return;
    const r = checker();
    setResult(r);
    const skill = skillFor(ex);
    if (skill) grade(ex.entry, skill, r.correct, r.correct ? (r.almost ? 3 : 4) : 1);
    setStats((s) => ({ correct: s.correct + (r.correct ? 1 : 0), graded: s.graded + 1, mistakes: s.mistakes + (r.correct ? 0 : 1) }));
    if (r.correct) {
      sfx.correct();
      if (ex.type === 'listen') bumpDay({ listenCorrect: 1 });
    } else {
      sfx.wrong();
      // Duolingo-style: mistakes come back at the end of the lesson
      setQueue((q) => [...q, { ...ex }]);
      if (usesHearts) {
        loseHeart();
        if (state.hearts.count - 1 <= 0) setOutOfHearts(true);
      }
    }
    if (practice === 'review' || node?.kind === 'review') bumpDay({ reviewed: 1 });
  }

  function next() {
    setResult(null);
    setChecker(null);
    if (outOfHearts) return;
    if (idx + 1 >= queue.length) finish();
    else setIdx(idx + 1);
  }

  function finish(extra = { correct: 0, graded: 0 }) {
    const s = { correct: stats.correct + extra.correct, graded: stats.graded + extra.graded };
    const acc = s.graded ? s.correct / s.graded : 1;
    const firstTime = node ? !state.nodes[node.id] : true;
    const xp = lessonXp({ correct: s.correct, total: s.graded, kind: node?.kind ?? 'review', streak: liveStreak(state.streak), firstTime });
    const perfect = s.graded > 0 && stats.mistakes === 0;
    update((st) => {
      const nodes = { ...st.nodes };
      if (node) {
        const prev = nodes[node.id];
        nodes[node.id] = { completedAt: Date.now(), times: (prev?.times ?? 0) + 1, bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, acc) };
        // passing a checkpoint unlocks everything before it in the same level ("jump ahead")
        if (node.kind === 'checkpoint' && acc >= 0.8) {
          for (const n of content!.nodes) {
            if (n.index >= (content!.nodes.find((x) => x.id === node.id)?.index ?? 0)) break;
            if (n.levelId === node.levelId && n.kind !== 'awaiting' && !nodes[n.id]) nodes[n.id] = { completedAt: Date.now(), times: 0, bestAccuracy: 0 };
          }
        }
      }
      const hearts = practice ? { ...st.hearts, count: Math.min(5, st.hearts.count + 1) } : st.hearts; // practice earns a heart back
      return { ...st, nodes, hearts, totals: { ...st.totals, lessons: st.totals.lessons + 1, perfect: st.totals.perfect + (perfect ? 1 : 0) } };
    });
    bumpDay({ xp, lessons: 1, perfect: perfect ? 1 : 0 });
    sfx.done();
    setDone({ xp, acc, secs: Math.round((Date.now() - started.current) / 1000) });
  }

  if (done) {
    return (
      <div className="mx-auto flex min-h-full max-w-md flex-col items-center justify-center gap-5 p-6 text-center">
        <Confetti />
        <Mascot mood="cheer" size={140} className="animate-pop" />
        <h1 className="text-3xl font-black text-zon-500">{node?.kind === 'checkpoint' ? 'Checkpoint passed!' : 'Lesson complete!'}</h1>
        <div className="grid w-full grid-cols-3 gap-3">
          {[['Total XP', `+${done.xp}`, 'bg-zon-400'], ['Accuracy', `${Math.round(done.acc * 100)}%`, 'bg-leie-500'], ['Time', `${Math.floor(done.secs / 60)}:${String(done.secs % 60).padStart(2, '0')}`, 'bg-pruim-500']].map(([l, v, c]) => (
            <div key={l} className={`animate-pop overflow-hidden rounded-2xl border-2 ${c.replace('bg-', 'border-')}`}>
              <div className={`${c} py-1 text-[11px] font-black uppercase text-white`}>{l}</div>
              <div className="py-3 text-xl font-black">{v}</div>
            </div>
          ))}
        </div>
        {done.acc < 0.7 && <p className="text-sm font-bold text-ink-500">Every lesson you finish counts – the tricky words will come back in your reviews.</p>}
        <Button size="lg" className="w-full" onClick={() => go('learn')}>Continue</Button>
      </div>
    );
  }

  const isSelfPaced = ex.type === 'flashcard' || ex.type === 'speak';

  return (
    <div className="mx-auto flex min-h-full max-w-2xl flex-col">
      <div className="flex items-center gap-3 px-4 pt-4">
        <button onClick={() => setQuit(true)} aria-label="Quit lesson" className="focus-ring rounded-full p-1 text-3xl leading-none text-ink-300 hover:text-ink-500">×</button>
        <ProgressBar value={progress} label="Lesson progress" />
        {usesHearts && <div className="flex items-center gap-1 font-black text-koraal-500" aria-label={`${state.hearts.count} hearts`}>❤️ {state.hearts.count}</div>}
      </div>
      {node?.grammar && idx === 0 && (
        <div className="mx-4 mt-3 rounded-2xl bg-pruim-100 p-3 text-sm font-semibold text-pruim-700">📘 {node.grammar}</div>
      )}
      <div className="flex-1 px-4 py-6" key={idx}>
        {ex.type === 'flashcard' && (
          <Flashcard entry={entry} content={content} onRate={(flag) => {
            grade(entry.id, 'recognize', true, flag === 0 ? 5 : flag === 1 ? 3 : 2);
            update((s) => ({ ...s, srs: { ...s.srs, [key(entry.id, 'recognize')]: { ...s.srs[key(entry.id, 'recognize')], flag } } }));
            next();
          }} />
        )}
        {ex.type === 'mc' && <MultipleChoice ex={ex} content={content} setChecker={setCheckerSafe} locked={!!result} result={result} />}
        {ex.type === 'listen' && <Listen ex={ex} content={content} setChecker={setCheckerSafe} locked={!!result} result={result} />}
        {ex.type === 'translate' && <Translate ex={ex} content={content} setChecker={setCheckerSafe} locked={!!result} />}
        {ex.type === 'build' && <Build ex={ex} content={content} setChecker={setCheckerSafe} locked={!!result} />}
        {ex.type === 'fill' && <Fill ex={ex} content={content} setChecker={setCheckerSafe} locked={!!result} result={result} />}
        {ex.type === 'speak' && (
          <SpeakExercise entry={entry} rate={ex.rate} onDone={(r) => {
            setStats((s) => r.skipped ? s : { ...s, correct: s.correct + (r.score >= 55 ? 1 : 0), graded: s.graded + 1 });
            next();
          }} />
        )}
      </div>

      {!isSelfPaced && (
        <div className={`sticky bottom-0 border-t-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 ${result ? (result.correct ? 'border-leie-300 bg-leie-50' : 'border-koraal-400 bg-koraal-100') : 'border-ink-300/30 bg-white'}`}>
          {result ? (
            <div className="mx-auto flex max-w-2xl animate-slideup flex-col gap-3 sm:flex-row sm:items-center" role="status" aria-live="assertive">
              <div className="flex-1">
                <div className={`text-xl font-black ${result.correct ? 'text-leie-700' : 'text-koraal-700'}`}>
                  {result.correct ? (result.almost ? 'Almost perfect!' : ['Goed zo!', 'Schitterend!', 'Correct!', 'Super!'][idx % 4]) : 'Correct answer:'}
                </div>
                {!result.correct && <div className="font-black text-koraal-700">{result.answer}</div>}
                {result.explanation && <div className={`mt-1 text-sm font-semibold ${result.correct ? 'text-leie-700' : 'text-koraal-700'}`}>{result.explanation}</div>}
              </div>
              <Button variant={result.correct ? 'primary' : 'danger'} size="lg" onClick={next} autoFocus>Continue</Button>
            </div>
          ) : (
            <div className="mx-auto flex max-w-2xl justify-end">
              <Button size="lg" className="w-full sm:w-auto" disabled={!checker} onClick={onCheck}>Check</Button>
            </div>
          )}
        </div>
      )}

      {outOfHearts && !result && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-ink-900/60 p-4">
          <div className="w-full max-w-sm animate-pop rounded-3xl bg-white p-6 text-center">
            <Mascot mood="sad" size={100} className="mx-auto" />
            <h2 className="mt-2 text-2xl font-black">Out of hearts</h2>
            <p className="my-3 text-sm font-semibold text-ink-500">Hearts refill one every 30 minutes. Finishing a practice session also earns one back – and practice never costs hearts.</p>
            <div className="flex flex-col gap-2">
              <Button variant="plum" onClick={() => go('practice/review')}>Practise to earn a heart</Button>
              <Button variant="secondary" onClick={() => go('learn')}>Back to the path</Button>
            </div>
          </div>
        </div>
      )}
      {quit && (
        <div className="fixed inset-0 z-50 grid place-items-end bg-ink-900/50 sm:place-items-center" onClick={() => setQuit(false)}>
          <div className="w-full max-w-sm animate-slideup rounded-t-3xl bg-white p-6 text-center sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <Mascot mood="sad" size={80} className="mx-auto" />
            <h2 className="my-2 text-xl font-black">Wait, don’t go! You’ll lose this lesson’s progress.</h2>
            <div className="flex flex-col gap-2">
              <Button onClick={() => setQuit(false)}>Keep learning</Button>
              <Button variant="ghost" onClick={() => go('learn')}>End session</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
