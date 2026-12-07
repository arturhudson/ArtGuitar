// ============================================================================
// ARTGUITAR 3.0 — Symmetric Arpeggio Cycles & Triad Pairs in the Same Region
// Inspired by "Spice Up Your Min7 Arpeggios in b3rds" (Outside / Fusion / Shred)
//
// Features:
//   - All 12 keys (rootPc 0..11)
//   - 6 chord qualities: m7, Maj7, 7, m7b5, major (triad), minor (triad)
//   - 5 cycle movements:
//       * minor_thirds (b3rds: +3st -> Am7 -> Cm7 -> Ebm7 -> Gbm7)
//       * major_thirds (M3rds: +4st -> Coltrane symmetry)
//       * whole_tones  (2M:    +2st -> Whole-tone outside climb)
//       * fourths      (4J:    +5st -> Jazz/Fusion cycle of 4ths)
//       * triad_pairs  (2 adjacent triads with 0 shared notes)
//   - 3 fixed fretboard regions: low (4-9), mid (7-12), high (10-15)
//   - 3 clickable pedagogical steps:
//       * Step 1: Base arpeggio isolated in the region
//       * Step 2: Same physical shape shifting horizontally up the neck
//       * Step 3: ALL arpeggios stacked IN THE SAME REGION (zero hand shift!)
//   - Melodic contour in Step 3:
//       * 'alternating' (DEFAULT: Sobe/Desce — up 1st, down 2nd, up 3rd, down 4th + resolution!)
//       * 'ascending'   (Sempre Ascendente + resolution)
// ============================================================================

import { mod12, spellPitchClass, type PitchClass } from './notes';
import { TUNINGS, getFretMidi, type TuningDef } from './tunings';
import { CHORD_QUALITIES, formatChordSymbol, type ChordQualityId } from './voicings';
import type { StudyBeat } from './arpeggioMixer';

export type CycleQualityId = 'm7' | 'Maj7' | '7' | 'm7b5' | 'Maj' | 'm';
export type CycleMovementId = 'minor_thirds' | 'major_thirds' | 'whole_tones' | 'fourths' | 'triad_pairs';
export type CycleRegionId = 'low' | 'mid' | 'high';
export type CycleStepMode = 1 | 2 | 3;
export type CycleContourMode = 'alternating' | 'ascending';

export interface CycleRegionSpec {
  id: CycleRegionId;
  label: string;
  minFret: number;
  maxFret: number;
}

export const CYCLE_REGIONS: readonly CycleRegionSpec[] = [
  { id: 'low', label: 'Casas 4–9', minFret: 4, maxFret: 9 },
  { id: 'mid', label: 'Casas 7–12', minFret: 7, maxFret: 12 },
  { id: 'high', label: 'Casas 10–15', minFret: 10, maxFret: 15 },
];

export const CYCLE_QUALITIES: readonly { id: CycleQualityId; label: string }[] = [
  { id: 'm7', label: 'm7 (Menor 7)' },
  { id: 'Maj7', label: 'Maj7 (Maior 7M)' },
  { id: '7', label: '7 (Dominante)' },
  { id: 'm7b5', label: 'm7b5 (Meio-Dim)' },
  { id: 'Maj', label: 'Tríade Maior' },
  { id: 'm', label: 'Tríade Menor' },
];

export const CYCLE_MOVEMENTS: readonly {
  id: CycleMovementId;
  label: string;
  shortLabel: string;
  vibe: string;
}[] = [
  {
    id: 'minor_thirds',
    label: 'Terças Menores (b3rds • +3st)',
    shortLabel: 'b3rds',
    vibe: 'Simetria Diminuta / Outside moderno (ex.: Am7 → Cm7 → Ebm7 → Gbm7)',
  },
  {
    id: 'major_thirds',
    label: 'Terças Maiores (M3rds • +4st)',
    shortLabel: 'M3rds',
    vibe: 'Simetria Aumentada / Coltrane Changes (ex.: Am7 → C#m7 → Fm7)',
  },
  {
    id: 'whole_tones',
    label: 'Tons Inteiros (2M • +2st)',
    shortLabel: '2M',
    vibe: 'Subida cromática de tons inteiros — tensão suspensa / Fusion',
  },
  {
    id: 'fourths',
    label: 'Ciclo de Quartas (4J • +5st)',
    shortLabel: '4J',
    vibe: 'Encadeamento Jazz / Fusion natural em quartas justas',
  },
  {
    id: 'triad_pairs',
    label: 'Triad Pairs (Par de Tríades)',
    shortLabel: 'Triad Pairs',
    vibe: '2 tríades adjacentes sem notas em comum — som moderno de Fusion/Shred',
  },
];

export const CYCLE_SLOT_COLORS = ['#e07b42', '#2dd4bf', '#38bdf8', '#c084fc'] as const;

export interface CycleChordDef {
  index: number;
  rootPc: PitchClass;
  quality: ChordQualityId;
  symbol: string;
  color: string;
  pitchClasses: PitchClass[];
  noteNames: string[];
}

export interface CycleFretNote {
  s: number; // 0=1ª(e) .. 5=6ª(E)
  f: number;
  midi: number;
  pc: PitchClass;
  noteName: string;
  intervalLabel: string;
  chordIndex: number;
  chordSymbol: string;
  color: string;
  isRoot: boolean;
  isResolution?: boolean;
}

export interface CycleStudyResult {
  title: string;
  subtitle: string;
  step: CycleStepMode;
  contour: CycleContourMode;
  region: CycleRegionSpec;
  chords: CycleChordDef[];
  /** Playable note sequence in exact chronological order */
  sequence: CycleFretNote[];
  /** StudyBeat[] ready for Karplus-Strong, Maestro (ms) and Tab Studio / GP8 */
  beats: StudyBeat[];
  /** All unique fretboard positions grouped by chord for visual overlay */
  positionsByChord: CycleFretNote[][];
  recommendedBpm: number;
}

const INTERVAL_NAMES: Record<number, string> = {
  0: '1',
  1: 'b2',
  2: '2',
  3: 'b3',
  4: '3',
  5: '4',
  6: 'b5',
  7: '5',
  8: '#5',
  9: '6',
  10: 'b7',
  11: '7',
};

function makeChordDef(
  index: number,
  rootPc: PitchClass,
  quality: ChordQualityId,
  preferFlat: boolean
): CycleChordDef {
  const q = CHORD_QUALITIES[quality];
  const pcs = q.intervals.map((iv) => mod12(rootPc + iv) as PitchClass);
  return {
    index,
    rootPc,
    quality,
    symbol: formatChordSymbol(rootPc, quality, preferFlat),
    color: CYCLE_SLOT_COLORS[index % CYCLE_SLOT_COLORS.length],
    pitchClasses: pcs,
    noteNames: pcs.map((pc) => spellPitchClass(pc, preferFlat)),
  };
}

/** Builds the sequence of chords for the chosen cycle movement. */
export function buildCycleChords(
  rootPc: PitchClass,
  quality: CycleQualityId,
  movement: CycleMovementId
): CycleChordDef[] {
  const preferFlat = movement === 'minor_thirds' || movement === 'fourths' || [1, 3, 5, 8, 10].includes(rootPc);

  if (movement === 'minor_thirds') {
    return [0, 3, 6, 9].map((semi, idx) =>
      makeChordDef(idx, mod12(rootPc + semi) as PitchClass, quality, preferFlat)
    );
  }
  if (movement === 'major_thirds') {
    return [0, 4, 8].map((semi, idx) =>
      makeChordDef(idx, mod12(rootPc + semi) as PitchClass, quality, false)
    );
  }
  if (movement === 'whole_tones') {
    return [0, 2, 4, 6].map((semi, idx) =>
      makeChordDef(idx, mod12(rootPc + semi) as PitchClass, quality, false)
    );
  }
  if (movement === 'fourths') {
    return [0, 5, 10, 3].map((semi, idx) =>
      makeChordDef(idx, mod12(rootPc + semi) as PitchClass, quality, true)
    );
  }

  // Triad Pairs (2 adjacent triads with 0 shared notes!)
  if (quality === 'm' || quality === 'm7') {
    // Dorian / Aeolian pair: Im + bVII (e.g. Am + G -> A-C-E + G-B-D, 0 shared notes)
    return [
      makeChordDef(0, rootPc, 'm', preferFlat),
      makeChordDef(1, mod12(rootPc + 10) as PitchClass, 'Maj', preferFlat),
    ];
  }
  if (quality === 'Maj' || quality === 'Maj7') {
    // Lydian pair: I + II (e.g. C + D -> C-E-G + D-F#-A, 0 shared notes)
    return [
      makeChordDef(0, rootPc, 'Maj', false),
      makeChordDef(1, mod12(rootPc + 2) as PitchClass, 'Maj', false),
    ];
  }
  if (quality === '7') {
    // Mixolydian pair: I + bVII (e.g. A + G -> A-C#-E + G-B-D, 0 shared notes)
    return [
      makeChordDef(0, rootPc, 'Maj', preferFlat),
      makeChordDef(1, mod12(rootPc + 10) as PitchClass, 'Maj', preferFlat),
    ];
  }
  // m7b5 -> Locrian / Altered pair: bII + bIIIm (e.g. Bb + Cm on A, 0 shared notes)
  return [
    makeChordDef(0, mod12(rootPc + 1) as PitchClass, 'Maj', true),
    makeChordDef(1, mod12(rootPc + 3) as PitchClass, 'm', true),
  ];
}

/**
 * Collects clean, playable arpeggio positions for a single chord strictly inside
 * [minFret, maxFret], ordered ascending by MIDI pitch (at most 2 notes per string
 * and deduplicated by MIDI pitch so there are zero awkward unison jumps!).
 */
function collectChordNotesInRegion(
  chord: CycleChordDef,
  minFret: number,
  maxFret: number,
  tuning: TuningDef = TUNINGS.standard
): CycleFretNote[] {
  const pcSet = new Set(chord.pitchClasses);
  const preferFlat = chord.symbol.includes('b');
  const seenMidi = new Set<number>();
  const out: CycleFretNote[] = [];

  // Iterate strings from 6th (s=5) to 1st (s=0)
  for (let s = 5; s >= 0; s--) {
    let perString = 0;
    for (let f = minFret; f <= maxFret; f++) {
      const midi = getFretMidi(tuning, s, f);
      const pc = mod12(midi) as PitchClass;
      if (!pcSet.has(pc)) continue;
      if (seenMidi.has(midi)) continue;
      if (perString >= 2) break;
      seenMidi.add(midi);
      perString++;
      const semiFromRoot = mod12(pc - chord.rootPc);
      out.push({
        s,
        f,
        midi,
        pc,
        noteName: spellPitchClass(pc, preferFlat),
        intervalLabel: INTERVAL_NAMES[semiFromRoot] ?? '1',
        chordIndex: chord.index,
        chordSymbol: chord.symbol,
        color: chord.color,
        isRoot: pc === chord.rootPc,
      });
    }
  }

  out.sort((a, b) => a.midi - b.midi);
  return out;
}

/** Selects a clean musical slice of 6–8 notes from a chord's region positions. */
function sliceMusicalArpeggio(notes: CycleFretNote[], maxNotes = 8): CycleFretNote[] {
  if (notes.length <= maxNotes) return [...notes];
  // Prefer starting on the lowest root if available within the first 4 notes
  const rootIdx = notes.findIndex((n, i) => n.isRoot && i <= 3);
  const start = rootIdx >= 0 ? rootIdx : 0;
  return notes.slice(start, start + maxNotes);
}

/** Finds a clean final resolution note (root of base chord) inside [minFret, maxFret]. */
function pickResolutionNote(
  baseChord: CycleChordDef,
  basePositions: CycleFretNote[],
  lastMidi: number
): CycleFretNote {
  const roots = basePositions.filter((n) => n.isRoot);
  const pool = roots.length > 0 ? roots : basePositions;
  let best = pool[0];
  let bestDist = Infinity;
  for (const cand of pool) {
    const d = Math.abs(cand.midi - lastMidi);
    if (d < bestDist && d > 0) {
      bestDist = d;
      best = cand;
    }
  }
  return {
    ...best,
    isResolution: true,
    chordIndex: 0,
    chordSymbol: `${baseChord.symbol} (Resolução)`,
    color: baseChord.color,
  };
}

export function generateArpeggioCycleStudy(opts: {
  rootPc: PitchClass;
  quality: CycleQualityId;
  movement: CycleMovementId;
  regionId: CycleRegionId;
  step: CycleStepMode;
  contour?: CycleContourMode;
  tuning?: TuningDef;
}): CycleStudyResult {
  const tuning = opts.tuning ?? TUNINGS.standard;
  const contour: CycleContourMode = opts.contour ?? 'alternating';
  const region = CYCLE_REGIONS.find((r) => r.id === opts.regionId) ?? CYCLE_REGIONS[0];
  const chords = buildCycleChords(opts.rootPc, opts.quality, opts.movement);
  const baseChord = chords[0];
  const moveSpec = CYCLE_MOVEMENTS.find((m) => m.id === opts.movement) ?? CYCLE_MOVEMENTS[0];

  const sequence: CycleFretNote[] = [];
  const positionsByChord: CycleFretNote[][] = [];

  if (opts.step === 1) {
    // STEP 1: Isolated Base Arpeggio inside the fixed region (up + down + resolution)
    const raw = collectChordNotesInRegion(baseChord, region.minFret, region.maxFret, tuning);
    const up = sliceMusicalArpeggio(raw, 8);
    const down = [...up].slice(0, -1).reverse();
    sequence.push(...up, ...down);
    positionsByChord.push(up);
  } else if (opts.step === 2) {
    // STEP 2: Exact SAME physical shape moving horizontally up the neck!
    // Anchor the base shape low enough (frets 2..7) so shifting up +9 frets stays <= fret 18
    const anchorMin = opts.movement === 'minor_thirds' ? 2 : 3;
    const anchorMax = anchorMin + 5;
    const baseShapeRaw = collectChordNotesInRegion(baseChord, anchorMin, anchorMax, tuning);
    const baseShape = sliceMusicalArpeggio(baseShapeRaw, 6);

    chords.forEach((ch, idx) => {
      const shift = mod12(ch.rootPc - baseChord.rootPc);
      // Keep shift positive and ergonomic (wrap if > 10 for Triad Pairs bVII)
      const fretShift = shift > 9 ? shift - 12 : shift;
      const shifted: CycleFretNote[] = baseShape.map((n) => {
        const nf = Math.max(0, Math.min(22, n.f + fretShift));
        const nMidi = getFretMidi(tuning, n.s, nf);
        const npc = mod12(nMidi) as PitchClass;
        const semi = mod12(npc - ch.rootPc);
        return {
          s: n.s,
          f: nf,
          midi: nMidi,
          pc: npc,
          noteName: spellPitchClass(npc, ch.symbol.includes('b')),
          intervalLabel: INTERVAL_NAMES[semi] ?? n.intervalLabel,
          chordIndex: idx,
          chordSymbol: ch.symbol,
          color: ch.color,
          isRoot: npc === ch.rootPc,
        };
      });
      positionsByChord.push(shifted);
      if (contour === 'alternating' && idx % 2 === 1) {
        sequence.push(...[...shifted].reverse());
      } else {
        sequence.push(...shifted);
      }
    });
  } else {
    // STEP 3: ALL arpeggios of the cycle stacked IN THE SAME REGION [minFret, maxFret]!
    const activeChords =
      opts.movement === 'triad_pairs'
        ? [chords[0], chords[1], chords[0], chords[1]] // 4-bar alternating pair climb/descent
        : chords;

    const perChordCache = new Map<number, CycleFretNote[]>();
    chords.forEach((ch) => {
      const raw = collectChordNotesInRegion(ch, region.minFret, region.maxFret, tuning);
      const sliced = sliceMusicalArpeggio(raw, 7);
      perChordCache.set(ch.index, sliced);
      positionsByChord.push(sliced);
    });

    activeChords.forEach((ch, stepIdx) => {
      const notes = perChordCache.get(ch.index) ?? [];
      if (contour === 'alternating' && stepIdx % 2 === 1) {
        sequence.push(...[...notes].reverse());
      } else {
        sequence.push(...notes);
      }
    });

    // Final musical resolution note back to the base chord root inside the same region!
    const basePos = perChordCache.get(0) ?? [];
    if (basePos.length > 0 && sequence.length > 0) {
      sequence.push(pickResolutionNote(baseChord, basePos, sequence[sequence.length - 1].midi));
    }
  }

  // Convert chronological sequence into StudyBeat[] for Audio, TAB, Maestro & GP8
  const beats: StudyBeat[] = sequence.map((n, idx) => {
    const isLast = idx === sequence.length - 1;
    return {
      notes: [{ s: n.s + 1, f: n.f }],
      dur: isLast || n.isResolution ? '2' : '8',
      tech: isLast ? '~' : '',
    };
  });

  const chainLabel = chords.map((c) => c.symbol).join(' → ');
  const stepNames: Record<CycleStepMode, string> = {
    1: `Passo 1: Arpejo Base (${baseChord.symbol}) em ${region.label}`,
    2: `Passo 2: Mesmo Shape Horizontal (${chainLabel})`,
    3: `Passo 3: Ciclo na Mesma Região (${chainLabel} • ${region.label})`,
  };

  return {
    title: stepNames[opts.step],
    subtitle: `${moveSpec.label} • Contorno: ${contour === 'alternating' ? 'Alternado (Sobe/Desce)' : 'Sempre Ascendente'}`,
    step: opts.step,
    contour,
    region,
    chords,
    sequence,
    beats,
    positionsByChord,
    recommendedBpm: opts.step === 1 ? 84 : opts.step === 2 ? 92 : 100,
  };
}
