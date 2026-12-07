// ============================================================================
// GUITAR ATELIER PRO — Solo & Mixed Arpeggios Engine (All Shapes, Scales & Modes)
// Supports 1, 2, or 3 simultaneous arpeggios projected inside ANY shape
// (Full Neck, CAGED, 3-NPS, 2-NPS, Sweep 3-String, Sweep 5-String, Unitar,
// Diagonal, String Skipping), with Pivot Tones (A ∩ B), Magnetic Half-Step
// Voice-Leading Links, Dynamic Mode Shortcuts & Study Beat Generation.
// ============================================================================

import { mod12, spellPitchClass, type DegreeDef, type PitchClass } from './notes';
import { getScale, spellScale } from './scales';
import {
  buildFretboardShape,
  type FretNote,
  type GeneratedShape,
  type ShapeSystemId,
} from './shapes';
import { getCompatibleChordsForScale, type DiatonicChord } from './harmony';
import {
  CHORD_QUALITIES,
  formatChordSymbol,
  type ChordQualityId,
} from './voicings';
import { MAX_FRET, getFretMidi, type TuningDef } from './tunings';

export interface ArpeggioSlot {
  id: 'A' | 'B' | 'C';
  rootPc: PitchClass;
  quality: ChordQualityId;
  enabled: boolean;
  color: string;
}

export interface MixedFretNode {
  s: number;
  f: number;
  midi: number;
  pc: PitchClass;
  noteName: string;
  memberships: ('A' | 'B' | 'C')[];
  degreesBySlot: Partial<Record<'A' | 'B' | 'C', DegreeDef>>;
  isPivot: boolean;
  isParentScale: boolean;
  inActiveShape: boolean;
}

export interface VoiceLeadingLink {
  fromSlot: 'A' | 'B';
  toSlot: 'B' | 'C';
  fromPc: PitchClass;
  toPc: PitchClass;
  fromNote: string;
  toNote: string;
  semitones: -1 | 1 | -2 | 2;
  /** Best ergonomic fretboard example inside the active shape */
  exampleMove?: {
    s: number;
    fromFret: number;
    toFret: number;
  };
}

export interface ArpeggioMixPreset {
  id: string;
  label: string;
  category: string;
  desc: string;
  slots: readonly { offset: number; quality: ChordQualityId }[];
}

export const ARPEGGIO_MIX_PRESETS: readonly ArpeggioMixPreset[] = [
  {
    id: 'i_v7',
    label: 'I → V7 (Tônica + Dominante)',
    category: 'Cadência Clássica',
    desc: 'Conecta repouso Maj7 à tensão do V7 com resoluções magnéticas de ½ tom (7M→b7 e 3M→4).',
    slots: [
      { offset: 0, quality: 'Maj7' },
      { offset: 7, quality: '7' },
    ],
  },
  {
    id: 'ii_v_i',
    label: 'Jazz ii–V–I (3 Arpejos)',
    category: 'Jazz / Fusion',
    desc: 'Sobreposição completa de ii m7, V7 e I Maj7 na mesma região do braço.',
    slots: [
      { offset: 2, quality: 'm7' },
      { offset: 7, quality: '7' },
      { offset: 0, quality: 'Maj7' },
    ],
  },
  {
    id: 'upper_maj9',
    label: 'Upper Structure (I Maj7 + iii m7 = Maj9)',
    category: 'Sobreposição',
    desc: 'Tocar o arpejo de iii m7 sobre I Maj7 realça automaticamente 3ª, 5ª, 7M e 9ª!',
    slots: [
      { offset: 0, quality: 'Maj7' },
      { offset: 4, quality: 'm7' },
    ],
  },
  {
    id: 'triad_pair_lydian',
    label: 'Par de Tríades Lídio (I + II)',
    category: 'Triad Pairs',
    desc: 'Alternar duas tríades maiores separadas por 1 tom gera frases lídias modernas sem soar como escala.',
    slots: [
      { offset: 0, quality: 'Maj' },
      { offset: 2, quality: 'Maj' },
    ],
  },
  {
    id: 'triad_pair_dorian',
    label: 'Par de Tríades Dórico (i m + II m)',
    category: 'Triad Pairs',
    desc: 'Duas tríades menores vizinhas (ex: Am + Bm) destacam a 9ª e a 6ª Maior Dórica.',
    slots: [
      { offset: 0, quality: 'm' },
      { offset: 2, quality: 'm' },
    ],
  },
  {
    id: 'modal_iv',
    label: 'Empréstimo Modal (I Maj7 + iv m6)',
    category: 'Empréstimo Modal',
    desc: 'Contraste nostálgico da 6ª menor (b6) resolvendo por semitom na 5ª justa.',
    slots: [
      { offset: 0, quality: 'Maj7' },
      { offset: 5, quality: 'm6' },
    ],
  },
  {
    id: 'neoclassical_dim',
    label: 'Neoclássico (i m + vii°7)',
    category: 'Menor Harmônica',
    desc: 'Arpejo menor + diminuto da sensível (Malmsteen / Synyster Gates / Randy Rhoads).',
    slots: [
      { offset: 0, quality: 'm' },
      { offset: 11, quality: 'dim7' },
    ],
  },
  {
    id: 'subv7',
    label: 'Tritone Sub (V7 + SubV7)',
    category: 'Jazz / Bossa',
    desc: 'Dois dominantes a um trítono de distância compartilham exatamente a 3ª e a b7 invertidas!',
    slots: [
      { offset: 7, quality: '7' },
      { offset: 1, quality: '7' },
    ],
  },
];

export interface ArpeggioMixResult {
  mode: 'solo' | 'mix';
  activeSlots: readonly ArpeggioSlot[];
  primaryShape: GeneratedShape;
  windowBounds: [number, number];
  nodes: readonly MixedFretNode[];
  pivotPcs: readonly PitchClass[];
  pivotNoteNames: readonly string[];
  voiceLeadingLinks: readonly VoiceLeadingLink[];
  diatonicShortcuts: readonly DiatonicChord[];
}

export function buildArpeggioMix(params: {
  mode: 'solo' | 'mix';
  slots: readonly ArpeggioSlot[];
  parentRootPc: PitchClass;
  parentScaleId: string;
  showParentScale: boolean;
  shapeSystem: ShapeSystemId;
  shapePos: number;
  octaveShift?: boolean;
  tuning: TuningDef;
}): ArpeggioMixResult {
  const {
    mode,
    slots,
    parentRootPc,
    parentScaleId,
    showParentScale,
    shapeSystem,
    shapePos,
    octaveShift = false,
    tuning,
  } = params;

  const activeSlots = mode === 'solo' ? [slots[0]] : slots.filter((s) => s.enabled);
  const slotA = activeSlots[0] ?? slots[0];
  const defA = CHORD_QUALITIES[slotA.quality];
  const parentSpelled = spellScale(parentRootPc, parentScaleId);
  const parentPcSet = new Set(parentSpelled.notes.map((n) => n.pc));
  const preferFlats = parentSpelled.rootSpec.preferFlats;

  // Build primary anchor shape:
  // - If shapeSystem is 3nps / 4nps / caged / 2nps and parentScale is active in mix mode,
  //   use parent scale shape window for 3nps/4nps so mixed arpeggios sit strictly INSIDE the scale shape!
  // - For sweep3 / sweep5 / caged / 2nps / unitar / diagonal / skip / full in solo mode,
  //   generate directly from Slot A's arpeggio geometry!
  let primaryShape: GeneratedShape;
  if (shapeSystem === '3nps' || shapeSystem === '4nps') {
    const parentScale = getScale(parentScaleId);
    primaryShape = buildFretboardShape({
      rootPc: parentRootPc,
      degrees: parentScale.degrees,
      tuning,
      system: shapeSystem,
      positionIndex: shapePos,
      octaveShift,
      isArpeggio: false,
    });
  } else {
    primaryShape = buildFretboardShape({
      rootPc: slotA.rootPc,
      degrees: defA.degrees,
      tuning,
      system: shapeSystem,
      positionIndex: shapePos,
      octaveShift,
      isArpeggio: true,
    });
  }

  const [winLo, winHi] = primaryShape.windowBounds;
  const allowedStrSet = primaryShape.allowedStrings ? new Set(primaryShape.allowedStrings) : null;
  const exactShapeKeys = new Set(primaryShape.notes.map((n) => `${n.s}_${n.f}`));

  // Map each active slot's pitch classes -> DegreeDef
  const slotMaps = activeSlots.map((slot) => {
    const q = CHORD_QUALITIES[slot.quality];
    const map = new Map<PitchClass, DegreeDef>();
    for (const d of q.degrees) map.set(mod12(slot.rootPc + d.semi), d);
    return { slot, map };
  });

  // For solo sweep3/sweep5/diagonal/2nps, highlight the exact generated arpeggio shape notes
  const useExactKeysForSlotA =
    mode === 'solo' &&
    (shapeSystem === 'sweep3' ||
      shapeSystem === 'sweep5' ||
      shapeSystem === '2nps' ||
      shapeSystem === 'diagonal');

  const nodes: MixedFretNode[] = [];
  for (let s = 5; s >= 0; s--) {
    for (let f = 0; f <= MAX_FRET; f++) {
      const midi = getFretMidi(tuning, s, f);
      const pc = mod12(midi);
      const key = `${s}_${f}`;

      const memberships: ('A' | 'B' | 'C')[] = [];
      const degreesBySlot: Partial<Record<'A' | 'B' | 'C', DegreeDef>> = {};

      for (const { slot, map } of slotMaps) {
        const deg = map.get(pc);
        if (deg) {
          memberships.push(slot.id);
          degreesBySlot[slot.id] = deg;
        }
      }

      const isParentScale = showParentScale && parentPcSet.has(pc);
      if (!memberships.length && !isParentScale) continue;

      let inActiveShape = true;
      if (shapeSystem === 'full') {
        inActiveShape = true;
      } else if (useExactKeysForSlotA) {
        inActiveShape = memberships.length > 0 ? exactShapeKeys.has(key) : f >= winLo && f <= winHi && (!allowedStrSet || allowedStrSet.has(s));
      } else if (shapeSystem === '3nps' || shapeSystem === '4nps') {
        // Inside the 3-NPS / 4-NPS fret window (and exact scale shape if scale tone)
        inActiveShape = f >= winLo && f <= winHi;
      } else {
        inActiveShape = f >= winLo && f <= winHi && (!allowedStrSet || allowedStrSet.has(s));
      }

      const spelledFromParent = parentSpelled.byPc.get(pc)?.name;
      const noteName = spelledFromParent ?? spellPitchClass(pc, preferFlats);

      nodes.push({
        s,
        f,
        midi,
        pc,
        noteName,
        memberships,
        degreesBySlot,
        isPivot: memberships.length >= 2,
        isParentScale,
        inActiveShape,
      });
    }
  }

  // Pivot Tones (A ∩ B)
  const pivotPcs: PitchClass[] = [];
  if (slotMaps.length >= 2) {
    const mapA = slotMaps[0].map;
    const mapB = slotMaps[1].map;
    for (const pc of mapA.keys()) {
      if (mapB.has(pc)) pivotPcs.push(pc);
    }
  }
  const pivotNoteNames = pivotPcs.map(
    (pc) => parentSpelled.byPc.get(pc)?.name ?? spellPitchClass(pc, preferFlats)
  );

  // Voice-Leading Links (A -> B, prioritizing ±1 semitone then ±2 semitones inside active shape!)
  const voiceLeadingLinks: VoiceLeadingLink[] = [];
  if (slotMaps.length >= 2) {
    const mapA = slotMaps[0].map;
    const mapB = slotMaps[1].map;
    const inShapeA = nodes.filter((n) => n.inActiveShape && n.memberships.includes('A'));
    const inShapeB = nodes.filter((n) => n.inActiveShape && n.memberships.includes('B'));

    for (const pcA of mapA.keys()) {
      if (mapB.has(pcA)) continue; // already a common pivot tone
      for (const step of [-1, 1, -2, 2] as const) {
        const targetPc = mod12(pcA + step);
        if (!mapB.has(targetPc)) continue;

        // Find best same-string example inside the active shape
        let exampleMove: VoiceLeadingLink['exampleMove'];
        for (const na of inShapeA) {
          if (na.pc !== pcA) continue;
          const nb = inShapeB.find((x) => x.s === na.s && x.f === na.f + step);
          if (nb) {
            exampleMove = { s: na.s, fromFret: na.f, toFret: nb.f };
            break;
          }
        }

        // Only add whole-step (±2) if no half-step exists for this pcA
        if (Math.abs(step) === 2 && voiceLeadingLinks.some((l) => l.fromPc === pcA && Math.abs(l.semitones) === 1)) {
          continue;
        }

        voiceLeadingLinks.push({
          fromSlot: 'A',
          toSlot: 'B',
          fromPc: pcA,
          toPc: targetPc,
          fromNote: parentSpelled.byPc.get(pcA)?.name ?? spellPitchClass(pcA, preferFlats),
          toNote: parentSpelled.byPc.get(targetPc)?.name ?? spellPitchClass(targetPc, preferFlats),
          semitones: step,
          exampleMove,
        });
      }
    }
    voiceLeadingLinks.sort((a, b) => Math.abs(a.semitones) - Math.abs(b.semitones));
  }

  const diatonicShortcuts = getCompatibleChordsForScale(parentRootPc, parentScaleId).chords;

  return {
    mode,
    activeSlots,
    primaryShape,
    windowBounds: [winLo, winHi],
    nodes,
    pivotPcs,
    pivotNoteNames,
    voiceLeadingLinks,
    diatonicShortcuts,
  };
}

export interface StudyBeat {
  dur: string;
  tech: string;
  notes: { s: number; f: number }[]; // 1-based string (1=high e .. 6=low E) for TAB Studio & GP8!
}

/**
 * Generates clean playable practice beats from the active Solo or Mixed Arpeggio shape:
 * - Solo mode: ascends & descends the active arpeggio shape.
 * - Mix mode: ascends Slot A inside the active shape, then descends Slot B (and ascends Slot C if active)!
 */
export function buildArpeggioStudyBeats(mix: ArpeggioMixResult): {
  title: string;
  beats: StudyBeat[];
} {
  const slotNames = mix.activeSlots.map((s) => formatChordSymbol(s.rootPc, s.quality));
  const title =
    mix.mode === 'solo'
      ? `Arpejo ${slotNames[0]} — ${mix.primaryShape.label}`
      : `Arpejos Mixados: ${slotNames.join(' → ')} (${mix.primaryShape.label})`;

  const pickSlotPath = (slotId: 'A' | 'B' | 'C', reverse: boolean): FretNote[] => {
    const raw = mix.nodes
      .filter((n) => n.inActiveShape && n.memberships.includes(slotId))
      .sort((a, b) => a.midi - b.midi || b.s - a.s);
    // Deduplicate same MIDI pitch so playback runs smoothly across strings
    const unique: FretNote[] = [];
    const seenMidi = new Set<number>();
    for (const n of raw) {
      if (seenMidi.has(n.midi)) continue;
      seenMidi.add(n.midi);
      unique.push({
        s: n.s,
        f: n.f,
        midi: n.midi,
        pc: n.pc,
        degree: n.degreesBySlot[slotId]!,
        finger: null,
      });
    }
    const capped = unique.slice(0, 12);
    return reverse ? [...capped].reverse() : capped;
  };

  const seq: FretNote[] = [];
  if (mix.mode === 'solo') {
    const up = pickSlotPath('A', false);
    const down = [...up].reverse().slice(1);
    seq.push(...up, ...down);
  } else {
    mix.activeSlots.forEach((slot, idx) => {
      seq.push(...pickSlotPath(slot.id, idx % 2 === 1));
    });
  }

  const beats: StudyBeat[] = seq.map((n, idx) => ({
    dur: '8',
    tech: idx % 2 === 0 ? '↓' : '↑',
    notes: [{ s: n.s + 1, f: n.f }],
  }));

  return { title, beats };
}
