// ============================================================================
// ARTGUITAR 2.4 — Ergonomic, Timbre-Aware & Viterbi Guitar Fretboard Mapper
//   - Per-string playability physics (prevents absurd frets like A-18 / E-20!)
//   - Hard same-string locking for legato techniques (Hammer-on, Pull-off, Slide)
//   - Optional single-string lock (1ª e .. 6ª E) & 5 ergonomic hand-box regions
//   - Spectral brightness tie-breaker (distinguishes warm wound vs bright plain strings)
//   - Global Viterbi Dynamic Programming Phrase Optimizer (`optimizeTabFingeringViterbi`)
// ============================================================================

import { TUNINGS, type StudyBeat, type TuningDef } from '../theory';

export type NeckRegionId = 'auto' | 'low' | 'mid' | 'high' | 'upper';

export const NECK_REGIONS: readonly { id: NeckRegionId; label: string; bounds: [number, number] }[] = [
  { id: 'auto',  label: 'Auto Inteligente (Ergonômico + Viterbi)', bounds: [0, 17] },
  { id: 'low',   label: 'Região Grave (Casas 0–5)',                bounds: [0, 5] },
  { id: 'mid',   label: 'Região Média (Casas 5–10)',               bounds: [5, 10] },
  { id: 'high',  label: 'Região Aguda (Casas 9–15)',               bounds: [9, 15] },
  { id: 'upper', label: 'Região Alta (Casas 14–22)',               bounds: [14, 22] },
];

export interface MappedFretPosition {
  s: number; // 1 = high e .. 6 = low E (TAB standard)
  f: number; // 0..24
}

export interface MapMidiOptions {
  /** Lock mapping onto the exact previous string when physically reachable (h / p / slide) */
  sameStringHint?: boolean;
  /** Optional explicit user string lock (1..6) */
  lockedString?: number | null;
  /** Measured HF brightness ratio (0..1) used as subtle wound-vs-plain tie-breaker */
  brightness?: number;
  /** Recent hand-box anchor fret to resist runaway upward drift */
  handAnchorFret?: number | null;
}

// Natural guitarist comfort ceiling per string index (s=1..6):
// Plain treble strings (e, B) play cleanly up to 22-24; thick wound strings (E, A, D) rarely go past 10-13!
const STRING_COMFORT_CEILING: readonly number[] = [
  0,  // unused 0
  22, // 1ª e (plain)
  21, // 2ª B (plain)
  16, // 3ª G (plain)
  13, // 4ª D (wound)
  11, // 5ª A (thick wound)
  10, // 6ª E (thickest wound)
];

// Typical expected tonal brightness for each string at low vs high frets
function expectedStringBrightness(s: number, f: number): number {
  // Thinner strings (s=1..2) are brighter; higher frets shorten vibrating length and darken tone
  const stringBase = 0.44 - (s - 1) * 0.055; // e=0.44 .. E=0.165
  const fretDarken = Math.min(0.18, f * 0.0085);
  return Math.max(0.08, stringBase - fretDarken);
}

/**
 * Static ergonomic playability cost for a single (string, fret) position.
 * Heavily discourages unplayable high frets on thick wound strings (e.g. A-18, E-19, D-21).
 */
function staticPositionCost(
  c: MappedFretPosition,
  region: NeckRegionId,
  brightness?: number
): number {
  let cost = 0;

  // 1) Per-string physical comfort ceiling (crucial anti-A18 / anti-E20 guard!)
  const ceil = STRING_COMFORT_CEILING[c.s] ?? 15;
  if (c.f > ceil) {
    const over = c.f - ceil;
    // Exponentially steeper on thick wound strings (4, 5, 6)
    const woundMult = c.s >= 5 ? 3.2 : c.s === 4 ? 2.2 : 1.35;
    cost += over * woundMult + over * over * (c.s >= 5 ? 0.55 : 0.28);
  }

  // 2) Region preference
  const regDef = NECK_REGIONS.find((r) => r.id === region) ?? NECK_REGIONS[0];
  const [lo, hi] = regDef.bounds;
  const center = (lo + hi) / 2;

  if (region !== 'auto') {
    if (c.f < lo) cost += (lo - c.f) * 6.5;
    else if (c.f > hi) cost += (c.f - hi) * 6.5;
    cost += Math.abs(c.f - center) * 0.55;
  } else {
    // Natural sweet-spot bias: frets 2..12 are the core guitar workspace unless pitch demands higher
    if (c.f > 14) cost += (c.f - 14) * 1.15;
    if (c.f === 0) cost += 0.35; // slight preference for fretted notes in movable runs unless clearly open
    cost += Math.abs(c.f - 7) * 0.22;
  }

  // 3) Subtle timbre brightness tie-breaker (never overrides ergonomics, breaks ties cleanly)
  if (typeof brightness === 'number' && Number.isFinite(brightness) && brightness > 0.02) {
    const exp = expectedStringBrightness(c.s, c.f);
    cost += Math.abs(brightness - exp) * 4.5;
  }

  return cost;
}

/**
 * Ergonomic transition cost moving from `prev` to `next` on the fretboard.
 */
function transitionCost(
  prev: MappedFretPosition,
  next: MappedFretPosition,
  isLegatoSameString: boolean
): number {
  const df = Math.abs(next.f - prev.f);
  const ds = Math.abs(next.s - prev.s);

  if (isLegatoSameString) {
    if (ds > 0) return 100 + ds * 25; // Hammer-on, pull-off, slide MUST stay on the same string!
    return df * 0.45;
  }

  // Open string (fret 0) requires zero left-hand shift!
  if (next.f === 0 || prev.f === 0) {
    return ds * 1.15 + (df > 7 ? 1.5 : 0);
  }

  // Within a natural 4-fret guitar hand box (index..pinky), fret distance is cheap;
  // jumping outside the 4-fret box incurs hand-shift cost!
  const boxJump = df <= 4 ? df * 0.85 : 3.4 + (df - 4) * 2.15;

  // Adjacent strings (0 or 1 string away) are natural; skipping 2+ strings costs more
  const stringJump = ds <= 1 ? ds * 1.15 : 1.15 + (ds - 1) * 2.4;

  return boxJump + stringJump;
}

export function getAllCandidatesForMidi(
  midi: number,
  tuning: TuningDef = TUNINGS.standard,
  lockedString?: number | null
): MappedFretPosition[] {
  const candidates: MappedFretPosition[] = [];
  for (let sIdx = 0; sIdx < 6; sIdx++) {
    const s = sIdx + 1;
    if (lockedString && lockedString >= 1 && lockedString <= 6 && s !== lockedString) continue;
    const f = midi - tuning.midi[sIdx];
    if (f >= 0 && f <= 24) {
      candidates.push({ s, f });
    }
  }
  // Fallback to all strings if lockedString cannot physically play this MIDI note
  if (!candidates.length && lockedString) {
    for (let sIdx = 0; sIdx < 6; sIdx++) {
      const f = midi - tuning.midi[sIdx];
      if (f >= 0 && f <= 24) {
        candidates.push({ s: sIdx + 1, f });
      }
    }
  }
  return candidates;
}

/**
 * Finds the most ergonomic (string, fret) for a detected MIDI note in real time.
 * - Honors `sameStringHint` (Hammer-on, Pull-off, Slide stay locked on the same string!).
 * - Prevents runaway drift onto high wound-string frets (A-18, E-20, D-21).
 * - Honors optional `lockedString`, `region`, `handAnchorFret`, and `brightness`.
 */
export function mapMidiToFret(
  midi: number,
  region: NeckRegionId = 'auto',
  prevPos?: MappedFretPosition | null,
  tuning: TuningDef = TUNINGS.standard,
  opts: MapMidiOptions = {}
): MappedFretPosition | null {
  const candidates = getAllCandidatesForMidi(midi, tuning, opts.lockedString);
  if (!candidates.length) return null;

  // Hard same-string lock for Hammer-on, Pull-off, and Slide when reachable on the previous string
  if (opts.sameStringHint && prevPos) {
    const sameStr = candidates.find((c) => c.s === prevPos.s);
    if (sameStr) return sameStr;
  }

  let best = candidates[0];
  let bestScore = Infinity;

  for (const c of candidates) {
    let cost = staticPositionCost(c, region, opts.brightness);

    if (prevPos) {
      cost += transitionCost(prevPos, c, false);
    } else if (region === 'auto') {
      // Initial anchor: comfortable middle-low position (frets 3..9)
      cost += Math.abs(c.f - 6) * 0.9;
    }

    // Gentle gravity toward the recent phrase hand-anchor fret so a single high note doesn't strand the hand
    if (region === 'auto' && typeof opts.handAnchorFret === 'number' && c.f > 0) {
      const distAnchor = Math.abs(c.f - opts.handAnchorFret);
      if (distAnchor > 4) {
        cost += (distAnchor - 4) * 0.7;
      }
    }

    if (cost < bestScore) {
      bestScore = cost;
      best = c;
    }
  }

  return best;
}

const SAME_STRING_TECHS = new Set(['h', 'p', '/', '\\']);

/**
 * Global Viterbi Dynamic-Programming Fretboard Optimizer:
 * Re-optimizes every single-note beat in a recorded TAB phrase simultaneously
 * to discover the globally optimal human fingering (eliminating greedy drift
 * and keeping Hammer-ons, Pull-offs & Slides locked on the same string!).
 */
export function optimizeTabFingeringViterbi(
  beats: readonly StudyBeat[],
  opts: {
    region?: NeckRegionId;
    lockedString?: number | null;
    tuning?: TuningDef;
  } = {}
): StudyBeat[] {
  const region = opts.region ?? 'auto';
  const lockedString = opts.lockedString ?? null;
  const tuning = opts.tuning ?? TUNINGS.standard;

  // Identify single-note beat indices that participate in Viterbi optimization
  const singleIndices: number[] = [];
  const candidateLists: MappedFretPosition[][] = [];
  const legatoFlags: boolean[] = [];

  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    if (!b.notes || b.notes.length !== 1) continue;
    const n = b.notes[0];
    const sIdx = Math.max(0, Math.min(5, n.s - 1));
    const midi = tuning.midi[sIdx] + n.f;
    const cands = getAllCandidatesForMidi(midi, tuning, lockedString);
    if (!cands.length) continue;
    singleIndices.push(i);
    candidateLists.push(cands);
    legatoFlags.push(SAME_STRING_TECHS.has(b.tech || ''));
  }

  if (singleIndices.length < 2) {
    // Still optimize a single note if it's on an absurd fret
    if (singleIndices.length === 1) {
      const idx = singleIndices[0];
      const n = beats[idx].notes[0];
      const midi = tuning.midi[Math.max(0, Math.min(5, n.s - 1))] + n.f;
      const best = mapMidiToFret(midi, region, null, tuning, { lockedString });
      if (best) {
        return beats.map((b, i) => (i === idx ? { ...b, notes: [best] } : b));
      }
    }
    return [...beats];
  }

  const T = singleIndices.length;
  const dp: number[][] = [];
  const back: number[][] = [];

  // Initialize t = 0
  dp[0] = candidateLists[0].map((c) => staticPositionCost(c, region));
  back[0] = candidateLists[0].map(() => -1);

  // Viterbi forward pass
  for (let t = 1; t < T; t++) {
    const curCands = candidateLists[t];
    const prevCands = candidateLists[t - 1];
    const isLegato = legatoFlags[t] && singleIndices[t] === singleIndices[t - 1] + 1;

    dp[t] = new Array(curCands.length).fill(Infinity);
    back[t] = new Array(curCands.length).fill(0);

    for (let j = 0; j < curCands.length; j++) {
      const emit = staticPositionCost(curCands[j], region);
      let bestCost = Infinity;
      let bestPrev = 0;

      for (let p = 0; p < prevCands.length; p++) {
        const trans = transitionCost(prevCands[p], curCands[j], isLegato);
        const total = dp[t - 1][p] + trans + emit;
        if (total < bestCost) {
          bestCost = total;
          bestPrev = p;
        }
      }

      dp[t][j] = bestCost;
      back[t][j] = bestPrev;
    }
  }

  // Backtrack optimal path
  let lastBest = 0;
  let lastMin = Infinity;
  for (let j = 0; j < dp[T - 1].length; j++) {
    if (dp[T - 1][j] < lastMin) {
      lastMin = dp[T - 1][j];
      lastBest = j;
    }
  }

  const chosen = new Array<MappedFretPosition>(T);
  let ptr = lastBest;
  for (let t = T - 1; t >= 0; t--) {
    chosen[t] = candidateLists[t][ptr];
    ptr = back[t][ptr];
  }

  const out = beats.map((b) => ({ ...b, notes: b.notes.map((n) => ({ ...n })) }));
  for (let t = 0; t < T; t++) {
    const idx = singleIndices[t];
    out[idx] = { ...out[idx], notes: [chosen[t]] };
  }
  return out;
}

/**
 * Quantizes an elapsed duration (ms) at a given BPM into a standard TAB beat duration.
 */
export function quantizeDuration(elapsedMs: number, bpm: number): '1' | '2' | '4' | '8' | '16' {
  const qMs = 60000 / Math.max(40, bpm);
  const ratio = elapsedMs / qMs;
  if (ratio >= 3.0) return '1';
  if (ratio >= 1.5) return '2';
  if (ratio >= 0.75) return '4';
  if (ratio >= 0.37) return '8';
  return '16';
}
