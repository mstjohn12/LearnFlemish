import { useEffect, useRef, useState } from 'react';
import type { LexEntry } from '../content/types';
import { putBlob, getBlob } from '../store/idb';
import { Recorder, MIC_ERROR_TEXT, type MicError } from '../speech/recorder';
import { useStore } from '../store/useStore';
import { Button, ConfidenceBadge, Modal } from '../components/ui';
import { Mascot } from '../components/Mascot';

const VILLAGES = ['Waregem (centrum)', 'Desselgem', 'Beveren-Leie', 'Sint-Eloois-Vijve', 'Nieuwenhove', 'Other (nearby)'];
const SPK_KEY = 'taayd.speaker';

function useSpeaker() {
  const [s, setS] = useState<{ name: string; origin: string; born: string }>(() => {
    try { return JSON.parse(localStorage.getItem(SPK_KEY) || '') } catch { return { name: '', origin: VILLAGES[0], born: '' }; }
  });
  useEffect(() => { localStorage.setItem(SPK_KEY, JSON.stringify(s)); }, [s]);
  return [s, setS] as const;
}

function RecordBox({ onSaved }: { onSaved: (blob: Blob) => void }) {
  const rec = useRef<Recorder | null>(null);
  const [state, setState] = useState<'idle' | 'rec' | 'review'>('idle');
  const [blob, setBlob] = useState<Blob | null>(null);
  const [err, setErr] = useState<string | null>(null);
  async function start() {
    setErr(null);
    rec.current = new Recorder();
    try { await rec.current.start(12000); setState('rec'); } catch (e) { setErr(MIC_ERROR_TEXT[((e as { code?: MicError }).code ?? 'unknown') as MicError]); }
  }
  async function stop() {
    const b = await rec.current!.stop();
    setBlob(b); setState('review');
  }
  return (
    <div className="rounded-2xl bg-ink-300/10 p-3">
      {err && <p className="mb-2 text-sm font-bold text-koraal-700" role="alert">{err}</p>}
      {state === 'idle' && <Button variant="danger" onClick={start}>● Record native speaker</Button>}
      {state === 'rec' && <Button variant="danger" className="animate-pulsering" onClick={stop}>■ Stop</Button>}
      {state === 'review' && blob && (
        <div className="flex flex-wrap items-center gap-2">
          <audio controls src={URL.createObjectURL(blob)} className="h-10" />
          <Button size="sm" onClick={() => { onSaved(blob); setState('idle'); setBlob(null); }}>Save recording</Button>
          <Button size="sm" variant="secondary" onClick={() => setState('idle')}>Redo</Button>
        </div>
      )}
      <p className="mt-2 text-xs font-semibold text-ink-500">Tip: quiet room, phone 20 cm from the mouth, say it once at natural speed. The recording becomes the reference for pronunciation scoring.</p>
    </div>
  );
}

function ClipPlayer({ src }: { src: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { if (src.startsWith('idb:')) getBlob(src.slice(4)).then((b) => b && setUrl(URL.createObjectURL(b))); else setUrl(src); }, [src]);
  return url ? <audio controls src={url} className="h-9 max-w-full" /> : null;
}

function Verifier({ entry, onClose }: { entry: LexEntry; onClose: () => void }) {
  const { upsertFamilyEntry, update } = useStore();
  const [spk, setSpk] = useSpeaker();
  const [mode, setMode] = useState<'confirm' | 'differ' | null>(null);
  const [form, setForm] = useState(entry.dialect);
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState<string[]>([]);
  const who = `${spk.name || 'Family member'}${spk.born ? `, b. ${spk.born}` : ''}`;

  function saveVerdict(verdict: 'yes' | 'differ' | 'never') {
    const base: LexEntry = { ...entry };
    const familyNote = verdict === 'yes' ? '' : verdict === 'never' ? ` [Family (${who}, ${spk.origin}): never heard this.]` : ` [Family (${who}, ${spk.origin}): says “${form}”. ${note}]`;
    upsertFamilyEntry({
      ...base,
      dialect: verdict === 'differ' && form.trim() ? form.trim() : base.dialect,
      variants: verdict === 'differ' && form.trim() !== entry.dialect ? [...base.variants, { form: entry.dialect, note: 'form listed in source' }] : base.variants,
      nativeVerified: verdict !== 'never', verifiedBy: `${who} (${spk.origin})`,
      notes: base.notes + familyNote,
      sources: Array.from(new Set([...base.sources, 'family'])),
    });
    setSaved((s) => [...s, verdict === 'yes' ? 'Confirmed ✓' : verdict === 'never' ? 'Marked as not used' : 'Correction saved']);
  }
  async function saveAudio(blob: Blob) {
    const k = `${entry.id}-${Date.now()}`;
    await putBlob(k, blob);
    upsertFamilyEntry({ ...entry, nativeVerified: true, verifiedBy: entry.verifiedBy ?? `${who} (${spk.origin})`, audio: [{ src: `idb:${k}`, speaker: who, origin: spk.origin, verified: true }, ...entry.audio.filter((a) => !a.src.startsWith('idb:'))], sources: Array.from(new Set([...entry.sources, 'family'])) });
    update((s) => ({ ...s, totals: { ...s.totals, recordings: s.totals.recordings + 1 } }));
    setSaved((s) => [...s, 'Recording saved 🎙']);
  }
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-leie-50 p-4">
        <div className="text-2xl font-black text-leie-700">{entry.dialect}</div>
        <div className="font-bold">{entry.english} <span className="text-ink-500">· NL: {entry.dutch}</span></div>
        <div className="mt-1"><ConfidenceBadge tier={entry.confidence} verified={entry.nativeVerified} /></div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs font-black uppercase text-ink-500">Speaker<input value={spk.name} onChange={(e) => setSpk({ ...spk, name: e.target.value })} placeholder="e.g. Mieke" className="focus-ring mt-1 w-full rounded-xl border-2 border-ink-300/50 px-3 py-2 text-sm font-bold normal-case text-ink-900" /></label>
        <label className="text-xs font-black uppercase text-ink-500">Born (year)<input value={spk.born} onChange={(e) => setSpk({ ...spk, born: e.target.value })} placeholder="1960" inputMode="numeric" className="focus-ring mt-1 w-full rounded-xl border-2 border-ink-300/50 px-3 py-2 text-sm font-bold text-ink-900" /></label>
        <label className="col-span-2 text-xs font-black uppercase text-ink-500">Grew up in<select value={spk.origin} onChange={(e) => setSpk({ ...spk, origin: e.target.value })} className="focus-ring mt-1 w-full rounded-xl border-2 border-ink-300/50 px-3 py-2 text-sm font-bold normal-case text-ink-900">{VILLAGES.map((v) => <option key={v}>{v}</option>)}</select></label>
      </div>
      <div>
        <div className="mb-2 font-black">1. Do you say it like this?</div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => { setMode('confirm'); saveVerdict('yes'); }}>Yes, exactly</Button>
          <Button size="sm" variant="sun" onClick={() => setMode('differ')}>We say it differently</Button>
          <Button size="sm" variant="secondary" onClick={() => saveVerdict('never')}>Never heard it</Button>
        </div>
        {mode === 'differ' && (
          <div className="mt-2 space-y-2">
            <input value={form} onChange={(e) => setForm(e.target.value)} aria-label="Your form" className="focus-ring w-full rounded-xl border-2 border-ink-300/50 px-3 py-2 font-bold" />
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (when/with whom you'd say it)" className="focus-ring w-full rounded-xl border-2 border-ink-300/50 px-3 py-2 text-sm font-semibold" />
            <Button size="sm" onClick={() => saveVerdict('differ')}>Save correction</Button>
          </div>
        )}
      </div>
      <div>
        <div className="mb-2 font-black">2. Record it</div>
        {entry.audio.map((a, i) => <div key={i} className="mb-2 text-xs font-bold text-ink-500"><ClipPlayer src={a.src} />{a.speaker} · {a.origin}</div>)}
        <RecordBox onSaved={saveAudio} />
      </div>
      {saved.length > 0 && <div className="rounded-xl bg-leie-50 p-3 text-sm font-black text-leie-700">{saved.join(' · ')}</div>}
      <Button variant="secondary" className="w-full" onClick={onClose}>Done</Button>
    </div>
  );
}

function AddWord({ onDone }: { onDone: () => void }) {
  const { upsertFamilyEntry, update } = useStore();
  const [spk] = useSpeaker();
  const [f, setF] = useState({ dialect: '', english: '', dutch: '', respelling: '', notes: '', example: '', exampleEn: '', category: 'family-words' });
  const [blob, setBlob] = useState<Blob | null>(null);
  const valid = f.dialect.trim() && f.english.trim();
  async function save() {
    const id = `fam-${Date.now().toString(36)}`;
    const audio = [];
    if (blob) { await putBlob(id, blob); audio.push({ src: `idb:${id}`, speaker: spk.name, origin: spk.origin, verified: true }); update((s) => ({ ...s, totals: { ...s.totals, recordings: s.totals.recordings + 1 } })); }
    upsertFamilyEntry({
      id, dialect: f.dialect.trim(), english: f.english.trim(), dutch: f.dutch.trim() || '—', respelling: f.respelling.trim() || f.dialect.trim(),
      category: f.category, pos: 'phrase', notes: f.notes.trim() || 'Added by family.', variants: [],
      example: f.example.trim() ? { dialect: f.example.trim(), english: f.exampleEn.trim() } : null,
      sources: ['family'], confidence: 'family', nativeVerified: true, verifiedBy: `${spk.name || 'Family member'} (${spk.origin})`,
      audio, focus: [], asrHints: f.dutch.trim() ? [f.dutch.trim()] : [], family: true,
    });
    onDone();
  }
  const field = (k: keyof typeof f, label: string, ph = '') => (
    <label className="block text-xs font-black uppercase text-ink-500">{label}
      <input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} placeholder={ph} className="focus-ring mt-1 w-full rounded-xl border-2 border-ink-300/50 px-3 py-2 text-sm font-bold normal-case text-ink-900" />
    </label>
  );
  return (
    <div className="space-y-3">
      {field('dialect', 'Waregem dialect *', "e.g. 'k zien oe geirn")}
      {field('english', 'English meaning *')}
      {field('dutch', 'Standard Dutch')}
      {field('respelling', 'How to pronounce (for English speakers)', 'e.g. k-ZEEN oo HAIRN')}
      {field('notes', 'When / with whom do you say it?')}
      {field('example', 'Example sentence (dialect)')}
      {field('exampleEn', 'Example in English')}
      <label className="block text-xs font-black uppercase text-ink-500">Topic
        <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} className="focus-ring mt-1 w-full rounded-xl border-2 border-ink-300/50 px-3 py-2 text-sm font-bold normal-case text-ink-900">
          {['family-words', 'greetings', 'numbers', 'questions', 'family', 'food', 'weather', 'shopping', 'time', 'work', 'feelings', 'expressions', 'jokes'].map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <RecordBox onSaved={setBlob} />
      {blob && <p className="text-sm font-bold text-leie-700">Recording attached ✓</p>}
      <Button className="w-full" disabled={!valid} onClick={save}>Save word</Button>
    </div>
  );
}

export function FamilyLab() {
  const { content, state, upsertFamilyEntry } = useStore();
  const [verify, setVerify] = useState<LexEntry | null>(null);
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState<'todo' | 'all'>('todo');
  const [msg, setMsg] = useState('');
  if (!content) return null;
  const entries = content.lexicon.entries.filter((e) => filter === 'all' || !e.nativeVerified || !e.audio.length);
  const wanted = content.nodes.filter((n) => n.kind === 'awaiting');
  const verified = content.lexicon.entries.filter((e) => e.nativeVerified).length;
  const recorded = content.lexicon.entries.filter((e) => e.audio.length).length;

  async function exportJson() {
    const withAudio = await Promise.all(state.familyEntries.map(async (e) => ({
      ...e,
      audio: await Promise.all(e.audio.map(async (a) => {
        if (!a.src.startsWith('idb:')) return a;
        const b = await getBlob(a.src.slice(4));
        const data = b ? await new Promise<string>((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result as string); fr.readAsDataURL(b); }) : null;
        return { ...a, data };
      })),
    })));
    const url = URL.createObjectURL(new Blob([JSON.stringify({ format: 'taayd-family-v1', exported: new Date().toISOString(), entries: withAudio }, null, 1)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = `waregem-family-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  }
  async function importJson(file: File) {
    try {
      const j = JSON.parse(await file.text());
      if (j.format !== 'taayd-family-v1') throw new Error('Not a Taayd family export');
      for (const e of j.entries as (LexEntry & { audio: ({ data?: string } & LexEntry['audio'][number])[] })[]) {
        const audio = [];
        for (const a of e.audio) {
          if (a.data) { const b = await (await fetch(a.data)).blob(); await putBlob(a.src.slice(4), b); }
          const { data: _d, ...rest } = a; void _d;
          audio.push(rest);
        }
        upsertFamilyEntry({ ...e, audio });
      }
      setMsg(`Imported ${j.entries.length} entries.`);
    } catch (err) { setMsg(`Import failed: ${(err as Error).message}`); }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 py-4">
      <div className="flex items-center gap-4 rounded-3xl bg-pruim-500 p-5 text-white shadow-[0_5px_0_0_#5b34b5]">
        <Mascot mood="cheer" size={80} className="shrink-0" />
        <div>
          <h1 className="text-2xl font-black">Family Lab</h1>
          <p className="text-sm font-bold opacity-90">Sit down with a native Waregem speaker. They confirm or correct each phrase and record it – their voice becomes the gold-standard audio for your speaking scores.</p>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3 text-center">
        {[['Verified', verified], ['Recorded', recorded], ['Family words', state.familyEntries.filter((e) => e.family).length]].map(([l, v]) => (
          <div key={l} className="card p-3"><div className="text-2xl font-black text-pruim-500">{v}</div><div className="text-xs font-black uppercase text-ink-500">{l}</div></div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="plum" onClick={() => setAdding(true)}>+ Add a word</Button>
        <Button variant="secondary" onClick={exportJson} disabled={!state.familyEntries.length}>Export</Button>
        <label className="btn3d focus-ring cursor-pointer border-2 border-ink-300/50 bg-white px-5 py-3 text-sm text-leie-700 shadow-[0_4px_0_0_rgba(166,176,181,.5)]">Import<input type="file" accept="application/json" className="hidden" onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} /></label>
      </div>
      {msg && <p className="text-sm font-bold text-leie-700">{msg}</p>}
      <section>
        <h2 className="mb-2 text-lg font-black">✋ Wanted: topics with no verified Waregem content yet</h2>
        <ul className="space-y-2">
          {wanted.map((n) => <li key={n.id} className="rounded-2xl border-2 border-dashed border-ink-300/60 p-3 text-sm"><b>{n.title}</b> – <span className="font-semibold text-ink-500">{n.need}</span></li>)}
        </ul>
      </section>
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-lg font-black">✔ Verify & record</h2>
          <select value={filter} onChange={(e) => setFilter(e.target.value as 'todo' | 'all')} aria-label="Filter" className="focus-ring rounded-xl border-2 border-ink-300/50 px-2 py-1 text-sm font-bold"><option value="todo">Needs work</option><option value="all">All</option></select>
        </div>
        <ul className="card divide-y divide-ink-300/30">
          {entries.map((e) => (
            <li key={e.id}>
              <button onClick={() => setVerify(e)} className="focus-ring flex w-full items-center justify-between gap-2 p-3 text-left hover:bg-ink-300/10">
                <div className="min-w-0"><div className="truncate font-black text-leie-700">{e.dialect}</div><div className="text-xs font-bold text-ink-500">{e.english}</div></div>
                <div className="flex shrink-0 gap-1 text-lg" aria-label={`${e.nativeVerified ? 'verified' : 'unverified'}, ${e.audio.length ? 'recorded' : 'no recording'}`}>
                  <span className={e.nativeVerified ? '' : 'opacity-25 grayscale'}>✅</span><span className={e.audio.length ? '' : 'opacity-25 grayscale'}>🎙</span>
                </div>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <p className="text-xs font-semibold text-ink-500">Recordings are stored on this device{state.familyEntries.length ? '' : ''}. Use Export to back them up or to send them to whoever maintains the course content (they can be merged into <code>public/content</code>).</p>
      <Modal open={!!verify} onClose={() => setVerify(null)} title="Verify with family">
        {verify && <Verifier entry={content.byId[verify.id] ?? verify} onClose={() => setVerify(null)} />}
      </Modal>
      <Modal open={adding} onClose={() => setAdding(false)} title="Add a Waregem word">
        <AddWord onDone={() => setAdding(false)} />
      </Modal>
    </div>
  );
}
