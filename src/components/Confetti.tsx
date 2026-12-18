import { useMemo } from 'react';
const COLORS = ['#14a39a', '#ffcb2b', '#f25a44', '#8b5cf6', '#5fcdc6'];
export function Confetti({ n = 60 }: { n?: number }) {
  const bits = useMemo(() => Array.from({ length: n }, (_, i) => ({
    left: Math.random() * 100, delay: Math.random() * 0.8, dur: 2 + Math.random() * 1.5,
    color: COLORS[i % COLORS.length], w: 6 + Math.random() * 6, round: Math.random() > 0.6,
  })), [n]);
  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden>
      {bits.map((b, i) => (
        <span key={i} className="absolute top-0 animate-fall" style={{
          left: `${b.left}%`, width: b.w, height: b.round ? b.w : b.w * 1.6, background: b.color,
          borderRadius: b.round ? '50%' : 2, animationDelay: `${b.delay}s`, animationDuration: `${b.dur}s`,
        }} />
      ))}
    </div>
  );
}
