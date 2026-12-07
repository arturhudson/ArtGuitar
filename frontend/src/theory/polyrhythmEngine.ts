// ============================================================================
// ARTGUITAR v4.0 — Polyrhythm & Odd/Compound Meter Engine
// Supports 3:2, 4:3, 5:4 Cross-Rhythms + 5/4, 7/8 (2+2+3 / 3+2+2) & 12/8
// Generates deterministic sample-locked grids for WebAudio + OLED Step LEDs.
// ============================================================================

export type PolyrhythmPresetId =
  | '3_2'
  | '4_3'
  | '5_4'
  | 'odd_5_4_32'
  | 'odd_7_8_223'
  | 'odd_7_8_322'
  | 'compound_12_8';

export interface PolyrhythmPresetDef {
  id: PolyrhythmPresetId;
  label: string;
  shortLabel: string;
  description: string;
  musicalRef: string;
  voiceALabel: string;
  voiceBLabel: string;
  defaultBpm: number;
  subdivisionPerQuarter: number;
  totalSteps: number;
  voiceASteps: readonly number[];
  voiceBSteps: readonly number[];
  accentSteps: readonly number[];
}

export const POLYRHYTHM_PRESETS: readonly PolyrhythmPresetDef[] = [
  {
    id: '3_2',
    label: '3 sobre 2 (Hemíola Clássica)',
    shortLabel: '3:2',
    description: 'Três acentos iguais distribuídos sobre dois tempos — cria deslocamento suspenso sobre riffs e fraseados.',
    musicalRef: 'Led Zeppelin (Kashmir), Steve Vai, Blues/Shuffle & Fusion',
    voiceALabel: '3 Notas (Tercina)',
    voiceBLabel: '2 Pulsos (Base)',
    defaultBpm: 92,
    subdivisionPerQuarter: 3,
    totalSteps: 6,
    voiceASteps: [0, 2, 4],
    voiceBSteps: [0, 3],
    accentSteps: [0],
  },
  {
    id: '4_3',
    label: '4 sobre 3 (Polirritmia Fusion / Prog)',
    shortLabel: '4:3',
    description: 'Quatro ataques espaçados por 3 subdivisões contra 3 pulsos espaçados por 4 subdivisões ("Pass the goddamn butter").',
    musicalRef: 'Guthrie Govan, Allan Holdsworth, Tool & Prog Metal',
    voiceALabel: '4 Pulsos',
    voiceBLabel: '3 Pulsos',
    defaultBpm: 88,
    subdivisionPerQuarter: 4,
    totalSteps: 12,
    voiceASteps: [0, 3, 6, 9],
    voiceBSteps: [0, 4, 8],
    accentSteps: [0],
  },
  {
    id: '5_4',
    label: '5 sobre 4 (Quintina Progressiva)',
    shortLabel: '5:4',
    description: 'Cinco acentos simétricos cruzando um compasso 4/4 (grade LCM de 20 subdivisões).',
    musicalRef: 'Animals as Leaders, Dream Theater, Meshuggah',
    voiceALabel: '5 Pulsos',
    voiceBLabel: '4 Pulsos (Compasso)',
    defaultBpm: 80,
    subdivisionPerQuarter: 5,
    totalSteps: 20,
    voiceASteps: [0, 4, 8, 12, 16],
    voiceBSteps: [0, 5, 10, 15],
    accentSteps: [0],
  },
  {
    id: 'odd_5_4_32',
    label: '5/4 Ímpar (3 + 2)',
    shortLabel: '5/4 (3+2)',
    description: 'Cinco semínimas divididas em bloco ternário (1-2-3) + bloco binário (1-2).',
    musicalRef: 'Dave Brubeck (Take Five), Porcupine Tree, Tool',
    voiceALabel: 'Acento 3+2',
    voiceBLabel: 'Pulso 5 Tempos',
    defaultBpm: 108,
    subdivisionPerQuarter: 2,
    totalSteps: 10,
    voiceASteps: [0, 6],
    voiceBSteps: [0, 2, 4, 6, 8],
    accentSteps: [0, 6],
  },
  {
    id: 'odd_7_8_223',
    label: '7/8 Ímpar (2 + 2 + 3)',
    shortLabel: '7/8 (2+2+3)',
    description: 'Sete colcheias com sensação de "manco" alongado no final (Curto – Curto – Longo).',
    musicalRef: 'Pink Floyd (Money), Dream Theater, Metal Progressivo',
    voiceALabel: 'Subgrupos (2+2+3)',
    voiceBLabel: '7 Colcheias',
    defaultBpm: 116,
    subdivisionPerQuarter: 2,
    totalSteps: 7,
    voiceASteps: [0, 2, 4],
    voiceBSteps: [0, 1, 2, 3, 4, 5, 6],
    accentSteps: [0, 2, 4],
  },
  {
    id: 'odd_7_8_322',
    label: '7/8 Ímpar Invertido (3 + 2 + 2)',
    shortLabel: '7/8 (3+2+2)',
    description: 'Sete colcheias começando com grupo longo (Longo – Curto – Curto), clássico de riffs thrash/prog.',
    musicalRef: 'Megadeth, Symphony X, Música Balcânica',
    voiceALabel: 'Subgrupos (3+2+2)',
    voiceBLabel: '7 Colcheias',
    defaultBpm: 116,
    subdivisionPerQuarter: 2,
    totalSteps: 7,
    voiceASteps: [0, 3, 5],
    voiceBSteps: [0, 1, 2, 3, 4, 5, 6],
    accentSteps: [0, 3, 5],
  },
  {
    id: 'compound_12_8',
    label: '12/8 Slow Blues & Shuffle Composto',
    shortLabel: '12/8 Blues',
    description: '4 tempos principais subdivididos em 3 colcheias cada (pulso balançado de BB King / SRV / Gary Moore).',
    musicalRef: 'Still Got The Blues, Red House, Texas Flood',
    voiceALabel: '4 Tempos (3ª subdiv.)',
    voiceBLabel: '12 Colcheias',
    defaultBpm: 72,
    subdivisionPerQuarter: 3,
    totalSteps: 12,
    voiceASteps: [0, 3, 6, 9],
    voiceBSteps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    accentSteps: [0, 6],
  },
];

export interface PolyrhythmGridStep {
  index: number;
  voiceA: boolean;
  voiceB: boolean;
  isAccent: boolean;
}

export interface PolyrhythmGrid {
  preset: PolyrhythmPresetDef;
  totalSteps: number;
  steps: PolyrhythmGridStep[];
}

export function getPolyrhythmPreset(id: PolyrhythmPresetId): PolyrhythmPresetDef {
  return POLYRHYTHM_PRESETS.find((p) => p.id === id) ?? POLYRHYTHM_PRESETS[0];
}

export function buildPolyrhythmGrid(presetId: PolyrhythmPresetId): PolyrhythmGrid {
  const preset = getPolyrhythmPreset(presetId);
  const aSet = new Set(preset.voiceASteps);
  const bSet = new Set(preset.voiceBSteps);
  const accSet = new Set(preset.accentSteps);
  const steps: PolyrhythmGridStep[] = [];
  for (let i = 0; i < preset.totalSteps; i++) {
    steps.push({
      index: i,
      voiceA: aSet.has(i),
      voiceB: bSet.has(i),
      isAccent: accSet.has(i),
    });
  }
  return {
    preset,
    totalSteps: preset.totalSteps,
    steps,
  };
}
