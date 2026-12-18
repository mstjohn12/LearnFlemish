import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'sun' | 'plum' | 'white';
const V: Record<Variant, string> = {
  primary: 'bg-leie-500 text-white shadow-[0_4px_0_0_#0b6e68] hover:bg-leie-600/90',
  secondary: 'bg-white text-leie-700 border-2 border-ink-300/50 shadow-[0_4px_0_0_rgba(166,176,181,.5)] hover:bg-leie-50',
  ghost: 'bg-transparent text-leie-700 hover:bg-leie-50',
  danger: 'bg-koraal-500 text-white shadow-[0_4px_0_0_#b8341f]',
  sun: 'bg-zon-400 text-ink-900 shadow-[0_4px_0_0_#a87800]',
  plum: 'bg-pruim-500 text-white shadow-[0_4px_0_0_#5b34b5]',
  white: 'bg-white text-ink-900 shadow-[0_4px_0_0_rgba(0,0,0,.15)]',
};

export function Button({ variant = 'primary', className = '', size = 'md', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' }) {
  const s = size === 'lg' ? 'px-6 py-4 text-base' : size === 'sm' ? 'px-3 py-2 text-xs' : 'px-5 py-3 text-sm';
  return <button {...p} className={`btn3d focus-ring ${s} ${V[variant]} ${className}`} />;
}

export function ProgressBar({ value, color = 'bg-leie-500', className = '', label }: { value: number; color?: string; className?: string; label?: string }) {
  return (
    <div className={`h-4 w-full overflow-hidden rounded-full bg-ink-300/30 ${className}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)} aria-label={label}>
      <div className={`relative h-full rounded-full ${color} transition-[width] duration-500 ease-out`} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }}>
        <div className="absolute left-2 right-2 top-1 h-1 rounded-full bg-white/35" />
      </div>
    </div>
  );
}

export function Ring({ value, size = 44, stroke = 5, color = '#14a39a', children }: { value: number; size?: number; stroke?: number; color?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#e5e9ea" strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, value)))} style={{ transition: 'stroke-dashoffset .6s ease' }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

const CONF: Record<string, [string, string, string]> = {
  academic: ['bg-leie-100 text-leie-700', 'Academic source', 'A university dialect study names this as Waregem.'],
  community: ['bg-zon-100 text-zon-700', 'Community-sourced', 'From a Waregem-labelled community dictionary – not yet checked by a native speaker.'],
  anecdotal: ['bg-koraal-100 text-koraal-700', 'Anecdotal', 'Mentioned by a local on a blog or forum – treat with care.'],
  family: ['bg-pruim-100 text-pruim-700', 'Family-verified', 'Added or confirmed by a native Waregem speaker in your Family Lab.'],
};
export function ConfidenceBadge({ tier, verified }: { tier: string; verified?: boolean }) {
  const [cls, label, title] = CONF[verified ? 'family' : tier] ?? CONF.community;
  return <span title={title} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wide ${cls}`}>{verified ? '✓ ' : ''}{label}</span>;
}

export function Modal({ open, onClose, children, title }: { open: boolean; onClose: () => void; children: ReactNode; title?: string }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-900/50 p-0 sm:items-center sm:p-4" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className="max-h-[92vh] w-full max-w-lg animate-slideup overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xl font-black">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="focus-ring rounded-full p-2 text-2xl leading-none text-ink-500 hover:bg-ink-300/20">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Speaker({ onClick, slow, playing, size = 'md', label }: { onClick: () => void; slow?: boolean; playing?: boolean; size?: 'md' | 'lg'; label?: string }) {
  const s = size === 'lg' ? 'h-20 w-20 text-3xl' : 'h-12 w-12 text-xl';
  return (
    <button onClick={onClick} aria-label={label ?? (slow ? 'Play slowly' : 'Play')} className={`btn3d focus-ring grid place-items-center ${s} ${slow ? 'bg-zon-100 text-zon-700 shadow-[0_4px_0_0_#ffd95a]' : 'bg-leie-500 text-white shadow-[0_4px_0_0_#0b6e68]'} ${playing ? 'animate-pulse' : ''}`}>
      {slow ? '🐢' : (
        <svg viewBox="0 0 24 24" className="h-1/2 w-1/2" fill="currentColor"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z" /></svg>
      )}
    </button>
  );
}
