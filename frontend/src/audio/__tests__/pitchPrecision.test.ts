import { describe, expect, it } from 'vitest';
import {
  analyzeGuitarFrame,
  bandpassFilterGuitar,
  GuitarPitchStabilizer,
} from '../pitchYin';
import { LiveOnsetTracker } from '../liveSignalEngine';

function synthGuitarWave(opts: {
  freqHz: number;
  sampleRate?: number;
  length?: number;
  amp?: number;
  h2Ratio?: number;
  hum60Ratio?: number;
  fizzNoise?: number;
}): Float32Array {
  const sr = opts.sampleRate ?? 48000;
  const len = opts.length ?? 4096;
  const amp = opts.amp ?? 0.35;
  const h2 = opts.h2Ratio ?? 0.65;
  const hum = opts.hum60Ratio ?? 0;
  const fizz = opts.fizzNoise ?? 0;
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    let v =
      Math.sin(2 * Math.PI * opts.freqHz * t) +
      h2 * Math.sin(2 * Math.PI * opts.freqHz * 2 * t) +
      0.25 * Math.sin(2 * Math.PI * opts.freqHz * 3 * t);
    if (hum > 0) v += hum * Math.sin(2 * Math.PI * 60 * t);
    if (fizz > 0) v += fizz * Math.sin(2 * Math.PI * 3200 * t + i * 0.37);
    out[i] = v * amp;
  }
  return out;
}

describe('ArtGuitar v5 Guitar DSP Precision Engine', () => {
  it('bandpassFilterGuitar preserves E2 (82.41Hz) while strongly attenuating 3.2kHz fizz', () => {
    const sr = 48000;
    const cleanE2 = synthGuitarWave({ freqHz: 82.41, sampleRate: sr, h2Ratio: 0, amp: 0.4 });
    const pureFizz = synthGuitarWave({ freqHz: 3200, sampleRate: sr, h2Ratio: 0, amp: 0.4 });

    const filtE2 = bandpassFilterGuitar(cleanE2, sr);
    const filtFizz = bandpassFilterGuitar(pureFizz, sr);

    const rms = (arr: Float32Array) => {
      let s = 0;
      for (let i = 512; i < arr.length; i++) s += arr[i] * arr[i];
      return Math.sqrt(s / Math.max(1, arr.length - 512));
    };

    expect(rms(filtE2)).toBeGreaterThan(rms(cleanE2) * 0.7);
    expect(rms(filtFizz)).toBeLessThan(rms(pureFizz) * 0.25);
  });

  it('Dual-Window YIN accurately locks onto low E2 (82.41Hz) and A2 (110Hz) with heavy 2nd harmonic + 60Hz hum', () => {
    const sr = 48000;
    const e2Buf = synthGuitarWave({
      freqHz: 82.41,
      sampleRate: sr,
      length: 4096,
      h2Ratio: 1.15,
      hum60Ratio: 0.12,
      fizzNoise: 0.08,
    });
    const resE2 = analyzeGuitarFrame(e2Buf, sr, 0.01);
    expect(resE2).not.toBeNull();
    expect(resE2!.midi).toBe(40);
    expect(Math.abs(resE2!.cents)).toBeLessThanOrEqual(8);

    const a2Buf = synthGuitarWave({
      freqHz: 110.0,
      sampleRate: sr,
      length: 4096,
      h2Ratio: 1.05,
      hum60Ratio: 0.1,
    });
    const resA2 = analyzeGuitarFrame(a2Buf, sr, 0.01);
    expect(resA2).not.toBeNull();
    expect(resA2!.midi).toBe(45);
    expect(Math.abs(resA2!.cents)).toBeLessThanOrEqual(8);
  });

  it('GuitarPitchStabilizer rejects a 1-frame +12 octave glitch during sustain', () => {
    const stab = new GuitarPitchStabilizer();
    const base = analyzeGuitarFrame(synthGuitarWave({ freqHz: 110.0 }), 48000, 0.01)!;
    const r1 = stab.push(base);
    const r2 = stab.push(base);
    expect(r1?.midi).toBe(45);
    expect(r2?.midi).toBe(45);

    const octaveGlitch = { ...base, midi: 57, midiFloat: 57.02, noteName: 'A', octave: 3, confidence: 0.78 };
    const r3 = stab.push(octaveGlitch);
    expect(r3?.midi).toBe(45);
  });

  it('LiveOnsetTracker waits +20ms after pick click and emits settled MIDI with latency compensation', () => {
    const sr = 48000;
    const tracker = new LiveOnsetTracker();
    const ring = new Float32Array(4096);

    // Chunk 1 (attack at t=0.500s): noisy sharp click impulse
    const clickChunk = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
      clickChunk[i] = i < 128 ? (i % 2 === 0 ? 0.35 : -0.35) : 0.18 * Math.sin(2 * Math.PI * 196 * (i / sr));
    }
    ring.copyWithin(0, 1024);
    ring.set(clickChunk, ring.length - 1024);

    const e1 = tracker.processChunk(clickChunk, ring, sr, 0.500, 0.012, 30);
    expect(e1).toBeNull(); // still inside attack window, deferred!

    // Chunk 2 (+21ms later): settled G3 (196Hz -> MIDI 55)
    const settledWave = synthGuitarWave({ freqHz: 196.0, sampleRate: sr, length: 4096, h2Ratio: 0.4, amp: 0.3 });
    const chunk2 = settledWave.subarray(settledWave.length - 1024);
    const e2 = tracker.processChunk(chunk2, settledWave, sr, 0.521, 0.012, 30);

    expect(e2).not.toBeNull();
    expect(e2!.midi).toBe(55);
    expect(e2!.sec).toBeCloseTo(0.470, 2); // 0.500 - 0.030 latencyCompMs
  });
});
