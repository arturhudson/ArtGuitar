// ============================================================================
// ARTGUITAR v4.0 — Universal ExerciseSpec Data Model
// Shared contract linking Braço, Lick Lab, Academia, Maestro & Estúdio TAB.
// ============================================================================

import type { PitchClass } from './notes';
import type { StudyBeat } from './arpeggioMixer';

export type TechniqueFamily =
  | 'spider'
  | 'alternate_picking'
  | 'legato'
  | 'sweep_arpeggio'
  | 'string_skipping'
  | 'tapping'
  | 'hybrid_picking'
  | 'bends_vibrato'
  | 'rhythm_riff'
  | 'enclosures'
  | 'general';

export interface ExerciseSpec {
  id: string;
  title: string;
  techniqueFamily: TechniqueFamily;
  level: 'foundation' | 'intermediate' | 'advanced';
  rootPc: PitchClass;
  scaleId: string;
  bpm: number;
  timeSignature?: '4/4' | '3/4' | '6/8' | '5/4' | '7/8';
  beats: StudyBeat[];
  deltaFret?: number;
}

export function exerciseToEvaluatorPayload(spec: ExerciseSpec) {
  return {
    itemKey: spec.id,
    title: spec.title,
    category: 'custom' as const,
    bpm: spec.bpm,
    beats: spec.beats,
    deltaFret: spec.deltaFret ?? 0,
  };
}

export function exerciseToStudioPayload(spec: ExerciseSpec) {
  const delta = spec.deltaFret ?? 0;
  return {
    title: spec.title,
    bpm: spec.bpm,
    rootPc: spec.rootPc,
    beats: delta
      ? spec.beats.map((b) => ({
          ...b,
          notes: b.notes.map((n: { s: number; f: number }) => ({ s: n.s, f: Math.max(0, Math.min(24, n.f + delta)) })),
        }))
      : spec.beats,
  };
}
