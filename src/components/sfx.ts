/** Tiny synthesised sound effects (no audio assets needed). */
let ctx: AudioContext | null = null;
let enabled = true;
export const setSfx = (on: boolean) => { enabled = on; };

function tone(freqs: number[], dur = 0.12, type: OscillatorType = 'sine', gap = 0.09) {
  if (!enabled) return;
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const t0 = ctx.currentTime;
    freqs.forEach((f, i) => {
      const o = ctx!.createOscillator(), g = ctx!.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + i * gap);
      g.gain.exponentialRampToValueAtTime(0.18, t0 + i * gap + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * gap + dur);
      o.connect(g).connect(ctx!.destination);
      o.start(t0 + i * gap); o.stop(t0 + i * gap + dur + 0.02);
    });
  } catch { /* ignore */ }
}
export const sfx = {
  correct: () => tone([660, 880], 0.14, 'triangle'),
  wrong: () => tone([220, 180], 0.18, 'sawtooth', 0.12),
  done: () => tone([523, 659, 784, 1046], 0.18, 'triangle', 0.11),
  tap: () => tone([440], 0.05, 'sine'),
};
