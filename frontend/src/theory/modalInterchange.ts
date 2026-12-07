// ============================================================================
// GUITAR ATELIER PRO — Interactive Modal Interchange (Empréstimo Modal) Engine
// Computes the full Parallel Modes Matrix around ANY Tonic, identifies exact
// borrowed chords, emotional flavor, musical context cadences, and the exact
// note delta ("what changes on the fretboard when soloing over this chord").
// ============================================================================

import { mod12, type PitchClass } from './notes';
import { getScale, spellScale } from './scales';
import { getCompatibleChordsForScale, type DiatonicChord } from './harmony';
import { CHORD_QUALITIES, type ChordQualityId } from './voicings';

export interface ParallelModeRow {
  modeId: string;
  modeName: string;
  brightnessLabel: string;
  brightnessOrder: number;
  accentColor: string;
  isHome: boolean;
  chords: readonly ModalInterchangeChord[];
}

export interface ModalInterchangeChord {
  id: string;
  sourceModeId: string;
  sourceModeName: string;
  sourceColor: string;
  degreeIndex: number;
  roman: string;
  rootPc: PitchClass;
  rootName: string;
  triadQuality: ChordQualityId;
  tetradQuality: ChordQualityId;
  triadSymbol: string;
  tetradSymbol: string;
  isDiatonicToHome: boolean;
  flavorTag: string;
  usageTip: string;
  midisTriad: readonly number[];
  midisTetrad: readonly number[];
}

export interface ModalDelta {
  homeModeId: string;
  sourceModeId: string;
  keptPcs: readonly PitchClass[];
  addedPcs: readonly PitchClass[];   // The 1–3 notes that CHANGE (modal color!)
  removedPcs: readonly PitchClass[];
  addedNoteNames: readonly string[];
  removedNoteNames: readonly string[];
}

export interface ModalProgressionChord {
  symbol: string;
  roman: string;
  rootPc: PitchClass;
  quality: ChordQualityId;
  sourceModeId: string;
  sourceModeName: string;
  isBorrowed: boolean;
  midis: readonly number[];
}

export interface ModalProgressionPreset {
  id: string;
  title: string;
  style: string;
  desc: string;
  homeMode: 'major' | 'minor';
  steps: readonly {
    offset: number;
    quality: ChordQualityId;
    roman: string;
    sourceModeId: string;
    isBorrowed: boolean;
  }[];
}

const PARALLEL_MODES_SPEC: readonly {
  modeId: string;
  brightnessLabel: string;
  order: number;
  color: string;
}[] = [
  { modeId: 'lydian',       brightnessLabel: 'Lídio (+1# • Mais Brilhante)', order: 1, color: '#38bdf8' },
  { modeId: 'major',        brightnessLabel: 'Jônio (Maior Base)',           order: 2, color: '#10b981' },
  { modeId: 'mixolydian',   brightnessLabel: 'Mixolídio (-1b)',              order: 3, color: '#f59e0b' },
  { modeId: 'dorian',       brightnessLabel: 'Dórico (-2b)',                 order: 4, color: '#a855f7' },
  { modeId: 'minor',        brightnessLabel: 'Eólio (Menor Paralela -3b)',   order: 5, color: '#f43f5e' },
  { modeId: 'phrygian',     brightnessLabel: 'Frígio (-4b • Sombrio)',       order: 6, color: '#fb7185' },
  { modeId: 'locrian',      brightnessLabel: 'Lócrio (-5b • Tenso)',         order: 7, color: '#94a3b8' },
  { modeId: 'harmonic_min', brightnessLabel: 'Menor Harmônica (Sensível 7M)',order: 8, color: '#e879f9' },
  { modeId: 'melodic_min',  brightnessLabel: 'Menor Melódica (Jazz Minor)',  order: 9, color: '#22d3ee' },
];

function describeBorrowedFlavor(roman: string, tetradQ: ChordQualityId, sourceModeId: string): {
  flavorTag: string;
  usageTip: string;
} {
  const r = roman.replace(/°|\+/g, '');
  if (r === 'iv' && (tetradQ === 'm7' || tetradQ === 'm6' || tetradQ === 'm')) {
    return {
      flavorTag: 'Nostálgico / Emotivo',
      usageTip: 'O empréstimo mais famoso do Pop/Rock (Beatles, Radiohead, Queen): a b6 desce por semitom para a 5ª do acorde I!',
    };
  }
  if (r === 'bVI') {
    return {
      flavorTag: 'Épico / Cinematográfico',
      usageTip: 'Clássico em bVI → bVII → I (Iron Maiden, trilhas épicas, rock de arena). Brilha com Lídio sobre o bVI!',
    };
  }
  if (r === 'bVII') {
    return {
      flavorTag: 'Backdoor / Rock Clássico',
      usageTip: 'Resolve triunfalmente no I (bVII → I ou iv → bVII7 → I, chamado de "Backdoor Cadence" no Jazz).',
    };
  }
  if (r === 'bIII') {
    return {
      flavorTag: 'Heroico / Blues-Rock',
      usageTip: 'Cria contraste imediato entre a terça maior e a terça menor paralela (ex: C → Eb → F → C).',
    };
  }
  if (r === 'bII') {
    return {
      flavorTag: 'Napolitano / Flamenco',
      usageTip: 'Acorde de 2ª menor (bII Maj7) emprestado do Frígio — tensão exótica que escorrega ½ tom para a tônica!',
    };
  }
  if (r === 'II' && (tetradQ === '7' || tetradQ === 'Maj')) {
    return {
      flavorTag: 'Brilho Lídio',
      usageTip: 'Traz a 4ª aumentada (#4) luminosa do Modo Lídio (Pink Floyd, Joe Satriani, trilha espacial).',
    };
  }
  if (roman === 'ii°' || tetradQ === 'm7b5') {
    return {
      flavorTag: 'Pré-Dominante Dramático',
      usageTip: 'Substitui o ii m7 por ii m7b5 antes do V7(b9), puxando a resolução com dramatismo de Bossa/Jazz.',
    };
  }
  if (r === 'IV' && sourceModeId === 'dorian') {
    return {
      flavorTag: 'Solaridade Dórica (IV7)',
      usageTip: 'Em tom menor, trocar o iv menor por IV maior/IV7 ilumina instantaneamente a música (Santana, Pink Floyd).',
    };
  }
  if (r === 'V' && tetradQ === '7' && sourceModeId === 'harmonic_min') {
    return {
      flavorTag: 'Dominante Forte (V7 → i)',
      usageTip: 'Em tom menor, a sensível (7M) cria atração magnética irresistível de volta para a tônica menor!',
    };
  }
  if (r === 'v' && tetradQ === 'm7') {
    return {
      flavorTag: 'Modal Suave (v menor)',
      usageTip: 'Remove a sensível do V grau criando sensação flutuante de Rock Modal e Neo-Soul.',
    };
  }
  return {
    flavorTag: `Cor ${getScale(sourceModeId).shortName}`,
    usageTip: `Acorde emprestado do modo paralelo ${getScale(sourceModeId).shortName} na mesma tônica.`,
  };
}

export function buildModalInterchangeMatrix(
  tonicPc: PitchClass,
  homeMode: 'major' | 'minor' = 'major'
): ParallelModeRow[] {
  const homeReport = getCompatibleChordsForScale(tonicPc, homeMode);
  const homeSignatureSet = new Set(
    homeReport.chords.map((c) => `${c.rootPc}_${c.triadQuality}`)
  );

  return PARALLEL_MODES_SPEC.map((spec) => {
    const report = getCompatibleChordsForScale(tonicPc, spec.modeId);
    const isHome = spec.modeId === homeMode;
    const modeName = getScale(spec.modeId).shortName;

    const chords: ModalInterchangeChord[] = report.chords.map((dc: DiatonicChord) => {
      const sig = `${dc.rootPc}_${dc.triadQuality}`;
      const isDiatonicToHome = isHome || homeSignatureSet.has(sig);
      const { flavorTag, usageTip } = isDiatonicToHome
        ? { flavorTag: 'Diatônico do Tom', usageTip: 'Pertence naturalmente ao seu modo principal.' }
        : describeBorrowedFlavor(dc.roman, dc.tetradQuality, spec.modeId);

      return {
        id: `${spec.modeId}_${dc.degreeIndex}`,
        sourceModeId: spec.modeId,
        sourceModeName: modeName,
        sourceColor: spec.color,
        degreeIndex: dc.degreeIndex,
        roman: dc.roman,
        rootPc: dc.rootPc,
        rootName: dc.rootName,
        triadQuality: dc.triadQuality,
        tetradQuality: dc.tetradQuality,
        triadSymbol: dc.triadSymbol,
        tetradSymbol: dc.tetradSymbol,
        isDiatonicToHome,
        flavorTag,
        usageTip,
        midisTriad: dc.midisTriad,
        midisTetrad: dc.midisTetrad,
      };
    });

    return {
      modeId: spec.modeId,
      modeName,
      brightnessLabel: spec.brightnessLabel,
      brightnessOrder: spec.order,
      accentColor: spec.color,
      isHome,
      chords,
    };
  });
}

/**
 * Computes the EXACT note shift between Home Mode and Borrowed Source Mode on the same Tonic.
 * Example: C Major -> C Aeolian (for Fm7): added = [Eb, Ab, Bb], removed = [E, A, B].
 */
export function computeModalDelta(
  tonicPc: PitchClass,
  homeModeId: string,
  sourceModeId: string
): ModalDelta {
  const home = spellScale(tonicPc, homeModeId);
  const src = spellScale(tonicPc, sourceModeId);

  const homeSet = new Set(home.notes.map((n) => n.pc));
  const srcSet = new Set(src.notes.map((n) => n.pc));

  const keptPcs: PitchClass[] = [];
  const addedPcs: PitchClass[] = [];
  const addedNoteNames: string[] = [];
  const removedPcs: PitchClass[] = [];
  const removedNoteNames: string[] = [];

  for (const n of src.notes) {
    if (homeSet.has(n.pc)) keptPcs.push(n.pc);
    else {
      addedPcs.push(n.pc);
      addedNoteNames.push(`${n.name} (${n.degree.label})`);
    }
  }
  for (const n of home.notes) {
    if (!srcSet.has(n.pc)) {
      removedPcs.push(n.pc);
      removedNoteNames.push(`${n.name} (${n.degree.label})`);
    }
  }

  return {
    homeModeId,
    sourceModeId,
    keptPcs,
    addedPcs,
    removedPcs,
    addedNoteNames,
    removedNoteNames,
  };
}

/**
 * Builds an immediately audible musical context cadence: I -> IV/ii -> [Borrowed] -> I
 */
export function buildBorrowedContextCadence(
  tonicPc: PitchClass,
  homeMode: 'major' | 'minor',
  borrowed: ModalInterchangeChord
): ModalProgressionChord[] {
  const homeReport = getCompatibleChordsForScale(tonicPc, homeMode);
  const tonicChord = homeReport.chords[0];
  const ivChord = homeReport.chords[3];

  const mkHome = (dc: DiatonicChord): ModalProgressionChord => ({
    symbol: dc.tetradSymbol,
    roman: dc.roman,
    rootPc: dc.rootPc,
    quality: dc.tetradQuality,
    sourceModeId: homeMode,
    sourceModeName: getScale(homeMode).shortName,
    isBorrowed: false,
    midis: dc.midisTetrad,
  });

  const borrowedStep: ModalProgressionChord = {
    symbol: borrowed.tetradSymbol,
    roman: borrowed.roman,
    rootPc: borrowed.rootPc,
    quality: borrowed.tetradQuality,
    sourceModeId: borrowed.sourceModeId,
    sourceModeName: borrowed.sourceModeName,
    isBorrowed: !borrowed.isDiatonicToHome,
    midis: borrowed.midisTetrad,
  };

  return [mkHome(tonicChord), mkHome(ivChord), borrowedStep, mkHome(tonicChord)];
}

export const MODAL_PROGRESSION_PRESETS: readonly ModalProgressionPreset[] = [
  {
    id: 'nostalgic_iv',
    title: 'Nostalgia Pop/Beatles (I → IV → iv m6 → I)',
    style: 'Pop / Rock / Balada',
    desc: 'Empresta o iv menor da Menor Paralela (Eólio) criando resolução cromática 6M → b6 → 5.',
    homeMode: 'major',
    steps: [
      { offset: 0, quality: 'Maj7', roman: 'I',   sourceModeId: 'major', isBorrowed: false },
      { offset: 5, quality: 'Maj7', roman: 'IV',  sourceModeId: 'major', isBorrowed: false },
      { offset: 5, quality: 'm6',   roman: 'iv6', sourceModeId: 'minor', isBorrowed: true },
      { offset: 0, quality: 'Maj7', roman: 'I',   sourceModeId: 'major', isBorrowed: false },
    ],
  },
  {
    id: 'epic_bvi_bvii',
    title: 'Cadência Épica (I → bVI → bVII → I)',
    style: 'Rock Épico / Metal / Trilhas',
    desc: 'Empresta bVI e bVII do Eólio (Iron Maiden, Queen, trilhas de cinema).',
    homeMode: 'major',
    steps: [
      { offset: 0,  quality: 'Maj',  roman: 'I',    sourceModeId: 'major', isBorrowed: false },
      { offset: 8,  quality: 'Maj7', roman: 'bVI',  sourceModeId: 'minor', isBorrowed: true },
      { offset: 10, quality: 'Maj',  roman: 'bVII', sourceModeId: 'minor', isBorrowed: true },
      { offset: 0,  quality: 'Maj',  roman: 'I',    sourceModeId: 'major', isBorrowed: false },
    ],
  },
  {
    id: 'backdoor_jazz',
    title: 'Backdoor Jazz (I → iv7 → bVII7 → I)',
    style: 'Jazz / Neo-Soul / Bossa',
    desc: 'Substitui o ii–V tradicional por iv7 → bVII7 (Dórico/Mixolídio) voltando em Maj9!',
    homeMode: 'major',
    steps: [
      { offset: 0,  quality: 'Maj7', roman: 'I',     sourceModeId: 'major', isBorrowed: false },
      { offset: 5,  quality: 'm7',   roman: 'iv7',   sourceModeId: 'minor', isBorrowed: true },
      { offset: 10, quality: '7',    roman: 'bVII7', sourceModeId: 'minor', isBorrowed: true },
      { offset: 0,  quality: 'Maj9', roman: 'I',     sourceModeId: 'major', isBorrowed: false },
    ],
  },
  {
    id: 'lydian_lift',
    title: 'Elevação Lídia (I Maj7 → II7 → iv m7 → I)',
    style: 'Cinema / Fusion / Pink Floyd',
    desc: 'Combina o brilho Lídio (II7 com #4) com a sombra Eólia (iv m7) na mesma progressão!',
    homeMode: 'major',
    steps: [
      { offset: 0, quality: 'Maj7', roman: 'I',   sourceModeId: 'major',  isBorrowed: false },
      { offset: 2, quality: '7',    roman: 'II7', sourceModeId: 'lydian', isBorrowed: true },
      { offset: 5, quality: 'm7',   roman: 'iv7', sourceModeId: 'minor',  isBorrowed: true },
      { offset: 0, quality: 'Maj7', roman: 'I',   sourceModeId: 'major',  isBorrowed: false },
    ],
  },
  {
    id: 'phrygian_neapolitan',
    title: 'Sombra Napolitana (i m7 → bII Maj7 → V7b9 → i)',
    style: 'Flamenco / Metal / Jazz Menor',
    desc: 'Em tom menor, une o bII Maj7 do Frígio ao V7b9 da Menor Harmônica.',
    homeMode: 'minor',
    steps: [
      { offset: 0, quality: 'm7',   roman: 'i',    sourceModeId: 'minor',        isBorrowed: false },
      { offset: 1, quality: 'Maj7', roman: 'bII',  sourceModeId: 'phrygian',     isBorrowed: true },
      { offset: 7, quality: '7b9',  roman: 'V7b9', sourceModeId: 'harmonic_min', isBorrowed: true },
      { offset: 0, quality: 'm7',   roman: 'i',    sourceModeId: 'minor',        isBorrowed: false },
    ],
  },
  {
    id: 'dorian_bright_iv',
    title: 'Brilho Dórico no Menor (i m7 → IV7 → bVI → V7)',
    style: 'Santana / Pink Floyd / Fusion',
    desc: 'Alterna o IV7 luminoso do Dórico com o bVI dramático do Eólio e o V7 da Harmônica.',
    homeMode: 'minor',
    steps: [
      { offset: 0, quality: 'm7',   roman: 'i',   sourceModeId: 'minor',        isBorrowed: false },
      { offset: 5, quality: '7',    roman: 'IV7', sourceModeId: 'dorian',       isBorrowed: true },
      { offset: 8, quality: 'Maj7', roman: 'bVI', sourceModeId: 'minor',        isBorrowed: false },
      { offset: 7, quality: '7',    roman: 'V7',  sourceModeId: 'harmonic_min', isBorrowed: true },
    ],
  },
];

export function realizeModalPreset(
  tonicPc: PitchClass,
  preset: ModalProgressionPreset
): ModalProgressionChord[] {
  return preset.steps.map((st) => {
    const r = mod12(tonicPc + st.offset);
    const q = CHORD_QUALITIES[st.quality];
    const sp = spellScale(tonicPc, st.sourceModeId);
    const rootName = sp.byPc.get(r)?.name ?? (st.offset === 1 || st.offset === 3 || st.offset === 8 || st.offset === 10
      ? spellScale(tonicPc, 'phrygian').byPc.get(r)?.name
      : undefined) ?? (CHORD_QUALITIES[st.quality].isMinorType ? getScale('minor').shortName : '');
    const cleanRoot = rootName && rootName.length <= 3 ? rootName : spellScale(r, q.isMinorType ? 'minor' : 'major').rootSpec.name;
    return {
      symbol: `${cleanRoot}${q.symbol}`,
      roman: st.roman,
      rootPc: r,
      quality: st.quality,
      sourceModeId: st.sourceModeId,
      sourceModeName: getScale(st.sourceModeId).shortName,
      isBorrowed: st.isBorrowed,
      midis: q.intervals.map((iv) => 48 + r + iv),
    };
  });
}
