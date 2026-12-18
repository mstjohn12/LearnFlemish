import { SR } from './dsp';
/** Formant-synthesised pseudo-speech: sequence of [F1,F2,durMs] vowels separated by short gaps. */
export function synth(vowels: [number, number, number][], f0 = 120, tempo = 1, noise = 0.002, seed = 1): Float32Array {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) - 0.5;
  const parts: number[] = [];
  for (let i = 0; i < 1600; i++) parts.push(rnd() * noise);
  for (const [f1, f2, dur] of vowels) {
    const n = Math.floor((dur * tempo * SR) / 1000);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const env = Math.sin((Math.PI * i) / n);
      const f = f0 * (1 + 0.08 * Math.sin((2 * Math.PI * i) / n));
      let v = 0;
      for (let h = 1; h * f < 5000; h++) {
        const fh = h * f;
        const amp = 1 / (1 + ((fh - f1) / 120) ** 2) + 0.6 / (1 + ((fh - f2) / 160) ** 2) + 0.02;
        v += amp * Math.sin(2 * Math.PI * fh * t);
      }
      parts.push(0.08 * env * v + rnd() * noise);
    }
    for (let i = 0; i < 800 * tempo; i++) parts.push(rnd() * noise);
  }
  for (let i = 0; i < 1600; i++) parts.push(rnd() * noise);
  return Float32Array.from(parts);
}
