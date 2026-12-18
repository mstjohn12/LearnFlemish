import type { Content, Curriculum, LexEntry, Lexicon, Source, Unit } from './types';

/**
 * Content lives in /public/content/*.json so new words, lessons and audio can be
 * added without rebuilding. Family-Lab entries (stored locally / in Supabase) are
 * merged on top and get their own unit at the end of the path.
 */
export async function fetchContent(base = `${import.meta.env.BASE_URL}content`): Promise<{ lexicon: Lexicon; curriculum: Curriculum; sources: Source[] }> {
  const [lexicon, curriculum, sources] = await Promise.all([
    fetch(`${base}/lexicon.json`).then((r) => r.json()),
    fetch(`${base}/curriculum.json`).then((r) => r.json()),
    fetch(`${base}/sources.json`).then((r) => r.json()),
  ]);
  return { lexicon, curriculum, sources: sources.sources };
}

export function buildContent(lexicon: Lexicon, curriculum: Curriculum, sources: Source[], familyEntries: LexEntry[] = []): Content {
  const entries = [...lexicon.entries];
  const byId: Record<string, LexEntry> = {};
  for (const e of entries) byId[e.id] = e;
  for (const f of familyEntries) {
    if (byId[f.id]) {
      // family overrides/augments a base entry (e.g. verification, audio)
      const audio = [...f.audio, ...byId[f.id].audio].filter((a, i, arr) => arr.findIndex((b) => b.src === a.src) === i);
      byId[f.id] = { ...byId[f.id], ...f, audio };
      const idx = entries.findIndex((e) => e.id === f.id);
      entries[idx] = byId[f.id];
    } else {
      byId[f.id] = f;
      entries.push(f);
    }
  }
  const newFamily = familyEntries.filter((f) => !lexicon.entries.some((e) => e.id === f.id));
  const levels = curriculum.levels.map((l) => ({ ...l, units: [...l.units] }));
  if (newFamily.length >= 2) {
    const ids = newFamily.map((f) => f.id);
    const chunks: string[][] = [];
    for (let i = 0; i < ids.length; i += 4) chunks.push(ids.slice(i, i + 4));
    const unit: Unit = {
      id: 'u-family-words', title: 'Family words', subtitle: 'Added & verified by your family',
      nodes: [
        ...chunks.map((c, i) => ({ id: `famlex-${i}`, kind: 'lesson' as const, title: `Family words ${i + 1}`, entries: c })),
        { id: 'famlex-speak', kind: 'speaking' as const, title: 'Say them like family', entries: ids.slice(0, 6) },
      ],
    };
    const last = levels[levels.length - 1];
    levels[levels.length - 1] = { ...last, units: [...last.units, unit] };
  }
  const cur = { ...curriculum, levels };
  const nodes: Content['nodes'] = [];
  for (const l of levels) for (const u of l.units) for (const n of u.nodes) nodes.push({ ...n, levelId: l.id, unitId: u.id, index: nodes.length });
  const srcMap: Record<string, Source> = {};
  for (const s of sources) srcMap[s.id] = s;
  return { lexicon: { ...lexicon, entries }, byId, curriculum: cur, sources: srcMap, nodes };
}
