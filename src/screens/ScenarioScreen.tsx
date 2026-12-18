import { useEffect, useRef, useState } from 'react';
import type { LexEntry, ScenarioOption } from '../content/types';
import { go } from '../router';
import { useStore } from '../store/useStore';
import { useEntryAudio } from '../components/exercises/Exercises';
import { Button, ProgressBar, Speaker } from '../components/ui';
import { Mascot } from '../components/Mascot';
import { Confetti } from '../components/Confetti';
import { sfx } from '../components/sfx';
import { lessonXp, liveStreak } from '../engine/gamification';

function Line({ speaker, entry, auto }: { speaker: string; entry: LexEntry; auto: boolean }) {
  const { play, playing, playable } = useEntryAudio(entry);
  const [show, setShow] = useState(false);
  useEffect(() => { if (auto && playable) play(); }, [playable]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex animate-pop items-end gap-2">
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-zon-100 text-lg" aria-hidden>{speaker.includes('mother') || speaker === 'Neighbour' ? '👵' : speaker === 'Waiter' ? '🧑‍🍳' : '👴'}</div>
      <div className="max-w-[80%] rounded-2xl rounded-bl-sm border-2 border-ink-300/40 bg-white p-3">
        <div className="text-[11px] font-black uppercase text-ink-500">{speaker}</div>
        <div className="flex items-center gap-2">
          <Speaker onClick={() => play()} playing={playing} />
          <button className="focus-ring text-left text-lg font-black text-leie-700 underline decoration-dotted" onClick={() => setShow(!show)} title="Tap for translation">{entry.dialect}</button>
        </div>
        {show && <div className="mt-1 text-sm font-bold text-ink-500">{entry.english}</div>}
      </div>
    </div>
  );
}

export function ScenarioScreen({ nodeId }: { nodeId: string }) {
  const { content, state, update, bumpDay, grade } = useStore();
  const node = content?.nodes.find((n) => n.id === nodeId);
  const sc = node?.scenario ? content?.curriculum.scenarios[node.scenario] : undefined;
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<ScenarioOption | null>(null);
  const [score, setScore] = useState({ ok: 0, n: 0 });
  const [done, setDone] = useState<number | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth' }); }, [step, picked]);
  if (!content || !sc || !node) return null;

  // auto-advance through lines & narration until the next choice
  const visible = sc.steps.slice(0, step + 1);
  const cur = sc.steps[step];

  function advance() {
    setPicked(null);
    if (step + 1 >= sc!.steps.length) return finish();
    setStep(step + 1);
  }
  function choose(o: ScenarioOption) {
    if (picked) return;
    setPicked(o);
    o.correct ? sfx.correct() : sfx.wrong();
    setScore((s) => ({ ok: s.ok + (o.correct ? 1 : 0), n: s.n + 1 }));
    const correctOpt = (cur as { options: ScenarioOption[] }).options.find((x) => x.correct);
    if (correctOpt?.entry) grade(correctOpt.entry, 'recognize', o.correct);
  }
  function finish() {
    const xp = lessonXp({ correct: score.ok, total: score.n, kind: 'scenario', streak: liveStreak(state.streak), firstTime: !state.nodes[node!.id] });
    update((s) => ({
      ...s,
      nodes: { ...s.nodes, [node!.id]: { completedAt: Date.now(), times: (s.nodes[node!.id]?.times ?? 0) + 1, bestAccuracy: score.n ? score.ok / score.n : 1 } },
      totals: { ...s.totals, scenarios: s.totals.scenarios + 1, scenarioCorrect: s.totals.scenarioCorrect + score.ok, scenarioSeen: s.totals.scenarioSeen + score.n, lessons: s.totals.lessons + 1 },
    }));
    bumpDay({ xp, lessons: 1 });
    sfx.done();
    setDone(xp);
  }

  if (done !== null) return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 p-6 text-center">
      <Confetti />
      <Mascot mood="cheer" size={130} />
      <h1 className="text-3xl font-black text-zon-500">Conversation complete!</h1>
      <p className="font-bold">{score.ok}/{score.n} natural responses · +{done} XP</p>
      <p className="rounded-2xl bg-zon-100 p-3 text-sm font-semibold">{sc.note}</p>
      <Button size="lg" className="w-full" onClick={() => go('learn')}>Continue</Button>
    </div>
  );

  return (
    <div className="mx-auto flex min-h-full max-w-2xl flex-col">
      <div className="flex items-center gap-3 px-4 pt-4">
        <button onClick={() => go('learn')} aria-label="Quit" className="focus-ring text-3xl leading-none text-ink-300">×</button>
        <ProgressBar value={step / sc.steps.length} color="bg-koraal-500" />
      </div>
      <div className="flex-1 space-y-3 px-4 py-4">
        <div className="rounded-2xl bg-koraal-100 p-4 text-sm font-bold text-koraal-700">🎬 {sc.setting}</div>
        {visible.map((st, i) => {
          if (st.type === 'narration') return <p key={i} className="animate-pop text-center text-sm font-bold italic text-ink-500">{st.text}</p>;
          if (st.type === 'line') return <Line key={i} speaker={st.speaker} entry={content.byId[st.entry]} auto={i === step} />;
          const pickedHere = i === step ? picked : null;
          const correct = st.options.find((o) => o.correct)!;
          if (i < step) {
            const label = correct.entry ? (st.mode === 'meaning' ? correct.text : content.byId[correct.entry].dialect) : correct.text;
            return <div key={i} className="flex justify-end"><div className="rounded-2xl rounded-br-sm bg-leie-500 px-4 py-2 font-black text-white">{label}</div></div>;
          }
          return (
            <div key={i} className="space-y-2">
              <div className="text-center text-base font-black">{st.prompt}</div>
              {st.options.map((o, k) => {
                const e = o.entry ? content.byId[o.entry] : undefined;
                const label = st.mode === 'meaning' ? o.text : e ? e.dialect : o.text;
                const sub = st.mode === 'meaning' ? undefined : e ? e.english : o.english;
                const cls = pickedHere ? (o.correct ? 'border-leie-500 bg-leie-50' : o === pickedHere ? 'border-koraal-500 bg-koraal-100' : 'opacity-50') : 'hover:bg-ink-300/10';
                return (
                  <button key={k} onClick={() => choose(o)} className={`focus-ring block w-full rounded-2xl border-2 border-ink-300/50 bg-white px-4 py-3 text-left shadow-chunky-sm ${cls}`}>
                    <div className="text-lg font-black">{label}</div>
                    {pickedHere && sub && <div className="text-xs font-bold text-ink-500">{sub}</div>}
                  </button>
                );
              })}
              {pickedHere && <p className={`animate-pop rounded-xl p-3 text-sm font-bold ${pickedHere.correct ? 'bg-leie-50 text-leie-700' : 'bg-koraal-100 text-koraal-700'}`}>{pickedHere.feedback}</p>}
            </div>
          );
        })}
        <div ref={bottom} />
      </div>
      <div className="sticky bottom-0 border-t-2 border-ink-300/30 bg-white px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <Button size="lg" className="w-full" disabled={cur.type === 'choice' && !picked} onClick={advance}>
          {step + 1 >= sc.steps.length ? 'Finish' : 'Continue'}
        </Button>
      </div>
    </div>
  );
}
