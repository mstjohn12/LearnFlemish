import { describe, expect, it } from 'vitest';
import { compare, syllableNuclei, pitch, encodeWav } from './dsp';
import { synth } from './synth.testutil';

const taayd: [number, number, number][] = [[750, 1300, 120], [700, 1800, 120], [300, 2300, 140]];
const tijd: [number, number, number][] = [[500, 1900, 160], [330, 2200, 160]];
const brouwk: [number, number, number][] = [[600, 1000, 150], [350, 800, 150]];

describe('dsp', () => {
  it('counts syllable nuclei', () => {
    expect(syllableNuclei(synth(taayd)).frames.length).toBeGreaterThanOrEqual(2);
    expect(syllableNuclei(synth(taayd)).frames.length).toBeLessThanOrEqual(4);
  });
  it('tracks pitch near f0', () => {
    const p = pitch(synth([[600, 1200, 400]], 150)).filter((v) => v > 0);
    const med = p.sort((a, b) => a - b)[Math.floor(p.length / 2)];
    expect(med).toBeGreaterThan(135);
    expect(med).toBeLessThan(165);
  });
  it('scores same phrase (different voice/tempo) higher than different phrase', () => {
    const ref = synth(taayd, 110);
    const same = compare(ref, synth(taayd, 140, 1.2, 0.004, 7));
    const other = compare(ref, synth(brouwk, 140, 1.0, 0.004, 7));
    const near = compare(ref, synth(tijd, 140, 1.0, 0.004, 7));
    console.log('same', same.similarity.toFixed(1), same.overall.toFixed(1), 'near', near.similarity.toFixed(1), 'other', other.similarity.toFixed(1), other.overall.toFixed(1));
    expect(same.similarity).toBeGreaterThan(other.similarity + 15);
    expect(same.overall).toBeGreaterThan(near.overall);
    expect(same.tempoRatio).toBeGreaterThan(1.05);
  });
  it('localises the mismatched part', () => {
    const ref = synth(taayd, 110);
    const wrongEnd = synth([[750, 1300, 120], [700, 1800, 120], [350, 800, 140]], 130, 1, 0.004, 3);
    const r = compare(ref, wrongEnd, 3);
    console.log('segments', r.segments.map((v) => v.toFixed(2)));
    expect(r.segments[2]).toBeGreaterThan(r.segments[0]);
  });
  it('encodes wav', () => {
    expect(encodeWav(new Float32Array(160)).size).toBe(44 + 320);
  });
});
