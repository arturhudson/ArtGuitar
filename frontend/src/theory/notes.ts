// ============================================================================
// GUITAR ATELIER PRO — Music Theory Kernel: Notes, Intervals & Enharmonic Spelling
// 100% diatonic letter-per-degree spelling across all 12 keys & modes.
// ============================================================================

export type PitchClass = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

export interface RootSpec {
  pc: PitchClass;
  name: string;
  ptName: string;
  letter: number; // 0=C, 1=D, 2=E, 3=F, 4=G, 5=A, 6=B
  acc: number;    // -1=b, 0=natural, +1=#
  preferFlats: boolean;
}

export interface DegreeDef {
  semi: number;       // 0..11 semitones above root
  label: string;      // e.g. '1', 'b3', '#4', 'b7', 'bb7'
  degreeNum: number;  // 1..7 diatonic letter offset
  rawNum: number;     // original degree number (e.g. 9, 11, 13)
}

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
export const LETTER_PC = [0, 2, 4, 5, 7, 9, 11] as const;

export const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
export const FLAT_NAMES  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

export const PT_NOTE_LABELS = [
  'Dó (C)',
  'Réb / Dó# (Db)',
  'Ré (D)',
  'Mib (Eb)',
  'Mi (E)',
  'Fá (F)',
  'Fá# / Solb (F#)',
  'Sol (G)',
  'Láb / Sol# (Ab)',
  'Lá (A)',
  'Sib (Bb)',
  'Si (B)',
] as const;

export const INTERVAL_LABELS_SHORT = [
  '1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7',
] as const;

export const INTERVAL_NAMES_PT = [
  'Tônica (1)',
  '2ª Menor (b2)',
  '2ª Maior (2 / 9)',
  '3ª Menor (b3 / #9)',
  '3ª Maior (3)',
  '4ª Justa (4 / 11)',
  'Trítono (#4 / b5)',
  '5ª Justa (5)',
  '6ª Menor (b6 / b13)',
  '6ª Maior (6 / 13)',
  '7ª Menor (b7)',
  '7ª Maior (7M)',
] as const;

// Canonical roots for Major-type keys (uses Db, Eb, F#, Ab, Bb to avoid double sharps)
export const MAJOR_ROOTS: readonly RootSpec[] = [
  { pc: 0,  name: 'C',  ptName: 'Dó (C)',   letter: 0, acc: 0,  preferFlats: false },
  { pc: 1,  name: 'Db', ptName: 'Réb (Db)', letter: 1, acc: -1, preferFlats: true  },
  { pc: 2,  name: 'D',  ptName: 'Ré (D)',   letter: 1, acc: 0,  preferFlats: false },
  { pc: 3,  name: 'Eb', ptName: 'Mib (Eb)', letter: 2, acc: -1, preferFlats: true  },
  { pc: 4,  name: 'E',  ptName: 'Mi (E)',   letter: 2, acc: 0,  preferFlats: false },
  { pc: 5,  name: 'F',  ptName: 'Fá (F)',   letter: 3, acc: 0,  preferFlats: true  },
  { pc: 6,  name: 'F#', ptName: 'Fá# (F#)', letter: 3, acc: 1,  preferFlats: false },
  { pc: 7,  name: 'G',  ptName: 'Sol (G)',  letter: 4, acc: 0,  preferFlats: false },
  { pc: 8,  name: 'Ab', ptName: 'Láb (Ab)', letter: 5, acc: -1, preferFlats: true  },
  { pc: 9,  name: 'A',  ptName: 'Lá (A)',   letter: 5, acc: 0,  preferFlats: false },
  { pc: 10, name: 'Bb', ptName: 'Sib (Bb)', letter: 6, acc: -1, preferFlats: true  },
  { pc: 11, name: 'B',  ptName: 'Si (B)',   letter: 6, acc: 0,  preferFlats: false },
];

// Canonical roots for Minor-type keys (uses C#, Eb, F#, G#, Bb — standard conservatory spelling)
export const MINOR_ROOTS: readonly RootSpec[] = [
  { pc: 0,  name: 'C',  ptName: 'Dó (C)',   letter: 0, acc: 0,  preferFlats: true  },
  { pc: 1,  name: 'C#', ptName: 'Dó# (C#)', letter: 0, acc: 1,  preferFlats: false },
  { pc: 2,  name: 'D',  ptName: 'Ré (D)',   letter: 1, acc: 0,  preferFlats: true  },
  { pc: 3,  name: 'Eb', ptName: 'Mib (Eb)', letter: 2, acc: -1, preferFlats: true  },
  { pc: 4,  name: 'E',  ptName: 'Mi (E)',   letter: 2, acc: 0,  preferFlats: false },
  { pc: 5,  name: 'F',  ptName: 'Fá (F)',   letter: 3, acc: 0,  preferFlats: true  },
  { pc: 6,  name: 'F#', ptName: 'Fá# (F#)', letter: 3, acc: 1,  preferFlats: false },
  { pc: 7,  name: 'G',  ptName: 'Sol (G)',  letter: 4, acc: 0,  preferFlats: true  },
  { pc: 8,  name: 'G#', ptName: 'Sol# (G#)',letter: 4, acc: 1,  preferFlats: false },
  { pc: 9,  name: 'A',  ptName: 'Lá (A)',   letter: 5, acc: 0,  preferFlats: false },
  { pc: 10, name: 'Bb', ptName: 'Sib (Bb)', letter: 6, acc: -1, preferFlats: true  },
  { pc: 11, name: 'B',  ptName: 'Si (B)',   letter: 6, acc: 0,  preferFlats: false },
];

const DEG_BASE: Record<number, number> = {
  1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11,
  8: 0, 9: 2, 10: 4, 11: 5, 12: 7, 13: 9,
};

export function mod12(n: number): PitchClass {
  return (((n % 12) + 12) % 12) as PitchClass;
}

export function getRootSpec(pc: number, isMinorType = false): RootSpec {
  const idx = mod12(pc);
  return isMinorType ? MINOR_ROOTS[idx] : MAJOR_ROOTS[idx];
}

export function parseFormula(formula: string): DegreeDef[] {
  const seen = new Set<number>();
  const out: DegreeDef[] = [];
  for (const tok of formula.trim().split(/\s+/)) {
    const m = tok.match(/^(bb|b|##|#)?(\d+)$/);
    if (!m) continue;
    const accMap: Record<string, number> = { bb: -2, b: -1, '#': 1, '##': 2 };
    const acc = m[1] ? accMap[m[1]] ?? 0 : 0;
    const rawNum = parseInt(m[2], 10);
    const base = DEG_BASE[rawNum];
    if (base === undefined) continue;
    const semi = mod12(base + acc);
    if (seen.has(semi)) continue;
    seen.add(semi);
    out.push({
      semi,
      label: tok,
      degreeNum: ((rawNum - 1) % 7) + 1,
      rawNum,
    });
  }
  return out.sort((a, b) => a.semi - b.semi);
}

/**
 * Enharmonically accurate note spelling for a scale/chord degree relative to a root.
 * Example: F Major degree 4 (semi=5, degreeNum=4) -> 'Bb' (never 'A#').
 * Example: A Harmonic Minor degree 7 (semi=11, degreeNum=7) -> 'G#'.
 */
export function spellDegree(rootSpec: RootSpec, deg: DegreeDef): string {
  const letterIdx = (rootSpec.letter + deg.degreeNum - 1) % 7;
  const targetPc = mod12(rootSpec.pc + deg.semi);
  let diff = ((targetPc - LETTER_PC[letterIdx]) % 12 + 12) % 12;
  if (diff > 6) diff -= 12;
  if (Math.abs(diff) > 2) {
    return rootSpec.preferFlats ? FLAT_NAMES[targetPc] : SHARP_NAMES[targetPc];
  }
  const accStr = diff > 0 ? '#'.repeat(diff) : diff < 0 ? 'b'.repeat(-diff) : '';
  return LETTERS[letterIdx] + accStr;
}

/**
 * Spells an arbitrary pitch class using a key's sharp/flat bias (used for passing tones
 * or notes outside a diatonic scale).
 */
export function spellPitchClass(pc: number, preferFlats = false): string {
  const p = mod12(pc);
  return preferFlats ? FLAT_NAMES[p] : SHARP_NAMES[p];
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function midiToNoteLabel(midi: number, preferFlats = false): string {
  const pc = mod12(midi);
  const oct = Math.floor(midi / 12) - 1;
  return `${spellPitchClass(pc, preferFlats)}${oct}`;
}

/**
 * Parses a note name like 'C', 'F#', 'Bb', 'Db' into PitchClass (0..11) and accidental hint.
 */
export function parseNoteName(str: string): { pc: PitchClass; letter: number; acc: number } | null {
  const m = str.trim().match(/^([A-Ga-g])(bb|b|##|#)?$/);
  if (!m) return null;
  const letterChar = m[1].toUpperCase();
  const letter = LETTERS.indexOf(letterChar as (typeof LETTERS)[number]);
  if (letter < 0) return null;
  const accMap: Record<string, number> = { bb: -2, b: -1, '#': 1, '##': 2 };
  const acc = m[2] ? accMap[m[2]] ?? 0 : 0;
  return { pc: mod12(LETTER_PC[letter] + acc), letter, acc };
}
