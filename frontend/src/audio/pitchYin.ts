// ============================================================================
// ARTGUITAR 2.4 — Octave-Safe YIN Pitch, Pick-Transient & String-Timbre Engine
//   - Sub-harmonic verification (2*tau & 3*tau) eliminates 2nd-harmonic octave
//     jumps on sustained / overdriven guitar notes (e.g. D#4 <-> D#5 glitches!)
//   - High-pass (>1100Hz) recent-slice pick transient detector separates picked
//     attacks from legato Hammer-ons, Pull-offs, Slides & Bends
//   - Continuous `midiFloat` enables sub-semitone Bend & Vibrato tracking
// ============================================================================

import { mod12, spellPitchClass } from '../theory';

export interface PitchReading {
  frequency: number;
  midi: number;
  noteName: string;
  octave: number;
  cents: number;
  rms: number;
}

export interface GuitarFrameReading extends PitchReading {
  /** Exact continuous floating-point MIDI (e.g. 64.42 during a bend/vibrato) */
  midiFloat: number;
  /** YIN periodicity confidence 0..1 */
  confidence: number;
  /** RMS of the most recent ~12ms slice for crisp onset resolution */
  recentRms: number;
  /** High-frequency (>1100Hz) RMS of the most recent ~12ms slice (pick click energy) */
  hfRms: number;
  /** Spectral brightness ratio hfRms / recentRms (distinguishes wound vs plain strings & palm mute) */
  brightness: number;
}

interface YinDetailedResult {
  frequency: number;
  confidence: number;
}

function refineLocalMin(d: Float32Array, center: number, radius: number, tauMin: number, tauMax: number): number {
  const lo = Math.max(tauMin, center - radius);
  const hi = Math.min(tauMax - 1, center + radius);
  let bestT = center;
  let bestVal = d[center] ?? 1;
  for (let t = lo; t <= hi; t++) {
    if (d[t] < bestVal) {
      bestVal = d[t];
      bestT = t;
    }
  }
  return bestT;
}

/**
 * 2nd-order Butterworth High-Pass (~65Hz) + Low-Pass (~1450Hz) Band-Pass filter.
 * Kills 50/60Hz pickup hum, desk rumble, and high-gain overdrive fizz / pick scrape
 * without mutating the caller's audio buffer.
 */
export function bandpassFilterGuitar(buf: Float32Array, sampleRate: number): Float32Array {
  const n = buf.length;
  if (n < 8 || sampleRate <= 0) return buf;

  const hpCut = 65;
  const lpCut = 1450;
  const Q = Math.SQRT1_2;

  // 1) Biquad HPF 65Hz
  const wHp = (2 * Math.PI * hpCut) / sampleRate;
  const cosHp = Math.cos(wHp);
  const alphaHp = Math.sin(wHp) / (2 * Q);
  const a0Hp = 1 + alphaHp;
  const b0Hp = (1 + cosHp) / 2 / a0Hp;
  const b1Hp = -(1 + cosHp) / a0Hp;
  const b2Hp = b0Hp;
  const a1Hp = (-2 * cosHp) / a0Hp;
  const a2Hp = (1 - alphaHp) / a0Hp;

  const stage1 = new Float32Array(n);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < n; i++) {
    const x0 = buf[i];
    const y0 = b0Hp * x0 + b1Hp * x1 + b2Hp * x2 - a1Hp * y1 - a2Hp * y2;
    stage1[i] = y0;
    x2 = x1; x1 = x0;
    y2 = y1; y1 = y0;
  }

  // 2) Biquad LPF 1450Hz
  const wLp = (2 * Math.PI * lpCut) / sampleRate;
  const cosLp = Math.cos(wLp);
  const alphaLp = Math.sin(wLp) / (2 * Q);
  const a0Lp = 1 + alphaLp;
  const b0Lp = ((1 - cosLp) / 2) / a0Lp;
  const b1Lp = (1 - cosLp) / a0Lp;
  const b2Lp = b0Lp;
  const a1Lp = (-2 * cosLp) / a0Lp;
  const a2Lp = (1 - alphaLp) / a0Lp;

  const out = new Float32Array(n);
  x1 = 0; x2 = 0; y1 = 0; y2 = 0;
  for (let i = 0; i < n; i++) {
    const x0 = stage1[i];
    const y0 = b0Lp * x0 + b1Lp * x1 + b2Lp * x2 - a1Lp * y1 - a2Lp * y2;
    out[i] = y0;
    x2 = x1; x1 = x0;
    y2 = y1; y1 = y0;
  }
  return out;
}

export function detectPitchYinDetailed(buf: Float32Array, sampleRate: number): YinDetailedResult | null {
  const cleanBuf = bandpassFilterGuitar(buf, sampleRate);
  const W = Math.floor(cleanBuf.length / 2);
  const tauMax = Math.min(W - 1, Math.floor(sampleRate / 62)); // down to B1 / Drop C
  const tauMin = Math.max(2, Math.floor(sampleRate / 1400));    // up to 24th fret E6
  if (tauMax <= tauMin + 2) return null;

  const d = new Float32Array(tauMax + 1);

  for (let tau = 1; tau <= tauMax; tau++) {
    let sum = 0;
    for (let i = 0; i < W; i++) {
      const diff = cleanBuf[i] - cleanBuf[i + tau];
      sum += diff * diff;
    }
    d[tau] = sum;
  }

  let runningSum = 0;
  d[0] = 1;
  for (let tau = 1; tau <= tauMax; tau++) {
    runningSum += d[tau];
    d[tau] = runningSum ? (d[tau] * tau) / runningSum : 1;
  }

  let tau = -1;
  for (let t = tauMin; t < tauMax; t++) {
    if (d[t] < 0.15) {
      while (t + 1 < tauMax && d[t + 1] < d[t]) t++;
      tau = t;
      break;
    }
  }

  if (tau < 0) {
    let best = 1;
    let bestT = -1;
    for (let t = tauMin; t < tauMax; t++) {
      if (d[t] < best) {
        best = d[t];
        bestT = t;
      }
    }
    if (best > 0.28 || bestT < 0) return null;
    tau = bestT;
  }

  // ---- SUB-HARMONIC OCTAVE GUARD (kills 2nd/3rd harmonic octave-doubling!) ----
  // For a true fundamental period T, d[T] and d[2T] are BOTH near 0 (so d[2T] is NOT strictly deeper).
  // When YIN mistakenly locks onto the 2nd harmonic (T/2), the fundamental f0 cancels in phase
  // inversion at T/2 (leaving d[T/2] elevated), whereas at true T both f0 and 2f0 cancel so d[2*tau]
  // is STRICTLY deeper (`d[2*tau] < d[tau] * 0.62`)!
  for (let pass = 0; pass < 2; pass++) {
    const doubleCenter = Math.round(tau * 2);
    if (doubleCenter + 3 <= tauMax) {
      const t2 = refineLocalMin(d, doubleCenter, 4, tauMin, tauMax);
      const isLocalValley = t2 > tauMin && t2 < tauMax - 1 && d[t2] <= d[t2 - 1] && d[t2] <= d[t2 + 1];
      if (isLocalValley && d[tau] > 0.035 && d[t2] < d[tau] * 0.62 && d[t2] < 0.18) {
        tau = t2;
        continue;
      }
    }
    break;
  }

  const tripleCenter = Math.round(tau * 3);
  if (tripleCenter + 3 <= tauMax) {
    const t3 = refineLocalMin(d, tripleCenter, 4, tauMin, tauMax);
    const isLocalValley = t3 > tauMin && t3 < tauMax - 1 && d[t3] <= d[t3 - 1] && d[t3] <= d[t3 + 1];
    if (isLocalValley && d[tau] > 0.045 && d[t3] < d[tau] * 0.55 && d[t3] < 0.16) {
      tau = t3;
    }
  }

  const a = d[tau - 1] ?? d[tau];
  const b = d[tau];
  const c = d[tau + 1] ?? b;
  const denom = a + c - 2 * b;
  const shift = denom ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * denom))) : 0;
  const frequency = sampleRate / (tau + shift);
  if (!Number.isFinite(frequency) || frequency <= 0) return null;

  return {
    frequency,
    confidence: Math.max(0, Math.min(1, 1 - b)),
  };
}

export function detectPitchYin(buf: Float32Array, sampleRate: number): number {
  const res = detectPitchYinDetailed(buf, sampleRate);
  return res ? res.frequency : -1;
}

/**
 * Computes recent-slice RMS and high-pass (>1100 Hz) pick-transient RMS over
 * the most recent ~12ms of the buffer for ultra-crisp pick vs legato separation.
 */
export function computeRecentTransientFeatures(
  buf: Float32Array,
  sampleRate: number
): { recentRms: number; hfRms: number; brightness: number } {
  const sliceLen = Math.min(buf.length, Math.max(256, Math.round(sampleRate * 0.012)));
  const start = buf.length - sliceLen;
  if (sliceLen < 4) return { recentRms: 0, hfRms: 0, brightness: 0 };

  // 1-pole high-pass filter at 1100Hz isolates sharp pick/pluck broadband transient
  const cutoffHz = 1100;
  const rc = 1 / (2 * Math.PI * cutoffHz);
  const dt = 1 / Math.max(8000, sampleRate);
  const alpha = rc / (rc + dt);

  let sumSq = 0;
  let hfSq = 0;
  let yPrev = 0;
  let xPrev = buf[start];

  for (let i = start; i < buf.length; i++) {
    const x = buf[i];
    sumSq += x * x;
    const y = alpha * (yPrev + x - xPrev);
    hfSq += y * y;
    yPrev = y;
    xPrev = x;
  }

  const recentRms = Math.sqrt(sumSq / sliceLen);
  const hfRms = Math.sqrt(hfSq / sliceLen);
  const brightness = recentRms > 1e-6 ? Math.min(1.5, hfRms / recentRms) : 0;
  return { recentRms, hfRms, brightness };
}

export function analyzeAudioFrame(buf: Float32Array, sampleRate: number, threshold = 0.012): PitchReading | null {
  let sum = 0;
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
  const rms = Math.sqrt(sum / buf.length);
  if (rms < threshold) return null;

  const res = detectPitchYinDetailed(buf, sampleRate);
  if (!res) return null;

  const midiFloat = 69 + 12 * Math.log2(res.frequency / 440);
  const midi = Math.round(midiFloat);
  const cents = Math.round((midiFloat - midi) * 100);
  const noteName = spellPitchClass(mod12(midi), false);
  const octave = Math.floor(midi / 12) - 1;

  return { frequency: res.frequency, midi, noteName, octave, cents, rms };
}

/**
 * Rich guitar-specific frame analyzer used by the live Guitar -> TAB transcriber:
 * uses the trailing 2048 samples (~46ms) for crisp pitch latency + recent 12ms HF transient features.
 */
/**
 * Dual-Window guitar frame analyzer:
 *   1) Fast 2048-sample trailing slice (~42ms) for snappy treble response
 *   2) Automatic 4096-sample deep check when fundamental < 175Hz or confidence < 0.86
 *      so low E2 (82.4Hz) / Drop C never octave-jumps!
 */
export function analyzeGuitarFrame(
  buf: Float32Array,
  sampleRate: number,
  threshold = 0.012
): GuitarFrameReading | null {
  const yinFast = buf.length > 2048 ? buf.subarray(buf.length - 2048) : buf;
  let sum = 0;
  for (let i = 0; i < yinFast.length; i++) sum += yinFast[i] * yinFast[i];
  const rms = Math.sqrt(sum / yinFast.length);

  const { recentRms, hfRms, brightness } = computeRecentTransientFeatures(yinFast, sampleRate);
  if (Math.max(rms, recentRms) < threshold) return null;

  let res = detectPitchYinDetailed(yinFast, sampleRate);

  if (buf.length >= 4096 && (!res || res.frequency < 175 || res.confidence < 0.86)) {
    const yinDeep = buf.subarray(buf.length - 4096);
    const deepRes = detectPitchYinDetailed(yinDeep, sampleRate);
    if (deepRes && (!res || deepRes.frequency < 175 || deepRes.confidence > res.confidence)) {
      res = deepRes;
    }
  }

  if (!res) return null;

  const midiFloat = 69 + 12 * Math.log2(res.frequency / 440);
  const midi = Math.round(midiFloat);
  const cents = Math.round((midiFloat - midi) * 100);
  const noteName = spellPitchClass(mod12(midi), false);
  const octave = Math.floor(midi / 12) - 1;

  return {
    frequency: res.frequency,
    midiFloat,
    midi,
    noteName,
    octave,
    cents,
    rms,
    recentRms,
    hfRms,
    brightness,
    confidence: res.confidence,
  };
}

/**
 * Stateful 3-frame median + octave-glitch guard + smooth EMA cents stabilizer
 * for glitch-free live chromatic tuning and Wait Mode note tracking.
 */
export class GuitarPitchStabilizer {
  private midiHist: number[] = [];
  private lastStableMidi: number | null = null;
  private octaveCandidateCount = 0;
  private emaCents: number | null = null;

  reset(): void {
    this.midiHist = [];
    this.lastStableMidi = null;
    this.octaveCandidateCount = 0;
    this.emaCents = null;
  }

  push(reading: GuitarFrameReading | null): GuitarFrameReading | null {
    if (!reading || reading.confidence < 0.55) {
      if (!reading) {
        this.midiHist = [];
        this.octaveCandidateCount = 0;
        this.emaCents = null;
        this.lastStableMidi = null;
      }
      return null;
    }

    let midi = reading.midi;
    if (this.lastStableMidi !== null && Math.abs(midi - this.lastStableMidi) === 12) {
      if (reading.confidence >= 0.88 && this.octaveCandidateCount >= 1) {
        this.octaveCandidateCount = 0;
      } else {
        this.octaveCandidateCount += 1;
        midi = this.lastStableMidi;
      }
    } else {
      this.octaveCandidateCount = 0;
    }

    this.midiHist.push(midi);
    if (this.midiHist.length > 3) this.midiHist.shift();
    const sorted = [...this.midiHist].sort((a, b) => a - b);
    const stableMidi = sorted[Math.floor(sorted.length / 2)];
    this.lastStableMidi = stableMidi;

    const rawCents = (reading.midiFloat - stableMidi) * 100;
    const clampedCents = Math.max(-50, Math.min(50, rawCents));
    this.emaCents =
      this.emaCents === null ? clampedCents : this.emaCents * 0.72 + clampedCents * 0.28;
    const cents = Math.round(this.emaCents);

    return {
      ...reading,
      midi: stableMidi,
      noteName: spellPitchClass(mod12(stableMidi), false),
      octave: Math.floor(stableMidi / 12) - 1,
      cents,
    };
  }
}
