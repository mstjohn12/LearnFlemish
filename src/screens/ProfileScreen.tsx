import { useState } from 'react';
import { BADGES, level, liveStreak, weekKeys } from '../engine/gamification';
import { key, skillAccuracy } from '../engine/srs';
import { initialState } from '../store/state';
import { supabase } from '../store/storage';
import { useStore } from '../store/useStore';
import { Button, Modal, ProgressBar } from '../components/ui';
import { Mascot } from '../components/Mascot';
import { pickVoice } from '../speech/audio';
import { micSupport } from '../speech/recorder';

export function ProfileScreen() {
  const { state, update, content, storageKind } = useStore();
  const [reset, setReset] = useState(false);
  const [email, setEmail] = useState('');
  const [authMsg, setAuthMsg] = useState('');
  const lv = level(state.xp);
  const s = state.settings;
  const set = (patch: Partial<typeof s>) => update((st) => ({ ...st, settings: { ...st.settings, ...patch } }));
  const learned = content ? content.lexicon.entries.filter((e) => (state.srs[key(e.id, 'recognize')]?.correct ?? 0) >= 2).length : 0;
  const recent = state.attempts.slice(-20);
  const wk = weekKeys();
  const maxXp = Math.max(20, ...wk.map((k) => state.days[k]?.xp ?? 0));
  const sb = supabase();
  const hasSR = typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

  return (
    <div className="mx-auto max-w-3xl space-y-5 py-4">
      <div className="flex items-center gap-4">
        <Mascot size={88} />
        <div className="flex-1">
          <input value={s.name} onChange={(e) => set({ name: e.target.value })} placeholder="Your name" aria-label="Your name" className="focus-ring w-full rounded-xl bg-transparent text-2xl font-black" />
          <div className="text-sm font-bold text-ink-500">Level {lv.level} · {state.xp} XP · {learned} words learned</div>
          <ProgressBar value={lv.into / lv.need} color="bg-zon-400" className="mt-2 !h-3" label="Level progress" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[['🔥', liveStreak(state.streak), 'Day streak'], ['🏆', state.streak.best, 'Best streak'], ['🎙', state.totals.speak, 'Phrases spoken'], ['✅', state.totals.lessons, 'Lessons done']].map(([i, v, l]) => (
          <div key={l as string} className="card p-3"><div className="text-2xl font-black">{i} {v}</div><div className="text-xs font-black uppercase text-ink-500">{l}</div></div>
        ))}
      </div>
      <section className="card p-4">
        <h2 className="mb-3 font-black">This week</h2>
        <div className="flex h-28 items-end gap-2">
          {wk.map((k) => {
            const v = state.days[k]?.xp ?? 0;
            return <div key={k} className="flex flex-1 flex-col items-center gap-1"><div className="w-full rounded-t-lg bg-leie-500 transition-all" style={{ height: `${(v / maxXp) * 90}px` }} title={`${v} XP`} /><span className="text-[10px] font-black text-ink-500">{'MTWTFSS'[wk.indexOf(k)]}</span></div>;
          })}
        </div>
      </section>
      <section className="card p-4">
        <h2 className="mb-3 font-black">Skills</h2>
        {(['recognize', 'recall', 'listen', 'speak'] as const).map((sk) => {
          const a = skillAccuracy(state.srs, sk);
          return (
            <div key={sk} className="mb-2">
              <div className="flex justify-between text-xs font-black uppercase text-ink-500"><span>{{ recognize: 'Understanding', recall: 'Producing', listen: 'Listening', speak: 'Speaking' }[sk]}</span><span>{a.seen ? `${Math.round(a.acc * 100)}% · ${a.seen}×` : '–'}</span></div>
              <ProgressBar value={a.acc} className="!h-2.5" color={sk === 'speak' ? 'bg-koraal-500' : 'bg-leie-500'} label={sk} />
            </div>
          );
        })}
        {recent.length > 0 && (
          <>
            <h3 className="mt-4 text-xs font-black uppercase text-ink-500">Last {recent.length} pronunciation scores</h3>
            <div className="mt-1 flex h-16 items-end gap-1">{recent.map((a, i) => <div key={i} title={`${a.entryId}: ${a.score} (${a.method})`} className={`flex-1 rounded-t ${a.score >= 85 ? 'bg-leie-500' : a.score >= 60 ? 'bg-zon-400' : 'bg-koraal-400'}`} style={{ height: `${Math.max(4, a.score * 0.6)}px` }} />)}</div>
          </>
        )}
      </section>
      <section>
        <h2 className="mb-2 font-black">Badges</h2>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
          {BADGES.map((b) => (
            <div key={b.id} title={b.desc} className={`card flex flex-col items-center p-3 text-center ${state.badges[b.id] ? '' : 'opacity-40 grayscale'}`}>
              <div className="text-3xl" aria-hidden>{b.icon}</div><div className="text-xs font-black">{b.title}</div><div className="text-[10px] font-bold text-ink-500">{b.desc}</div>
            </div>
          ))}
        </div>
      </section>
      <section className="card space-y-4 p-4">
        <h2 className="font-black">Settings</h2>
        <div>
          <div className="mb-1 text-sm font-black">Daily goal</div>
          <div className="flex flex-wrap gap-2">{[5, 10, 15, 20, 30].map((m) => <Button key={m} size="sm" variant={s.dailyGoalMin === m ? 'primary' : 'secondary'} onClick={() => set({ dailyGoalMin: m })}>{m} min</Button>)}</div>
        </div>
        <label className="block text-sm font-black">Native audio speed: {Math.round(s.playbackRate * 100)}%
          <input type="range" min={0.5} max={1} step={0.05} value={s.playbackRate} onChange={(e) => set({ playbackRate: +e.target.value })} className="mt-1 w-full accent-leie-500" />
        </label>
        <Toggle label="Use synthetic voice when no recording exists" sub={`Clearly labelled; it reads the dialect spelling with Dutch rules and is not Waregem pronunciation. ${pickVoice() ? `Voice: ${pickVoice()!.name}` : 'No Dutch voice installed on this device.'}`} on={s.allowSyntheticVoice} set={(v) => set({ allowSyntheticVoice: v })} />
        <Toggle label="Speaking exercises inside lessons" on={s.speakingInLessons} set={(v) => set({ speakingInLessons: v })} />
        <Toggle label="Sound effects" on={s.sound} set={(v) => set({ sound: v })} />
        <label className="block text-sm font-black">Speech recognition
          <select value={s.recognizer} onChange={(e) => set({ recognizer: e.target.value as typeof s.recognizer })} className="focus-ring mt-1 w-full rounded-xl border-2 border-ink-300/50 px-3 py-2 font-bold">
            <option value="auto">Automatic (browser, then server)</option><option value="browser">Browser only</option><option value="server">Server (OpenAI) only</option><option value="off">Off – compare by ear / acoustics only</option>
          </select>
          <span className="mt-1 block text-xs font-semibold text-ink-500">Browser recognition: {hasSR ? 'available' : 'not available in this browser'} · Microphone: {micSupport() ?? 'ok'}</span>
        </label>
      </section>
      <section className="card space-y-2 p-4">
        <h2 className="font-black">Account & sync</h2>
        {sb ? (
          storageKind === 'supabase' ? <p className="text-sm font-bold text-leie-700">Signed in – progress syncs to the cloud.</p> : (
            <div className="flex gap-2">
              <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" type="email" aria-label="Email" className="focus-ring flex-1 rounded-xl border-2 border-ink-300/50 px-3 py-2 font-bold" />
              <Button size="sm" onClick={async () => { const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin } }); setAuthMsg(error ? error.message : 'Check your inbox for the sign-in link.'); }}>Sign in</Button>
            </div>
          )
        ) : <p className="text-sm font-semibold text-ink-500">Local mode – progress is saved on this device. Configure Supabase (see README) for accounts and cloud sync.</p>}
        {authMsg && <p className="text-sm font-bold">{authMsg}</p>}
      </section>
      <Button variant="ghost" onClick={() => setReset(true)}>Reset progress</Button>
      <Modal open={reset} onClose={() => setReset(false)} title="Reset all progress?">
        <p className="mb-4 font-semibold">XP, streaks and review history will be erased. Family Lab words and recordings are kept.</p>
        <Button variant="danger" className="w-full" onClick={() => { update((st) => ({ ...initialState(), familyEntries: st.familyEntries, settings: st.settings })); setReset(false); }}>Reset</Button>
      </Modal>
    </div>
  );
}

function Toggle({ label, sub, on, set }: { label: string; sub?: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <button role="switch" aria-checked={on} onClick={() => set(!on)} className="focus-ring flex w-full items-center justify-between gap-3 text-left">
      <span><span className="block text-sm font-black">{label}</span>{sub && <span className="block text-xs font-semibold text-ink-500">{sub}</span>}</span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? 'bg-leie-500' : 'bg-ink-300/60'}`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${on ? 'left-6' : 'left-1'}`} /></span>
    </button>
  );
}
