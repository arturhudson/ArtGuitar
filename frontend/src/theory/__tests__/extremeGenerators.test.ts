import { describe, it, expect } from 'vitest';
import {
  generateEnclosureStudy,
  generatePianisticTappingStudy,
  generateStringSkippingStudy,
} from '../extremeGenerators';
import { buildLiveTheoryModule } from '../../data/liveTheoryModules';
import type { PitchClass } from '../notes';

describe('Sprint 3 — Extreme Generators (String Skipping, 2-Hand Tapping, Enclosures) & 12-Key Live Theory', () => {
  it('generates String-Skipping arpeggios strictly on skipped strings (6-4-2 and 5-3-1) across all 12 keys', () => {
    for (let pc = 0; pc < 12; pc++) {
      const s642 = generateStringSkippingStudy({ rootPc: pc as PitchClass, quality: 'm7', stringSet: '6_4_2' });
      expect(s642.beats.length).toBeGreaterThanOrEqual(10);
      for (const n of s642.notes) {
        expect([5, 3, 1]).toContain(n.s);
      }

      const s531 = generateStringSkippingStudy({ rootPc: pc as PitchClass, quality: 'Maj7', stringSet: '5_3_1' });
      for (const n of s531.notes) {
        expect([4, 2, 0]).toContain(n.s);
      }
    }
  });

  it('generates Pianistic 2-Hand Tapping with both left-hand and right-hand tap notes across all 12 keys', () => {
    for (let pc = 0; pc < 12; pc++) {
      const tap = generatePianisticTappingStudy({ rootPc: pc as PitchClass, extension: 'Maj9' });
      expect(tap.notes.some((n) => n.hand === 'left')).toBe(true);
      expect(tap.notes.some((n) => n.hand === 'tap')).toBe(true);
      expect(tap.beats.some((b) => b.tech === 't')).toBe(true);
    }
  });

  it('generates Chromatic Enclosures (+1 -> -1 -> target) around all 4 chord tones 1-3-5-7', () => {
    const enc = generateEnclosureStudy({ rootPc: 9, quality: 'm7', style: 'above_below' });
    expect(enc.notes).toHaveLength(12); // 4 chord tones * 3 notes each
    expect(enc.notes.filter((n) => n.isTarget)).toHaveLength(4);
  });

  it('transposes Live 4-Layer Conservatory Theory modules cleanly across all 12 keys', () => {
    for (let pc = 0; pc < 12; pc++) {
      const m1 = buildLiveTheoryModule('harmonic_symmetric', pc as PitchClass);
      expect(m1.harmonicField).toHaveLength(7);
      expect(m1.comparisons.length).toBeGreaterThanOrEqual(2);
      expect(m1.quiz).toHaveLength(3);

      const m2 = buildLiveTheoryModule('deep_blues', pc as PitchClass);
      expect(m2.harmonicField.length).toBeGreaterThanOrEqual(6);
      expect(m2.quiz).toHaveLength(3);
    }
  });
});
