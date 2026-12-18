import { recommendations } from '../engine/gamification';
import { entryStats, key, retention, weakness } from '../engine/srs';
import { go } from '../router';
import { useStore } from '../store/useStore';
import { Mascot } from '../components/Mascot';

export function PracticeScreen() {
  const { content, state } = useStore();
  if (!content) return null;
  const now = Date.now();
  const seen = content.lexicon.entries.filter((e) => state.srs[key(e.id, 'recognize')] || state.srs[key(e.id, 'speak')]);
  const due = seen.filter((e) => (['recognize', 'recall', 'listen', 'speak'] as const).some((s) => { const r = state.srs[key(e.id, s)]; return r && r.due <= now; }));
  const weak = [...seen].sort((a, b) => weakness(state.srs[key(b.id, 'speak')], now) + weakness(state.srs[key(b.id, 'recognize')], now) - weakness(state.srs[key(a.id, 'speak')], now) - weakness(state.srs[key(a.id, 'recognize')], now)).slice(0, 6);
  const scenarios = content.nodes.filter((n) => n.kind === 'scenario');
  const recs = recommendations(state);
  const cards = [
    { id: 'review', title: 'Smart review', desc: `${due.length} items due · spaced repetition`, icon: '🧠', color: 'bg-leie-500', to: 'practice/review' },
    { id: 'speak', title: 'Speaking gym', desc: 'Your hardest-to-say phrases', icon: '🎙️', color: 'bg-koraal-500', to: 'practice/speak' },
    { id: 'listen', title: 'Listening drills', desc: 'Audio-only, speed rises as you improve', icon: '👂', color: 'bg-pruim-500', to: 'practice/listen' },
  ];
  return (
    <div className="mx-auto max-w-3xl space-y-6 py-4">
      <div className="flex items-center gap-4">
        <Mascot mood="happy" size={72} />
        <div><h1 className="text-2xl font-black">Practice hub</h1><p className="text-sm font-bold text-ink-500">Practice never costs hearts – and finishing a session earns one back.</p></div>
      </div>
      {recs.map((r) => <div key={r.id} className="rounded-2xl bg-pruim-100 p-3 text-sm font-bold text-pruim-700">🎯 {r.text}</div>)}
      <div className="grid gap-3 sm:grid-cols-3">
        {cards.map((c) => (
          <button key={c.id} onClick={() => go(c.to)} className={`focus-ring ${c.color} rounded-2xl p-4 text-left text-white shadow-chunky transition active:translate-y-1`}>
            <div className="text-3xl" aria-hidden>{c.icon}</div>
            <div className="mt-2 text-lg font-black">{c.title}</div>
            <div className="text-sm font-bold opacity-90">{c.desc}</div>
          </button>
        ))}
      </div>
      <section>
        <h2 className="mb-2 text-lg font-black">💬 Conversations</h2>
        <div className="grid gap-2 sm:grid-cols-3">
          {scenarios.map((n) => (
            <button key={n.id} onClick={() => go(`scenario/${n.id}`)} className="card focus-ring p-3 text-left font-black hover:bg-ink-300/10">
              {n.title}<div className="text-xs font-bold text-ink-500">{state.nodes[n.id] ? `Best ${Math.round(state.nodes[n.id].bestAccuracy * 100)}%` : 'Not played yet'}</div>
            </button>
          ))}
        </div>
      </section>
      <section>
        <h2 className="mb-2 text-lg font-black">🔎 Words that need attention</h2>
        {weak.length === 0 ? <p className="text-sm font-bold text-ink-500">Finish a lesson and your weak spots will show up here.</p> : (
          <ul className="card divide-y divide-ink-300/30">
            {weak.map((e) => {
              const st = entryStats(state.srs, e.id);
              return (
                <li key={e.id} className="flex items-center justify-between gap-3 p-3">
                  <div><div className="font-black text-leie-700">{e.dialect}</div><div className="text-xs font-bold text-ink-500">{e.english}</div></div>
                  <div className="text-right text-[11px] font-bold text-ink-500">
                    <div>understand {Math.round(st.recognize.acc * 100)}% · say {st.speak.seen ? Math.round(st.speak.acc * 100) + '%' : '–'}</div>
                    <div>retention {Math.round(retention(state.srs[key(e.id, 'recognize')], now) * 100)}%</div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
