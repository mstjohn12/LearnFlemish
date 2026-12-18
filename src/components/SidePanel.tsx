import { dailyChallenge, recommendations, today, weeklyChallenge } from '../engine/gamification';
import { go } from '../router';
import { useStore } from '../store/useStore';
import { Button, ProgressBar, Ring } from './ui';

export function SidePanel() {
  const { state } = useStore();
  const t = today(state);
  const goal = state.settings.dailyGoalMin * 60;
  const dc = dailyChallenge();
  const dcVal = t[dc.metric];
  const recs = recommendations(state);
  return (
    <div className="space-y-4">
      <div className="card flex items-center gap-4 p-4">
        <Ring value={t.seconds / goal} size={64} stroke={7} color="#ffcb2b"><span className="text-lg">⏱</span></Ring>
        <div>
          <div className="font-black">Daily goal</div>
          <div className="text-sm font-bold text-ink-500">{Math.floor(t.seconds / 60)} / {state.settings.dailyGoalMin} min today</div>
          {t.seconds >= goal && <div className="text-xs font-black text-leie-600">Goal reached – proficiat! 🎉</div>}
        </div>
      </div>
      <div className="card p-4">
        <div className="mb-1 flex items-center justify-between"><span className="font-black">⚡ Daily challenge</span><span className="text-xs font-black text-zon-700">+{dc.xp} XP</span></div>
        <div className="mb-2 text-sm font-bold text-ink-500">{dc.title}</div>
        <ProgressBar value={dcVal / dc.target} color="bg-zon-400" label={dc.title} />
        <div className="mt-1 text-right text-xs font-bold text-ink-500">{Math.min(dcVal, dc.target)}/{dc.target}</div>
      </div>
      <div className="card p-4">
        <div className="mb-2 font-black">🗓 Weekly challenges</div>
        {weeklyChallenge(state).map((w) => (
          <div key={w.id} className="mb-2">
            <div className="flex justify-between text-xs font-bold text-ink-500"><span>{w.title}</span><span>{Math.min(w.value, w.target)}/{w.target}</span></div>
            <ProgressBar value={w.value / w.target} color="bg-pruim-500" className="!h-2.5" label={w.title} />
          </div>
        ))}
      </div>
      {recs.length > 0 && (
        <div className="card border-pruim-400/50 bg-pruim-100/40 p-4">
          <div className="mb-1 font-black">🎯 For you</div>
          {recs.map((r) => <p key={r.id} className="mb-1 text-sm font-semibold">{r.text}</p>)}
        </div>
      )}
      <Button variant="secondary" className="w-full" onClick={() => go('practice')}>Practice hub</Button>
    </div>
  );
}
