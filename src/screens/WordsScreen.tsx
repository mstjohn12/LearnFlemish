import { useMemo, useState } from 'react';
import type { LexEntry } from '../content/types';
import { entryStats, key, retention } from '../engine/srs';
import { normalize } from '../engine/text';
import { useStore } from '../store/useStore';
import { useEntryAudio, AudioNote } from '../components/exercises/Exercises';
import { ConfidenceBadge, Modal, Speaker } from '../components/ui';

export function WordsScreen() {
  const { content } = useStore();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [conf, setConf] = useState('all');
  const [open, setOpen] = useState<LexEntry | null>(null);
  const [tab, setTab] = useState<'words' | 'sounds' | 'sources'>('words');
  const list = useMemo(() => {
    if (!content) return [];
    const n = normalize(q);
    return content.lexicon.entries.filter((e) =>
      (cat === 'all' || e.category === cat) && (conf === 'all' || (conf === 'family' ? e.nativeVerified || e.family : e.confidence === conf)) &&
      (!n || normalize(`${e.dialect} ${e.english} ${e.dutch} ${e.variants.map((v) => v.form).join(' ')}`).includes(n)));
  }, [content, q, cat, conf]);
  if (!content) return null;
  const cats = Array.from(new Set(content.lexicon.entries.map((e) => e.category)));
  return (
    <div className="mx-auto max-w-3xl space-y-4 py-4">
      <h1 className="text-2xl font-black">Waregem dialect database</h1>
      <div className="flex gap-2" role="tablist">
        {(['words', 'sounds', 'sources'] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`focus-ring rounded-xl px-4 py-2 text-sm font-black uppercase ${tab === t ? 'bg-leie-500 text-white' : 'bg-ink-300/20 text-ink-500'}`}>{t}</button>
        ))}
      </div>
      {tab === 'words' && <>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search dialect, English or Dutch…" aria-label="Search"
          className="focus-ring w-full rounded-2xl border-2 border-ink-300/50 bg-ink-300/10 px-4 py-3 font-bold" />
        <div className="flex flex-wrap gap-2">
          <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category" className="focus-ring rounded-xl border-2 border-ink-300/50 px-3 py-2 text-sm font-bold">
            <option value="all">All categories</option>{cats.map((c) => <option key={c}>{c}</option>)}
          </select>
          <select value={conf} onChange={(e) => setConf(e.target.value)} aria-label="Confidence" className="focus-ring rounded-xl border-2 border-ink-300/50 px-3 py-2 text-sm font-bold">
            <option value="all">All confidence levels</option><option value="academic">Academic</option><option value="community">Community</option><option value="anecdotal">Anecdotal</option><option value="family">Family-verified</option>
          </select>
          <span className="self-center text-sm font-bold text-ink-500">{list.length} entries</span>
        </div>
        <ul className="card divide-y divide-ink-300/30">
          {list.map((e) => (
            <li key={e.id}>
              <button onClick={() => setOpen(e)} className="focus-ring flex w-full items-center justify-between gap-3 p-3 text-left hover:bg-ink-300/10">
                <div className="min-w-0"><div className="truncate text-lg font-black text-leie-700">{e.dialect}</div><div className="text-sm font-bold text-ink-500">{e.english}</div></div>
                <ConfidenceBadge tier={e.confidence} verified={e.nativeVerified} />
              </button>
            </li>
          ))}
        </ul>
      </>}
      {tab === 'sounds' && (
        <div className="space-y-3">
          <p className="rounded-2xl bg-leie-50 p-4 text-sm font-semibold">Waregem sits between Kortrijk and Deinze on the border with East Flanders. Dialectologists single out its <b>over-diphthongisation</b> as the main difference from (non-diphthongising) West Flemish: <i>taayd</i> not <i>tied</i>, <i>ooys</i> not <i>uus</i>, and the famous <i>brouwk</i>. Beveren-Leie, a Waregem borough near Harelbeke, is said to sound more West Flemish.</p>
          {Object.entries(content.lexicon.features).map(([id, f]) => (
            <div key={id} className="card p-4">
              <div className="font-black">{f.label}</div>
              <p className="text-sm font-semibold text-ink-700">{f.tip}</p>
              <p className="mt-1 text-xs font-bold text-ink-500">Examples: {content.lexicon.entries.filter((e) => e.focus.includes(id)).slice(0, 5).map((e) => e.dialect).join(' · ')} · Sources: {f.sources.map((s) => content.sources[s]?.title.split(/[–(,]/)[0].trim()).join('; ')}</p>
            </div>
          ))}
        </div>
      )}
      {tab === 'sources' && (
        <div className="space-y-3">
          <p className="text-sm font-semibold text-ink-500">Every entry cites at least one source. Nothing has yet been confirmed by a native Waregem speaker unless marked “Family-verified”.</p>
          {Object.values(content.sources).map((s) => (
            <div key={s.id} className="card p-4">
              <div className="flex items-start justify-between gap-2"><a href={s.url} target="_blank" rel="noreferrer" className="font-black text-leie-700 underline">{s.title}</a><ConfidenceBadge tier={s.tier} /></div>
              <p className="mt-1 text-sm font-semibold text-ink-700">{s.note}</p>
              <p className="mt-1 text-xs font-bold text-ink-500">{content.lexicon.entries.filter((e) => e.sources.includes(s.id)).length} entries</p>
            </div>
          ))}
        </div>
      )}
      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.dialect}>
        {open && <EntryDetail e={open} />}
      </Modal>
    </div>
  );
}

function EntryDetail({ e }: { e: LexEntry }) {
  const { content, state } = useStore();
  const { playable, play, playing } = useEntryAudio(e);
  const st = entryStats(state.srs, e.id);
  const r = state.srs[key(e.id, 'recognize')];
  const attempts = state.attempts.filter((a) => a.entryId === e.id);
  const row = (k: string, v: React.ReactNode) => v ? <div className="grid grid-cols-[110px_1fr] gap-2 py-1.5"><dt className="text-xs font-black uppercase text-ink-500">{k}</dt><dd className="text-sm font-semibold">{v}</dd></div> : null;
  return (
    <div>
      <div className="mb-3 flex items-center gap-3"><Speaker onClick={() => play()} playing={playing} /><Speaker slow onClick={() => play(0.6)} /><AudioNote p={playable} /></div>
      <dl className="divide-y divide-ink-300/30">
        {row('English', e.english)}
        {row('Standard Dutch', e.dutch)}
        {row('Pronounce', `/${e.respelling}/ (approximate, not native-verified)`)}
        {row('Literally', e.literal)}
        {row('Usage', e.notes)}
        {row('Example', e.example ? <><b>{e.example.dialect}</b> — {e.example.english}</> : <span className="text-ink-500">No verified example sentence yet</span>)}
        {row('Variants', e.variants.length ? e.variants.map((v) => `${v.form}${v.note ? ` (${v.note})` : ''}`).join('; ') : null)}
        {row('West Flemish', e.compare?.westFlemish)}
        {row('Sounds', e.focus.map((f) => content!.lexicon.features[f]?.label).join(', '))}
        {row('Confidence', <ConfidenceBadge tier={e.confidence} verified={e.nativeVerified} />)}
        {row('Native check', e.nativeVerified ? `Verified${e.verifiedBy ? ` by ${e.verifiedBy}` : ''}` : 'Not yet verified by a native speaker')}
        {row('Sources', e.sources.map((s) => content!.sources[s]).filter(Boolean).map((s) => <a key={s.id} href={s.url} target="_blank" rel="noreferrer" className="block text-leie-700 underline">{s.title}</a>))}
        {row('Audio', e.audio.length ? `${e.audio.length} recording(s)` : 'No authentic recording yet')}
        {row('Your stats', st.recognize.seen || st.speak.seen ? `seen ${st.recognize.seen + st.recall.seen + st.listen.seen}× · understand ${Math.round(st.recognize.acc * 100)}% · listen ${Math.round(st.listen.acc * 100)}% · say ${attempts.length ? Math.round(attempts.slice(-5).reduce((a, b) => a + b.score, 0) / Math.min(5, attempts.length)) : '–'} · retention ${Math.round(retention(r, Date.now()) * 100)}% · last ${r ? new Date(r.lastReview).toLocaleDateString() : '–'}` : 'Not practised yet')}
      </dl>
    </div>
  );
}
