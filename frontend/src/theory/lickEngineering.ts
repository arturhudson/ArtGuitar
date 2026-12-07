// ============================================================================
// ARTGUITAR 2.0 — Lick Engineering, Harmonic X-Ray & Musical Mutator Engine
//   1) analyzeLickAnatomy(): automatic note-by-note interval degree & role X-ray,
//      technical DNA (bends, legato, slides, string-skips, span) & formula summary
//   2) mutateLick(): transpose, neck-region remap, diatonic melodic inversion,
//      retrograde, modal shift (e.g. Dorian -> Altered/Mixolydian/Lydian) &
//      rhythmic displacement/subdivision transforms
//   3) LICK_BUILDING_BLOCKS: 12 modular guitar blocks for the Lick Builder
// ============================================================================

import { mod12, spellPitchClass, type PitchClass } from './notes';
import { SCALES } from './scales';
import { TUNINGS, getFretMidi, type TuningDef } from './tunings';
import type { StudyBeat } from './arpeggioMixer';
import { mapMidiToFret, type NeckRegionId } from '../audio/guitarMapping';

export type NoteHarmonicRole = 'root' | 'chord_tone' | 'tension' | 'blue_note' | 'chromatic';

export interface AnalyzedLickNote {
  beatIndex: number;
  string: number;
  fret: number;
  midi: number;
  noteName: string;
  semitonesFromRoot: number;
  degreeLabel: string;
  role: NoteHarmonicRole;
  tech: string;
}

export interface LickAnatomyReport {
  totalNotes: number;
  uniquePcs: number;
  minFret: number;
  maxFret: number;
  fretSpan: number;
  stringsUsed: number[];
  stringSkips: number;
  bendsCount: number;
  legatoCount: number;
  slidesCount: number;
  chordTonePct: number;
  tensionPct: number;
  chromaticPct: number;
  dominantMechanic: string;
  formulaSummary: string;
  musicalInsight: string;
  notes: AnalyzedLickNote[];
  degreeCounts: { degree: string; count: number; role: NoteHarmonicRole }[];
}

export type LickMutationKind =
  | 'region_remap'
  | 'invert'
  | 'retrograde'
  | 'modal_shift'
  | 'rhythm_double'
  | 'rhythm_half'
  | 'rhythm_displace';

export interface LickBuildingBlock {
  id: string;
  name: string;
  category: string;
  description: string;
  beats: StudyBeat[];
}

const DEGREE_NAMES: readonly string[] = [
  '1', 'b2', '9', 'b3', '3', '11', '#4/b5', '5', 'b6', '13', 'b7', '7M',
];

function classifyDegreeRole(semi: number, scaleIntervals: readonly number[]): NoteHarmonicRole {
  if (semi === 0) return 'root';
  const inScale = scaleIntervals.includes(semi);
  if (semi === 6 && !inScale) return 'blue_note';
  if (!inScale) return 'chromatic';
  // Chord tones: 3rd (3 or 4), 5th (7), 7th (10 or 11)
  if (semi === 3 || semi === 4 || semi === 7 || semi === 10 || semi === 11) return 'chord_tone';
  return 'tension';
}

/**
 * Performs a complete harmonic & technical X-Ray on any guitar lick.
 */
export function analyzeLickAnatomy(
  beats: readonly StudyBeat[],
  rootPc: PitchClass,
  scaleId = 'dorian',
  deltaFret = 0,
  tuning: TuningDef = TUNINGS.standard
): LickAnatomyReport {
  const scale = SCALES[scaleId] ?? SCALES.dorian;
  const intervals = scale.intervals;
  const useFlats = rootPc === 5 || rootPc === 10 || rootPc === 3 || rootPc === 8 || rootPc === 1;

  const analyzed: AnalyzedLickNote[] = [];
  const strSet = new Set<number>();
  const pcSet = new Set<number>();
  const degMap = new Map<string, { count: number; role: NoteHarmonicRole }>();

  let minFret = 24;
  let maxFret = 0;
  let stringSkips = 0;
  let bendsCount = 0;
  let legatoCount = 0;
  let slidesCount = 0;
  let prevString = -1;

  beats.forEach((b, bi) => {
    const tech = (b.tech || '').toLowerCase();
    if (tech.includes('bend') || tech.includes('full') || tech.includes('1/2')) bendsCount++;
    if (tech === 'h' || tech === 'p' || tech.includes('ho') || tech.includes('po')) legatoCount++;
    if (tech.includes('/') || tech.includes('\\') || tech.includes('sl')) slidesCount++;

    for (const n of b.notes || []) {
      const s = Math.max(1, Math.min(6, n.s));
      const f = Math.max(0, Math.min(24, n.f + deltaFret));
      const midi = getFretMidi(tuning, s - 1, f);
      const pc = mod12(midi);
      const semi = mod12(pc - rootPc);
      const deg = DEGREE_NAMES[semi];
      const role = classifyDegreeRole(semi, intervals);

      if (prevString > 0 && Math.abs(s - prevString) >= 2) stringSkips++;
      prevString = s;
      strSet.add(s);
      pcSet.add(pc);
      if (f < minFret) minFret = f;
      if (f > maxFret) maxFret = f;

      const prevDeg = degMap.get(deg);
      degMap.set(deg, { count: (prevDeg?.count ?? 0) + 1, role });

      analyzed.push({
        beatIndex: bi,
        string: s,
        fret: f,
        midi,
        noteName: spellPitchClass(pc, useFlats),
        semitonesFromRoot: semi,
        degreeLabel: deg,
        role,
        tech: b.tech || '',
      });
    }
  });

  const totalNotes = analyzed.length;
  if (!totalNotes) {
    return {
      totalNotes: 0,
      uniquePcs: 0,
      minFret: 0,
      maxFret: 0,
      fretSpan: 0,
      stringsUsed: [],
      stringSkips: 0,
      bendsCount: 0,
      legatoCount: 0,
      slidesCount: 0,
      chordTonePct: 0,
      tensionPct: 0,
      chromaticPct: 0,
      dominantMechanic: 'Palhetada Alternada',
      formulaSummary: 'Lick vazio — adicione notas ou blocos.',
      musicalInsight: 'Monte notas para ver a engenharia harmônica em tempo real.',
      notes: [],
      degreeCounts: [],
    };
  }

  const chordTones = analyzed.filter((x) => x.role === 'root' || x.role === 'chord_tone').length;
  const tensions = analyzed.filter((x) => x.role === 'tension').length;
  const chromatics = analyzed.filter((x) => x.role === 'chromatic' || x.role === 'blue_note').length;

  const chordTonePct = Math.round((chordTones / totalNotes) * 100);
  const tensionPct = Math.round((tensions / totalNotes) * 100);
  const chromaticPct = Math.round((chromatics / totalNotes) * 100);

  let dominantMechanic = 'Palhetada Alternada';
  if (stringSkips >= 2) dominantMechanic = 'String Skipping (Saltos de Corda)';
  else if (legatoCount >= Math.max(3, totalNotes * 0.25)) dominantMechanic = 'Legato (Hammer-On / Pull-Off)';
  else if (bendsCount >= 2) dominantMechanic = 'Expressão & Bends Melódicos';
  else if (slidesCount >= 2) dominantMechanic = 'Conectividade Horizontal (Slides)';
  else if (strSet.size >= 4 && maxFret - minFret <= 5) dominantMechanic = 'Arpejo / Sweep Compacto';

  // Synthesize compact pedagogical formula (start -> core -> target resolution)
  const firstDeg = analyzed[0].degreeLabel;
  const lastDeg = analyzed[analyzed.length - 1].degreeLabel;
  const highlights: string[] = [];
  if (chromatics > 0) highlights.push(`${chromatics} notas de aproximação/blue`);
  if (tensions > 0) highlights.push(`tensões (${Array.from(new Set(analyzed.filter((x) => x.role === 'tension').map((x) => x.degreeLabel))).slice(0, 3).join(', ')})`);
  if (bendsCount > 0) highlights.push(`${bendsCount} bend(s)`);
  if (legatoCount > 0) highlights.push(`${legatoCount} ligados`);

  const formulaSummary = `Entrada na ${firstDeg} → ${highlights.length ? highlights.join(' + ') : 'chord tones diretos'} → Resolução na ${lastDeg}`;

  let musicalInsight = '';
  if (chordTonePct >= 62) {
    musicalInsight = `Frase de altíssima definição harmônica (${chordTonePct}% notas do acorde): delineia o acorde mesmo sem banda tocando atrás.`;
  } else if (chromaticPct >= 18) {
    musicalInsight = `Uso sofisticado de cromatismo/enclosures (${chromaticPct}%): cria tensão magnética antes de pousar na nota-alvo (${lastDeg}).`;
  } else if (tensionPct >= 30) {
    musicalInsight = `Frase colorida por extensões (${tensionPct}% de 9ª/11ª/13ª): excelente para soar moderno sobre acordes m7, Maj7 ou dominantes.`;
  } else {
    musicalInsight = `Equilíbrio clássico entre notas estruturais (${chordTonePct}%) e notas de passagem da escala ${scale.name}.`;
  }

  const degreeCounts = Array.from(degMap.entries())
    .map(([degree, v]) => ({ degree, count: v.count, role: v.role }))
    .sort((a, b) => b.count - a.count);

  return {
    totalNotes,
    uniquePcs: pcSet.size,
    minFret,
    maxFret,
    fretSpan: Math.max(0, maxFret - minFret),
    stringsUsed: Array.from(strSet).sort((a, b) => a - b),
    stringSkips,
    bendsCount,
    legatoCount,
    slidesCount,
    chordTonePct,
    tensionPct,
    chromaticPct,
    dominantMechanic,
    formulaSummary,
    musicalInsight,
    notes: analyzed,
    degreeCounts,
  };
}

function snapMidiToScale(midi: number, rootPc: PitchClass, scaleIntervals: readonly number[]): number {
  const semi = mod12(midi - rootPc);
  if (scaleIntervals.includes(semi)) return midi;
  let bestDist = 99;
  let bestDelta = 0;
  for (const iv of scaleIntervals) {
    let d = iv - semi;
    if (d > 6) d -= 12;
    if (d < -6) d += 12;
    if (Math.abs(d) < bestDist) {
      bestDist = Math.abs(d);
      bestDelta = d;
    }
  }
  return midi + bestDelta;
}

/**
 * Applies genuine musical mutations to any lick and remaps cleanly to playable frets!
 */
export function mutateLick(
  beats: readonly StudyBeat[],
  kind: LickMutationKind,
  opts: {
    rootPc: PitchClass;
    targetScaleId?: string;
    region?: NeckRegionId;
    transposeDelta?: number;
    tuning?: TuningDef;
  }
): StudyBeat[] {
  const tuning = opts.tuning ?? TUNINGS.standard;
  const region = opts.region ?? 'mid';
  const delta = opts.transposeDelta ?? 0;

  if (!beats.length) return [];

  if (kind === 'retrograde') {
    return [...beats].reverse().map((b) => ({
      ...b,
      notes: b.notes.map((n) => ({ ...n })),
    }));
  }

  if (kind === 'rhythm_double') {
    const mapDur: Record<string, string> = { '1': '2', '2': '4', '4': '8', '8': '16', '16': '32', '32': '32' };
    return beats.map((b) => ({
      ...b,
      dur: mapDur[String(b.dur).replace('.', '')] ?? '16',
      notes: b.notes.map((n) => ({ ...n })),
    }));
  }

  if (kind === 'rhythm_half') {
    const mapDur: Record<string, string> = { '32': '16', '16': '8', '8': '4', '4': '2', '2': '1', '1': '1' };
    return beats.map((b) => ({
      ...b,
      dur: mapDur[String(b.dur).replace('.', '')] ?? '8',
      notes: b.notes.map((n) => ({ ...n })),
    }));
  }

  if (kind === 'rhythm_displace') {
    // Displaces the phrase by 1 beat (inserts opening rest & shifts accents!)
    return [{ dur: beats[0]?.dur || '8', tech: '', notes: [] }, ...beats.slice(0, -1).map((b) => ({ ...b, notes: b.notes.map((n) => ({ ...n })) }))];
  }

  // Extract MIDI list for pitch-domain mutations (region_remap, invert, modal_shift)
  const midis = beats.map((b) =>
    (b.notes || []).map((n) => getFretMidi(tuning, Math.max(0, Math.min(5, n.s - 1)), Math.max(0, Math.min(24, n.f + delta))))
  );
  const flatMidis = midis.flat();
  const pivotMidi = flatMidis.length ? Math.round((Math.min(...flatMidis) + Math.max(...flatMidis)) / 2) : 64;
  const targetScale = SCALES[opts.targetScaleId ?? 'dorian'] ?? SCALES.dorian;

  let prevPos: { s: number; f: number } | null = null;
  return beats.map((b, bi) => {
    const noteMidis = midis[bi];
    const mappedNotes = noteMidis
      .map((m) => {
        let nextM = m;
        if (kind === 'invert') {
          nextM = snapMidiToScale(pivotMidi - (m - pivotMidi), opts.rootPc, targetScale.intervals);
        } else if (kind === 'modal_shift') {
          nextM = snapMidiToScale(m, opts.rootPc, targetScale.intervals);
        }
        // Keep inside playable guitar range
        while (nextM < 40) nextM += 12;
        while (nextM > 84) nextM -= 12;
        const pos = mapMidiToFret(nextM, region, prevPos, tuning);
        if (pos) prevPos = pos;
        return pos;
      })
      .filter((x): x is { s: number; f: number } => x !== null);

    return {
      ...b,
      notes: mappedNotes,
    };
  });
}

/**
 * 12 Modular Guitar Lick Building Blocks (centered around A minor / Dorian 5th-8th fret;
 * automatically transposed to any key by the Lick Builder!).
 */
export const LICK_BUILDING_BLOCKS: readonly LickBuildingBlock[] = [
  {
    id: 'blk_enclosure',
    name: 'Enclosure Cromático → 3ª Menor',
    category: 'Jazz / Fusion',
    description: 'Cerca a nota-alvo (C) por cima (D) e por baixo (B) antes de resolver.',
    beats: [
      { dur: '8', tech: '↓', notes: [{ s: 3, f: 7 }] },
      { dur: '8', tech: '↑', notes: [{ s: 3, f: 4 }] },
      { dur: '8', tech: 'h', notes: [{ s: 3, f: 5 }] },
      { dur: '8', tech: '~', notes: [{ s: 2, f: 5 }] },
    ],
  },
  {
    id: 'blk_blues_bend',
    name: 'Clichê Blues Bend 1T + Resolução',
    category: 'Blues / Rock',
    description: 'Bend de 1 tom na 4ª (D→E) seguido de 5ª e tônica com vibrato.',
    beats: [
      { dur: '8', tech: 'full', notes: [{ s: 3, f: 7 }] },
      { dur: '8', tech: '↑', notes: [{ s: 2, f: 5 }] },
      { dur: '8', tech: '↓', notes: [{ s: 1, f: 5 }] },
      { dur: '4', tech: '~', notes: [{ s: 2, f: 8 }] },
    ],
  },
  {
    id: 'blk_dorian_6',
    name: 'Motivo Dórico Solar (6ª Maior F#)',
    category: 'Modos / Fusion',
    description: 'Destaca a 6ª maior característica do modo Dórico com legato fluido.',
    beats: [
      { dur: '8', tech: '↓', notes: [{ s: 2, f: 7 }] },
      { dur: '8', tech: 'h', notes: [{ s: 2, f: 8 }] },
      { dur: '8', tech: 'p', notes: [{ s: 2, f: 7 }] },
      { dur: '8', tech: '↓', notes: [{ s: 3, f: 5 }] },
    ],
  },
  {
    id: 'blk_sweep_triad',
    name: 'Arpejo Tríade Menor (Sweep 3 Cordas)',
    category: 'Arpejos / Shred',
    description: 'Tríade Am limpa nas 3 cordas agudas (C–E–A) com economia de palheta.',
    beats: [
      { dur: '16', tech: '↓', notes: [{ s: 3, f: 5 }] },
      { dur: '16', tech: '↓', notes: [{ s: 2, f: 5 }] },
      { dur: '16', tech: '↓', notes: [{ s: 1, f: 5 }] },
      { dur: '16', tech: 'h', notes: [{ s: 1, f: 8 }] },
    ],
  },
  {
    id: 'blk_skip_quartal',
    name: 'Salto de Corda Moderno (String Skip)',
    category: 'Moderno / Fusion',
    description: 'Intervalos largos saltando da 3ª para a 1ª corda (som Paul Gilbert / Tom Quayle).',
    beats: [
      { dur: '8', tech: '↓', notes: [{ s: 3, f: 5 }] },
      { dur: '8', tech: 'h', notes: [{ s: 3, f: 7 }] },
      { dur: '8', tech: '↑', notes: [{ s: 1, f: 5 }] },
      { dur: '8', tech: 'h', notes: [{ s: 1, f: 8 }] },
    ],
  },
  {
    id: 'blk_neo_double',
    name: 'Double-Stop Neo-Soul (Mateus Asato)',
    category: 'Neo-Soul / R&B',
    description: 'Sextas e terças simultâneas com slide suave de entrada.',
    beats: [
      { dur: '8', tech: '/', notes: [{ s: 3, f: 5 }, { s: 2, f: 5 }] },
      { dur: '8', tech: '↓', notes: [{ s: 3, f: 7 }, { s: 2, f: 7 }] },
      { dur: '8', tech: 'h', notes: [{ s: 3, f: 7 }, { s: 2, f: 8 }] },
      { dur: '4', tech: '~', notes: [{ s: 3, f: 5 }, { s: 2, f: 5 }] },
    ],
  },
  {
    id: 'blk_pent_cascade',
    name: 'Cascata Pentatônica (Grupo de 4)',
    category: 'Rock / Blues',
    description: 'Sequência descendente em grupos de 4 notas (estilo Eric Johnson / SRV).',
    beats: [
      { dur: '16', tech: '↓', notes: [{ s: 1, f: 8 }] },
      { dur: '16', tech: 'p', notes: [{ s: 1, f: 5 }] },
      { dur: '16', tech: '↓', notes: [{ s: 2, f: 8 }] },
      { dur: '16', tech: 'p', notes: [{ s: 2, f: 5 }] },
    ],
  },
  {
    id: 'blk_harm_minor',
    name: 'Clímax Menor Harmônica (7M → 1)',
    category: 'Neoclássico / Metal',
    description: 'Salto exótico b6 → 7M (F → G# → A) de tensão dramática.',
    beats: [
      { dur: '8', tech: '↓', notes: [{ s: 2, f: 6 }] },
      { dur: '8', tech: '↑', notes: [{ s: 2, f: 9 }] },
      { dur: '8', tech: '↓', notes: [{ s: 1, f: 5 }] },
      { dur: '4', tech: '~', notes: [{ s: 1, f: 5 }] },
    ],
  },
  {
    id: 'blk_guide_251',
    name: 'Resolução Guide-Tone II–V–I (b7 → 3)',
    category: 'Jazz / Bossa',
    description: 'Condução magnética de ½ tom da 7ª de Dm7 (C) para a 3ª de G7 (B).',
    beats: [
      { dur: '8', tech: '↓', notes: [{ s: 2, f: 6 }] },
      { dur: '8', tech: '↑', notes: [{ s: 3, f: 5 }] },
      { dur: '8', tech: '↓', notes: [{ s: 3, f: 4 }] },
      { dur: '4', tech: '~', notes: [{ s: 2, f: 5 }] },
    ],
  },
  {
    id: 'blk_lydian_upper',
    name: 'Upper Structure Lídio (#4 Brilhante)',
    category: 'Modos / Fusion',
    description: 'Tríade maior sobre o II grau criando o som espacial de Joe Satriani / Steve Vai.',
    beats: [
      { dur: '8', tech: '↓', notes: [{ s: 3, f: 6 }] },
      { dur: '8', tech: '↑', notes: [{ s: 2, f: 7 }] },
      { dur: '8', tech: '↓', notes: [{ s: 1, f: 7 }] },
      { dur: '8', tech: '~', notes: [{ s: 1, f: 9 }] },
    ],
  },
  {
    id: 'blk_blue_note',
    name: 'Cromatismo Blue Note (5 → b5 → 4 → b3)',
    category: 'Blues / Rock',
    description: 'Passagem clássica pela 5ª diminuta (Eb) com micro-bend na b3.',
    beats: [
      { dur: '8', tech: '↓', notes: [{ s: 3, f: 9 }] },
      { dur: '8', tech: 'p', notes: [{ s: 3, f: 8 }] },
      { dur: '8', tech: 'p', notes: [{ s: 3, f: 7 }] },
      { dur: '8', tech: '~', notes: [{ s: 3, f: 5 }] },
    ],
  },
  {
    id: 'blk_resolve_root',
    name: 'Cadência Final na Tônica (Slide + Vibrato)',
    category: 'Resolução',
    description: 'Fecha qualquer fraseado com autoridade deslizando até a tônica.',
    beats: [
      { dur: '8', tech: '/', notes: [{ s: 4, f: 5 }] },
      { dur: '8', tech: '↓', notes: [{ s: 4, f: 7 }] },
      { dur: '2', tech: '~', notes: [{ s: 4, f: 7 }] },
    ],
  },
];
