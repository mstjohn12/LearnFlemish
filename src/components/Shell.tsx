import type { ReactNode } from 'react';
import { liveStreak, msToNextHeart, today } from '../engine/gamification';
import { go } from '../router';
import { useStore } from '../store/useStore';
import { Ring } from './ui';

const TABS = [
  { id: 'learn', label: 'Learn', icon: '🏠' },
  { id: 'practice', label: 'Practice', icon: '🏋️' },
  { id: 'words', label: 'Words', icon: '📖' },
  { id: 'family', label: 'Family Lab', icon: '👪' },
  { id: 'profile', label: 'Profile', icon: '🐎' },
];

export function TopBar() {
  const { state } = useStore();
  const streak = liveStreak(state.streak);
  const t = today(state);
  const mins = Math.ceil(msToNextHeart(state.hearts) / 60000);
  return (
    <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b-2 border-ink-300/30 bg-white px-4 py-2 lg:hidden">
      <div className="flex items-center gap-1 font-black text-zon-500" title="Day streak" aria-label={`${streak} day streak`}><span className={streak ? '' : 'grayscale'}>🔥</span>{streak}</div>
      <div className="flex items-center gap-1 font-black text-leie-600" aria-label={`${state.xp} XP`}>💎 {state.xp}</div>
      <div className="flex items-center gap-1 font-black text-koraal-500" title={state.hearts.count < 5 ? `Next heart in ${mins} min` : 'Full hearts'} aria-label={`${state.hearts.count} hearts`}>❤️ {state.hearts.count}</div>
      <Ring value={t.seconds / (state.settings.dailyGoalMin * 60)} size={34} stroke={4} color="#ffcb2b"><span className="text-[10px]">⏱</span></Ring>
    </header>
  );
}

export function Shell({ active, children }: { active: string; children: ReactNode }) {
  const { state } = useStore();
  const streak = liveStreak(state.streak);
  return (
    <div className="flex min-h-full">
      <nav className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col gap-1 border-r-2 border-ink-300/30 p-4 lg:flex" aria-label="Main">
        <div className="mb-6 px-3 text-3xl font-black tracking-tight text-leie-500">LearnFlemish<span className="text-zon-400">.</span></div>
        {TABS.map((t) => (
          <button key={t.id} onClick={() => go(t.id)} aria-current={active === t.id ? 'page' : undefined}
            className={`focus-ring flex items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-sm font-black uppercase tracking-wide ${active === t.id ? 'border-leie-300 bg-leie-50 text-leie-700' : 'border-transparent text-ink-500 hover:bg-ink-300/10'}`}>
            <span className="text-xl" aria-hidden>{t.icon}</span>{t.label}
          </button>
        ))}
        <div className="mt-auto space-y-1 px-3 text-sm font-black">
          <div className="text-zon-500">🔥 {streak} day streak</div>
          <div className="text-leie-600">💎 {state.xp} XP</div>
          <div className="text-koraal-500">❤️ {state.hearts.count} hearts</div>
        </div>
      </nav>
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="flex-1 px-4 pb-24 pt-2 lg:px-8 lg:pb-8">{children}</main>
        <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t-2 border-ink-300/30 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Main">
          {TABS.map((t) => (
            <button key={t.id} onClick={() => go(t.id)} aria-current={active === t.id ? 'page' : undefined} aria-label={t.label}
              className={`focus-ring flex flex-1 flex-col items-center py-2 text-[10px] font-black uppercase ${active === t.id ? 'text-leie-600' : 'text-ink-500'}`}>
              <span className={`mb-0.5 grid h-9 w-12 place-items-center rounded-xl text-xl ${active === t.id ? 'bg-leie-50 ring-2 ring-leie-300' : ''}`} aria-hidden>{t.icon}</span>
              {t.label}
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
