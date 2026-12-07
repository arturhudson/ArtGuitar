// ============================================================================
// ARTGUITAR 2.4 — Procedural Conservatory Guitar Exercise Generator
// Generates real intermediate/advanced multi-bar StudyBeat[] etudes directly
// from SCALES, CHORD_QUALITIES & buildFretboardShape for ALL 12 keys, ALL modes,
// and ALL arpeggio qualities (Maj, m, dim, dim7, m7b5, Maj7, m7, 7, aug):
//   1. 3-NPS Shred / Legato Run (3nps_run)
//   2. Diatonic Thirds Sequence (diatonic_thirds)
//   3. Diatonic Groups of 4 (groups_of_4)
//   4. Metal / Neoclassical Pedal Point (pedal_point)
//   5. String Skipping (string_skipping)
//   6. Horizontal Single-String — Mick Goodrick Unitar (horizontal_1string)
//   7. 3-String & 5-String Arpeggios Sweep/Economy (arpeggio_sweep)
// ============================================================================

import { mod12, spellPitchClass, PT_NOTE_LABELS, type PitchClass } from './notes';
import { getScale } from './scales';
import { CHORD_QUALITIES, type ChordQualityId } from './voicings';
import { buildFretboardShape, type FretNote } from './shapes';
import { TUNINGS, getFretMidi, type TuningDef } from './tunings';
import type { StudyBeat } from './arpeggioMixer';

export type ExercisePatternId =
  | '3nps_run'
  | 'diatonic_thirds'
  | 'groups_of_4'
  | 'pedal_point'
  | 'string_skipping'
  | 'horizontal_1string'
  | 'arpeggio_sweep';

export interface ExercisePatternMeta {
  id: ExercisePatternId;
  label: string;
  shortLabel: string;
  desc: string;
}

export const EXERCISE_PATTERNS: readonly ExercisePatternMeta[] = [
  { id: '3nps_run',          label: '3-NPS (3 Notas por Corda)',        shortLabel: '3-NPS',           desc: 'Corrida ascendente/descendente em 3 notas por corda (palhetada alternada/economy).' },
  { id: 'diatonic_thirds',   label: 'Terças Diatônicas (1-3, 2-4...)',  shortLabel: 'Terças',          desc: 'Sequência melódica em terças diatônicas no shape (precisão de salto e fraseado).' },
  { id: 'groups_of_4',       label: 'Grupos de 4 Notas (1-2-3-4...)',   shortLabel: 'Grupos de 4',     desc: 'Padrão clássico Paul Gilbert / Kiko Loureiro em semicolcheias contínuas.' },
  { id: 'pedal_point',       label: 'Pedal Point (Metal / Neoclássico)',shortLabel: 'Pedal Point',     desc: 'Nota pedal alternada com linha melódica descendente (Menor Harmônica / Frígio Dom.).' },
  { id: 'string_skipping',   label: 'String Skipping (Salto de Cordas)',shortLabel: 'String Skipping', desc: 'Salto entre cordas não-adjacentes (6→4, 5→3, 4→2, 3→1) estilo Gilbert/Govan.' },
  { id: 'horizontal_1string',label: 'Horizontal em 1 Corda (Goodrick)', shortLabel: '1 Corda (Unitar)',desc: 'Método Mick Goodrick: conecte todos os graus horizontalmente em uma única corda.' },
  { id: 'arpeggio_sweep',    label: 'Arpejos 3 & 5 Cordas (Sweep/Eco)', shortLabel: 'Arpejos Sweep',   desc: 'Arpejos de 3 e 5 cordas (m, Maj, dim, dim7, m7b5, Maj7, m7, 7) com virada no topo.' },
];

export interface GeneratedConservatoryEtude {
  itemKey: string;
  title: string;
  subtitle: string;
  pattern: ExercisePatternId;
  rootPc: PitchClass;
  scaleId: string;
  arpQuality?: ChordQualityId;
  bpm: number;
  beats: StudyBeat[];
}

function toStudyBeat(note: { s: number; f: number }, dur: '4' | '8' | '16', tech: string): StudyBeat {
  return {
    dur,
    tech,
    notes: [{ s: note.s + 1, f: Math.max(0, Math.min(24, note.f)) }],
  };
}

function sortAscendingPlayable(notes: readonly FretNote[]): FretNote[] {
  return [...notes].sort((a, b) => a.midi - b.midi || b.s - a.s || a.f - b.f);
}

/**
 * Generates a real multi-bar StudyBeat[] etude for ANY key, scale/mode, arpeggio quality & pattern.
 */
export function generateConservatoryEtude(opts: {
  pattern: ExercisePatternId;
  rootPc: PitchClass;
  scaleId?: string;
  arpQuality?: ChordQualityId;
  positionIndex?: number;
  bpm?: number;
  tuning?: TuningDef;
  sweepStrings?: 3 | 5;
  unitarStringIdx?: number; // 0 = high e, 1 = B, 2 = G
}): GeneratedConservatoryEtude {
  const tuning = opts.tuning ?? TUNINGS.standard;
  const rootPc = mod12(opts.rootPc);
  const scale = getScale(opts.scaleId || 'minor');
  const arpQuality: ChordQualityId = opts.arpQuality ?? (scale.isMinorType ? 'm' : 'Maj');
  const posIdx = opts.positionIndex ?? 0;
  const rootShort = spellPitchClass(rootPc, [1, 3, 5, 8, 10].includes(rootPc));
  const rootPt = PT_NOTE_LABELS[rootPc];
  const bpm = opts.bpm ?? 100;

  let beats: StudyBeat[] = [];
  let title = '';
  let subtitle = '';

  if (opts.pattern === '3nps_run') {
    const shape = buildFretboardShape({
      rootPc,
      degrees: scale.degrees,
      tuning,
      system: scale.degrees.length >= 6 ? '3nps' : '2nps',
      positionIndex: posIdx,
      isArpeggio: false,
    });
    const asc = sortAscendingPlayable(shape.notes);
    const desc = [...asc].reverse().slice(1);
    const seq = [...asc, ...desc].slice(0, 32);
    beats = seq.map((n, i) => toStudyBeat(n, '16', i % 2 === 0 ? '↓' : '↑'));
    title = `3-NPS ${scale.shortName} em ${rootShort} (${shape.label})`;
    subtitle = `${beats.length} notas em semicolcheias • Palhetada alternada ↓↑ em ${rootPt}`;
  } else if (opts.pattern === 'diatonic_thirds') {
    const shape = buildFretboardShape({
      rootPc,
      degrees: scale.degrees,
      tuning,
      system: scale.degrees.length >= 6 ? '3nps' : 'caged',
      positionIndex: posIdx,
      isArpeggio: false,
    });
    const asc = sortAscendingPlayable(shape.notes);
    const seq: FretNote[] = [];
    for (let i = 0; i + 2 < asc.length && seq.length < 20; i++) {
      seq.push(asc[i], asc[i + 2]);
    }
    const top = Math.min(asc.length - 1, 11);
    for (let i = top; i - 2 >= 0 && seq.length < 32; i--) {
      seq.push(asc[i], asc[i - 2]);
    }
    beats = seq.map((n, i) => toStudyBeat(n, '16', i % 2 === 0 ? '↓' : '↑'));
    title = `Terças Diatônicas — ${scale.shortName} em ${rootShort}`;
    subtitle = `Sequência 1-3, 2-4, 3-5 ascendente e descendente (${beats.length} notas)`;
  } else if (opts.pattern === 'groups_of_4') {
    const shape = buildFretboardShape({
      rootPc,
      degrees: scale.degrees,
      tuning,
      system: scale.degrees.length >= 6 ? '3nps' : '2nps',
      positionIndex: posIdx,
      isArpeggio: false,
    });
    const asc = sortAscendingPlayable(shape.notes);
    const seq: FretNote[] = [];
    for (let i = 0; i + 3 < asc.length && seq.length < 24; i++) {
      seq.push(asc[i], asc[i + 1], asc[i + 2], asc[i + 3]);
    }
    const startDesc = Math.min(asc.length - 1, 9);
    for (let i = startDesc; i - 3 >= 0 && seq.length < 32; i--) {
      seq.push(asc[i], asc[i - 1], asc[i - 2], asc[i - 3]);
    }
    beats = seq.map((n, i) => toStudyBeat(n, '16', i % 2 === 0 ? '↓' : '↑'));
    title = `Grupos de 4 — ${scale.shortName} em ${rootShort}`;
    subtitle = `Padrão 1-2-3-4 / 2-3-4-5 em semicolcheias (${beats.length} notas)`;
  } else if (opts.pattern === 'pedal_point') {
    // Authentic Metal / Neoclassical Pedal Point on high e (s=0) or B (s=1)
    const targetStr = opts.unitarStringIdx ?? 0; // high e
    const strNotes: { s: number; f: number; midi: number }[] = [];
    const scalePcs = new Set(scale.degrees.map((d) => mod12(rootPc + d.semi)));
    for (let f = 2; f <= 19; f++) {
      const m = getFretMidi(tuning, targetStr, f);
      if (scalePcs.has(mod12(m))) {
        strNotes.push({ s: targetStr, f, midi: m });
      }
    }
    // Pick a pedal anchor (lowest note >= fret 5) and descend melodically above it!
    const anchorIdx = Math.max(0, strNotes.findIndex((n) => n.f >= 5));
    const pedal = strNotes[anchorIdx] ?? { s: targetStr, f: 5, midi: getFretMidi(tuning, targetStr, 5) };
    const melody = strNotes.slice(anchorIdx + 1, anchorIdx + 9).reverse();
    const fallbackMelody = melody.length >= 4 ? melody : strNotes.slice(0, 8).reverse();
    const seq: { s: number; f: number; tech: string }[] = [];
    for (const m of fallbackMelody) {
      seq.push({ s: m.s, f: m.f, tech: '↓' });
      seq.push({ s: pedal.s, f: pedal.f, tech: 'p' });
      seq.push({ s: m.s, f: m.f, tech: 'h' });
      seq.push({ s: pedal.s, f: pedal.f, tech: 'p' });
      if (seq.length >= 24) break;
    }
    beats = seq.map((n) => toStudyBeat(n, '16', n.tech));
    title = `Pedal Point — ${scale.shortName} em ${rootShort} (${targetStr + 1}ª Corda)`;
    subtitle = `Pedal neoclássico/metal na casa ${pedal.f} com linha descendente (${beats.length} notas)`;
  } else if (opts.pattern === 'string_skipping') {
    // True Paul Gilbert / Guthrie Govan String Skipping across pairs: 6→4, 5→3, 4→2, 3→1
    const shape = buildFretboardShape({
      rootPc,
      degrees: scale.degrees,
      tuning,
      system: scale.degrees.length >= 6 ? '3nps' : '2nps',
      positionIndex: posIdx,
      isArpeggio: false,
    });
    const byStr = new Map<number, FretNote[]>();
    for (const n of shape.notes) {
      const arr = byStr.get(n.s) ?? [];
      arr.push(n);
      byStr.set(n.s, arr);
    }
    for (const arr of byStr.values()) arr.sort((a, b) => a.f - b.f);

    const pairs: [number, number][] = [[5, 3], [4, 2], [3, 1], [2, 0]];
    const seq: FretNote[] = [];
    for (const [loS, hiS] of pairs) {
      const a = byStr.get(loS) ?? [];
      const b = byStr.get(hiS) ?? [];
      if (a.length >= 2 && b.length >= 2) {
        seq.push(a[0], a[a.length - 1], b[0], b[b.length - 1]);
      }
    }
    const desc = [...seq].reverse().slice(1, 9);
    const full = [...seq, ...desc].slice(0, 24);
    beats = full.map((n, i) => toStudyBeat(n, '16', i % 2 === 0 ? '↓' : '↑'));
    title = `String Skipping — ${scale.shortName} em ${rootShort}`;
    subtitle = `Saltos de corda 6→4 / 5→3 / 4→2 / 3→1 em semicolcheias (${beats.length} notas)`;
  } else if (opts.pattern === 'horizontal_1string') {
    const strIdx = opts.unitarStringIdx ?? 1; // B string (super musical for Goodrick Unitar!)
    const shape = buildFretboardShape({
      rootPc,
      degrees: scale.degrees,
      tuning,
      system: 'unitar',
      positionIndex: strIdx,
      isArpeggio: false,
    });
    const asc = sortAscendingPlayable(shape.notes).filter((n) => n.f <= 19).slice(0, 12);
    const desc = [...asc].reverse().slice(1, 11);
    const seq = [...asc, ...desc];
    beats = seq.map((n, i) =>
      toStudyBeat(n, '8', i > 0 && Math.abs(n.f - seq[i - 1].f) >= 2 && i % 4 === 0 ? '/' : i % 2 === 0 ? '↓' : '↑')
    );
    title = `Horizontal 1 Corda (Goodrick) — ${scale.shortName} em ${rootShort} (${strIdx + 1}ª ${tuning.labels[strIdx]})`;
    subtitle = `Visão longitudinal de intervalos ao longo de uma única corda (${beats.length} notas)`;
  } else {
    // 'arpeggio_sweep' — 3-string or 5-string Sweep / Economy Arpeggio (Maj, m, dim, dim7, m7b5, Maj7, m7, 7)
    const qDef = CHORD_QUALITIES[arpQuality] ?? CHORD_QUALITIES.m;
    const sweepSys = opts.sweepStrings === 3 ? 'sweep3' : 'sweep5';
    const shape = buildFretboardShape({
      rootPc,
      degrees: qDef.degrees,
      tuning,
      system: sweepSys,
      positionIndex: posIdx % 3,
      isArpeggio: true,
    });
    const asc = sortAscendingPlayable(shape.notes);
    // Build authentic sweep cycle (2 repetitions for 16–24 notes in Maestro!)
    const oneCycle: { note: FretNote; tech: string }[] = [];
    for (let i = 0; i < asc.length; i++) {
      const prev = asc[i - 1];
      const tech = prev && prev.s === asc[i].s ? 'h' : '↓';
      oneCycle.push({ note: asc[i], tech });
    }
    const desc = [...asc].reverse().slice(1);
    for (let i = 0; i < desc.length; i++) {
      const prev = i === 0 ? asc[asc.length - 1] : desc[i - 1];
      const tech = prev && prev.s === desc[i].s ? 'p' : '↑';
      oneCycle.push({ note: desc[i], tech });
    }
    const repeated = oneCycle.length < 12 ? [...oneCycle, ...oneCycle.slice(1)] : oneCycle;
    beats = repeated.slice(0, 24).map((x) => toStudyBeat(x.note, '16', x.tech));
    title = `Arpejo ${sweepSys === 'sweep5' ? '5 Cordas' : '3 Cordas'} — ${rootShort}${qDef.symbol} (${qDef.name})`;
    subtitle = `Sweep / Economy em ${rootPt} com ligados no topo (${beats.length} notas)`;
  }

  // Fallback safety: never return empty beats
  if (beats.length === 0) {
    const m = getFretMidi(tuning, 2, 5);
    beats = [0, 2, 3, 5, 7, 5, 3, 2].map((iv, i) => ({
      dur: '8',
      tech: i % 2 === 0 ? '↓' : '↑',
      notes: [{ s: 3, f: Math.max(0, Math.min(22, mod12(rootPc - tuning.midi[2]) + iv)) }],
    }));
    void m;
  }

  return {
    itemKey: `gen:${opts.pattern}:${rootPc}:${opts.pattern === 'arpeggio_sweep' ? arpQuality : scale.id}`,
    title,
    subtitle,
    pattern: opts.pattern,
    rootPc,
    scaleId: scale.id,
    arpQuality: opts.pattern === 'arpeggio_sweep' ? arpQuality : undefined,
    bpm,
    beats,
  };
}

/**
 * Generates the exact stage-calibrated Mechanic Etude for Block 1 of "Treino Guiado de Hoje",
 * rotating patterns & arpeggio qualities across sessions so every day feels like a real conservatory!
 */
export function generateStageMechanicEtude(opts: {
  stageId: number;
  rootPc: PitchClass;
  scaleId?: string;
  targetBpm?: number;
  sessionNumber?: number;
  patternOverride?: ExercisePatternId;
  arpQualityOverride?: ChordQualityId;
}): GeneratedConservatoryEtude {
  const sIdx = Math.max(0, (opts.sessionNumber ?? 1) - 1);
  const stageId = Math.max(1, Math.min(10, opts.stageId || 1));

  type StageSpec = {
    patterns: ExercisePatternId[];
    arps: ChordQualityId[];
    scales: string[];
    defaultBpm: number;
  };

  const STAGE_SPECS: Record<number, StageSpec> = {
    1:  { patterns: ['horizontal_1string', '3nps_run', 'diatonic_thirds'],             arps: ['Maj', 'm'],                   scales: ['major', 'minor'],                     defaultBpm: 80 },
    2:  { patterns: ['arpeggio_sweep', 'diatonic_thirds', 'horizontal_1string'],       arps: ['Maj', 'm', 'dim'],            scales: ['major', 'minor'],                     defaultBpm: 88 },
    3:  { patterns: ['groups_of_4', 'diatonic_thirds', '3nps_run'],                    arps: ['m7', '7'],                    scales: ['pentatonic_minor', 'dorian'],         defaultBpm: 94 },
    4:  { patterns: ['3nps_run', 'groups_of_4', 'string_skipping'],                    arps: ['m', 'dim'],                   scales: ['minor', 'dorian'],                    defaultBpm: 104 },
    5:  { patterns: ['diatonic_thirds', '3nps_run', 'horizontal_1string'],             arps: ['m7', 'Maj7', '7'],            scales: ['dorian', 'lydian', 'mixolydian'],     defaultBpm: 96 },
    6:  { patterns: ['arpeggio_sweep', 'pedal_point', '3nps_run', 'string_skipping'],  arps: ['m', 'dim', 'dim7'],           scales: ['harmonic_minor', 'phrygian_dominant', 'minor'], defaultBpm: 112 },
    7:  { patterns: ['groups_of_4', 'string_skipping', 'diatonic_thirds'],             arps: ['7', 'm7', 'dim7'],            scales: ['blues_minor', 'mixolydian'],          defaultBpm: 90 },
    8:  { patterns: ['arpeggio_sweep', 'diatonic_thirds', 'string_skipping'],          arps: ['m7', '7', 'Maj7', 'm7b5'],    scales: ['melodic_minor', 'dorian', 'altered'], defaultBpm: 100 },
    9:  { patterns: ['string_skipping', 'arpeggio_sweep', 'diatonic_thirds'],          arps: ['Maj', '7', 'm'],              scales: ['mixolydian', 'major'],                defaultBpm: 108 },
    10: { patterns: ['string_skipping', 'arpeggio_sweep', 'pedal_point', '3nps_run'],  arps: ['dim7', 'm7b5', 'Maj7', 'm7'], scales: ['lydian', 'harmonic_minor', 'melodic_minor'], defaultBpm: 118 },
  };

  const spec = STAGE_SPECS[stageId] ?? STAGE_SPECS[6];
  const pattern = opts.patternOverride ?? spec.patterns[sIdx % spec.patterns.length];
  const arpQuality = opts.arpQualityOverride ?? spec.arps[sIdx % spec.arps.length];
  const scaleId = opts.scaleId && getScale(opts.scaleId) ? opts.scaleId : spec.scales[sIdx % spec.scales.length];
  const bpm = Math.max(spec.defaultBpm, opts.targetBpm ?? spec.defaultBpm);

  return generateConservatoryEtude({
    pattern,
    rootPc: opts.rootPc,
    scaleId,
    arpQuality,
    positionIndex: sIdx % 5,
    bpm,
    sweepStrings: stageId >= 6 ? 5 : 3,
    unitarStringIdx: sIdx % 3,
  });
}
