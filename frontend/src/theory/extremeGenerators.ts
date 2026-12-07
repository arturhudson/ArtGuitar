// ============================================================================
// ARTGUITAR OS — Sprint 3: Extreme Modern Guitar Language Generators (12 Keys)
//   1. String-Skipping Arpeggios & Micro-Tetrads (6->4->2 / 5->3->1, 1-5-3-7)
//   2. Pianistic Two-Hand Tapping (Left Hand vs. Right Hand Tap, 9 / 11 / 13)
//   3. Chromatic Enclosures (+1/-1, -1/+1, Diatonic+Chromatic around 1-3-5-7)
//      + 4-Act Solo Architecture Framework
// ============================================================================

import { mod12, spellPitchClass, type PitchClass } from './notes';
import { TUNINGS, getFretMidi, type TuningDef } from './tunings';
import { CHORD_QUALITIES, formatChordSymbol } from './voicings';
import type { StudyBeat } from './arpeggioMixer';

export type SkipQualityId = 'Maj' | 'm' | 'dim' | 'Maj7' | 'm7' | '7' | 'm7b5';
export type SkipStringSetId = '6_4_2' | '5_3_1';
export type TapExtensionId = 'Maj9' | 'm9' | 'm11' | '13' | 'add9';
export type EnclosureStyleId = 'above_below' | 'below_above' | 'diatonic_chromatic';

export interface ExtremeNote {
  s: number; // 0=1ª(e)..5=6ª(E)
  f: number;
  midi: number;
  pc: PitchClass;
  noteName: string;
  degreeLabel: string;
  hand: 'left' | 'tap';
  isTarget?: boolean;
}

export interface ExtremeStudyResult {
  title: string;
  subtitle: string;
  notes: ExtremeNote[];
  beats: StudyBeat[];
  recommendedBpm: number;
}

function findFretNear(tuning: TuningDef, s: number, targetPc: PitchClass, anchorFret: number, minF = 1, maxF = 22): number {
  let best: number = mod12(targetPc - tuning.midi[s]);
  let bestDist = Infinity;
  for (let f = minF; f <= maxF; f++) {
    if (mod12(tuning.midi[s] + f) === targetPc) {
      const d = Math.abs(f - anchorFret);
      if (d < bestDist) {
        bestDist = d;
        best = f;
      }
    }
  }
  return Math.max(minF, Math.min(maxF, best));
}

// ============================================================================
// 1. STRING-SKIPPING ARPEGGIOS & MICRO-TETRADS (6->4->2 or 5->3->1)
// ============================================================================
export function generateStringSkippingStudy(opts: {
  rootPc: PitchClass;
  quality: SkipQualityId;
  stringSet: SkipStringSetId;
  tuning?: TuningDef;
}): ExtremeStudyResult {
  const tuning = opts.tuning ?? TUNINGS.standard;
  const q = CHORD_QUALITIES[opts.quality] ?? CHORD_QUALITIES.m7;
  const sym = formatChordSymbol(opts.rootPc, opts.quality);
  const preferFlat = sym.includes('b');

  // 0-based string indices: 6_4_2 -> [5, 3, 1], 5_3_1 -> [4, 2, 0]
  const strs: [number, number, number] = opts.stringSet === '6_4_2' ? [5, 3, 1] : [4, 2, 0];
  const baseFret = Math.max(3, Math.min(12, mod12(opts.rootPc - tuning.midi[strs[0]]) || 12));

  const i3 = q.intervals[1] ?? 4;
  const i5 = q.intervals[2] ?? 7;
  const i7 = q.intervals[3]; // undefined for triads

  // Open string-skipping layout: 2 notes per skipped string!
  // Low string: 1 -> 5 | Mid string: 3 -> (7 or 1) | High string: 5 -> (3 or 7)
  const plan: { s: number; semi: number; deg: string }[] = i7 !== undefined
    ? [
        { s: strs[0], semi: 0, deg: '1' },
        { s: strs[0], semi: i5, deg: i5 === 6 ? 'b5' : '5' },
        { s: strs[1], semi: i3, deg: i3 === 3 ? 'b3' : '3' },
        { s: strs[1], semi: i7, deg: i7 === 10 ? 'b7' : '7M' },
        { s: strs[2], semi: 0, deg: '1' },
        { s: strs[2], semi: i3, deg: i3 === 3 ? 'b3' : '3' },
      ]
    : [
        { s: strs[0], semi: 0, deg: '1' },
        { s: strs[0], semi: i5, deg: i5 === 6 ? 'b5' : '5' },
        { s: strs[1], semi: i3, deg: i3 === 3 ? 'b3' : '3' },
        { s: strs[1], semi: 0, deg: '1' },
        { s: strs[2], semi: i3, deg: i3 === 3 ? 'b3' : '3' },
        { s: strs[2], semi: i5, deg: i5 === 6 ? 'b5' : '5' },
      ];

  const asc: ExtremeNote[] = [];
  let prevMidi = -1;
  for (const p of plan) {
    const pc = mod12(opts.rootPc + p.semi) as PitchClass;
    let f = findFretNear(tuning, p.s, pc, baseFret + 2, 1, 21);
    let midi = getFretMidi(tuning, p.s, f);
    if (prevMidi >= 0 && midi <= prevMidi && f + 12 <= 22) {
      f += 12;
      midi = getFretMidi(tuning, p.s, f);
    }
    prevMidi = midi;
    asc.push({
      s: p.s,
      f,
      midi,
      pc,
      noteName: spellPitchClass(pc, preferFlat),
      degreeLabel: p.deg,
      hand: 'left',
      isTarget: p.semi === 0,
    });
  }

  const seq = [...asc, ...asc.slice(0, -1).reverse()];
  const beats: StudyBeat[] = seq.map((n, idx) => ({
    notes: [{ s: n.s + 1, f: n.f }],
    dur: idx === seq.length - 1 ? '2' : '8',
    tech: idx % 2 === 1 ? 'h' : '↓',
  }));

  return {
    title: `String Skipping ${sym} (Cordas ${opts.stringSet.replace(/_/g, '→')})`,
    subtitle: `Arpejo aberto com salto de cordas (2 notas/corda • Paul Gilbert / Petrucci / Govan)`,
    notes: seq,
    beats,
    recommendedBpm: 96,
  };
}

// ============================================================================
// 2. PIANISTIC TWO-HAND TAPPING (2 COLORS: LEFT HAND + RIGHT HAND TAP, 9/11/13)
// ============================================================================
const TAP_FORMULAS: Record<TapExtensionId, { label: string; leftSemis: [number, number]; tapSemi: number; tapDeg: string; thirdDeg: string }> = {
  Maj9: { label: 'Maj9 (1–5–9 + Tap 3/7M)', leftSemis: [0, 7], tapSemi: 14, tapDeg: '9T', thirdDeg: '3' },
  m9:   { label: 'm9 (1–5–b3 + Tap 9)',     leftSemis: [0, 7], tapSemi: 14, tapDeg: '9T', thirdDeg: 'b3' },
  m11:  { label: 'm11 (1–b7–b3 + Tap 11)',  leftSemis: [0, 10], tapSemi: 17, tapDeg: '11T', thirdDeg: 'b3' },
  '13': { label: '13 (1–b7–3 + Tap 13)',    leftSemis: [0, 10], tapSemi: 21, tapDeg: '13T', thirdDeg: '3' },
  add9: { label: 'add9 (1–5 + Tap 9)',      leftSemis: [0, 7], tapSemi: 14, tapDeg: '9T', thirdDeg: '3' },
};

export function generatePianisticTappingStudy(opts: {
  rootPc: PitchClass;
  extension: TapExtensionId;
  tuning?: TuningDef;
}): ExtremeStudyResult {
  const tuning = opts.tuning ?? TUNINGS.standard;
  const spec = TAP_FORMULAS[opts.extension] ?? TAP_FORMULAS.Maj9;
  const rootName = spellPitchClass(opts.rootPc);
  const preferFlat = rootName.includes('b');
  const isMinor = opts.extension === 'm9' || opts.extension === 'm11';

  // Anchor left hand around frets 3..10 on strings 5 (A), 3 (G), 1 (B), 0 (e)
  const strPlan = [
    { s: 4, lh1: 0, lh2: spec.leftSemis[1] % 12, deg1: '1', deg2: spec.leftSemis[1] === 10 ? 'b7' : '5' },
    { s: 2, lh1: isMinor ? 3 : 4, lh2: 7, deg1: spec.thirdDeg, deg2: '5' },
    { s: 0, lh1: 0, lh2: isMinor ? 3 : 4, deg1: '1', deg2: spec.thirdDeg },
  ];

  const asc: ExtremeNote[] = [];
  for (const row of strPlan) {
    const pc1 = mod12(opts.rootPc + row.lh1) as PitchClass;
    const f1 = findFretNear(tuning, row.s, pc1, 6, 1, 12);
    const pc2 = mod12(opts.rootPc + row.lh2) as PitchClass;
    let f2 = findFretNear(tuning, row.s, pc2, f1 + 4, f1 + 2, 16);
    if (f2 <= f1) f2 = Math.min(16, f1 + 3);

    // Right-hand Tap note strictly ABOVE the left hand (+3..+9 frets higher!)
    const tapPc = mod12(opts.rootPc + spec.tapSemi) as PitchClass;
    const fTap = findFretNear(tuning, row.s, tapPc, f2 + 5, f2 + 3, 22);

    const add = (f: number, pc: PitchClass, deg: string, hand: 'left' | 'tap') => {
      asc.push({
        s: row.s,
        f,
        midi: getFretMidi(tuning, row.s, f),
        pc,
        noteName: spellPitchClass(pc, preferFlat),
        degreeLabel: deg,
        hand,
        isTarget: deg === '1',
      });
    };

    add(f1, pc1, row.deg1, 'left');
    add(f2, pc2, row.deg2, 'left');
    add(fTap, tapPc, spec.tapDeg, 'tap');
  }

  const seq = [...asc, ...asc.slice(0, -1).reverse()];
  const beats: StudyBeat[] = seq.map((n, idx) => ({
    notes: [{ s: n.s + 1, f: n.f }],
    dur: idx === seq.length - 1 ? '2' : '8',
    tech: n.hand === 'tap' ? 't' : 'h',
  }));

  return {
    title: `Tapping Pianístico ${rootName}${opts.extension} (2 Mãos)`,
    subtitle: `${spec.label} • Mão Esquerda (cobre/esmeralda) + Tap Mão Direita (magenta T)`,
    notes: seq,
    beats,
    recommendedBpm: 92,
  };
}

// ============================================================================
// 3. CHROMATIC ENCLOSURES & DE-MECHANIZATION LAB (Lick Lab)
// ============================================================================
export const FOUR_ACT_SOLO_GUIDE = [
  {
    act: 'Ato 1 — Exposição (Motivo & Espaço)',
    bars: 'Compassos 1–4',
    tip: 'Apresente um motivo curto de 3–5 notas mirando a 3ª do acorde. Deixe respiro (pausas!) — não gaste sua técnica no compasso 1.',
  },
  {
    act: 'Ato 2 — Desenvolvimento Motívico',
    bars: 'Compassos 5–8',
    tip: 'Repita o ritmo do Ato 1 adaptando às notas-guia do próximo acorde, adicionando Enclosures cromáticos (+1 → -1 → alvo) para desmecanizar.',
  },
  {
    act: 'Ato 3 — Clímax, Região Aguda & Outside',
    bars: 'Compassos 9–12',
    tip: 'Suba para a região aguda (casas 12–19) usando String Skipping, Tapping Pianístico ou Ciclo em b3rds para criar tensão máxima.',
  },
  {
    act: 'Ato 4 — Resolução Melódica & Assinatura',
    bars: 'Compassos 13–16',
    tip: 'Pouse com bend afinado (±12¢) + vibrato cantado na 3ª, 9ª ou tônica do acorde final, fechando a narrativa musical.',
  },
] as const;

export function generateEnclosureStudy(opts: {
  rootPc: PitchClass;
  quality: 'Maj7' | 'm7' | '7' | 'm7b5';
  style: EnclosureStyleId;
  tuning?: TuningDef;
}): ExtremeStudyResult {
  const tuning = opts.tuning ?? TUNINGS.standard;
  const q = CHORD_QUALITIES[opts.quality] ?? CHORD_QUALITIES.m7;
  const sym = formatChordSymbol(opts.rootPc, opts.quality);
  const preferFlat = sym.includes('b');

  // Target the 4 chord tones (1, 3, 5, 7) on strings 4 -> 3 -> 2 -> 1 around frets 6..12
  const degLabels = ['1', q.intervals[1] === 3 ? 'b3' : '3', q.intervals[2] === 6 ? 'b5' : '5', q.intervals[3] === 10 ? 'b7' : '7M'];
  const strs = [3, 2, 1, 0];

  const notes: ExtremeNote[] = [];
  q.intervals.slice(0, 4).forEach((iv, idx) => {
    const s = strs[idx];
    const targetPc = mod12(opts.rootPc + iv) as PitchClass;
    const tf = findFretNear(tuning, s, targetPc, 8 + idx, 3, 17);

    // Enclosure offsets around target fret tf
    const offsets =
      opts.style === 'above_below'
        ? [+1, -1, 0]
        : opts.style === 'below_above'
        ? [-1, +1, 0]
        : [+2, -1, 0]; // diatonic above (+2) -> chromatic below (-1) -> target (0)

    offsets.forEach((df) => {
      const f = Math.max(1, Math.min(22, tf + df));
      const midi = getFretMidi(tuning, s, f);
      const pc = mod12(midi) as PitchClass;
      notes.push({
        s,
        f,
        midi,
        pc,
        noteName: spellPitchClass(pc, preferFlat),
        degreeLabel: df === 0 ? degLabels[idx] : df > 0 ? `+${df}` : `${df}`,
        hand: 'left',
        isTarget: df === 0,
      });
    });
  });

  const beats: StudyBeat[] = notes.map((n, idx) => ({
    notes: [{ s: n.s + 1, f: n.f }],
    dur: idx === notes.length - 1 ? '2' : '8',
    tech: n.isTarget ? '↓' : 'h',
  }));

  const styleLabels: Record<EnclosureStyleId, string> = {
    above_below: '+1 → -1 → Alvo',
    below_above: '-1 → +1 → Alvo',
    diatonic_chromatic: 'Diatônica (+2) → Cromática (-1) → Alvo',
  };

  return {
    title: `Enclosures Cromáticos sobre ${sym} (${styleLabels[opts.style]})`,
    subtitle: `Cercando as notas-alvo 1–3–5–7 de ${sym} para quebrar a sensação mecânica de escala`,
    notes,
    beats,
    recommendedBpm: 88,
  };
}
