// ============================================================================
// GUITAR ATELIER PRO — 12 Guitar Tunings (index 0 = string 1 high e ... 5 = low E)
// ============================================================================

import { mod12, type PitchClass } from './notes';

export type TuningId =
  | 'standard'
  | 'drop_d'
  | 'eb_std'
  | 'd_std'
  | 'drop_c'
  | 'double_drop_d'
  | 'dadgad'
  | 'facgce'
  | 'open_g'
  | 'open_d'
  | 'open_e'
  | 'open_a';

export interface TuningDef {
  id: TuningId;
  name: string;
  shortName: string;
  midi: readonly [number, number, number, number, number, number];
  labels: readonly [string, string, string, string, string, string];
}

export const TUNINGS: Record<TuningId, TuningDef> = {
  standard: {
    id: 'standard',
    name: 'Padrão (E A D G B e)',
    shortName: 'E Standard',
    midi: [64, 59, 55, 50, 45, 40],
    labels: ['e', 'B', 'G', 'D', 'A', 'E'],
  },
  drop_d: {
    id: 'drop_d',
    name: 'Drop D (D A D G B e)',
    shortName: 'Drop D',
    midi: [64, 59, 55, 50, 45, 38],
    labels: ['e', 'B', 'G', 'D', 'A', 'D'],
  },
  eb_std: {
    id: 'eb_std',
    name: 'Meio Tom Abaixo — Eb (SRV / Slash)',
    shortName: 'Eb Standard',
    midi: [63, 58, 54, 49, 44, 39],
    labels: ['eb', 'Bb', 'Gb', 'Db', 'Ab', 'Eb'],
  },
  d_std: {
    id: 'd_std',
    name: 'Um Tom Abaixo — D Standard',
    shortName: 'D Standard',
    midi: [62, 57, 53, 48, 43, 38],
    labels: ['d', 'A', 'F', 'C', 'G', 'D'],
  },
  drop_c: {
    id: 'drop_c',
    name: 'Drop C (C G C F A d)',
    shortName: 'Drop C',
    midi: [62, 57, 53, 48, 43, 36],
    labels: ['d', 'A', 'F', 'C', 'G', 'C'],
  },
  double_drop_d: {
    id: 'double_drop_d',
    name: 'Double Drop D (D A D G B d)',
    shortName: 'Double Drop D',
    midi: [62, 59, 55, 50, 45, 38],
    labels: ['d', 'B', 'G', 'D', 'A', 'D'],
  },
  dadgad: {
    id: 'dadgad',
    name: 'DADGAD (Modal / Celta / Kashmir)',
    shortName: 'DADGAD',
    midi: [62, 57, 55, 50, 45, 38],
    labels: ['d', 'A', 'G', 'D', 'A', 'D'],
  },
  facgce: {
    id: 'facgce',
    name: 'FACGCE (Math Rock / Midwest Emo)',
    shortName: 'FACGCE',
    midi: [64, 60, 55, 48, 45, 41],
    labels: ['e', 'C', 'G', 'C', 'A', 'F'],
  },
  open_g: {
    id: 'open_g',
    name: 'Aberta em Sol — Open G (D G D G B d)',
    shortName: 'Open G',
    midi: [62, 59, 55, 50, 43, 38],
    labels: ['d', 'B', 'G', 'D', 'G', 'D'],
  },
  open_d: {
    id: 'open_d',
    name: 'Aberta em Ré — Open D (Slide Blues)',
    shortName: 'Open D',
    midi: [62, 57, 54, 50, 45, 38],
    labels: ['d', 'A', 'F#', 'D', 'A', 'D'],
  },
  open_e: {
    id: 'open_e',
    name: 'Aberta em Mi — Open E (Duane Allman)',
    shortName: 'Open E',
    midi: [64, 59, 56, 52, 47, 40],
    labels: ['e', 'B', 'G#', 'E', 'B', 'E'],
  },
  open_a: {
    id: 'open_a',
    name: 'Aberta em Lá — Open A (Slide)',
    shortName: 'Open A',
    midi: [64, 61, 57, 52, 45, 40],
    labels: ['e', 'C#', 'A', 'E', 'A', 'E'],
  },
};

export const TUNING_LIST: readonly TuningDef[] = Object.values(TUNINGS);

export const MAX_FRET = 24;

export function getTuning(id: TuningId): TuningDef {
  return TUNINGS[id] ?? TUNINGS.standard;
}

export function getFretMidi(tuning: TuningDef, stringIdx: number, fret: number): number {
  return tuning.midi[stringIdx] + fret;
}

export function getFretPc(tuning: TuningDef, stringIdx: number, fret: number): PitchClass {
  return mod12(tuning.midi[stringIdx] + fret);
}
