/** "Koers" – a little racehorse, after Waregem's famous horse race (Waregem Koerse). */
export type Mood = 'happy' | 'cheer' | 'think' | 'sad' | 'listen';

export function Mascot({ mood = 'happy', size = 96, className = '' }: { mood?: Mood; size?: number; className?: string }) {
  const mouth =
    mood === 'sad' ? 'M44 70 q8 -6 16 0' : mood === 'think' ? 'M45 68 h12' : mood === 'cheer' ? 'M42 64 q10 14 20 0 z' : 'M43 65 q9 9 18 0';
  return (
    <svg viewBox="0 0 110 110" width={size} height={size} className={className} role="img" aria-label={`Koers the horse, ${mood}`}>
      <ellipse cx="55" cy="102" rx="30" ry="5" fill="#000" opacity=".08" />
      {/* mane */}
      <path d="M30 26 q-6 18 2 36 q4-14 10-22 q-2 14 6 22 q2-16 10-26 q4 10 12 14 q-2-20-14-30 z" fill="#f25a44" />
      {/* head */}
      <path d="M30 40 q0-22 26-22 q24 0 26 26 l2 22 q2 20-20 22 h-14 q-20 0-20-22 z" fill="#c98a4b" />
      {/* muzzle */}
      <ellipse cx="54" cy="72" rx="20" ry="14" fill="#f2d3ad" />
      <circle cx="47" cy="70" r="2.2" fill="#7a4a24" /><circle cx="61" cy="70" r="2.2" fill="#7a4a24" />
      <path d={mouth} stroke="#7a4a24" strokeWidth="2.6" fill={mood === 'cheer' ? '#f25a44' : 'none'} strokeLinecap="round" transform="translate(0 6)" />
      {/* ears */}
      <path d="M36 26 l-4 -16 l12 10 z" fill="#c98a4b" /><path d="M72 24 l6 -15 l-14 9 z" fill="#c98a4b" />
      {/* eyes */}
      {mood === 'happy' || mood === 'cheer' ? (
        <>
          <path d="M40 48 q5 -6 10 0" stroke="#1b2524" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M60 48 q5 -6 10 0" stroke="#1b2524" strokeWidth="3" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="45" cy="48" r="5" fill="#fff" /><circle cx="65" cy="48" r="5" fill="#fff" />
          <circle cx={mood === 'think' ? 47 : 45} cy={mood === 'think' ? 46 : 49} r="2.8" fill="#1b2524" />
          <circle cx={mood === 'think' ? 67 : 65} cy={mood === 'think' ? 46 : 49} r="2.8" fill="#1b2524" />
        </>
      )}
      {/* jockey cap in Leie teal */}
      <path d="M38 24 q17 -14 34 0 q-17 -4 -34 0 z" fill="#14a39a" />
      <path d="M70 23 q10 0 14 4 q-8 1 -14 -1 z" fill="#0b6e68" />
      {mood === 'listen' && <path d="M88 44 q6 6 0 12 M93 40 q10 10 0 20" stroke="#14a39a" strokeWidth="3" fill="none" strokeLinecap="round" />}
      {mood === 'sad' && <path d="M70 54 q2 6 0 8" stroke="#5fcdc6" strokeWidth="3" fill="none" />}
    </svg>
  );
}
