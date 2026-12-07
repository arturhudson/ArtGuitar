// ============================================================================
// GUITAR ATELIER PRO — Chord Definitions & Playable Guitar Voicings Engine
// Generates real playable voicings: CAGED/Full, Close Triads (3 string sets),
// Shell Chords (1-3-7 on 6th/5th string), and Drop 2 (4 inversions).
// ============================================================================

import { getRootSpec, mod12, parseFormula, spellDegree, type DegreeDef, type PitchClass } from './notes';
import { MAX_FRET, getFretMidi, type TuningDef } from './tunings';

export type ChordQualityId =
  | 'Maj'
  | 'm'
  | 'dim'
  | 'aug'
  | 'sus2'
  | 'sus4'
  | 'Maj7'
  | 'm7'
  | '7'
  | 'm7b5'
  | 'dim7'
  | 'mMaj7'
  | 'Maj7#5'
  | '6'
  | 'm6'
  | 'add9'
  | 'Maj9'
  | 'm9'
  | '9'
  | '7b9'
  | '7#11'
  | 'Maj7#11';

export interface ChordQualityDef {
  id: ChordQualityId;
  symbol: string;
  name: string;
  formula: string;
  degrees: readonly DegreeDef[];
  intervals: readonly number[];
  isMinorType: boolean;
  category: 'triad' | 'tetrad' | 'extended';
}

interface RawChordQuality {
  id: ChordQualityId;
  symbol: string;
  name: string;
  formula: string;
  isMinorType: boolean;
  category: 'triad' | 'tetrad' | 'extended';
}

const RAW_CHORDS: readonly RawChordQuality[] = [
  { id: 'Maj',     symbol: '',        name: 'Tríade Maior',             formula: '1 3 5',          isMinorType: false, category: 'triad' },
  { id: 'm',       symbol: 'm',       name: 'Tríade Menor',             formula: '1 b3 5',         isMinorType: true,  category: 'triad' },
  { id: 'dim',     symbol: '°',       name: 'Tríade Diminuta',          formula: '1 b3 b5',        isMinorType: true,  category: 'triad' },
  { id: 'aug',     symbol: '+',       name: 'Tríade Aumentada',         formula: '1 3 #5',         isMinorType: false, category: 'triad' },
  { id: 'sus2',    symbol: 'sus2',    name: 'Suspenso 2',               formula: '1 2 5',          isMinorType: false, category: 'triad' },
  { id: 'sus4',    symbol: 'sus4',    name: 'Suspenso 4',               formula: '1 4 5',          isMinorType: false, category: 'triad' },
  { id: 'Maj7',    symbol: 'maj7',    name: 'Maior com 7ª Maior',       formula: '1 3 5 7',        isMinorType: false, category: 'tetrad' },
  { id: 'm7',      symbol: 'm7',      name: 'Menor com 7ª Menor',       formula: '1 b3 5 b7',      isMinorType: true,  category: 'tetrad' },
  { id: '7',       symbol: '7',       name: 'Dominante 7',              formula: '1 3 5 b7',       isMinorType: false, category: 'tetrad' },
  { id: 'm7b5',    symbol: 'm7b5',    name: 'Meio-Diminuto (Ø)',        formula: '1 b3 b5 b7',     isMinorType: true,  category: 'tetrad' },
  { id: 'dim7',    symbol: '°7',      name: 'Diminuto Simétrico',       formula: '1 b3 b5 bb7',    isMinorType: true,  category: 'tetrad' },
  { id: 'mMaj7',   symbol: 'm(maj7)', name: 'Menor com 7ª Maior',       formula: '1 b3 5 7',       isMinorType: true,  category: 'tetrad' },
  { id: 'Maj7#5',  symbol: 'maj7#5',  name: 'Maior 7M Aumentado',       formula: '1 3 #5 7',       isMinorType: false, category: 'tetrad' },
  { id: '6',       symbol: '6',       name: 'Maior com 6ª',             formula: '1 3 5 6',        isMinorType: false, category: 'tetrad' },
  { id: 'm6',      symbol: 'm6',      name: 'Menor com 6ª Maior',       formula: '1 b3 5 6',       isMinorType: true,  category: 'tetrad' },
  { id: 'add9',    symbol: 'add9',    name: 'Maior add9',               formula: '1 2 3 5',        isMinorType: false, category: 'extended' },
  { id: 'Maj9',    symbol: 'maj9',    name: 'Estendido Maj9',           formula: '1 2 3 5 7',      isMinorType: false, category: 'extended' },
  { id: 'm9',      symbol: 'm9',      name: 'Estendido Menor 9',        formula: '1 2 b3 5 b7',    isMinorType: true,  category: 'extended' },
  { id: '9',       symbol: '9',       name: 'Dominante 9',              formula: '1 2 3 5 b7',     isMinorType: false, category: 'extended' },
  { id: '7b9',     symbol: '7(b9)',   name: 'Dominante b9',             formula: '1 b2 3 5 b7',    isMinorType: false, category: 'extended' },
  { id: '7#11',    symbol: '7#11',    name: 'Lídio Dominante (7#11)',   formula: '1 3 #4 5 b7',    isMinorType: false, category: 'extended' },
  { id: 'Maj7#11', symbol: 'maj7#11', name: 'Lídio (Maj7#11)',          formula: '1 3 #4 5 7',     isMinorType: false, category: 'extended' },
];

export const CHORD_QUALITIES = Object.fromEntries(
  RAW_CHORDS.map((c) => {
    const degrees = parseFormula(c.formula);
    return [c.id, { ...c, degrees, intervals: degrees.map((d) => d.semi) }];
  })
) as unknown as Record<ChordQualityId, ChordQualityDef>;

export const CHORD_QUALITY_LIST: readonly ChordQualityDef[] = Object.values(CHORD_QUALITIES);

export function formatChordSymbol(rootPc: PitchClass, qualityId: ChordQualityId, forceFlat?: boolean): string {
  const def = CHORD_QUALITIES[qualityId] ?? CHORD_QUALITIES.Maj;
  const spec = getRootSpec(rootPc, forceFlat ?? def.isMinorType);
  return `${spec.name}${def.symbol}`;
}

export function getChordToneNames(rootPc: PitchClass, qualityId: ChordQualityId): string[] {
  const def = CHORD_QUALITIES[qualityId] ?? CHORD_QUALITIES.Maj;
  const spec = getRootSpec(rootPc, def.isMinorType);
  return def.degrees.map((d) => spellDegree(spec, d));
}

export type VoicingFamily = 'caged' | 'triad' | 'shell' | 'drop2' | 'drop3';

export interface GuitarVoicing {
  id: string;
  family: VoicingFamily;
  label: string;
  frets: readonly [number, number, number, number, number, number]; // index 0 = 6th string (low E) .. 5 = 1st string (high e); -1 = muted
  midis: readonly number[];
  rootStrings: readonly number[]; // indices in 0..5 (low-to-high)
  minFret: number;
  maxFret: number;
}

// Standard-tuning movable templates (low E -> high e, relative to root fret on anchor string)
interface MovableTemplate {
  label: string;
  anchorStrLowIdx: number; // 0 = 6th string (low E), 1 = 5th string (A), 2 = 4th string (D)
  offsets: readonly [number, number, number, number, number, number]; // null/NaN -> -99 means muted
}

const M = -99; // muted string sentinel

const CAGED_TEMPLATES: Partial<Record<ChordQualityId, readonly MovableTemplate[]>> = {
  Maj: [
    { label: 'Forma E (6ª Corda)', anchorStrLowIdx: 0, offsets: [0, 2, 2, 1, 0, 0] },
    { label: 'Forma A (5ª Corda)', anchorStrLowIdx: 1, offsets: [M, 0, 2, 2, 2, 0] },
    { label: 'Forma C (5ª Corda)', anchorStrLowIdx: 1, offsets: [M, 0, -1, -3, -2, -3] },
    { label: 'Forma D (4ª Corda)', anchorStrLowIdx: 2, offsets: [M, M, 0, 2, 3, 2] },
  ],
  m: [
    { label: 'Forma Em (6ª Corda)', anchorStrLowIdx: 0, offsets: [0, 2, 2, 0, 0, 0] },
    { label: 'Forma Am (5ª Corda)', anchorStrLowIdx: 1, offsets: [M, 0, 2, 2, 1, 0] },
    { label: 'Forma Dm (4ª Corda)', anchorStrLowIdx: 2, offsets: [M, M, 0, 2, 3, 1] },
  ],
  dim: [
    { label: 'Diminuta (5ª Corda)', anchorStrLowIdx: 1, offsets: [M, 0, 1, 2, 1, M] },
    { label: 'Diminuta (6ª Corda)', anchorStrLowIdx: 0, offsets: [0, 1, 2, 0, M, M] },
  ],
  aug: [
    { label: 'Aumentada (5ª Corda)', anchorStrLowIdx: 1, offsets: [M, 0, 3, 2, 2, M] },
    { label: 'Aumentada (6ª Corda)', anchorStrLowIdx: 0, offsets: [0, 3, 2, 1, 1, M] },
  ],
  sus2: [
    { label: 'Sus2 (5ª Corda)', anchorStrLowIdx: 1, offsets: [M, 0, 2, 2, 0, 0] },
    { label: 'Sus2 (4ª Corda)', anchorStrLowIdx: 2, offsets: [M, M, 0, 2, 3, 0] },
  ],
  sus4: [
    { label: 'Sus4 (5ª Corda)', anchorStrLowIdx: 1, offsets: [M, 0, 2, 2, 3, 0] },
    { label: 'Sus4 (6ª Corda)', anchorStrLowIdx: 0, offsets: [0, 2, 2, 2, 0, 0] },
  ],
  Maj7: [
    { label: 'Maj7 (6ª Corda)', anchorStrLowIdx: 0, offsets: [0, M, 1, 1, 0, M] },
    { label: 'Maj7 (5ª Corda)', anchorStrLowIdx: 1, offsets: [M, 0, 2, 1, 2, 0] },
    { label: 'Maj7 (4ª Corda)', anchorStrLowIdx: 2, offsets: [M, M, 0, 2, 2, 2] },
  ],
  m7: [
    { label: 'm7 (6ª Corda)', anchorStrLowIdx: 0, offsets: [0, 2, 0, 0, 0, 0] },
    { label: 'm7 (5ª Corda)', anchorStrLowIdx: 1, offsets: [M, 0, 2, 0, 1, 0] },
    { label: 'm7 (4ª Corda)', anchorStrLowIdx: 2, offsets: [M, M, 0, 2, 1, 1] },
  ],
  '7': [
    { label: 'Dom 7 (6ª Corda)', anchorStrLowIdx: 0, offsets: [0, 2, 0, 1, 0, 0] },
    { label: 'Dom 7 (5ª Corda)', anchorStrLowIdx: 1, offsets: [M, 0, 2, 0, 2, 0] },
    { label: 'Dom 7 (4ª Corda)', anchorStrLowIdx: 2, offsets: [M, M, 0, 2, 1, 2] },
  ],
  m7b5: [
    { label: 'm7b5 (6ª Corda)', anchorStrLowIdx: 0, offsets: [0, M, 0, 0, -1, M] },
    { label: 'm7b5 (5ª Corda)', anchorStrLowIdx: 1, offsets: [M, 0, 1, 0, 1, M] },
    { label: 'm7b5 (4ª Corda)', anchorStrLowIdx: 2, offsets: [M, M, 0, 1, 1, 1] },
  ],
  dim7: [
    { label: '°7 (6ª Corda)', anchorStrLowIdx: 0, offsets: [0, M, -1, 0, -1, M] },
    { label: '°7 (5ª Corda)', anchorStrLowIdx: 1, offsets: [M, 0, 1, -1, 1, M] },
    { label: '°7 (4ª Corda)', anchorStrLowIdx: 2, offsets: [M, M, 0, 1, 0, 1] },
  ],
  mMaj7: [
    { label: 'm(maj7) (5ª Corda)', anchorStrLowIdx: 1, offsets: [M, 0, 2, 1, 1, 0] },
    { label: 'm(maj7) (6ª Corda)', anchorStrLowIdx: 0, offsets: [0, M, 1, 0, 0, M] },
  ],
  'Maj7#5': [
    { label: 'Maj7#5 (5ª Corda)', anchorStrLowIdx: 1, offsets: [M, 0, 3, 1, 2, M] },
    { label: 'Maj7#5 (6ª Corda)', anchorStrLowIdx: 0, offsets: [0, M, 1, 1, 1, M] },
  ],
  '6': [
    { label: '6 (6ª Corda)', anchorStrLowIdx: 0, offsets: [0, M, -1, 1, 0, M] },
    { label: '6 (5ª Corda)', anchorStrLowIdx: 1, offsets: [M, 0, 2, 2, 2, 2] },
  ],
  m6: [
    { label: 'm6 (6ª Corda)', anchorStrLowIdx: 0, offsets: [0, M, -1, 0, 0, M] },
    { label: 'm6 (5ª Corda)', anchorStrLowIdx: 1, offsets: [M, 0, 2, -1, 1, 2] },
  ],
  add9: [
    { label: 'add9 (5ª Corda)', anchorStrLowIdx: 1, offsets: [M, 0, 2, 4, 2, 0] },
    { label: 'add9 (6ª Corda)', anchorStrLowIdx: 0, offsets: [0, 2, 4, 1, 0, 0] },
  ],
  Maj9: [
    { label: 'Maj9 (5ª Corda)', anchorStrLowIdx: 1, offsets: [M, 0, -1, 1, 0, M] },
    { label: 'Maj9 (6ª Corda)', anchorStrLowIdx: 0, offsets: [0, M, 1, 1, 0, 2] },
  ],
  m9: [
    { label: 'm9 (5ª Corda)', anchorStrLowIdx: 1, offsets: [M, 0, -2, 0, 0, M] },
    { label: 'm9 (6ª Corda)', anchorStrLowIdx: 0, offsets: [0, M, 0, 0, 0, 2] },
  ],
  '9': [
    { label: 'Dom 9 (5ª Corda)', anchorStrLowIdx: 1, offsets: [M, 0, -1, 0, 0, 0] },
    { label: 'Dom 9 (6ª Corda)', anchorStrLowIdx: 0, offsets: [0, M, 0, 1, 0, 2] },
  ],
  '7b9': [
    { label: '7(b9) (5ª Corda)', anchorStrLowIdx: 1, offsets: [M, 0, -1, 0, -1, M] },
  ],
  '7#11': [
    { label: '7#11 (6ª Corda)', anchorStrLowIdx: 0, offsets: [0, M, 0, 1, -1, M] },
    { label: '7#11 (5ª Corda)', anchorStrLowIdx: 1, offsets: [M, 0, 1, 0, 2, M] },
  ],
  'Maj7#11': [
    { label: 'Maj7#11 (6ª Corda)', anchorStrLowIdx: 0, offsets: [0, M, 1, 1, -1, M] },
    { label: 'Maj7#11 (5ª Corda)', anchorStrLowIdx: 1, offsets: [M, 0, 1, 1, 2, M] },
  ],
};

function makeVoicingFromFrets(
  id: string,
  family: VoicingFamily,
  label: string,
  fretsLowToHigh: [number, number, number, number, number, number],
  tuning: TuningDef,
  rootPc: PitchClass
): GuitarVoicing | null {
  const played = fretsLowToHigh.filter((f) => f >= 0);
  if (played.length < 3) return null;
  if (played.some((f) => f < 0 || f > MAX_FRET)) return null;

  const fretted = played.filter((f) => f > 0);
  const minFret = fretted.length ? Math.min(...fretted) : 0;
  const maxFret = fretted.length ? Math.max(...fretted) : 0;
  if (fretted.length && maxFret - minFret > 5) return null;

  const midis: number[] = [];
  const rootStrings: number[] = [];
  for (let lowIdx = 0; lowIdx < 6; lowIdx++) {
    const f = fretsLowToHigh[lowIdx];
    if (f < 0) continue;
    const highIdx = 5 - lowIdx; // convert low-to-high index into tuning.midi index (0=high e .. 5=low E)
    const m = getFretMidi(tuning, highIdx, f);
    midis.push(m);
    if (mod12(m) === rootPc) rootStrings.push(lowIdx);
  }

  return { id, family, label, frets: fretsLowToHigh, midis, rootStrings, minFret, maxFret };
}

/**
 * Solves playable exact close-position 3-string triads & 4-string Drop-2 / Shell voicings
 * algorithmically for ANY tuning and ANY root!
 */
function solveSetVoicings(
  rootPc: PitchClass,
  targetPcs: readonly PitchClass[],
  stringLowIndices: readonly number[], // e.g. [3, 4, 5] for strings G-B-e
  family: VoicingFamily,
  baseLabel: string,
  tuning: TuningDef
): GuitarVoicing[] {
  const out: GuitarVoicing[] = [];
  const seenKey = new Set<string>();
  const n = stringLowIndices.length;

  // For each permutation/rotation (inversion) of targetPcs ordered low-to-high
  const rotations: PitchClass[][] = [];
  if (family === 'drop2' && targetPcs.length === 4) {
    // True Drop-2 voicings: take each closed inversion [a, b, c, d] and drop the 2nd from top (c) down an octave -> [c, a, b, d]
    for (let inv = 0; inv < 4; inv++) {
      const closed = [0, 1, 2, 3].map((k) => targetPcs[(inv + k) % 4]);
      rotations.push([closed[2], closed[0], closed[1], closed[3]]);
    }
  } else if (family === 'drop3' && targetPcs.length === 4) {
    // True Drop-3 voicings: take each closed inversion [a, b, c, d] and drop the 3rd from top (b) down an octave -> [b, a, c, d]
    for (let inv = 0; inv < 4; inv++) {
      const closed = [0, 1, 2, 3].map((k) => targetPcs[(inv + k) % 4]);
      rotations.push([closed[1], closed[0], closed[2], closed[3]]);
    }
  } else if (family === 'shell') {
    // Root on bass string, then 3rd & 7th (either [1, 7, 3] or [1, 3, 7])
    rotations.push([targetPcs[0], targetPcs[2], targetPcs[1]]);
    rotations.push([targetPcs[0], targetPcs[1], targetPcs[2]]);
  } else {
    // Triads: Fundamental [1,3,5], 1st inv [3,5,1], 2nd inv [5,1,3]
    for (let inv = 0; inv < n; inv++) {
      rotations.push(Array.from({ length: n }, (_, k) => targetPcs[(inv + k) % n]));
    }
  }

  const invNames = ['Fund.', '1ª Inv.', '2ª Inv.', '3ª Inv.'];

  rotations.forEach((order, rIdx) => {
    const bassLowIdx = stringLowIndices[0];
    const bassHighIdx = 5 - bassLowIdx;
    let bassFret = mod12(order[0] - tuning.midi[bassHighIdx]);

    for (const octAdd of [0, 12]) {
      const f0 = bassFret + octAdd;
      if (f0 > 15) continue;

      const frets: [number, number, number, number, number, number] = [-1, -1, -1, -1, -1, -1];
      frets[bassLowIdx] = f0;
      let prevMidi = getFretMidi(tuning, bassHighIdx, f0);
      let ok = true;

      for (let k = 1; k < n; k++) {
        const sLow = stringLowIndices[k];
        const sHigh = 5 - sLow;
        const openMidi = tuning.midi[sHigh];
        const wantPc = order[k];
        // Pick the closest ascending fret >= prevMidi within ergonomic window
        const maxDist = family === 'drop3' ? 5 : 4;
        let bestF = -1;
        let bestDist = 99;
        for (let f = 0; f <= MAX_FRET; f++) {
          const m = openMidi + f;
          if (mod12(m) !== wantPc || m <= prevMidi) continue;
          const dist = Math.abs(f - f0);
          if (dist <= maxDist && dist < bestDist) {
            bestDist = dist;
            bestF = f;
          }
        }
        if (bestF < 0) {
          ok = false;
          break;
        }
        frets[sLow] = bestF;
        prevMidi = openMidi + bestF;
      }

      if (!ok) continue;
      const key = frets.join(',');
      if (seenKey.has(key)) continue;
      seenKey.add(key);

      const lbl =
        family === 'shell'
          ? `${baseLabel} (${rIdx === 0 ? '1–7–3' : '1–3–7'})`
          : `${baseLabel} • ${invNames[rIdx] ?? `Pos ${rIdx + 1}`}`;
      const v = makeVoicingFromFrets(`${family}_${rIdx}_${key}`, family, lbl, frets, tuning, rootPc);
      if (v) {
        out.push(v);
        break; // keep lowest comfortable octave per inversion
      }
    }
  });

  return out;
}

export function generateChordVoicings(
  rootPc: PitchClass,
  qualityId: ChordQualityId,
  tuning: TuningDef
): GuitarVoicing[] {
  const def = CHORD_QUALITIES[qualityId] ?? CHORD_QUALITIES.Maj7;
  const voicings: GuitarVoicing[] = [];

  // 1. CAGED / Standard Full Shapes (only strictly exact on Standard-like intervals on top 5 strings; validated!)
  const templates = CAGED_TEMPLATES[qualityId] ?? [];
  const isStdLike =
    tuning.midi[4] - tuning.midi[5] === 5 &&
    tuning.midi[3] - tuning.midi[4] === 5 &&
    tuning.midi[2] - tuning.midi[3] === 5 &&
    tuning.midi[1] - tuning.midi[2] === 4 &&
    tuning.midi[0] - tuning.midi[1] === 5;

  if (isStdLike) {
    templates.forEach((tpl, idx) => {
      const anchorHighIdx = 5 - tpl.anchorStrLowIdx;
      let baseFret = mod12(rootPc - tuning.midi[anchorHighIdx]);
      const minOff = Math.min(...tpl.offsets.filter((o) => o !== M));
      if (baseFret + minOff < 0) baseFret += 12;
      const frets = tpl.offsets.map((o) => (o === M ? -1 : baseFret + o)) as [
        number,
        number,
        number,
        number,
        number,
        number,
      ];
      const v = makeVoicingFromFrets(`caged_${idx}`, 'caged', tpl.label, frets, tuning, rootPc);
      if (v) voicings.push(v);
    });
  }

  // 2. Triads (first 3 core tones: 1, 3/2/4, 5) on string sets 3-2-1 ([3,4,5]) and 4-3-2 ([2,3,4])
  const coreTriadPcs = def.intervals.slice(0, 3).map((iv) => mod12(rootPc + iv));
  if (coreTriadPcs.length === 3) {
    voicings.push(...solveSetVoicings(rootPc, coreTriadPcs, [3, 4, 5], 'triad', 'Tríade (3-2-1)', tuning));
    voicings.push(...solveSetVoicings(rootPc, coreTriadPcs, [2, 3, 4], 'triad', 'Tríade (4-3-2)', tuning));
  }

  // 3. Shell Chords (1 - 3 - 7) for tetrads & extended chords
  const thirdIv = def.intervals.find((iv) => iv === 3 || iv === 4);
  const seventhIv = def.intervals.find((iv) => iv === 9 || iv === 10 || iv === 11);
  if (thirdIv !== undefined && seventhIv !== undefined) {
    const shellPcs: PitchClass[] = [rootPc, mod12(rootPc + thirdIv), mod12(rootPc + seventhIv)];
    voicings.push(...solveSetVoicings(rootPc, shellPcs, [0, 2, 3], 'shell', 'Shell 6ª Corda', tuning));
    voicings.push(...solveSetVoicings(rootPc, shellPcs, [1, 2, 3], 'shell', 'Shell 5ª Corda', tuning));
  }

  // 4. Drop 2 Voicings (4-note chords on strings 4-3-2-1 and 5-4-3-2)
  const fifthIv = def.intervals.find((iv) => iv === 6 || iv === 7 || iv === 8);
  if (thirdIv !== undefined && fifthIv !== undefined && seventhIv !== undefined) {
    const tetradPcs: PitchClass[] = [
      rootPc,
      mod12(rootPc + thirdIv),
      mod12(rootPc + fifthIv),
      mod12(rootPc + seventhIv),
    ];
    voicings.push(...solveSetVoicings(rootPc, tetradPcs, [2, 3, 4, 5], 'drop2', 'Drop 2 (4-3-2-1)', tuning));
    voicings.push(...solveSetVoicings(rootPc, tetradPcs, [1, 2, 3, 4], 'drop2', 'Drop 2 (5-4-3-2)', tuning));

    // 5. Drop 3 Voicings (4-note chords skipping string 5 or string 4: 6-4-3-2 and 5-3-2-1)
    voicings.push(...solveSetVoicings(rootPc, tetradPcs, [0, 2, 3, 4], 'drop3', 'Drop 3 (6-4-3-2)', tuning));
    voicings.push(...solveSetVoicings(rootPc, tetradPcs, [1, 3, 4, 5], 'drop3', 'Drop 3 (5-3-2-1)', tuning));
  }

  return voicings;
}
