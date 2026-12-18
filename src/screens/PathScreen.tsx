import { useEffect, useMemo, useRef, useState } from 'react';
import type { Content, PathNode, Unit } from '../content/types';
import { go } from '../router';
import { useStore } from '../store/useStore';
import type { ProgressState } from '../store/state';
import { Button, Modal } from '../components/ui';
import { Mascot } from '../components/Mascot';
import { SidePanel } from '../components/SidePanel';
import { sfx } from '../components/sfx';

type Status = 'done' | 'current' | 'open' | 'locked' | 'awaiting';

export function nodeStatuses(c: Content, s: ProgressState): Record<string, Status> {
  const out: Record<string, Status> = {};
  let blocked = false, currentSet = false;
  for (const n of c.nodes) {
    if (n.kind === 'awaiting') { out[n.id] = 'awaiting'; continue; }
    if (s.nodes[n.id]) { out[n.id] = 'done'; continue; }
    if (blocked) { out[n.id] = 'locked'; continue; }
    out[n.id] = currentSet ? 'open' : 'current';
    currentSet = true;
    blocked = true;
  }
  return out;
}

const ICON: Record<string, string> = { lesson: '★', speaking: '🎙', review: '↻', checkpoint: '🏰', scenario: '💬', awaiting: '✋' };
const LEVEL_BG: Record<string, [string, string, string]> = {
  leie: ['bg-leie-500', '#0b6e68', 'text-leie-700'], zon: ['bg-zon-400', '#a87800', 'text-zon-700'],
  koraal: ['bg-koraal-500', '#b8341f', 'text-koraal-700'], pruim: ['bg-pruim-500', '#5b34b5', 'text-pruim-700'],
};

export function PathScreen() {
  const { content, state, update, bumpDay } = useStore();
  const [awaiting, setAwaiting] = useState<PathNode | null>(null);
  const [guide, setGuide] = useState<Unit | null>(null);
  const [jump, setJump] = useState<PathNode | null>(null);
  const currentRef = useRef<HTMLButtonElement>(null);
  const statuses = useMemo(() => (content ? nodeStatuses(content, state) : {}), [content, state]);

  useEffect(() => { currentRef.current?.scrollIntoView({ block: 'center' }); }, [content]);
  if (!content) return null;

  const open = (n: PathNode, st: Status) => {
    sfx.tap();
    if (st === 'awaiting') return setAwaiting(n);
    if (st === 'locked') return n.kind === 'checkpoint' ? setJump(n) : undefined;
    go(n.kind === 'scenario' ? `scenario/${n.id}` : `lesson/${n.id}`);
  };

  let globalI = 0;
  return (
    <div className="flex gap-8">
      <div className="mx-auto w-full max-w-xl pb-32">
        {content.curriculum.levels.map((lvl) => {
          const [bg, shadow] = LEVEL_BG[lvl.color] ?? LEVEL_BG.leie;
          return (
            <section key={lvl.id} aria-label={`Level ${lvl.id}: ${lvl.title}`}>
              <div className="sticky top-0 z-10 -mx-2 bg-white/90 px-2 pb-1 pt-3 backdrop-blur">
                <div className="text-xs font-black uppercase tracking-widest text-ink-500">Level {lvl.id.slice(1)} · {lvl.title}</div>
              </div>
              {lvl.units.map((u) => {
                const unitNodes = content.nodes.filter((n) => n.unitId === u.id);
                const real = unitNodes.filter((n) => n.kind !== 'awaiting');
                const doneCount = real.filter((n) => statuses[n.id] === 'done').length;
                const complete = real.length > 0 && doneCount === real.length;
                const chestKey = `chest-${u.id}`;
                return (
                  <div key={u.id} className="mb-4">
                    <div className={`${bg} mt-3 flex items-center justify-between gap-3 rounded-2xl p-4 text-white`} style={{ boxShadow: `0 4px 0 0 ${shadow}` }}>
                      <div>
                        <h2 className="text-lg font-black leading-tight">{u.title}</h2>
                        <p className="text-sm font-bold opacity-90">{u.subtitle}</p>
                        <p className="mt-1 text-xs font-black opacity-80">{doneCount}/{real.length} done</p>
                      </div>
                      <button onClick={() => setGuide(u)} className="focus-ring shrink-0 rounded-xl border-2 border-white/40 px-3 py-2 text-xs font-black uppercase hover:bg-white/10">📘 Guide</button>
                    </div>
                    <div className="relative flex flex-col items-center gap-5 py-6">
                      {unitNodes.map((n) => {
                        const st = statuses[n.id];
                        const x = Math.sin(globalI++ * 0.85) * 72;
                        const prog = state.nodes[n.id];
                        const base = st === 'done' ? 'bg-zon-400 text-white shadow-[0_6px_0_0_#a87800]'
                          : st === 'current' ? `${bg} text-white` : st === 'awaiting' ? 'bg-white text-ink-300 border-4 border-dashed border-ink-300/60'
                          : 'bg-ink-300/40 text-ink-500/60 shadow-[0_6px_0_0_rgba(166,176,181,.6)]';
                        return (
                          <div key={n.id} className="relative" style={{ transform: `translateX(${x}px)` }}>
                            {st === 'current' && (
                              <div className="absolute -top-11 left-1/2 z-10 -translate-x-1/2 animate-float whitespace-nowrap rounded-xl border-2 border-ink-300/40 bg-white px-3 py-1.5 text-sm font-black uppercase text-leie-600 shadow-chunky-sm">
                                {prog ? 'Again' : 'Start'}
                              </div>
                            )}
                            <button
                              ref={st === 'current' ? currentRef : undefined}
                              onClick={() => open(n, st)}
                              aria-label={`${n.title} – ${n.kind} – ${st}`}
                              className={`focus-ring relative grid h-[72px] w-[72px] place-items-center rounded-full text-2xl font-black transition active:translate-y-[4px] ${base} ${n.kind === 'checkpoint' ? 'h-[84px] w-[84px] rounded-[28px]' : ''}`}
                              style={st === 'current' ? { boxShadow: `0 6px 0 0 ${shadow}, 0 0 0 8px rgba(20,163,154,.18)` } : undefined}
                            >
                              <span aria-hidden>{st === 'locked' && n.kind !== 'checkpoint' ? '🔒' : st === 'done' && n.kind === 'lesson' ? '✓' : ICON[n.kind]}</span>
                            </button>
                            <div className="mt-1 w-28 -translate-x-[20px] text-center text-[11px] font-extrabold leading-tight text-ink-500">{n.title}</div>
                          </div>
                        );
                      })}
                      {real.length > 0 && (
                        <button
                          disabled={!complete || !!state.badges[chestKey]}
                          onClick={() => { update((s) => ({ ...s, badges: { ...s.badges, [chestKey]: Date.now() } })); bumpDay({ xp: 20 }); sfx.done(); }}
                          aria-label={complete ? (state.badges[chestKey] ? 'Milestone reward claimed' : 'Claim milestone reward: 20 XP') : 'Milestone reward (locked)'}
                          className={`focus-ring grid h-16 w-16 place-items-center rounded-2xl text-3xl ${complete && !state.badges[chestKey] ? 'animate-float bg-zon-100 shadow-[0_0_0_6px_rgba(255,203,43,.35)]' : 'opacity-50 grayscale'}`}
                        >{state.badges[chestKey] ? '🎉' : '🎁'}</button>
                      )}
                    </div>
                  </div>
                );
              })}
            </section>
          );
        })}
        <div className="mt-6 flex flex-col items-center gap-2 text-center">
          <Mascot mood="think" size={90} />
          <p className="max-w-sm text-sm font-bold text-ink-500">More units appear as your family adds and verifies words in the Family Lab.</p>
          <Button variant="plum" onClick={() => go('family')}>Open Family Lab</Button>
        </div>
      </div>
      <aside className="hidden w-80 shrink-0 lg:block"><div className="sticky top-4"><SidePanel /></div></aside>

      <Modal open={!!awaiting} onClose={() => setAwaiting(null)} title={awaiting?.title}>
        <div className="space-y-3">
          <Mascot mood="think" size={80} />
          <p className="font-bold">This topic is waiting for verified Waregem content.</p>
          <p className="text-sm font-semibold text-ink-500">We could not find reliable sources that attribute these phrases to Waregem, and we won’t invent them. Ask your family:</p>
          <p className="rounded-xl bg-zon-100 p-3 text-sm font-bold">{awaiting?.need}</p>
          <Button variant="plum" className="w-full" onClick={() => go('family')}>Add it in the Family Lab</Button>
        </div>
      </Modal>
      <Modal open={!!guide} onClose={() => setGuide(null)} title={guide ? `Guide: ${guide.title}` : ''}>
        {guide && <UnitGuide unit={guide} content={content} />}
      </Modal>
      <Modal open={!!jump} onClose={() => setJump(null)} title="Jump ahead?">
        <p className="mb-4 font-semibold">Pass this checkpoint with 80% or more to unlock everything before it in this level.</p>
        <Button className="w-full" onClick={() => jump && go(`lesson/${jump.id}`)}>Take the checkpoint</Button>
      </Modal>
    </div>
  );
}

function UnitGuide({ unit, content }: { unit: Unit; content: Content }) {
  const ids = Array.from(new Set(unit.nodes.flatMap((n) => n.entries ?? [])));
  const feats = Array.from(new Set(ids.flatMap((id) => content.byId[id]?.focus ?? [])));
  return (
    <div className="space-y-3 text-sm">
      {unit.intro && <p className="rounded-xl bg-leie-50 p-3 font-semibold">{unit.intro}</p>}
      {unit.nodes.filter((n) => n.grammar).map((n) => <p key={n.id} className="rounded-xl bg-pruim-100 p-3 font-semibold text-pruim-700">📘 {n.grammar}</p>)}
      {feats.length > 0 && (
        <div>
          <h3 className="mb-1 font-black">Sounds in this unit</h3>
          {feats.map((f) => content.lexicon.features[f] && <p key={f} className="mb-1 font-semibold"><b>{content.lexicon.features[f].label}</b> – {content.lexicon.features[f].tip}</p>)}
        </div>
      )}
      <div>
        <h3 className="mb-1 font-black">Key phrases</h3>
        <ul className="divide-y divide-ink-300/30">
          {ids.map((id) => content.byId[id] && (
            <li key={id} className="flex justify-between gap-3 py-1.5"><span className="font-black text-leie-700">{content.byId[id].dialect}</span><span className="text-right font-semibold text-ink-500">{content.byId[id].english}</span></li>
          ))}
        </ul>
      </div>
    </div>
  );
}
