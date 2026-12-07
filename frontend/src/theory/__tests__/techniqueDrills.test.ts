import { describe, expect, it } from 'vitest';
import {
  TECHNIQUE_FAMILIES,
  TECHNIQUE_DRILLS,
  buildTechniqueExerciseSpec,
  type PitchClass,
} from '../index';

describe('Technique Drills Procedural Engine (v4.0 Phase 2)', () => {
  it('exposes 8 canonical technique families and 24 drills (3 levels per family)', () => {
    expect(TECHNIQUE_FAMILIES.length).toBe(8);
    expect(TECHNIQUE_DRILLS.length).toBe(24);
    for (const fam of TECHNIQUE_FAMILIES) {
      const drills = TECHNIQUE_DRILLS.filter((d) => d.family === fam.id);
      expect(drills.length).toBe(3);
      expect(drills.map((d) => d.level).sort()).toEqual(['advanced', 'foundation', 'intermediate']);
      expect(fam.tierBpms.length).toBe(4);
    }
  });

  it('builds valid ExerciseSpecs across all 24 drills and multiple keys with clamped frets & strings', () => {
    const keys: PitchClass[] = [0, 4, 9];
    for (const rootPc of keys) {
      for (const drill of TECHNIQUE_DRILLS) {
        const spec = buildTechniqueExerciseSpec({
          drillId: drill.drillId,
          rootPc,
          scaleId: rootPc === 0 ? 'major' : 'dorian',
        });
        expect(spec.id).toBe(`tech:${drill.drillId}:pc${rootPc}`);
        expect(spec.techniqueFamily).toBe(drill.family);
        expect(spec.beats.length).toBeGreaterThanOrEqual(8);
        expect(spec.tierBpms.length).toBe(4);

        for (const beat of spec.beats) {
          expect(beat.notes.length).toBeGreaterThan(0);
          for (const note of beat.notes) {
            expect(note.s).toBeGreaterThanOrEqual(1);
            expect(note.s).toBeLessThanOrEqual(6);
            expect(note.f).toBeGreaterThanOrEqual(0);
            expect(note.f).toBeLessThanOrEqual(24);
          }
        }
      }
    }
  });
});
