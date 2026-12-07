// ============================================================================
// GUITAR ATELIER PRO — Algorithmic Fretboard Shape Generator
// Zero hardcoded C-Major fret spans! Every shape system transposes accurately
// across all 12 keys, all 12 tunings, all scales/modes, and all arpeggios.
// ============================================================================

import { mod12, type DegreeDef, type PitchClass } from './notes';
import { MAX_FRET, getFretMidi, type TuningDef } from './tunings';

export type ShapeSystemId =
  | 'full'
  | 'caged'
  | '3nps'
  | '4nps'
  | '2nps'
  | 'unitar'
  | 'diagonal'
  | 'skip'
  | 'sweep3'
  | 'sweep5';

export interface ShapeSystemMeta {
  id: ShapeSystemId;
  label: string;
  shortLabel: string;
  desc: string;
  forScales: boolean;
  forArpeggios: boolean;
}

export const SHAPE_SYSTEMS: readonly ShapeSystemMeta[] = [
  {
    id: 'full',
    label: 'Braço Completo (0–24)',
    shortLabel: 'Braço Inteiro',
    desc: 'Visão panorâmica das 24 casas com filtro opcional de faixa.',
    forScales: true,
    forArpeggios: true,
  },
  {
    id: 'caged',
    label: 'Sistema CAGED (5 Formas)',
    shortLabel: 'CAGED (5)',
    desc: '5 regiões ergonômicas conectadas (C, A, G, E, D) ancoradas nas tônicas reais.',
    forScales: true,
    forArpeggios: true,
  },
  {
    id: '3nps',
    label: '3 Notas por Corda (7 Posições)',
    shortLabel: '3-NPS (7)',
    desc: 'Exatamente 3 notas em cada corda: padrão ouro para Speed Picking, Economy e Legato.',
    forScales: true,
    forArpeggios: false,
  },
  {
    id: '4nps',
    label: '4 Notas por Corda (Holdsworth)',
    shortLabel: '4-NPS (7)',
    desc: '4 notas por corda para ligados líquidos com menos trocas de corda.',
    forScales: true,
    forArpeggios: false,
  },
  {
    id: '2nps',
    label: '2 Notas por Corda / 5 Boxes',
    shortLabel: '2-NPS / Boxes',
    desc: '2 notas simétricas por corda — clássico para Pentatônicas, Blues e arpejos fechados.',
    forScales: true,
    forArpeggios: true,
  },
  {
    id: 'sweep3',
    label: 'Sweep 3 Cordas (Inversões)',
    shortLabel: 'Sweep 3 Cordas',
    desc: 'Tríades e tétrades em grupos de 3 cordas (3-2-1, 4-3-2, 5-4-3, 6-5-4) nas 3 inversões.',
    forScales: false,
    forArpeggios: true,
  },
  {
    id: 'sweep5',
    label: 'Sweep 5 Cordas (3 Formas)',
    shortLabel: 'Sweep 5 Cordas',
    desc: 'Geometria virtuosa de 5 cordas (Malmsteen / Becker / Synyster) em todos os tons.',
    forScales: false,
    forArpeggios: true,
  },
  {
    id: 'unitar',
    label: 'Horizontal em 1 Corda (Unitar)',
    shortLabel: '1 Corda (Unitar)',
    desc: 'Método Mick Goodrick: visualize os intervalos reais ao longo de uma única corda.',
    forScales: true,
    forArpeggios: true,
  },
  {
    id: 'diagonal',
    label: 'Diagonal 3 Oitavas',
    shortLabel: 'Diagonal',
    desc: 'Atravessa o braço do grave ao agudo conectando posições com slides.',
    forScales: true,
    forArpeggios: true,
  },
  {
    id: 'skip',
    label: 'Salto de Cordas (String Skipping)',
    shortLabel: 'String Skipping',
    desc: 'Salta cordas intermediárias (6-4-2 ou 5-3-1) para arpejos e frases abertas estilo Paul Gilbert.',
    forScales: true,
    forArpeggios: true,
  },
];

export interface ShapePositionOption {
  index: number;
  label: string;
  shortLabel: string;
  hint: string;
}

export interface FretNote {
  s: number;        // 0 = 1st string (high e) ... 5 = 6th string (low E)
  f: number;        // 0..24
  midi: number;
  pc: PitchClass;
  degree: DegreeDef;
  finger: number | null; // 1..4 or null (open/unitar)
}

export interface GeneratedShape {
  system: ShapeSystemId;
  positionIndex: number;
  label: string;
  notes: readonly FretNote[];
  minFret: number;
  maxFret: number;
  windowBounds: [number, number]; // [lo, hi] fret span for mixer/overlay containment
  allowedStrings?: readonly number[]; // set for unitar / skip / sweep3
}

const CAGED_NAMES = ['C', 'A', 'G', 'E', 'D'] as const;
const MODE_POS_NAMES = ['Pos 1 (1º Grau)', 'Pos 2 (2º Grau)', 'Pos 3 (3º Grau)', 'Pos 4 (4º Grau)', 'Pos 5 (5º Grau)', 'Pos 6 (6º Grau)', 'Pos 7 (7º Grau)'] as const;
const SWEEP3_SETS: readonly { label: string; strings: readonly [number, number, number] }[] = [
  { label: 'Cordas 3-2-1', strings: [2, 1, 0] },
  { label: 'Cordas 4-3-2', strings: [3, 2, 1] },
  { label: 'Cordas 5-4-3', strings: [4, 3, 2] },
  { label: 'Cordas 6-5-4', strings: [5, 4, 3] },
];
const INV_LABELS = ['Fundamental (1)', '1ª Inversão (3)', '2ª Inversão (5)'] as const;

export function getShapePositions(
  system: ShapeSystemId,
  degreeCount: number,
  tuning: TuningDef
): ShapePositionOption[] {
  switch (system) {
    case 'full':
      return [{ index: 0, label: 'Braço Inteiro (0–24)', shortLabel: '0–24', hint: 'Todas as casas do braço' }];
    case 'caged':
      return CAGED_NAMES.map((ch, i) => ({
        index: i,
        label: `Forma ${ch}`,
        shortLabel: `Forma ${ch}`,
        hint: `Região CAGED ancorada no desenho de ${ch}`,
      }));
    case '3nps':
    case '4nps': {
      const count = Math.max(1, Math.min(degreeCount, 7));
      return Array.from({ length: count }, (_, i) => ({
        index: i,
        label: MODE_POS_NAMES[i] ?? `Posição ${i + 1}`,
        shortLabel: `Pos ${i + 1}`,
        hint: `Começa no ${i + 1}º grau na 6ª corda`,
      }));
    }
    case '2nps': {
      const count = Math.max(1, Math.min(degreeCount, 5));
      return Array.from({ length: count }, (_, i) => ({
        index: i,
        label: `Box ${i + 1}`,
        shortLabel: `Box ${i + 1}`,
        hint: `2 notas por corda — região ${i + 1}`,
      }));
    }
    case 'unitar':
      return Array.from({ length: 6 }, (_, s) => ({
        index: s,
        label: `${s + 1}ª Corda (${tuning.labels[s]})`,
        shortLabel: `${s + 1}ª ${tuning.labels[s]}`,
        hint: `Horizontal completa na ${s + 1}ª corda`,
      }));
    case 'diagonal':
      return [
        { index: 0, label: 'Diagonal Grave → Aguda (3 Oitavas)', shortLabel: 'Grave → Agudo', hint: 'Atravessa 3 regiões subindo pelo braço' },
        { index: 1, label: 'Diagonal Média (Casa 5 → 17)', shortLabel: 'Região Média', hint: 'Foco nas casas centrais e agudas' },
      ];
    case 'skip':
      return [
        { index: 0, label: 'Cordas Pares (6 – 4 – 2)', shortLabel: '6–4–2', hint: 'Salto de cordas estilo Paul Gilbert (graves/médias)' },
        { index: 1, label: 'Cordas Ímpares (5 – 3 – 1)', shortLabel: '5–3–1', hint: 'Salto de cordas brilhante nas cordas ímpares' },
        { index: 2, label: 'Tríade Aberta Aguda (4 – 2 – 1)', shortLabel: '4–2–1', hint: 'Intervalos largos na região aguda' },
      ];
    case 'sweep3': {
      const opts: ShapePositionOption[] = [];
      let idx = 0;
      for (const set of SWEEP3_SETS) {
        for (let inv = 0; inv < 3; inv++) {
          opts.push({
            index: idx++,
            label: `${set.label} • ${INV_LABELS[inv]}`,
            shortLabel: `${set.label.replace('Cordas ', '')} (${inv + 1})`,
            hint: `Sweep 3 cordas começando pela ${INV_LABELS[inv]}`,
          });
        }
      }
      return opts;
    }
    case 'sweep5':
      return [
        { index: 0, label: 'Forma 1 — Tônica na 5ª Corda (C/A)', shortLabel: '5ª Corda (1)', hint: 'Clássico sweep 5 cordas ancorado na tônica (5ª corda)' },
        { index: 1, label: 'Forma 2 — 3ª na 5ª Corda (E/G)', shortLabel: '5ª Corda (3)', hint: 'Sweep 5 cordas partindo da terça na 5ª corda' },
        { index: 2, label: 'Forma 3 — 5ª na 5ª Corda (D)', shortLabel: '5ª Corda (5)', hint: 'Sweep 5 cordas partindo da quinta na 5ª corda' },
      ];
  }
}

/**
 * Computes the exact CAGED fret window [lo, hi] for any root pitch class and tuning.
 * Order: 0=C, 1=A, 2=G, 3=E, 4=D.
 */
export function getCagedWindow(
  rootPc: PitchClass,
  tuning: TuningDef,
  cagedIdx: number,
  octaveShift = false
): [number, number] {
  const r6 = mod12(rootPc - tuning.midi[5]);
  const r5 = mod12(rootPc - tuning.midi[4]);
  const r4 = mod12(rootPc - tuning.midi[3]);

  let lo = 0;
  let hi = 4;

  switch (cagedIdx % 5) {
    case 0: {
      // Forma C: root on 5th string near upper edge of box
      const anchor = r5 < 3 ? r5 + 12 : r5;
      lo = anchor - 3;
      hi = anchor + 1;
      break;
    }
    case 1: {
      // Forma A: root on 5th string near lower edge of box
      if (r5 === 0) {
        lo = 0;
        hi = 4;
      } else {
        lo = r5 - 1;
        hi = r5 + 3;
      }
      break;
    }
    case 2: {
      // Forma G: root on 6th string near upper edge of box
      const anchor = r6 < 3 ? r6 + 12 : r6;
      lo = anchor - 3;
      hi = anchor + 1;
      break;
    }
    case 3: {
      // Forma E: root on 6th string near lower edge of box
      if (r6 === 0) {
        lo = 0;
        hi = 4;
      } else {
        lo = r6 - 1;
        hi = r6 + 3;
      }
      break;
    }
    case 4: {
      // Forma D: root on 4th string near lower edge of box
      if (r4 === 0) {
        lo = 0;
        hi = 4;
      } else {
        lo = r4 - 1;
        hi = r4 + 3;
      }
      break;
    }
  }

  if (octaveShift && hi + 12 <= MAX_FRET) {
    lo += 12;
    hi += 12;
  } else if (lo >= 12 && !octaveShift && lo - 12 >= 0) {
    // Keep default octave comfortably below fret 15 when an equivalent lower octave exists
    if (cagedIdx % 5 === 0 && r5 >= 3) {
      // already low
    }
  }

  return [Math.max(0, lo), Math.min(MAX_FRET, hi)];
}

function assignFingerings(notes: FretNote[], system: ShapeSystemId): FretNote[] {
  if (system === 'full' || system === 'unitar') {
    return notes.map((n) => ({ ...n, finger: null }));
  }

  const fretted = notes.filter((n) => n.f > 0);
  const globalLo = fretted.length ? Math.min(...fretted.map((n) => n.f)) : 1;

  return notes.map((n) => {
    if (n.f === 0) return { ...n, finger: null };
    const onStr = notes.filter((x) => x.s === n.s && x.f > 0).map((x) => x.f);
    const sLo = Math.min(...onStr);
    const sHi = Math.max(...onStr);
    const span = sHi - sLo;

    if (system === '3nps' || system === '4nps') {
      if (span <= 3) {
        return { ...n, finger: Math.max(1, Math.min(4, n.f - sLo + 1)) };
      }
      if (n.f === sLo) return { ...n, finger: 1 };
      if (n.f === sHi) return { ...n, finger: 4 };
      return { ...n, finger: n.f - sLo <= 2 ? 2 : 3 };
    }

    // Box / CAGED / Sweep ergonomic 1-finger-per-fret mapping
    let base = globalLo;
    if (sHi - globalLo > 3) base = sHi - 3;
    return { ...n, finger: Math.max(1, Math.min(4, n.f - base + 1)) };
  });
}

function shiftNotesIntoRange(raw: FretNote[]): FretNote[] {
  if (!raw.length) return [];
  let minF = Math.min(...raw.map((n) => n.f));
  let maxF = Math.max(...raw.map((n) => n.f));

  const shifted = raw.map((n) => ({ ...n }));
  while (minF < 0 && maxF + 12 <= MAX_FRET) {
    for (const n of shifted) {
      n.f += 12;
      n.midi += 12;
    }
    minF += 12;
    maxF += 12;
  }
  while (maxF > MAX_FRET && minF - 12 >= 0) {
    for (const n of shifted) {
      n.f -= 12;
      n.midi -= 12;
    }
    minF -= 12;
    maxF -= 12;
  }
  return shifted.filter((n) => n.f >= 0 && n.f <= MAX_FRET);
}

/**
 * Generates an exact fretboard shape for ANY scale, mode, or arpeggio!
 */
export function buildFretboardShape(params: {
  rootPc: PitchClass;
  degrees: readonly DegreeDef[];
  tuning: TuningDef;
  system: ShapeSystemId;
  positionIndex: number;
  octaveShift?: boolean;
  fretWindow?: [number, number];
  isArpeggio?: boolean;
}): GeneratedShape {
  const {
    rootPc,
    degrees,
    tuning,
    system,
    octaveShift = false,
    fretWindow = [0, MAX_FRET],
    isArpeggio = false,
  } = params;

  const pcToDegree = new Map<PitchClass, DegreeDef>();
  for (const d of degrees) {
    pcToDegree.set(mod12(rootPc + d.semi), d);
  }

  const options = getShapePositions(system, degrees.length, tuning);
  const safePos = Math.max(0, Math.min(params.positionIndex, options.length - 1));
  const label = options[safePos]?.label ?? 'Posição 1';

  const nextScaleMidi = (m: number): number => {
    let cur = m + 1;
    while (!pcToDegree.has(mod12(cur))) cur++;
    return cur;
  };

  let notes: FretNote[] = [];
  let windowBounds: [number, number] = [0, MAX_FRET];
  let allowedStrings: number[] | undefined;

  if (system === 'full') {
    const [wLo, wHi] = fretWindow;
    windowBounds = [wLo, wHi];
    for (let s = 5; s >= 0; s--) {
      for (let f = wLo; f <= wHi; f++) {
        const midi = getFretMidi(tuning, s, f);
        const pc = mod12(midi);
        const deg = pcToDegree.get(pc);
        if (deg) notes.push({ s, f, midi, pc, degree: deg, finger: null });
      }
    }
  } else if (system === 'caged') {
    const [lo, hi] = getCagedWindow(rootPc, tuning, safePos, octaveShift);
    windowBounds = [lo, hi];
    const usedMidis = new Set<number>();
    for (let s = 5; s >= 0; s--) {
      for (let f = lo; f <= hi; f++) {
        const midi = getFretMidi(tuning, s, f);
        const pc = mod12(midi);
        const deg = pcToDegree.get(pc);
        if (!deg) continue;
        // For scales (5+ notes), deduplicate overlapping unisons across strings for clean 1-note-per-pitch box
        if (!isArpeggio && degrees.length >= 5 && usedMidis.has(midi)) continue;
        usedMidis.add(midi);
        notes.push({ s, f, midi, pc, degree: deg, finger: null });
      }
    }
  } else if (system === '3nps' || system === '4nps' || system === '2nps') {
    const nps = system === '4nps' ? 4 : system === '3nps' ? 3 : 2;
    const startDeg = degrees[safePos % degrees.length];
    const startPc = mod12(rootPc + startDeg.semi);
    let f0 = mod12(startPc - tuning.midi[5]);
    if (octaveShift && f0 + 12 <= 18) f0 += 12;

    let p = tuning.midi[5] + f0;
    const raw: FretNote[] = [];
    for (let s = 5; s >= 0; s--) {
      for (let k = 0; k < nps; k++) {
        const pc = mod12(p);
        const deg = pcToDegree.get(pc)!;
        raw.push({ s, f: p - tuning.midi[s], midi: p, pc, degree: deg, finger: null });
        p = nextScaleMidi(p);
      }
    }
    notes = shiftNotesIntoRange(raw);
    if (notes.length) {
      windowBounds = [Math.min(...notes.map((n) => n.f)), Math.max(...notes.map((n) => n.f))];
    }
  } else if (system === 'unitar') {
    const s = safePos;
    allowedStrings = [s];
    windowBounds = [0, MAX_FRET];
    for (let f = 0; f <= MAX_FRET; f++) {
      const midi = getFretMidi(tuning, s, f);
      const pc = mod12(midi);
      const deg = pcToDegree.get(pc);
      if (deg) notes.push({ s, f, midi, pc, degree: deg, finger: null });
    }
  } else if (system === 'diagonal') {
    // 3-octave diagonal: 2-3 notes per string advancing smoothly up the neck
    let baseFret = mod12(rootPc - tuning.midi[5]);
    if (safePos === 1 && baseFret < 5) baseFret += 5;
    if (octaveShift && baseFret + 7 <= 14) baseFret += 7;

    let p = tuning.midi[5] + baseFret;
    while (!pcToDegree.has(mod12(p))) p++;
    const notesPerStr = isArpeggio ? 2 : degrees.length <= 5 ? 2 : 3;
    const raw: FretNote[] = [];

    for (let s = 5; s >= 0; s--) {
      // Slight diagonal slide advancement on strings 4 and 2
      if (s === 3 || s === 1) {
        const prevMidi = raw[raw.length - 1]?.midi ?? p;
        p = nextScaleMidi(prevMidi);
      }
      for (let k = 0; k < notesPerStr; k++) {
        const pc = mod12(p);
        const deg = pcToDegree.get(pc)!;
        const f = p - tuning.midi[s];
        if (f >= 0 && f <= MAX_FRET) {
          raw.push({ s, f, midi: p, pc, degree: deg, finger: null });
        }
        p = nextScaleMidi(p);
      }
    }
    notes = shiftNotesIntoRange(raw);
    if (notes.length) {
      windowBounds = [Math.min(...notes.map((n) => n.f)), Math.max(...notes.map((n) => n.f))];
    }
  } else if (system === 'skip') {
    const sets: readonly number[][] = [
      [5, 3, 1], // 6 - 4 - 2
      [4, 2, 0], // 5 - 3 - 1
      [3, 1, 0], // 4 - 2 - 1
    ];
    allowedStrings = sets[safePos] ?? sets[0];
    const baseLo = octaveShift ? 10 : 0;
    const baseHi = octaveShift ? 22 : 12;
    windowBounds = [baseLo, baseHi];
    for (const s of allowedStrings) {
      for (let f = baseLo; f <= baseHi; f++) {
        const midi = getFretMidi(tuning, s, f);
        const pc = mod12(midi);
        const deg = pcToDegree.get(pc);
        if (deg) notes.push({ s, f, midi, pc, degree: deg, finger: null });
      }
    }
  } else if (system === 'sweep3') {
    const setIdx = Math.floor(safePos / 3) % SWEEP3_SETS.length;
    const invIdx = safePos % 3;
    const [sLow, sMid, sHigh] = SWEEP3_SETS[setIdx].strings;
    allowedStrings = [sLow, sMid, sHigh];

    const startDeg = degrees[invIdx % degrees.length];
    const startPc = mod12(rootPc + startDeg.semi);
    let fLow = mod12(startPc - tuning.midi[sLow]);
    if (fLow === 0 && !octaveShift) {
      // keep open if playable, or shift +12 if octaveShift
    }
    if (octaveShift && fLow + 12 <= 18) fLow += 12;

    const raw: FretNote[] = [];
    let p = tuning.midi[sLow] + fLow;
    // 1 note on sLow
    raw.push({ s: sLow, f: p - tuning.midi[sLow], midi: p, pc: mod12(p), degree: pcToDegree.get(mod12(p))!, finger: null });
    // 1 note on sMid
    p = nextScaleMidi(p);
    raw.push({ s: sMid, f: p - tuning.midi[sMid], midi: p, pc: mod12(p), degree: pcToDegree.get(mod12(p))!, finger: null });
    // 2 notes on sHigh (classic turnaround hammer/pull!)
    p = nextScaleMidi(p);
    const fHigh1 = p - tuning.midi[sHigh];
    raw.push({ s: sHigh, f: fHigh1, midi: p, pc: mod12(p), degree: pcToDegree.get(mod12(p))!, finger: null });
    const pTop = nextScaleMidi(p);
    const fHigh2 = pTop - tuning.midi[sHigh];
    if (fHigh2 - fHigh1 <= 6) {
      raw.push({ s: sHigh, f: fHigh2, midi: pTop, pc: mod12(pTop), degree: pcToDegree.get(mod12(pTop))!, finger: null });
    }

    notes = shiftNotesIntoRange(raw);
    if (notes.length) {
      windowBounds = [Math.min(...notes.map((n) => n.f)), Math.max(...notes.map((n) => n.f))];
    }
  } else if (system === 'sweep5') {
    // Classic 5-string sweep (strings 5 -> 4 -> 3 -> 2 -> 1)
    allowedStrings = [4, 3, 2, 1, 0];
    const startDeg = degrees[safePos % degrees.length];
    const startPc = mod12(rootPc + startDeg.semi);
    let f5 = mod12(startPc - tuning.midi[4]);
    if (f5 < 2) f5 += 12;
    if (octaveShift && f5 + 12 <= 17) f5 += 12;

    const raw: FretNote[] = [];
    let p = tuning.midi[4] + f5;
    // String 5: 1st note + optional 2nd note if <= 4 frets higher
    raw.push({ s: 4, f: p - tuning.midi[4], midi: p, pc: mod12(p), degree: pcToDegree.get(mod12(p))!, finger: null });
    const p5Next = nextScaleMidi(p);
    if (p5Next - p <= 4) {
      p = p5Next;
      raw.push({ s: 4, f: p - tuning.midi[4], midi: p, pc: mod12(p), degree: pcToDegree.get(mod12(p))!, finger: null });
    }
    // Strings 4, 3, 2: 1 note each
    for (const s of [3, 2, 1]) {
      p = nextScaleMidi(p);
      raw.push({ s, f: p - tuning.midi[s], midi: p, pc: mod12(p), degree: pcToDegree.get(mod12(p))!, finger: null });
    }
    // String 1: 2 notes (turnaround)
    p = nextScaleMidi(p);
    const f1a = p - tuning.midi[0];
    raw.push({ s: 0, f: f1a, midi: p, pc: mod12(p), degree: pcToDegree.get(mod12(p))!, finger: null });
    const p1b = nextScaleMidi(p);
    if (p1b - p <= 6) {
      raw.push({ s: 0, f: p1b - tuning.midi[0], midi: p1b, pc: mod12(p1b), degree: pcToDegree.get(mod12(p1b))!, finger: null });
    }

    notes = shiftNotesIntoRange(raw);
    if (notes.length) {
      windowBounds = [Math.min(...notes.map((n) => n.f)), Math.max(...notes.map((n) => n.f))];
    }
  }

  notes.sort((a, b) => a.midi - b.midi || b.s - a.s);
  const withFingers = assignFingerings(notes, system);
  const frets = withFingers.map((n) => n.f);

  return {
    system,
    positionIndex: safePos,
    label,
    notes: withFingers,
    minFret: frets.length ? Math.min(...frets) : windowBounds[0],
    maxFret: frets.length ? Math.max(...frets) : windowBounds[1],
    windowBounds,
    allowedStrings,
  };
}
