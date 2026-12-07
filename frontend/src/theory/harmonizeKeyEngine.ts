// ============================================================================
// ARTGUITAR v5 — "Harmonizar em Qualquer Tom" Engine (Inspired by GuitarTheory)
// Maps 3rds, 4ths, 5ths, 6ths, Octaves & Triads for ALL 7 degrees across any
// key and scale, yielding vertical mini-diagram cards + playable MIDI pairs.
// ============================================================================

import { mod12, spellPitchClass, type PitchClass } from './notes';
import { getScale, spellScale } from './scales';
import { getFretMidi, TUNINGS, type TuningDef } from './tunings';

export type HarmonizeFlavor = '3rds' | '4ths' | '5ths' | '6ths' | 'octaves' | 'triads';

export interface HarmonizeFlavorMeta {
  id: HarmonizeFlavor;
  label: string;
  musicalCharacterPt: string;
  styleTags: readonly string[];
  defaultStringsLabel: string;
}

export const HARMONIZE_FLAVORS: readonly HarmonizeFlavorMeta[] = [
  {
    id: '3rds',
    label: '3ªs',
    musicalCharacterPt: 'Harmonia doce e cantabile que caminha colada à melodia — assinatura do Country, Classic Rock e duetos (Iron Maiden / A7X).',
    styleTags: ['Country', 'Rock Melódico', 'Duetos'],
    defaultStringsLabel: 'Cordas B + e (2ª + 1ª)',
  },
  {
    id: '4ths',
    label: '4ªs',
    musicalCharacterPt: 'Sonoridade aberta, moderna e quartal — base de riffs Fusion, Prog e Neo-Soul (Mateus Asato / Greg Howe).',
    styleTags: ['Neo-Soul', 'Fusion', 'Moderno'],
    defaultStringsLabel: 'Cordas G + B (3ª + 2ª)',
  },
  {
    id: '5ths',
    label: '5ªs',
    musicalCharacterPt: 'Power chords sólidos e neutros (sem 3ª) com impacto imediato para bases pesadas e Riffs.',
    styleTags: ['Rock', 'Metal', 'Hard Rock'],
    defaultStringsLabel: 'Cordas E + A (6ª + 5ª)',
  },
  {
    id: '6ths',
    label: '6ªs',
    musicalCharacterPt: 'Espaçamento vocal clássico de Blues, Soul e Funk — soa imediatamente maduro e aberto.',
    styleTags: ['Blues', 'Soul', 'Funk'],
    defaultStringsLabel: 'Cordas G + e (3ª + 1ª)',
  },
  {
    id: 'octaves',
    label: 'Oitavas',
    musicalCharacterPt: 'Oitavas melódicas estilo Wes Montgomery e Eric Johnson para reforçar o tema principal.',
    styleTags: ['Jazz', 'Rock', 'Solo Melódico'],
    defaultStringsLabel: 'Cordas D + B (4ª + 2ª)',
  },
  {
    id: 'triads',
    label: 'Tríades',
    musicalCharacterPt: 'Os 7 acordes completos do campo harmônico nas cordas agudas (3-2-1) para condução instantânea.',
    styleTags: ['Campo Harmônico', 'Pop', 'Gospel/Neo-Soul'],
    defaultStringsLabel: 'Cordas G + B + e (3–2–1)',
  },
];

export interface HarmonizedDegreeCard {
  degreeNum: number; // 1..7
  roman: string;
  noteNamesJoined: string;
  intervalQualityPt: string;
  baseFret: number;
  notes: { s: number; f: number; midi: number; noteName: string; isRoot: boolean }[];
  midis: number[];
}

export interface HarmonizedKeyResult {
  rootPc: PitchClass;
  rootName: string;
  scaleId: string;
  scaleName: string;
  flavor: HarmonizeFlavor;
  stringsLabel: string;
  musicalCharacterPt: string;
  styleTags: readonly string[];
  degrees: HarmonizedDegreeCard[];
}

function findFretNear(tuning: TuningDef, s0: number, targetPc: PitchClass, anchorFret: number, minFret = 0): number {
  let bestF = -1;
  let bestDist = 999;
  for (let f = minFret; f <= 20; f++) {
    if (mod12(getFretMidi(tuning, s0, f)) === targetPc) {
      const dist = Math.abs(f - anchorFret);
      if (dist < bestDist) {
        bestDist = dist;
        bestF = f;
      }
    }
  }
  return bestF >= 0 ? bestF : 0;
}

export function buildHarmonizedKey(
  rootPc: PitchClass,
  scaleId: string,
  flavor: HarmonizeFlavor,
  tuning: TuningDef = TUNINGS.standard
): HarmonizedKeyResult {
  const cleanRoot = mod12(rootPc);
  const sc = getScale(scaleId || 'major');
  const degs = sc.degrees.length >= 7 ? sc.degrees.slice(0, 7) : sc.degrees;
  const spelled = spellScale(cleanRoot, sc.id);
  const rootName = spellPitchClass(cleanRoot, sc.isMinorType);
  const flavorMeta = HARMONIZE_FLAVORS.find((f) => f.id === flavor) ?? HARMONIZE_FLAVORS[0];

  const stringSets: Record<HarmonizeFlavor, number[]> = {
    '3rds': [1, 0],     // B + e
    '4ths': [2, 1],     // G + B
    '5ths': [5, 4],     // E + A
    '6ths': [2, 0],     // G + e
    octaves: [3, 1],    // D + B
    triads: [2, 1, 0],  // G + B + e
  };
  const activeStrings = stringSets[flavor];
  const stepSpan = flavor === '3rds' ? 2 : flavor === '4ths' ? 3 : flavor === '5ths' ? 4 : flavor === '6ths' ? 5 : 0;

  const romansUpper = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  const degrees: HarmonizedDegreeCard[] = [];

  for (let i = 0; i < degs.length; i++) {
    const lowPc = mod12(cleanRoot + degs[i].semi);
    const lowName = spelled.byPc.get(lowPc)?.name ?? spellPitchClass(lowPc, sc.isMinorType);
    const lowFret = findFretNear(tuning, activeStrings[0], lowPc, 5 + (i % 5), 0);

    const cardNotes: HarmonizedDegreeCard['notes'] = [
      { s: activeStrings[0], f: lowFret, midi: getFretMidi(tuning, activeStrings[0], lowFret), noteName: lowName, isRoot: true },
    ];

    let qualityLabel = '';
    if (flavor === 'triads') {
      const midPc = mod12(cleanRoot + degs[(i + 2) % degs.length].semi);
      const topPc = mod12(cleanRoot + degs[(i + 4) % degs.length].semi);
      const fMid = findFretNear(tuning, activeStrings[1], midPc, lowFret, Math.max(0, lowFret - 3));
      const fTop = findFretNear(tuning, activeStrings[2], topPc, lowFret, Math.max(0, lowFret - 3));
      const midName = spelled.byPc.get(midPc)?.name ?? spellPitchClass(midPc, sc.isMinorType);
      const topName = spelled.byPc.get(topPc)?.name ?? spellPitchClass(topPc, sc.isMinorType);
      cardNotes.push(
        { s: activeStrings[1], f: fMid, midi: getFretMidi(tuning, activeStrings[1], fMid), noteName: midName, isRoot: false },
        { s: activeStrings[2], f: fTop, midi: getFretMidi(tuning, activeStrings[2], fTop), noteName: topName, isRoot: false }
      );
      const iv3 = mod12(midPc - lowPc);
      const iv5 = mod12(topPc - lowPc);
      qualityLabel = iv3 === 4 && iv5 === 7 ? 'Tríade Maior' : iv3 === 3 && iv5 === 7 ? 'Tríade Menor' : iv5 === 6 ? 'Tríade Diminuta' : 'Tríade';
    } else if (flavor === 'octaves') {
      const fTop = findFretNear(tuning, activeStrings[1], lowPc, lowFret + 2, Math.max(0, lowFret - 1));
      cardNotes.push({
        s: activeStrings[1],
        f: fTop,
        midi: getFretMidi(tuning, activeStrings[1], fTop),
        noteName: lowName,
        isRoot: false,
      });
      qualityLabel = 'Oitava';
    } else {
      const topPc = mod12(cleanRoot + degs[(i + stepSpan) % degs.length].semi);
      const topName = spelled.byPc.get(topPc)?.name ?? spellPitchClass(topPc, sc.isMinorType);
      const fTop = findFretNear(tuning, activeStrings[1], topPc, lowFret, Math.max(0, lowFret - 4));
      cardNotes.push({
        s: activeStrings[1],
        f: fTop,
        midi: getFretMidi(tuning, activeStrings[1], fTop),
        noteName: topName,
        isRoot: false,
      });
      const iv = mod12(topPc - lowPc);
      const ivMap: Record<number, string> = {
        3: '3ª Menor',
        4: '3ª Maior',
        5: '4ª Justa',
        6: 'Trítono',
        7: '5ª Justa',
        8: '6ª Menor',
        9: '6ª Maior',
      };
      qualityLabel = ivMap[iv] ?? `${flavorMeta.label}`;
    }

    const tri3 = mod12(cleanRoot + degs[(i + 2) % degs.length].semi - lowPc);
    const roman = tri3 === 3 ? (romansUpper[i] ?? `${i + 1}`).toLowerCase() : romansUpper[i] ?? `${i + 1}`;
    const minCardFret = Math.min(...cardNotes.map((c) => c.f));
    degrees.push({
      degreeNum: i + 1,
      roman,
      noteNamesJoined: cardNotes.map((c) => c.noteName).join(' + '),
      intervalQualityPt: qualityLabel,
      baseFret: minCardFret,
      notes: cardNotes,
      midis: cardNotes.map((c) => c.midi).sort((a, b) => a - b),
    });
  }

  return {
    rootPc: cleanRoot,
    rootName,
    scaleId: sc.id,
    scaleName: sc.shortName,
    flavor,
    stringsLabel: flavorMeta.defaultStringsLabel,
    musicalCharacterPt: flavorMeta.musicalCharacterPt,
    styleTags: flavorMeta.styleTags,
    degrees,
  };
}
