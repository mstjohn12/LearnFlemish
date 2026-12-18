/**
 * Acoustic comparison between a learner recording and a reference (native) recording.
 *
 * What this measures (honestly):
 *  - spectral similarity over time (MFCC + dynamic time warping) – a proxy for how
 *    close the *sounds* are, localised to parts of the phrase;
 *  - rhythm: syllable-nucleus count and timing from the energy envelope;
 *  - intonation: speaker-normalised pitch contour correlation along the DTW path;
 *  - stress: which syllable carries the most energy;
 *  - tempo: duration ratio.
 * What it does NOT do: phoneme recognition. It cannot name the phoneme you said.
 * Scores are heuristic and calibrated on synthetic signals + general speech norms.
 */

export const SR = 16000;
const WIN = 400; // 25 ms
const HOP = 160; // 10 ms
const NFFT = 512;
const NMEL = 26;
const NCEP = 13;

export function resample(input: Float32Array, fromRate: number, toRate = SR): Float32Array {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const n = Math.floor(input.length / ratio);
  const out = new Float32Array(n);
  // simple low-pass by box-averaging when downsampling, then linear interpolation
  const k = Math.max(1, Math.floor(ratio));
  for (let i = 0; i < n; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    let acc = 0, cnt = 0;
    for (let j = 0; j < k && i0 + j < input.length; j++) { acc += input[i0 + j]; cnt++; }
    out[i] = cnt ? acc / cnt : 0;
  }
  return out;
}

export function frameRms(x: Float32Array): number[] {
  const out: number[] = [];
  for (let s = 0; s + WIN <= x.length; s += HOP) {
    let e = 0;
    for (let i = 0; i < WIN; i++) e += x[s + i] * x[s + i];
    out.push(Math.sqrt(e / WIN));
  }
  return out;
}

/** Trim leading/trailing silence. Returns trimmed signal (16 kHz). */
export function trimSilence(x: Float32Array): Float32Array {
  const rms = frameRms(x);
  if (!rms.length) return x;
  const max = Math.max(...rms);
  const sorted = [...rms].sort((a, b) => a - b);
  const floor = sorted[Math.floor(sorted.length * 0.1)];
  const th = Math.max(floor * 2.5, max * 0.08);
  let a = rms.findIndex((v) => v > th);
  let b = rms.length - 1 - [...rms].reverse().findIndex((v) => v > th);
  if (a < 0) return x;
  a = Math.max(0, a - 5); b = Math.min(rms.length - 1, b + 5);
  return x.slice(a * HOP, b * HOP + WIN);
}

function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let j = 0; j < len / 2; j++) {
        const ur = re[i + j], ui = im[i + j];
        const vr = re[i + j + len / 2] * cr - im[i + j + len / 2] * ci;
        const vi = re[i + j + len / 2] * ci + im[i + j + len / 2] * cr;
        re[i + j] = ur + vr; im[i + j] = ui + vi;
        re[i + j + len / 2] = ur - vr; im[i + j + len / 2] = ui - vi;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}

let melBank: number[][] | null = null;
function mel() {
  if (melBank) return melBank;
  const hz2mel = (h: number) => 2595 * Math.log10(1 + h / 700);
  const mel2hz = (m: number) => 700 * (10 ** (m / 2595) - 1);
  const lo = hz2mel(80), hi = hz2mel(7600);
  const pts = Array.from({ length: NMEL + 2 }, (_, i) => mel2hz(lo + ((hi - lo) * i) / (NMEL + 1)));
  const bins = pts.map((h) => Math.floor(((NFFT + 1) * h) / SR));
  melBank = [];
  for (let m = 1; m <= NMEL; m++) {
    const f = new Array(NFFT / 2 + 1).fill(0);
    for (let k = bins[m - 1]; k < bins[m]; k++) f[k] = (k - bins[m - 1]) / Math.max(1, bins[m] - bins[m - 1]);
    for (let k = bins[m]; k < bins[m + 1]; k++) f[k] = (bins[m + 1] - k) / Math.max(1, bins[m + 1] - bins[m]);
    melBank.push(f);
  }
  return melBank;
}

/** MFCC (c1..c12) with cepstral mean normalisation. */
export function mfcc(x: Float32Array): number[][] {
  const bank = mel();
  const hamming = Array.from({ length: WIN }, (_, i) => 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (WIN - 1)));
  const out: number[][] = [];
  for (let s = 0; s + WIN <= x.length; s += HOP) {
    const re = new Float64Array(NFFT), im = new Float64Array(NFFT);
    for (let i = 0; i < WIN; i++) re[i] = (x[s + i] - (i ? 0.97 * x[s + i - 1] : 0)) * hamming[i];
    fft(re, im);
    const pow = new Array(NFFT / 2 + 1);
    for (let k = 0; k <= NFFT / 2; k++) pow[k] = (re[k] * re[k] + im[k] * im[k]) / NFFT;
    const logm = bank.map((f) => Math.log(1e-10 + f.reduce((a, w, k) => a + w * pow[k], 0)));
    const c: number[] = [];
    for (let n = 1; n < NCEP; n++) {
      let v = 0;
      for (let m = 0; m < NMEL; m++) v += logm[m] * Math.cos((Math.PI * n * (m + 0.5)) / NMEL);
      c.push(v);
    }
    out.push(c);
  }
  if (!out.length) return out;
  const mean = out[0].map((_, j) => out.reduce((a, r) => a + r[j], 0) / out.length);
  return out.map((r) => r.map((v, j) => v - mean[j]));
}

/** Autocorrelation pitch per frame (Hz, 0 = unvoiced). */
export function pitch(x: Float32Array): number[] {
  const out: number[] = [];
  const minLag = Math.floor(SR / 400), maxLag = Math.floor(SR / 70);
  const W = 640; // 40 ms window for low voices
  const rms = frameRms(x);
  const rmsMax = Math.max(1e-9, ...rms);
  for (let s = 0, f = 0; s + W <= x.length; s += HOP, f++) {
    if ((rms[f] ?? 0) < rmsMax * 0.12) { out.push(0); continue; }
    let e0 = 0;
    for (let i = 0; i < W; i++) e0 += x[s + i] * x[s + i];
    let best = 0, bestLag = 0;
    for (let lag = minLag; lag <= maxLag; lag++) {
      let acc = 0;
      for (let i = 0; i + lag < W; i++) acc += x[s + i] * x[s + i + lag];
      const r = acc / (e0 + 1e-9);
      if (r > best) { best = r; bestLag = lag; }
    }
    out.push(best > 0.45 ? SR / bestLag : 0);
  }
  return out;
}

/** Syllable nuclei: peaks in the smoothed energy envelope (≥100 ms apart, prominent). */
export function syllableNuclei(x: Float32Array): { frames: number[]; energy: number[] } {
  const rms = frameRms(x);
  const sm = rms.map((_, i) => {
    let a = 0, n = 0;
    for (let j = Math.max(0, i - 4); j <= Math.min(rms.length - 1, i + 4); j++) { a += rms[j]; n++; }
    return a / n;
  });
  const max = Math.max(1e-9, ...sm);
  const peaks: number[] = [];
  for (let i = 1; i < sm.length - 1; i++) {
    if (sm[i] >= sm[i - 1] && sm[i] > sm[i + 1] && sm[i] > max * 0.25) {
      // prominence: drop on both sides of at least 15% of peak
      let l = i, r = i;
      while (l > 0 && sm[l - 1] <= sm[l]) l--;
      while (r < sm.length - 1 && sm[r + 1] <= sm[r]) r++;
      let minL = sm[i], minR = sm[i];
      for (let j = Math.max(0, i - 25); j < i; j++) minL = Math.min(minL, sm[j]);
      for (let j = i + 1; j <= Math.min(sm.length - 1, i + 25); j++) minR = Math.min(minR, sm[j]);
      const prom = sm[i] - Math.max(minL, minR);
      if (prom < sm[i] * 0.15 && peaks.length) continue;
      if (peaks.length && i - peaks[peaks.length - 1] < 10) {
        if (sm[i] > sm[peaks[peaks.length - 1]]) peaks[peaks.length - 1] = i;
        continue;
      }
      peaks.push(i);
    }
  }
  return { frames: peaks, energy: peaks.map((p) => sm[p] / max) };
}

/** DTW with Sakoe–Chiba band. Returns normalised cost and the warping path. */
export function dtw(a: number[][], b: number[][]): { cost: number; path: [number, number][]; local: number[] } {
  const n = a.length, m = b.length;
  if (!n || !m) return { cost: Infinity, path: [], local: [] };
  const band = Math.max(Math.abs(n - m) + 10, Math.floor(Math.max(n, m) * 0.35));
  const dist = (i: number, j: number) => {
    let d = 0;
    for (let k = 0; k < a[i].length; k++) { const t = a[i][k] - b[j][k]; d += t * t; }
    return Math.sqrt(d);
  };
  const D = Array.from({ length: n }, () => new Float64Array(m).fill(Infinity));
  for (let i = 0; i < n; i++) {
    const jc = Math.round((i * m) / n);
    for (let j = Math.max(0, jc - band); j < Math.min(m, jc + band + 1); j++) {
      const d = dist(i, j);
      if (i === 0 && j === 0) D[i][j] = d;
      else D[i][j] = d + Math.min(i ? D[i - 1][j] : Infinity, j ? D[i][j - 1] : Infinity, i && j ? D[i - 1][j - 1] : Infinity);
    }
  }
  const path: [number, number][] = [];
  let i = n - 1, j = m - 1;
  path.push([i, j]);
  while (i > 0 || j > 0) {
    const opts: [number, number, number][] = [];
    if (i && j) opts.push([D[i - 1][j - 1], i - 1, j - 1]);
    if (i) opts.push([D[i - 1][j], i - 1, j]);
    if (j) opts.push([D[i][j - 1], i, j - 1]);
    opts.sort((x, y) => x[0] - y[0]);
    [, i, j] = opts[0];
    path.push([i, j]);
  }
  path.reverse();
  const local = path.map(([p, q]) => dist(p, q));
  return { cost: D[n - 1][m - 1] / path.length, path, local };
}

function semitones(f0: number[]): number[] {
  const voiced = f0.filter((v) => v > 0).sort((a, b) => a - b);
  const med = voiced.length ? voiced[Math.floor(voiced.length / 2)] : 0;
  return f0.map((v) => (v > 0 && med ? 12 * Math.log2(v / med) : NaN));
}

function pearson(x: number[], y: number[]): number {
  const n = x.length;
  if (n < 5) return NaN;
  const mx = x.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : NaN;
}

export interface AcousticResult {
  similarity: number;        // 0..100 spectral match
  rhythm: number;            // 0..100
  intonation: number | null; // 0..100, null if too little voicing
  tempoRatio: number;        // learner duration / reference duration
  syllablesRef: number;
  syllablesUser: number;
  stressRef: number;         // index of strongest syllable
  stressUser: number;
  /** per-reference-portion mismatch 0..1 (higher = worse), N equal parts of the reference */
  segments: number[];
  overall: number;
  tooQuiet: boolean;
}

const clamp = (v: number, a = 0, b = 100) => Math.max(a, Math.min(b, v));

/**
 * Compare learner vs reference (both mono Float32 at 16 kHz).
 * `parts` = number of portions to localise feedback over (e.g. word count).
 */
export function compare(refRaw: Float32Array, userRaw: Float32Array, parts = 3): AcousticResult {
  const ref = trimSilence(refRaw), user = trimSilence(userRaw);
  const uRms = frameRms(userRaw);
  const tooQuiet = !uRms.length || Math.max(...uRms) < 0.01;
  const A = mfcc(ref), B = mfcc(user);
  const { cost, path, local } = dtw(A, B);
  // Calibration: cost ≈ 8–12 for same-speaker repeats, ≈ 25+ for unrelated speech (CMN'd MFCC, 12 dims).
  const similarity = isFinite(cost) ? clamp(100 / (1 + Math.exp((cost - 18) / 3.5))) : 0;

  // localise: average local cost per reference portion
  const segments = new Array(parts).fill(0), counts = new Array(parts).fill(0);
  path.forEach(([i], k) => {
    const p = Math.min(parts - 1, Math.floor((i / Math.max(1, A.length)) * parts));
    segments[p] += local[k]; counts[p]++;
  });
  const segAvg = segments.map((s, i) => (counts[i] ? s / counts[i] : 0));
  const segNorm = segAvg.map((v) => clamp((v - 8) / 22, 0, 1));

  const sr = syllableNuclei(ref), su = syllableNuclei(user);
  const sylDiff = Math.abs(sr.frames.length - su.frames.length);
  // timing of nuclei relative to utterance length
  const relR = sr.frames.map((f) => f / Math.max(1, A.length)), relU = su.frames.map((f) => f / Math.max(1, B.length));
  let timing = 0;
  const nPair = Math.min(relR.length, relU.length);
  for (let k = 0; k < nPair; k++) timing += Math.abs(relR[k] - relU[k]);
  timing = nPair ? timing / nPair : 0.3;
  const rhythm = clamp(100 - sylDiff * 22 - timing * 120);

  const pr = semitones(pitch(ref)), pu = semitones(pitch(user));
  const xs: number[] = [], ys: number[] = [];
  for (const [i, j] of path) if (!isNaN(pr[i]) && !isNaN(pu[j])) { xs.push(pr[i]); ys.push(pu[j]); }
  const r = pearson(xs, ys);
  const intonation = isNaN(r) || xs.length < 15 ? null : clamp(50 + r * 50);

  const argmax = (v: number[]) => v.reduce((bi, x, i, arr) => (x > arr[bi] ? i : bi), 0);
  const tempoRatio = B.length / Math.max(1, A.length);

  const parts3 = [similarity * 0.6, rhythm * 0.25, (intonation ?? similarity) * 0.15];
  const overall = clamp(parts3.reduce((a, b) => a + b, 0) - (tooQuiet ? 30 : 0));
  return {
    similarity, rhythm, intonation, tempoRatio,
    syllablesRef: sr.frames.length, syllablesUser: su.frames.length,
    stressRef: sr.energy.length ? argmax(sr.energy) : 0, stressUser: su.energy.length ? argmax(su.energy) : 0,
    segments: segNorm, overall, tooQuiet,
  };
}

/** Decode any recorded blob to 16 kHz mono Float32. Browser only. */
export async function decodeToMono16k(blob: Blob): Promise<Float32Array> {
  const buf = await blob.arrayBuffer();
  const AC = (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext);
  const ctx = new AC();
  try {
    const audio: AudioBuffer = await new Promise((res, rej) => ctx.decodeAudioData(buf.slice(0), res, rej));
    const ch = audio.numberOfChannels;
    const mono = new Float32Array(audio.length);
    for (let c = 0; c < ch; c++) {
      const d = audio.getChannelData(c);
      for (let i = 0; i < d.length; i++) mono[i] += d[i] / ch;
    }
    return resample(mono, audio.sampleRate, SR);
  } finally {
    ctx.close().catch(() => undefined);
  }
}

/** 16-bit PCM WAV (for server-side STT / pronunciation assessment). */
export function encodeWav(x: Float32Array, rate = SR): Blob {
  const buf = new ArrayBuffer(44 + x.length * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 0x7fff, true);
  return new Blob([buf], { type: 'audio/wav' });
}
