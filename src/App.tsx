import { useEffect } from 'react';
import { useRoute } from './router';
import { useStore } from './store/useStore';
import { Shell } from './components/Shell';
import { Mascot } from './components/Mascot';
import { Button, Modal } from './components/ui';
import { PathScreen } from './screens/PathScreen';
import { LessonScreen } from './screens/LessonScreen';
import { ScenarioScreen } from './screens/ScenarioScreen';
import { PracticeScreen } from './screens/PracticeScreen';
import { WordsScreen } from './screens/WordsScreen';
import { FamilyLab } from './screens/FamilyLab';
import { ProfileScreen } from './screens/ProfileScreen';

export default function App() {
  const route = useRoute();
  const { content, pendingBadges, clearBadges } = useStore();
  useEffect(() => { window.scrollTo(0, 0); }, [route.join('/')]);

  if (!content) {
    return <div className="grid h-full place-items-center"><div className="flex flex-col items-center gap-2"><Mascot mood="think" className="animate-float" /><p className="font-black text-ink-500">Loading…</p></div></div>;
  }
  const [page, arg] = route;
  let body;
  if (page === 'lesson' && arg) body = <LessonScreen key={arg} nodeId={arg} />;
  else if (page === 'practice' && (arg === 'review' || arg === 'speak' || arg === 'listen')) body = <LessonScreen key={arg} practice={arg} />;
  else if (page === 'scenario' && arg) body = <ScenarioScreen key={arg} nodeId={arg} />;
  const badge = pendingBadges[0];
  const badgeModal = (
    <Modal open={!!badge} onClose={clearBadges} title="New badge!">
      {badge && (
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="animate-pop text-7xl">{badge.icon}</div>
          <div className="text-xl font-black">{badge.title}</div>
          <div className="font-semibold text-ink-500">{badge.desc}</div>
          <Button className="mt-2 w-full" onClick={clearBadges}>Nice!</Button>
        </div>
      )}
    </Modal>
  );
  if (body) return <>{body}{badgeModal}</>;
  const screens: Record<string, JSX.Element> = {
    learn: <PathScreen />, practice: <PracticeScreen />, words: <WordsScreen />, family: <FamilyLab />, profile: <ProfileScreen />,
  };
  const active = screens[page] ? page : 'learn';
  return <Shell active={active}>{screens[active]}{badgeModal}</Shell>;
}
