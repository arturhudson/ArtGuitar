// ============================================================================
// ARTGUITAR OS — Sprint 1 Pure Engines:
//   1. Solo Mode Engine (Tom Quayle "Solo App" Chord-Tone Targeting in 12 Keys)
//   2. Maestro Speed Trainer State Machine (GP8 / Soundslice Auto-Ramp & Weak-Bar Isolate)
// ============================================================================

import { mod12, spellPitchClass, type PitchClass } from './notes';
import { CHORD_QUALITIES, formatChordSymbol, type ChordQualityId } from './voicings';

export type SoloProgressionId = 'ii_v_i_maj' | 'ii_v_i_min' | 'blues12' | 'metal_minor' | 'country_145';
export type SoloTargetPoolId = 'guide_3_7' | 'triads' | 'tetrads' | 'tensions';
export type SoloRegionId = 'all' | 'pos1_5' | 'pos5_9' | 'pos8_12' | 'pos12_16';

export interface SoloRegionSpec {
  id: SoloRegionId;
  label: string;
  window: [number, number] | null;
}

export const SOLO_REGIONS: readonly SoloRegionSpec[] = [
  { id: 'all', label: 'Braço Inteiro (Livre)', window: null },
  { id: 'pos1_5', label: 'Casas 1–5', window: [1, 5] },
  { id: 'pos5_9', label: 'Casas 5–9', window: [5, 9] },
  { id: 'pos8_12', label: 'Casas 8–12', window: [8, 12] },
  { id: 'pos12_16', label: 'Casas 12–16', window: [12, 16] },
];

export interface SoloProgressionDef {
  id: SoloProgressionId;
  label: string;
  style: string;
  chords: { semi: number; quality: ChordQualityId; roman: string }[];
}

export const SOLO_PROGRESSIONS: readonly SoloProgressionDef[] = [
  {
    id: 'ii_v_i_maj',
    label: 'ii – V – I Maior (Jazz / Fusion)',
    style: 'Jazz / Fusion',
    chords: [
      { semi: 2, quality: 'm7', roman: 'ii7' },
      { semi: 7, quality: '7', roman: 'V7' },
      { semi: 0, quality: 'Maj7', roman: 'IMaj7' },
      { semi: 9, quality: '7', roman: 'VI7' },
    ],
  },
  {
    id: 'ii_v_i_min',
    label: 'iiø – V7 – i Menor',
    style: 'Jazz Menor / Fusion',
    chords: [
      { semi: 2, quality: 'm7b5', roman: 'iiø' },
      { semi: 7, quality: '7', roman: 'V7' },
      { semi: 0, quality: 'm7', roman: 'im7' },
      { semi: 5, quality: 'm7', roman: 'iv7' },
    ],
  },
  {
    id: 'blues12',
    label: 'Blues 12 Compassos (I7 – IV7 – V7)',
    style: 'Blues',
    chords: [
      { semi: 0, quality: '7', roman: 'I7' },
      { semi: 5, quality: '7', roman: 'IV7' },
      { semi: 0, quality: '7', roman: 'I7' },
      { semi: 0, quality: '7', roman: 'I7' },
      { semi: 5, quality: '7', roman: 'IV7' },
      { semi: 5, quality: '7', roman: 'IV7' },
      { semi: 0, quality: '7', roman: 'I7' },
      { semi: 9, quality: '7', roman: 'VI7' },
      { semi: 2, quality: 'm7', roman: 'ii7' },
      { semi: 7, quality: '7', roman: 'V7' },
      { semi: 0, quality: '7', roman: 'I7' },
      { semi: 7, quality: '7', roman: 'V7' },
    ],
  },
  {
    id: 'metal_minor',
    label: 'Metal / Rock Moderno (i – bVI – bVII – V7)',
    style: 'Rock & Metal',
    chords: [
      { semi: 0, quality: 'm7', roman: 'im7' },
      { semi: 8, quality: 'Maj7', roman: 'bVIMaj7' },
      { semi: 10, quality: '7', roman: 'bVII7' },
      { semi: 7, quality: '7', roman: 'V7' },
    ],
  },
  {
    id: 'country_145',
    label: 'Country / Rock Clássico (I – IV – V – I)',
    style: 'Country / Rock',
    chords: [
      { semi: 0, quality: 'Maj', roman: 'I' },
      { semi: 5, quality: 'Maj', roman: 'IV' },
      { semi: 7, quality: '7', roman: 'V7' },
      { semi: 0, quality: 'Maj', roman: 'I' },
    ],
  },
];

export interface SoloTargetStep {
  barIndex: number;
  chordRootPc: PitchClass;
  chordQuality: ChordQualityId;
  chordSymbol: string;
  roman: string;
  intervalLabel: string;
  intervalSemi: number;
  expectedPc: PitchClass;
  expectedNoteName: string;
  chordMidis: number[];
}

const INTERVAL_NAME_PT: Record<number, string> = {
  0: 'Tônica (1)',
  2: '9ª Maior (9)',
  3: '3ª Menor (b3)',
  4: '3ª Maior (3)',
  5: '11ª Justa (11)',
  6: '5ª Diminuta (b5)',
  7: '5ª Justa (5)',
  9: '13ª Maior (13)',
  10: '7ª Menor (b7)',
  11: '7ª Maior (7M)',
};

export function generateSoloTargets(opts: {
  rootPc: PitchClass;
  progressionId: SoloProgressionId;
  pool: SoloTargetPoolId;
  barsCount?: number;
  seed?: number;
}): SoloTargetStep[] {
  const prog = SOLO_PROGRESSIONS.find((p) => p.id === opts.progressionId) ?? SOLO_PROGRESSIONS[0];
  const count = opts.barsCount ?? Math.max(8, prog.chords.length * 2);
  const seed = opts.seed ?? 17;
  const preferFlat = [1, 3, 5, 8, 10].includes(opts.rootPc);

  const steps: SoloTargetStep[] = [];
  for (let i = 0; i < count; i++) {
    const ch = prog.chords[i % prog.chords.length];
    const cRoot = mod12(opts.rootPc + ch.semi) as PitchClass;
    const qDef = CHORD_QUALITIES[ch.quality] ?? CHORD_QUALITIES.m7;
    const sym = formatChordSymbol(cRoot, ch.quality, preferFlat);

    // Pick candidate intervals based on pool
    const thirdSemi = qDef.intervals[1] ?? 4;
    const fifthSemi = qDef.intervals[2] ?? 7;
    const seventhSemi = qDef.intervals[3] ?? thirdSemi;

    let candidates: number[];
    if (opts.pool === 'guide_3_7') {
      candidates = qDef.intervals.length >= 4 ? [thirdSemi, seventhSemi] : [thirdSemi, fifthSemi];
    } else if (opts.pool === 'triads') {
      candidates = [0, thirdSemi, fifthSemi];
    } else if (opts.pool === 'tetrads') {
      candidates = qDef.intervals.length >= 4 ? [0, thirdSemi, fifthSemi, seventhSemi] : [0, thirdSemi, fifthSemi];
    } else {
      // tensions: 9th, 11th (on minor), 13th (on major/dom) + 3rd
      candidates = ch.quality === 'm7' || ch.quality === 'm' ? [2, 5, thirdSemi, 10] : [2, 9, thirdSemi, seventhSemi];
    }

    const pickedSemi = candidates[(i + seed) % candidates.length];
    const expectedPc = mod12(cRoot + pickedSemi) as PitchClass;

    steps.push({
      barIndex: i,
      chordRootPc: cRoot,
      chordQuality: ch.quality,
      chordSymbol: sym,
      roman: ch.roman,
      intervalLabel: INTERVAL_NAME_PT[pickedSemi] ?? `Grau +${pickedSemi}st`,
      intervalSemi: pickedSemi,
      expectedPc,
      expectedNoteName: spellPitchClass(expectedPc, preferFlat),
      chordMidis: qDef.intervals.map((iv) => 48 + mod12(cRoot + iv)),
    });
  }

  return steps;
}

// ============================================================================
// MAESTRO SPEED TRAINER STATE MACHINE (GP8 / Soundslice)
//   - Starts at startPct% of originalBpm -> ramps +stepPct% after 2 clean takes (>=90%)
//   - If the SAME weakest bar fails (<80%) 2 times in a row -> auto-isolates that bar
//     at -10% BPM until the student nails 2 clean takes on it!
// ============================================================================
export interface SpeedTrainerState {
  enabled: boolean;
  originalBpm: number;
  startPct: number;
  targetPct: number;
  stepPct: number;
  currentPct: number;
  cleanStreak: number;
  weakBarFailCounts: Record<number, number>;
  autoIsolatedBar: number | null;
  preIsolatePct: number | null;
  lastBanner: string;
}

export function createSpeedTrainerState(originalBpm: number, startPct = 65, targetPct = 100, stepPct = 5): SpeedTrainerState {
  return {
    enabled: false,
    originalBpm: Math.max(40, Math.round(originalBpm || 100)),
    startPct,
    targetPct,
    stepPct,
    currentPct: startPct,
    cleanStreak: 0,
    weakBarFailCounts: {},
    autoIsolatedBar: null,
    preIsolatePct: null,
    lastBanner: '',
  };
}

export function computeSpeedTrainerBpm(originalBpm: number, pct: number): number {
  return Math.max(40, Math.min(260, Math.round((originalBpm * pct) / 100)));
}

export function stepSpeedTrainerAfterTake(
  state: SpeedTrainerState,
  take: { overallScore: number; weakestBar: number | null }
): { nextState: SpeedTrainerState; nextBpm: number; isolateBar: number | null; banner: string } {
  if (!state.enabled) {
    return {
      nextState: state,
      nextBpm: computeSpeedTrainerBpm(state.originalBpm, state.currentPct),
      isolateBar: state.autoIsolatedBar,
      banner: '',
    };
  }

  const next: SpeedTrainerState = {
    ...state,
    weakBarFailCounts: { ...state.weakBarFailCounts },
  };

  if (take.overallScore >= 90) {
    next.cleanStreak = state.cleanStreak + 1;
    // Reset weak bar failure counter on clean take
    next.weakBarFailCounts = {};

    if (next.cleanStreak >= 2) {
      next.cleanStreak = 0;
      if (state.autoIsolatedBar !== null) {
        // Graduated out of isolated weak bar -> restore full phrase!
        const restoredPct = state.preIsolatePct ?? state.currentPct;
        next.autoIsolatedBar = null;
        next.preIsolatePct = null;
        next.currentPct = restoredPct;
        const bpm = computeSpeedTrainerBpm(next.originalBpm, next.currentPct);
        next.lastBanner = `Compasso ${state.autoIsolatedBar} cravado (2/2 >= 90%)! Voltando para a frase completa em ${next.currentPct}% (${bpm} BPM).`;
        return { nextState: next, nextBpm: bpm, isolateBar: null, banner: next.lastBanner };
      }

      if (state.currentPct < state.targetPct) {
        next.currentPct = Math.min(state.targetPct, state.currentPct + state.stepPct);
        const bpm = computeSpeedTrainerBpm(next.originalBpm, next.currentPct);
        next.lastBanner = `2/2 limpos (>= 90%)! Speed Trainer subiu +${state.stepPct}% → ${next.currentPct}% (${bpm} BPM)!`;
        return { nextState: next, nextBpm: bpm, isolateBar: null, banner: next.lastBanner };
      }

      const bpm = computeSpeedTrainerBpm(next.originalBpm, next.currentPct);
      next.lastBanner = `Meta atingida! 2/2 limpos em ${next.targetPct}% (${bpm} BPM)!`;
      return { nextState: next, nextBpm: bpm, isolateBar: null, banner: next.lastBanner };
    }

    const bpm = computeSpeedTrainerBpm(next.originalBpm, next.currentPct);
    next.lastBanner = `Take limpo (${take.overallScore}%)! Mais 1 take >= 90% (${next.cleanStreak}/2) para avançar.`;
    return { nextState: next, nextBpm: bpm, isolateBar: next.autoIsolatedBar, banner: next.lastBanner };
  }

  // Score < 90%: reset clean streak; check repeated weak bar (< 80%)
  next.cleanStreak = 0;
  if (take.overallScore < 80 && take.weakestBar && take.weakestBar > 0 && state.autoIsolatedBar === null) {
    const prevFails = next.weakBarFailCounts[take.weakestBar] ?? 0;
    const fails = prevFails + 1;
    next.weakBarFailCounts[take.weakestBar] = fails;
    if (fails >= 2) {
      next.autoIsolatedBar = take.weakestBar;
      next.preIsolatePct = state.currentPct;
      next.currentPct = Math.max(40, state.currentPct - 10);
      const bpm = computeSpeedTrainerBpm(next.originalBpm, next.currentPct);
      next.lastBanner = `Compasso ${take.weakestBar} falhou 2x — isolado automaticamente em -10% (${next.currentPct}% / ${bpm} BPM) até cravar 2/2!`;
      return { nextState: next, nextBpm: bpm, isolateBar: take.weakestBar, banner: next.lastBanner };
    }
  }

  const bpm = computeSpeedTrainerBpm(next.originalBpm, next.currentPct);
  next.lastBanner = `Take em ${take.overallScore}% — mantenha ${next.currentPct}% (${bpm} BPM) até cravar 2/2 >= 90%.`;
  return { nextState: next, nextBpm: bpm, isolateBar: next.autoIsolatedBar, banner: next.lastBanner };
}
