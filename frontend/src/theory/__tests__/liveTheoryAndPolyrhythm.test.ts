import { describe, expect, it } from 'vitest';
import {
  POLYRHYTHM_PRESETS,
  buildPolyrhythmGrid,
  buildStageExamQuestions,
  getScale,
  type PitchClass,
} from '../index';
import {
  LIVE_THEORY_MODULE_LIST,
  buildLiveTheoryModule,
} from '../../data/liveTheoryModules';

describe('Phase 3 Conservatory Theory, Polyrhythm & S01-S10 Exam Bank', () => {
  it('resolves legacy and backend scale aliases accurately instead of falling back to major', () => {
    expect(getScale('harmonic_minor').id).toBe('harmonic_min');
    expect(getScale('melodic_minor').id).toBe('melodic_min');
    expect(getScale('pentatonic_minor').id).toBe('penta_minor');
    expect(getScale('pentatonic_major').id).toBe('penta_major');
    expect(getScale('phrygian_dominant').id).toBe('phrygian_dom');
    expect(getScale('lydian_dominant').id).toBe('lydian_dom');
  });

  it('builds all 12 Conservatory Live Theory modules cleanly across keys C, E, and A', () => {
    expect(LIVE_THEORY_MODULE_LIST.length).toBe(12);
    const keys: PitchClass[] = [0, 4, 9];
    for (const pc of keys) {
      for (const meta of LIVE_THEORY_MODULE_LIST) {
        const mod = buildLiveTheoryModule(meta.id, pc);
        expect(mod.id).toBe(meta.id);
        expect(mod.sections.length).toBeGreaterThanOrEqual(3);
        expect(mod.harmonicField.length).toBeGreaterThanOrEqual(4);
        expect(mod.comparisons.length).toBeGreaterThanOrEqual(2);
        expect(mod.styleApplications.length).toBe(4);
        expect(mod.quiz.length).toBe(3);
        expect(mod.etudeBeats.length).toBeGreaterThanOrEqual(8);
        expect(getScale(mod.scaleIdForFretboard).id).not.toBe('__missing__');

        for (const q of mod.quiz) {
          expect(q.options.length).toBe(4);
          expect(q.correctIndex).toBeGreaterThanOrEqual(0);
          expect(q.correctIndex).toBeLessThan(4);
        }
        for (const b of mod.etudeBeats) {
          for (const note of b.notes) {
            expect(note.s).toBeGreaterThanOrEqual(1);
            expect(note.s).toBeLessThanOrEqual(6);
            expect(note.f).toBeGreaterThanOrEqual(0);
            expect(note.f).toBeLessThanOrEqual(24);
          }
        }
        if (meta.id === 'ii_v_i_guide_tones') {
          expect(mod.guideToneChain?.length).toBe(3);
        }
        if (meta.id === 'rhythm_polyrhythm') {
          expect(mod.hasPolyrhythmLab).toBe(true);
        }
      }
    }
  });

  it('generates balanced Polyrhythm & Odd-Meter OLED grids for all 7 presets', () => {
    expect(POLYRHYTHM_PRESETS.length).toBe(7);
    for (const preset of POLYRHYTHM_PRESETS) {
      const grid = buildPolyrhythmGrid(preset.id);
      expect(grid.totalSteps).toBe(preset.totalSteps);
      expect(grid.steps.length).toBe(preset.totalSteps);
      expect(grid.steps.some((s) => s.voiceA)).toBe(true);
      expect(grid.steps.some((s) => s.voiceB)).toBe(true);
    }
  });

  it('generates distinct 5-question Stage Exams for all stages S01..S10', () => {
    const firstPrompts = new Set<string>();
    for (let stage = 1; stage <= 10; stage++) {
      const qs = buildStageExamQuestions(stage);
      expect(qs.length).toBe(5);
      firstPrompts.add(qs[0].prompt);
      for (const q of qs) {
        expect(q.options.length).toBe(4);
        expect(q.correctIndex).toBeGreaterThanOrEqual(0);
        expect(q.correctIndex).toBeLessThan(4);
      }
    }
    expect(firstPrompts.size).toBe(10);
  });
});
