// ============================================================================
// ARTGUITAR v5 — 12-Key Full-Neck Scale Mastery & Position Connection Engine
// Generates real StudyBeat[], AlphaTex scores, SVG FretboardDots, Slide
// FretboardArrows & No-Look 12-Key Same-Zone workouts for ANY scale & tuning!
// ============================================================================

import { mod12, PT_NOTE_LABELS, spellPitchClass, type PitchClass } from './notes';
import { getScale, spellScale } from './scales';
import { buildFretboardShape, getShapePositions, type FretNote } from './shapes';
import { getFretMidi, TUNINGS, type TuningDef } from './tunings';
import type { StudyBeat } from './arpeggioMixer';
import type { FretboardArrow, FretboardDot } from '../components/Fretboard/InteractiveFretboard';

export type ScaleMasteryModeId =
  | 'full_neck_connected'
  | 'same_zone_12keys'
  | 'diagonal_3oct'
  | 'melodic_intervals'
  | 'diatonic_triads'
  | 'groups_precision'
  | 'unitar_horizontal';

export type KeyRotationOrder = 'single' | 'cycle4' | 'cycle5' | 'chromatic' | 'major3rds';

export interface ScaleMasteryModeMeta {
  id: ScaleMasteryModeId;
  label: string;
  shortLabel: string;
  desc: string;
}

export const SCALE_MASTERY_MODES: readonly ScaleMasteryModeMeta[] = [
  {
    id: 'full_neck_connected',
    label: 'Braço Inteiro Conectado (Slides de Pivô)',
    shortLabel: 'Braço Conectado',
    desc: 'Costura todas as posições da escala da casa 0 até a 22 usando slides explícitos entre regiões.',
  },
  {
    id: 'same_zone_12keys',
    label: '12 Tons na Mesma Região ("Sem Tirar a Mão")',
    shortLabel: '12 Tons Mesma Região',
    desc: 'Rotaciona os 12 tons sem sair da janela de 5 casas escolhida — fluência absoluta no braço.',
  },
  {
    id: 'diagonal_3oct',
    label: 'Diagonal 3 Oitavas (Grave → Aguda)',
    shortLabel: 'Diagonal 3 Oct',
    desc: 'Travessia contínua da 6ª corda até a região aguda da 1ª corda conectando 3 oitavas.',
  },
  {
    id: 'melodic_intervals',
    label: 'Intervalos Melódicos (3ªs, 4ªs e 6ªs)',
    shortLabel: '3ªs / 4ªs / 6ªs',
    desc: 'Quebra o som linear de "subir escala" com saltos melódicos diatônicos cruzando o braço.',
  },
  {
    id: 'diatonic_triads',
    label: 'Tríades Diatônicas da Escala (Grupos de 3 Cordas)',
    shortLabel: 'Tríades no Braço',
    desc: 'Sobe e conecta todas as tríades do campo harmônico ao longo do braço.',
  },
  {
    id: 'groups_precision',
    label: 'Grupos de 4, 5 (Fives) & String Skipping',
    shortLabel: 'Grupos 4/5 & Skip',
    desc: 'Padrões rítmico-mecânicos de alta velocidade e precisão em 3-NPS / Pentatônica.',
  },
  {
    id: 'unitar_horizontal',
    label: 'Horizontal em 1 & 2 Cordas (Mick Goodrick)',
    shortLabel: '1–2 Cordas (Unitar)',
    desc: 'Domine graus e intervalos horizontalmente sem depender de desenhos verticais.',
  },
];

export interface ScaleMasteryStepSummary {
  keyPc: PitchClass;
  keyName: string;
  chordSymbol: string;
  label: string;
  barStart: number;
  barEnd: number;
}

export interface ScaleMasteryStudy {
  title: string;
  subtitle: string;
  rootPc: PitchClass;
  scaleId: string;
  mode: ScaleMasteryModeId;
  keyOrder: KeyRotationOrder;
  keysSequence: PitchClass[];
  bpm: number;
  beats: StudyBeat[];
  alphaTex: string;
  dots: FretboardDot[];
  arrows: FretboardArrow[];
  highlightWindow: [number, number] | null;
  stepsSummary: ScaleMasteryStepSummary[];
}

export function buildKeyRotationSequence(startRoot: PitchClass, order: KeyRotationOrder): PitchClass[] {
  const start = mod12(startRoot);
  if (order === 'single') return [start];
  const stepMap: Record<Exclude<KeyRotationOrder, 'single'>, number> = {
    cycle4: 5,
    cycle5: 7,
    chromatic: 1,
    major3rds: 4,
  };
  const step = stepMap[order];
  const out: PitchClass[] = [];
  const seen = new Set<number>();
  for (let i = 0; i < 12; i++) {
    const k = mod12(start + i * step);
    if (!seen.has(k)) {
      seen.add(k);
      out.push(k);
    }
  }
  // Complete remaining keys if major3rds (cycle length 3 -> transpose +1 semitone per orbit)
  for (let off = 1; out.length < 12 && off < 12; off++) {
    for (let i = 0; i < 12 && out.length < 12; i++) {
      const k = mod12(start + off + i * step);
      if (!seen.has(k)) {
        seen.add(k);
        out.push(k);
      }
    }
  }
  return out;
}

function toBeat(s0: number, f: number, dur: '4' | '8' | '16', tech = '↓'): StudyBeat {
  return {
    dur,
    tech,
    notes: [{ s: Math.max(1, Math.min(6, s0 + 1)), f: Math.max(0, Math.min(24, f)) }],
  };
}

export function studyBeatsToAlphaTex(
  title: string,
  bpm: number,
  beats: readonly StudyBeat[],
  barChords?: Map<number, string>
): string {
  const safeTitle = String(title || 'Estudo ArtGuitar').replace(/"/g, "'");
  const cleanBeats = beats.length ? beats : [{ dur: '4', tech: '↓', notes: [{ s: 6, f: 5 }] }];
  const tokens: string[] = [];
  let qAccum = 0;
  let barIdx = 1;
  cleanBeats.forEach((b, idx) => {
    if (idx === 0 && barChords?.get(1)) {
      tokens.push(`\\text "${barChords.get(1)}"`);
    }
    const dur = ['1', '2', '4', '8', '16', '32'].includes(b.dur) ? b.dur : '8';
    const dNum = Number(dur);
    const beatQ = 4 / (dNum || 8);
    if (b.notes.length === 0) {
      tokens.push(`r.${dur}`);
    } else if (b.notes.length === 1) {
      const n = b.notes[0];
      const sl = b.tech === 's' || b.tech === 'sl' ? '{sl}' : b.tech === 'h' || b.tech === 'p' ? '{h}' : '';
      tokens.push(`${n.f}.${n.s}.${dur}${sl}`);
    } else {
      tokens.push(`(${b.notes.map((n) => `${n.f}.${n.s}`).join(' ')}).${dur}`);
    }
    qAccum += beatQ;
    if (qAccum >= 3.99 && idx < cleanBeats.length - 1) {
      tokens.push('|');
      qAccum = 0;
      barIdx += 1;
      const lbl = barChords?.get(barIdx);
      if (lbl) tokens.push(`\\text "${lbl}"`);
    }
  });
  return `\\title "${safeTitle}"\n\\tempo ${Math.max(40, Math.min(240, Math.round(bpm)))}\n.\n${tokens.join(' ')} |`;
}

function noteRoleFromDegree(semi: number): FretboardDot['role'] {
  if (semi === 0) return 'root';
  if (semi === 3 || semi === 4) return 'third';
  if (semi === 7) return 'fifth';
  if (semi === 10 || semi === 11) return 'seventh';
  return 'scale';
}

function scaleDotsForRegion(
  rootPc: PitchClass,
  scaleId: string,
  tuning: TuningDef,
  fretRange?: [number, number] | null
): FretboardDot[] {
  const sc = getScale(scaleId);
  const spelled = spellScale(rootPc, sc.id);
  const shape = buildFretboardShape({
    rootPc,
    degrees: sc.degrees,
    tuning,
    system: 'full',
    positionIndex: 0,
  });
  return shape.notes.map((n) => {
    const inside = !fretRange || (n.f >= fretRange[0] && n.f <= fretRange[1]);
    return {
      s: n.s,
      f: n.f,
      label: spelled.byPc.get(n.pc)?.name ?? spellPitchClass(n.pc, sc.isMinorType),
      subLabel: n.degree.label,
      role: noteRoleFromDegree(n.degree.semi),
      dimmed: !inside,
    };
  });
}

function collectZoneScaleAsc(
  rootPc: PitchClass,
  scaleId: string,
  tuning: TuningDef,
  minFret: number,
  maxFret: number
): FretNote[] {
  const sc = getScale(scaleId);
  const shape = buildFretboardShape({
    rootPc,
    degrees: sc.degrees,
    tuning,
    system: 'full',
    positionIndex: 0,
  });
  const zoneNotes = shape.notes.filter((n) => n.f >= minFret && n.f <= maxFret);
  const chosen: FretNote[] = [];
  const seenMidi = new Set<number>();
  zoneNotes.sort((a, b) => a.midi - b.midi || b.s - a.s);
  for (const n of zoneNotes) {
    if (!seenMidi.has(n.midi)) {
      seenMidi.add(n.midi);
      chosen.push(n);
    }
  }
  return chosen;
}

export function generateScaleMasteryStudy(opts: {
  mode: ScaleMasteryModeId;
  rootPc: PitchClass;
  scaleId: string;
  keyOrder?: KeyRotationOrder;
  fretWindow?: [number, number];
  intervalStep?: 2 | 3 | 5; // 2=3rds, 3=4ths, 5=6ths (scale degree steps)
  unitarStringIdx?: number;
  bpm?: number;
  tuning?: TuningDef;
}): ScaleMasteryStudy {
  const tuning = opts.tuning ?? TUNINGS.standard;
  const rootPc = mod12(opts.rootPc);
  const scale = getScale(opts.scaleId || 'minor');
  const keyOrder: KeyRotationOrder =
    opts.mode === 'same_zone_12keys'
      ? opts.keyOrder && opts.keyOrder !== 'single'
        ? opts.keyOrder
        : 'cycle4'
      : opts.keyOrder ?? 'single';
  const fretWindow: [number, number] = opts.fretWindow ?? [5, 9];
  const bpm = Math.max(45, Math.min(220, opts.bpm ?? 92));

  const keysSequence = buildKeyRotationSequence(rootPc, keyOrder);
  const rootShort = spellPitchClass(rootPc, scale.isMinorType);
  const suffix = scale.isMinorType ? 'm' : '';

  const beats: StudyBeat[] = [];
  const arrows: FretboardArrow[] = [];
  const barChords = new Map<number, string>();
  const stepsSummary: ScaleMasteryStepSummary[] = [];
  let highlightWindow: [number, number] | null = null;
  let dots = scaleDotsForRegion(rootPc, scale.id, tuning, null);

  if (opts.mode === 'full_neck_connected') {
    const sys = scale.degrees.length >= 6 ? '3nps' : '2nps';
    const posOpts = getShapePositions(sys, scale.degrees.length, tuning);
    const maxPos = Math.min(5, posOpts.length);
    for (let p = 0; p < maxPos; p++) {
      const sh = buildFretboardShape({
        rootPc,
        degrees: scale.degrees,
        tuning,
        system: sys,
        positionIndex: p,
      });
      const asc = [...sh.notes].sort((a, b) => a.midi - b.midi || b.s - a.s);
      const half = asc.slice(0, Math.min(12, asc.length));
      const nextSh =
        p + 1 < maxPos
          ? buildFretboardShape({
              rootPc,
              degrees: scale.degrees,
              tuning,
              system: sys,
              positionIndex: p + 1,
            })
          : null;
      const barNo = Math.floor(beats.length / 8) + 1;
      barChords.set(barNo, `${rootShort}${suffix} • ${sh.label || `Pos ${p + 1}`}`);
      half.forEach((n, idx) => {
        beats.push(toBeat(n.s, n.f, '8', idx % 2 === 0 ? '↓' : '↑'));
      });
      if (nextSh && half.length > 0) {
        const anchor = half[half.length - 1];
        const target = nextSh.notes.find((n) => n.s === anchor.s && n.f > anchor.f && n.f - anchor.f <= 4);
        if (target) {
          arrows.push({
            s: anchor.s,
            fromFret: anchor.f,
            toFret: target.f,
            label: `P${p + 1}→${p + 2}`,
            color: '#14d8a5',
          });
          beats.push(toBeat(target.s, target.f, '8', 's'));
        }
      }
    }
    const barEnd = Math.max(1, Math.ceil(beats.length / 8));
    stepsSummary.push({
      keyPc: rootPc,
      keyName: rootShort,
      chordSymbol: `${rootShort}${suffix}`,
      label: `Conexão ${maxPos} posições (${scale.shortName}) com slides de pivô`,
      barStart: 1,
      barEnd,
    });
    return {
      title: `Braço Conectado — ${scale.shortName} em ${rootShort}`,
      subtitle: `${maxPos} posições ligadas da casa grave à aguda com slides de pivô`,
      rootPc,
      scaleId: scale.id,
      mode: opts.mode,
      keyOrder: 'single',
      keysSequence: [rootPc],
      bpm,
      beats,
      alphaTex: studyBeatsToAlphaTex(`Braço Conectado — ${rootShort} ${scale.shortName}`, bpm, beats, barChords),
      dots,
      arrows,
      highlightWindow: null,
      stepsSummary,
    };
  }

  if (opts.mode === 'same_zone_12keys') {
    highlightWindow = fretWindow;
    dots = scaleDotsForRegion(rootPc, scale.id, tuning, fretWindow);
    let currentBar = 1;
    keysSequence.forEach((kPc) => {
      const kName = spellPitchClass(kPc, scale.isMinorType);
      const chordSym = `${kName}${suffix}`;
      const asc = collectZoneScaleAsc(kPc, scale.id, tuning, fretWindow[0], fretWindow[1]);
      const up = asc.slice(0, 6);
      const down = [...up].reverse().slice(1, 3);
      const barSlice = [...up, ...down];
      while (barSlice.length < 8 && asc.length > 0) {
        barSlice.push(asc[barSlice.length % asc.length]);
      }
      barChords.set(currentBar, chordSym);
      stepsSummary.push({
        keyPc: kPc,
        keyName: kName,
        chordSymbol: chordSym,
        label: `${chordSym} (casas ${fretWindow[0]}–${fretWindow[1]})`,
        barStart: currentBar,
        barEnd: currentBar,
      });
      barSlice.slice(0, 8).forEach((n, idx) => {
        beats.push(toBeat(n.s, n.f, '8', idx % 2 === 0 ? '↓' : '↑'));
      });
      currentBar += 1;
    });
    return {
      title: `12 Tons na Região ${fretWindow[0]}–${fretWindow[1]} — ${scale.shortName}`,
      subtitle: `Sem tirar a mão do lugar • Ordem: ${keyOrder.toUpperCase()} (${keysSequence.map((k) => spellPitchClass(k, scale.isMinorType)).join(' → ')})`,
      rootPc,
      scaleId: scale.id,
      mode: opts.mode,
      keyOrder,
      keysSequence,
      bpm,
      beats,
      alphaTex: studyBeatsToAlphaTex(`12 Tons Casas ${fretWindow[0]}-${fretWindow[1]} — ${scale.shortName}`, bpm, beats, barChords),
      dots,
      arrows,
      highlightWindow,
      stepsSummary,
    };
  }

  if (opts.mode === 'diagonal_3oct') {
    const sh = buildFretboardShape({
      rootPc,
      degrees: scale.degrees,
      tuning,
      system: 'diagonal',
      positionIndex: 0,
    });
    const asc = [...sh.notes].sort((a, b) => a.midi - b.midi || b.s - a.s);
    const seq = [...asc, ...[...asc].reverse().slice(1)].slice(0, 32);
    for (let i = 1; i < asc.length; i++) {
      if (asc[i].s === asc[i - 1].s && asc[i].f - asc[i - 1].f >= 2) {
        arrows.push({ s: asc[i].s, fromFret: asc[i - 1].f, toFret: asc[i].f, label: 'sl', color: '#14d8a5' });
      }
    }
    barChords.set(1, `${rootShort}${suffix}`);
    seq.forEach((n, idx) => beats.push(toBeat(n.s, n.f, '16', idx > 0 && seq[idx - 1].s === n.s && Math.abs(n.f - seq[idx - 1].f) >= 3 ? 's' : idx % 2 === 0 ? '↓' : '↑')));
    stepsSummary.push({
      keyPc: rootPc,
      keyName: rootShort,
      chordSymbol: `${rootShort}${suffix}`,
      label: `Diagonal 3 Oitavas em ${rootShort} ${scale.shortName}`,
      barStart: 1,
      barEnd: Math.max(1, Math.ceil(beats.length / 8)),
    });
    return {
      title: `Diagonal 3 Oitavas — ${scale.shortName} em ${rootShort}`,
      subtitle: 'Atravessa do bordão grave até a 1ª corda aguda conectando posições com slide',
      rootPc,
      scaleId: scale.id,
      mode: opts.mode,
      keyOrder: 'single',
      keysSequence: [rootPc],
      bpm,
      beats,
      alphaTex: studyBeatsToAlphaTex(`Diagonal 3 Oitavas — ${rootShort} ${scale.shortName}`, bpm, beats, barChords),
      dots,
      arrows,
      highlightWindow: null,
      stepsSummary,
    };
  }

  if (opts.mode === 'diatonic_triads') {
    const sets: readonly [number, number, number][] = [
      [2, 1, 0],
      [3, 2, 1],
    ];
    const triadStrings = sets[0];
    const pcs = scale.degrees.map((d) => mod12(rootPc + d.semi));
    barChords.set(1, `${rootShort}${suffix}`);
    for (let deg = 0; deg < Math.min(7, pcs.length); deg++) {
      const r = pcs[deg];
      const t = pcs[(deg + 2) % pcs.length];
      const f5 = pcs[(deg + 4) % pcs.length];
      const n1 = (() => {
        for (let f = 2; f <= 16; f++) if (mod12(getFretMidi(tuning, triadStrings[0], f)) === r) return f;
        return 5;
      })();
      const n2 = (() => {
        for (let f = Math.max(0, n1 - 2); f <= Math.min(20, n1 + 3); f++) {
          if (mod12(getFretMidi(tuning, triadStrings[1], f)) === t) return f;
        }
        return n1;
      })();
      const n3 = (() => {
        for (let f = Math.max(0, n1 - 3); f <= Math.min(20, n1 + 3); f++) {
          if (mod12(getFretMidi(tuning, triadStrings[2], f)) === f5) return f;
        }
        return n2;
      })();
      beats.push(toBeat(triadStrings[0], n1, '8', '↓'), toBeat(triadStrings[1], n2, '8', '↓'), toBeat(triadStrings[2], n3, '8', '↑'), toBeat(triadStrings[1], n2, '8', '↑'));
    }
    stepsSummary.push({
      keyPc: rootPc,
      keyName: rootShort,
      chordSymbol: `${rootShort}${suffix}`,
      label: `Tríades Diatônicas I–VII em ${rootShort} ${scale.shortName}`,
      barStart: 1,
      barEnd: Math.max(1, Math.ceil(beats.length / 8)),
    });
    return {
      title: `Tríades Diatônicas — ${scale.shortName} em ${rootShort}`,
      subtitle: 'Arpejos das 7 tríades do campo harmônico nas cordas 3–2–1',
      rootPc,
      scaleId: scale.id,
      mode: opts.mode,
      keyOrder: 'single',
      keysSequence: [rootPc],
      bpm,
      beats,
      alphaTex: studyBeatsToAlphaTex(`Tríades Diatônicas — ${rootShort} ${scale.shortName}`, bpm, beats, barChords),
      dots,
      arrows,
      highlightWindow: null,
      stepsSummary,
    };
  }

  // Remaining modes: melodic_intervals | groups_precision | unitar_horizontal (also rotatable across 12 keys!)
  let curBar = 1;
  const rotKeys = keyOrder === 'single' ? [rootPc] : keysSequence.slice(0, 12);
  rotKeys.forEach((kPc) => {
    const kShort = spellPitchClass(kPc, scale.isMinorType);
    const barNotes: FretNote[] = [];
    if (opts.mode === 'unitar_horizontal') {
      const targetStr = opts.unitarStringIdx ?? 0;
      const shape = buildFretboardShape({ rootPc: kPc, degrees: scale.degrees, tuning, system: 'unitar', positionIndex: targetStr });
      const asc = [...shape.notes].sort((a, b) => a.f - b.f).slice(0, 8);
      barNotes.push(...asc);
    } else {
      const sh = buildFretboardShape({
        rootPc: kPc,
        degrees: scale.degrees,
        tuning,
        system: scale.degrees.length >= 6 ? '3nps' : '2nps',
        positionIndex: 0,
      });
      const asc = [...sh.notes].sort((a, b) => a.midi - b.midi || b.s - a.s);
      if (opts.mode === 'melodic_intervals') {
        const ivStep = opts.intervalStep ?? 2;
        for (let i = 0; i + ivStep < asc.length && barNotes.length < 8; i++) {
          barNotes.push(asc[i], asc[i + ivStep]);
        }
      } else {
        for (let i = 0; i + 3 < asc.length && barNotes.length < 16; i++) {
          barNotes.push(asc[i], asc[i + 1], asc[i + 2], asc[i + 3]);
        }
      }
    }
    barChords.set(curBar, `${kShort}${suffix}`);
    barNotes.slice(0, 8).forEach((n, idx) => beats.push(toBeat(n.s, n.f, '16', idx % 2 === 0 ? '↓' : '↑')));
    stepsSummary.push({
      keyPc: kPc,
      keyName: kShort,
      chordSymbol: `${kShort}${suffix}`,
      label: `${kShort} ${scale.shortName}`,
      barStart: curBar,
      barEnd: curBar,
    });
    curBar += 1;
  });

  const modeMeta = SCALE_MASTERY_MODES.find((m) => m.id === opts.mode)!;
  return {
    title: `${modeMeta.shortLabel} — ${scale.shortName} (${rotKeys.length > 1 ? '12 Tons' : rootShort})`,
    subtitle: `${modeMeta.desc} • ${PT_NOTE_LABELS[rootPc]}`,
    rootPc,
    scaleId: scale.id,
    mode: opts.mode,
    keyOrder,
    keysSequence: rotKeys,
    bpm,
    beats,
    alphaTex: studyBeatsToAlphaTex(`${modeMeta.shortLabel} — ${rootShort} ${scale.shortName}`, bpm, beats, barChords),
    dots,
    arrows,
    highlightWindow,
    stepsSummary,
  };
}
