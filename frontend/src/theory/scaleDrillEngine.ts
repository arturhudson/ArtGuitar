// ============================================================================
// ARTGUITAR v5 — Comprehensive "Sobe & Desce" Scale Drill Engine
// Generates 12 melodic/technical patterns × 4 directions × 5 neck geometries ×
// 3 picking/legato articulations for ANY scale & tuning, complete with SVG
// fretboard dots/arrows, highlight window, AlphaTex score, and beat cues!
// ============================================================================

import { mod12, PT_NOTE_LABELS, spellPitchClass, type PitchClass } from './notes';
import { getScale, spellScale } from './scales';
import { buildFretboardShape, getShapePositions, type FretNote } from './shapes';
import { getFretMidi, TUNINGS, type TuningDef } from './tunings';
import { studyBeatsToAlphaTex } from './scaleMasteryEngine';
import type { StudyBeat } from './arpeggioMixer';
import type { FretboardArrow, FretboardDot } from '../components/Fretboard/InteractiveFretboard';

export type ScaleDrillPatternId =
  | 'linear'
  | 'thirds'
  | 'fourths'
  | 'sixths'
  | 'groups_3'
  | 'groups_4'
  | 'groups_5'
  | 'groups_6'
  | 'triads_broken'
  | 'tetrads_7th'
  | 'pedal_root'
  | 'zigzag_pendulum';

export type ScaleDrillDirection = 'up_down' | 'down_up' | 'up_only' | 'down_only';

export type ScaleDrillGeometry = '3nps' | 'caged' | 'diagonal_3oct' | 'two_strings' | 'one_string';

export type ScaleDrillArticulation = 'alternate' | 'legato' | 'economy';

export interface ScaleDrillPatternMeta {
  id: ScaleDrillPatternId;
  label: string;
  shortLabel: string;
  formulaHint: string;
  musicalGoalPt: string;
  defaultSubdivision: '8' | '16';
}

export const SCALE_DRILL_PATTERNS: readonly ScaleDrillPatternMeta[] = [
  {
    id: 'linear',
    label: '1. Escala Linear (Grau a Grau)',
    shortLabel: 'Linear',
    formulaHint: '1 – 2 – 3 – 4 – 5 – 6 – 7',
    musicalGoalPt: 'Memorização espacial pura do desenho e sincronismo rigoroso de palheta.',
    defaultSubdivision: '8',
  },
  {
    id: 'thirds',
    label: '2. Saltos em Terças (3ªs Diatônicas)',
    shortLabel: 'Terças (3ªs)',
    formulaHint: '1–3, 2–4, 3–5, 4–6...',
    musicalGoalPt: 'Quebra o som "mecânico de escada" criando frases musicais com contorno vocal.',
    defaultSubdivision: '8',
  },
  {
    id: 'fourths',
    label: '3. Saltos em Quartas (4ªs Modernas)',
    shortLabel: 'Quartas (4ªs)',
    formulaHint: '1–4, 2–5, 3–6, 4–7...',
    musicalGoalPt: 'Sonoridade aberta estilo Eric Johnson, Greg Howe e Fusion moderno com rolamento de dedo.',
    defaultSubdivision: '8',
  },
  {
    id: 'sixths',
    label: '4. Saltos Largos em Sextas (6ªs)',
    shortLabel: 'Sextas (6ªs)',
    formulaHint: '1–6, 2–7, 3–8...',
    musicalGoalPt: 'Precisão de salto de cordas (string crossing) e frases amplas tipo Allan Holdsworth / Country.',
    defaultSubdivision: '8',
  },
  {
    id: 'groups_3',
    label: '5. Terciolinas / Grupos de 3 (Triplets)',
    shortLabel: 'Grupos de 3',
    formulaHint: '1–2–3, 2–3–4, 3–4–5...',
    musicalGoalPt: 'Padrão clássico de blues-rock e neoclássico para ganhar fluxo sem quebrar a mão.',
    defaultSubdivision: '8',
  },
  {
    id: 'groups_4',
    label: '6. Grupos de 4 (Semicolcheias)',
    shortLabel: 'Grupos de 4',
    formulaHint: '1–2–3–4, 2–3–4–5...',
    musicalGoalPt: 'Rei dos exercícios de técnica (Gilbert / Petrucci): fortalece os 4 dedos dentro do pulso 4/4.',
    defaultSubdivision: '16',
  },
  {
    id: 'groups_5',
    label: '7. Grupos de 5 (Fives — Polirrítmico)',
    shortLabel: 'Grupos de 5',
    formulaHint: '1–2–3–4–5, 2–3–4–5–6...',
    musicalGoalPt: 'Desloca os acentos naturalmente sobre o compasso 4/4 (assinatura Paul Gilbert / Guthrie Govan).',
    defaultSubdivision: '16',
  },
  {
    id: 'groups_6',
    label: '8. Sextinas de Velocidade (Grupos de 6)',
    shortLabel: 'Grupos de 6',
    formulaHint: '1–2–3–4–5–6, 2–3–4–5–6–7...',
    musicalGoalPt: 'Fluxo fluido de 6 notas por tempo para corridas rápidas estilo Kiko Loureiro e Yngwie.',
    defaultSubdivision: '16',
  },
  {
    id: 'triads_broken',
    label: '9. Tríades Diatônicas Quebradas (1–3–5)',
    shortLabel: 'Tríades',
    formulaHint: '1–3–5, 2–4–6, 3–5–7...',
    musicalGoalPt: 'Une teoria e técnica: escuta cada acorde do campo harmônico enquanto sobe e desce a escala.',
    defaultSubdivision: '8',
  },
  {
    id: 'tetrads_7th',
    label: '10. Arpejos Diatônicos de 7ª (1–3–5–7)',
    shortLabel: 'Tétrades (7ª)',
    formulaHint: '1–3–5–7, 2–4–6–8...',
    musicalGoalPt: 'Vocabulário instantâneo de Jazz, Fusion e Metal Progressivo percorrendo os acordes da escala.',
    defaultSubdivision: '16',
  },
  {
    id: 'pedal_root',
    label: '11. Pedal Point na Tônica (Barroco / Metal)',
    shortLabel: 'Pedal Point',
    formulaHint: '1–2, 1–3, 1–4, 1–5...',
    musicalGoalPt: 'Âncora na nota mais grave (ou mais aguda na descida) criando drama estilo Bach / Angra.',
    defaultSubdivision: '16',
  },
  {
    id: 'zigzag_pendulum',
    label: '12. Pêndulo Zigue-Zague (Sobe 3, Volta 1)',
    shortLabel: 'Zigue-Zague',
    formulaHint: '1–2–3–2, 3–4–5–4...',
    musicalGoalPt: 'Movimento contínuo de ida e volta evitando padrões retos previsíveis.',
    defaultSubdivision: '16',
  },
];

export const SCALE_DRILL_DIRECTIONS: readonly { id: ScaleDrillDirection; label: string }[] = [
  { id: 'up_down', label: 'Sobe e Desce (Completo)' },
  { id: 'down_up', label: 'Desce e Sobe' },
  { id: 'up_only', label: 'Só Subindo' },
  { id: 'down_only', label: 'Só Descendo' },
];

export const SCALE_DRILL_GEOMETRIES: readonly { id: ScaleDrillGeometry; label: string; desc: string }[] = [
  { id: '3nps', label: '3 Notas / Corda', desc: 'Simetria ideal para velocidade e palhetada alternada/legato' },
  { id: 'caged', label: 'Caixas CAGED', desc: '5 posições tradicionais coladas aos acordes' },
  { id: 'diagonal_3oct', label: 'Diagonal (3 Oitavas)', desc: 'Conecta grave ao agudo atravessando o braço todo' },
  { id: 'two_strings', label: '2 Cordas (Par)', desc: 'Desenvolvimento horizontal em pares vizinhos de cordas' },
  { id: 'one_string', label: '1 Corda (Unitar)', desc: 'Enxerga os intervalos reais sem memória visual de caixa' },
];

export const SCALE_DRILL_ARTICULATIONS: readonly { id: ScaleDrillArticulation; label: string }[] = [
  { id: 'alternate', label: 'Alternada (↓ ↑)' },
  { id: 'legato', label: 'Legato (h / p)' },
  { id: 'economy', label: 'Economy Picking' },
];

export interface ScaleDrillResult {
  title: string;
  subtitle: string;
  rootPc: PitchClass;
  scaleId: string;
  patternId: ScaleDrillPatternId;
  direction: ScaleDrillDirection;
  geometry: ScaleDrillGeometry;
  positionIndex: number;
  bpm: number;
  beats: StudyBeat[];
  alphaTex: string;
  dots: FretboardDot[];
  arrows: FretboardArrow[];
  highlightWindow: [number, number] | null;
  beatFretKeys: string[];
  beatNoteNames: string[];
  beatMidis: number[];
  positionOptions: readonly { index: number; label: string }[];
  summaryPt: string;
}

function noteRole(semi: number): FretboardDot['role'] {
  if (semi === 0) return 'root';
  if (semi === 3 || semi === 4) return 'third';
  if (semi === 7) return 'fifth';
  if (semi === 10 || semi === 11) return 'seventh';
  return 'scale';
}

function collectOrderedNotes(opts: {
  rootPc: PitchClass;
  scaleId: string;
  geometry: ScaleDrillGeometry;
  positionIndex: number;
  tuning: TuningDef;
}): {
  asc: FretNote[];
  dots: FretboardDot[];
  arrows: FretboardArrow[];
  highlightWindow: [number, number] | null;
  positionOptions: { index: number; label: string }[];
} {
  const { rootPc, geometry, positionIndex, tuning } = opts;
  const scale = getScale(opts.scaleId || 'major');
  const spelled = spellScale(rootPc, scale.id);

  // Ghost background of the scale on the full neck (helps spatial context)
  const fullShape = buildFretboardShape({
    rootPc,
    degrees: scale.degrees,
    tuning,
    system: 'full',
    positionIndex: 0,
  });

  let activeNotes: FretNote[] = [];
  let highlightWindow: [number, number] | null = null;
  let positionOptions: { index: number; label: string }[] = [];
  const arrows: FretboardArrow[] = [];

  if (geometry === '3nps' || geometry === 'caged' || geometry === 'diagonal_3oct') {
    const sys =
      geometry === 'caged'
        ? 'caged'
        : geometry === 'diagonal_3oct'
        ? 'diagonal'
        : scale.degrees.length >= 6
        ? '3nps'
        : '2nps';
    const positions = getShapePositions(sys, scale.degrees.length, tuning);
    positionOptions = positions.map((p) => ({ index: p.index, label: p.label }));
    const clampedIdx = Math.max(0, Math.min(positions.length - 1, positionIndex));
    const sh = buildFretboardShape({
      rootPc,
      degrees: scale.degrees,
      tuning,
      system: sys,
      positionIndex: clampedIdx,
    });
    activeNotes = [...sh.notes].sort((a, b) => a.midi - b.midi || b.s - a.s);
    highlightWindow = sh.windowBounds;
  } else if (geometry === 'two_strings') {
    const pairs: [number, number][] = [
      [5, 4], // E + A
      [4, 3], // A + D
      [3, 2], // D + G
      [2, 1], // G + B
      [1, 0], // B + e
    ];
    const pairNames = ['6ª–5ª (E–A)', '5ª–4ª (A–D)', '4ª–3ª (D–G)', '3ª–2ª (G–B)', '2ª–1ª (B–e)'];
    positionOptions = pairNames.map((label, index) => ({ index, label }));
    const pIdx = Math.max(0, Math.min(pairs.length - 1, positionIndex));
    const [lowStr, highStr] = pairs[pIdx];
    const candidates = fullShape.notes.filter(
      (n) => (n.s === lowStr || n.s === highStr) && n.f <= 16
    );
    // Walk up low string into high string smoothly
    const sortedByMidi = [...candidates].sort((a, b) => a.midi - b.midi || b.s - a.s);
    const seenMidi = new Set<number>();
    for (const n of sortedByMidi) {
      if (seenMidi.has(n.midi)) continue;
      seenMidi.add(n.midi);
      activeNotes.push(n);
    }
    activeNotes = activeNotes.slice(0, 14);
    if (activeNotes.length) {
      const frets = activeNotes.map((n) => n.f);
      highlightWindow = [Math.min(...frets), Math.max(...frets)];
    }
  } else {
    // one_string (Unitar)
    const strLabels = ['1ª (e)', '2ª (B)', '3ª (G)', '4ª (D)', '5ª (A)', '6ª (E)'];
    positionOptions = strLabels.map((label, index) => ({ index, label }));
    const sIdx = Math.max(0, Math.min(5, positionIndex));
    const sh = buildFretboardShape({
      rootPc,
      degrees: scale.degrees,
      tuning,
      system: 'unitar',
      positionIndex: sIdx,
    });
    activeNotes = [...sh.notes].filter((n) => n.f <= 19).sort((a, b) => a.f - b.f);
    if (activeNotes.length) {
      highlightWindow = [activeNotes[0].f, activeNotes[activeNotes.length - 1].f];
    }
  }

  // Deduplicate ascending MIDI pitches (keep clean single path ascending)
  const asc: FretNote[] = [];
  const seenAscMidi = new Set<number>();
  for (const n of activeNotes) {
    if (seenAscMidi.has(n.midi)) continue;
    seenAscMidi.add(n.midi);
    asc.push(n);
  }

  // Horizontal slide arrows for linear 1-string or diagonal walks
  if (geometry === 'one_string' || geometry === 'diagonal_3oct') {
    for (let i = 0; i + 1 < asc.length; i++) {
      if (asc[i].s === asc[i + 1].s && Math.abs(asc[i + 1].f - asc[i].f) >= 1 && i < 6) {
        arrows.push({
          s: asc[i].s,
          fromFret: asc[i].f,
          toFret: asc[i + 1].f,
          color: '#14d8a5',
        });
      }
    }
  }

  const activeKeySet = new Set(asc.map((n) => `${n.s}_${n.f}`));
  const charSet = new Set<number>(scale.characteristicSemis);
  const dots: FretboardDot[] = fullShape.notes.map((n) => {
    const inShape = activeKeySet.has(`${n.s}_${n.f}`);
    const isChar = charSet.has(n.degree.semi);
    const label = spelled.byPc.get(n.pc)?.name ?? spellPitchClass(n.pc, scale.isMinorType);
    return {
      s: n.s,
      f: n.f,
      label,
      subLabel: n.degree.label,
      role: inShape ? (isChar ? 'characteristic' : noteRole(n.degree.semi)) : 'ghost',
      dimmed: !inShape,
      tooltip: `${label} (${n.degree.label}) • Corda ${n.s + 1}, Casa ${n.f}`,
    };
  });

  return { asc, dots, arrows, highlightWindow, positionOptions };
}

function applyPatternToPass(pool: readonly FretNote[], patternId: ScaleDrillPatternId): FretNote[] {
  const n = pool.length;
  if (n === 0) return [];
  if (n === 1) return [pool[0]];

  const out: FretNote[] = [];
  switch (patternId) {
    case 'linear':
      return [...pool];

    case 'thirds': {
      const step = Math.min(2, n - 1);
      for (let i = 0; i + step < n; i++) out.push(pool[i], pool[i + step]);
      if (!out.length) out.push(...pool);
      return out;
    }

    case 'fourths': {
      const step = Math.min(3, n - 1);
      for (let i = 0; i + step < n; i++) out.push(pool[i], pool[i + step]);
      if (!out.length) out.push(...pool);
      return out;
    }

    case 'sixths': {
      const step = Math.min(5, n - 1);
      for (let i = 0; i + step < n; i++) out.push(pool[i], pool[i + step]);
      if (!out.length) out.push(...pool);
      return out;
    }

    case 'groups_3': {
      if (n < 3) return [...pool];
      for (let i = 0; i + 2 < n; i++) out.push(pool[i], pool[i + 1], pool[i + 2]);
      return out;
    }

    case 'groups_4': {
      if (n < 4) return [...pool];
      for (let i = 0; i + 3 < n; i++) out.push(pool[i], pool[i + 1], pool[i + 2], pool[i + 3]);
      return out;
    }

    case 'groups_5': {
      if (n < 5) return [...pool];
      for (let i = 0; i + 4 < n; i++) {
        out.push(pool[i], pool[i + 1], pool[i + 2], pool[i + 3], pool[i + 4]);
      }
      return out;
    }

    case 'groups_6': {
      if (n < 6) return [...pool];
      for (let i = 0; i + 5 < n; i++) {
        out.push(pool[i], pool[i + 1], pool[i + 2], pool[i + 3], pool[i + 4], pool[i + 5]);
      }
      return out;
    }

    case 'triads_broken': {
      if (n < 5) return applyPatternToPass(pool, 'thirds');
      for (let i = 0; i + 4 < n; i++) out.push(pool[i], pool[i + 2], pool[i + 4]);
      return out;
    }

    case 'tetrads_7th': {
      if (n < 7) return applyPatternToPass(pool, 'triads_broken');
      for (let i = 0; i + 6 < n; i++) out.push(pool[i], pool[i + 2], pool[i + 4], pool[i + 6]);
      return out;
    }

    case 'pedal_root': {
      const anchor = pool[0];
      for (let i = 1; i < n; i++) {
        out.push(anchor, pool[i]);
      }
      return out;
    }

    case 'zigzag_pendulum': {
      if (n < 3) return [...pool];
      for (let i = 0; i + 2 < n; i += 2) {
        out.push(pool[i], pool[i + 1], pool[i + 2], pool[i + 1]);
      }
      return out;
    }
  }
}

export function generateScaleDrill(opts: {
  rootPc: PitchClass;
  scaleId: string;
  patternId?: ScaleDrillPatternId;
  direction?: ScaleDrillDirection;
  geometry?: ScaleDrillGeometry;
  positionIndex?: number;
  articulation?: ScaleDrillArticulation;
  subdivision?: '8' | '16';
  bpm?: number;
  tuning?: TuningDef;
}): ScaleDrillResult {
  const tuning = opts.tuning ?? TUNINGS.standard;
  const rootPc = mod12(opts.rootPc);
  const scale = getScale(opts.scaleId || 'major');
  const patternId = opts.patternId ?? 'linear';
  const direction = opts.direction ?? 'up_down';
  const geometry = opts.geometry ?? '3nps';
  const positionIndex = opts.positionIndex ?? 0;
  const articulation = opts.articulation ?? 'alternate';
  const patternMeta = SCALE_DRILL_PATTERNS.find((p) => p.id === patternId) ?? SCALE_DRILL_PATTERNS[0];
  const sub = opts.subdivision ?? patternMeta.defaultSubdivision;
  const bpm = Math.max(40, Math.min(220, opts.bpm ?? (sub === '16' ? 84 : 104)));

  const { asc, dots, arrows, highlightWindow, positionOptions } = collectOrderedNotes({
    rootPc,
    scaleId: scale.id,
    geometry,
    positionIndex,
    tuning,
  });

  const desc = [...asc].reverse();
  let seq: FretNote[] = [];

  if (direction === 'up_only') {
    seq = applyPatternToPass(asc, patternId);
  } else if (direction === 'down_only') {
    seq = applyPatternToPass(desc, patternId);
  } else if (direction === 'up_down') {
    const upPass = applyPatternToPass(asc, patternId);
    const downPass = applyPatternToPass(desc, patternId);
    if (
      upPass.length &&
      downPass.length &&
      upPass[upPass.length - 1].midi === downPass[0].midi
    ) {
      seq = [...upPass, ...downPass.slice(1)];
    } else {
      seq = [...upPass, ...downPass];
    }
  } else {
    // down_up
    const downPass = applyPatternToPass(desc, patternId);
    const upPass = applyPatternToPass(asc, patternId);
    if (
      downPass.length &&
      upPass.length &&
      downPass[downPass.length - 1].midi === upPass[0].midi
    ) {
      seq = [...downPass, ...upPass.slice(1)];
    } else {
      seq = [...downPass, ...upPass];
    }
  }

  // Cap at 64 events so UI/AlphaTab remains crisp while preserving start + return home note
  if (seq.length > 64) {
    seq = [...seq.slice(0, 63), seq[seq.length - 1]];
  }

  const beats: StudyBeat[] = [];
  const beatFretKeys: string[] = [];
  const beatNoteNames: string[] = [];
  const beatMidis: number[] = [];
  const spelled = spellScale(rootPc, scale.id);

  seq.forEach((n, idx) => {
    const prev = idx > 0 ? seq[idx - 1] : null;
    let tech = idx % 2 === 0 ? '↓' : '↑';
    if (articulation === 'legato' && prev) {
      if (prev.s === n.s && n.f > prev.f) tech = 'h';
      else if (prev.s === n.s && n.f < prev.f) tech = 'p';
      else tech = '↓';
    } else if (articulation === 'economy' && prev) {
      if (n.s < prev.s) tech = '↓'; // moving toward treble string
      else if (n.s > prev.s) tech = '↑'; // moving toward bass string
      else tech = idx % 2 === 0 ? '↓' : '↑';
    }

    beats.push({
      dur: sub,
      tech,
      notes: [{ s: Math.max(1, Math.min(6, n.s + 1)), f: Math.max(0, Math.min(24, n.f)) }],
    });
    beatFretKeys.push(`${n.s}_${n.f}`);
    const noteName = spelled.byPc.get(n.pc)?.name ?? spellPitchClass(n.pc, scale.isMinorType);
    beatNoteNames.push(noteName);
    beatMidis.push(getFretMidi(tuning, n.s, n.f));
  });

  const rootLabel = spellPitchClass(rootPc, scale.isMinorType);
  const title = `${rootLabel} ${scale.shortName} — ${patternMeta.shortLabel}`;
  const dirLabel = SCALE_DRILL_DIRECTIONS.find((d) => d.id === direction)?.label ?? direction;
  const geomLabel = SCALE_DRILL_GEOMETRIES.find((g) => g.id === geometry)?.label ?? geometry;
  const posLabel = positionOptions.find((p) => p.index === positionIndex)?.label ?? positionOptions[0]?.label ?? '';
  const subtitle = `${dirLabel} • ${geomLabel}${posLabel ? ` (${posLabel})` : ''} • ${PT_NOTE_LABELS[rootPc]} • ${beats.length} notas`;
  const alphaTex = studyBeatsToAlphaTex(title, bpm, beats);

  return {
    title,
    subtitle,
    rootPc,
    scaleId: scale.id,
    patternId,
    direction,
    geometry,
    positionIndex: Math.max(0, Math.min(Math.max(0, positionOptions.length - 1), positionIndex)),
    bpm,
    beats,
    alphaTex,
    dots,
    arrows,
    highlightWindow,
    beatFretKeys,
    beatNoteNames,
    beatMidis,
    positionOptions,
    summaryPt: `${patternMeta.musicalGoalPt} Fórmula: ${patternMeta.formulaHint}.`,
  };
}
