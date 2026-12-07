import { describe, it, expect } from 'vitest';
import {
  EXERCISE_PATTERNS,
  generateConservatoryEtude,
  generateStageMechanicEtude,
  type ChordQualityId,
  type PitchClass,
} from '../index';

describe('ArtGuitar 2.4 — Procedural Conservatory Exercise Generator (7 Patterns × 12 Keys)', () => {
  it('generates real multi-bar StudyBeat[] etudes for all 7 mandatory patterns across keys & scales', () => {
    const keys: PitchClass[] = [0, 4, 6, 9, 10];
    for (const pat of EXERCISE_PATTERNS) {
      for (const rpc of keys) {
        const etude = generateConservatoryEtude({
          pattern: pat.id,
          rootPc: rpc,
          scaleId: pat.id === 'pedal_point' ? 'harmonic_minor' : 'dorian',
          arpQuality: 'dim7',
          bpm: 112,
          sweepStrings: 5,
        });
        expect(etude.beats.length).toBeGreaterThanOrEqual(12);
        expect(etude.bpm).toBe(112);
        for (const b of etude.beats) {
          expect(b.notes.length).toBe(1);
          expect(b.notes[0].s).toBeGreaterThanOrEqual(1);
          expect(b.notes[0].s).toBeLessThanOrEqual(6);
          expect(b.notes[0].f).toBeGreaterThanOrEqual(0);
          expect(b.notes[0].f).toBeLessThanOrEqual(24);
        }
      }
    }
  });

  it('generates valid 3-string and 5-string Sweep Arpeggios for m, Maj, dim, dim7, m7b5, Maj7, m7, 7', () => {
    const qualities: ChordQualityId[] = ['m', 'Maj', 'dim', 'dim7', 'm7b5', 'Maj7', 'm7', '7'];
    for (const q of qualities) {
      const et3 = generateConservatoryEtude({ pattern: 'arpeggio_sweep', rootPc: 9, arpQuality: q, sweepStrings: 3 });
      const et5 = generateConservatoryEtude({ pattern: 'arpeggio_sweep', rootPc: 4, arpQuality: q, sweepStrings: 5 });
      expect(et3.beats.length).toBeGreaterThanOrEqual(10);
      expect(et5.beats.length).toBeGreaterThanOrEqual(12);
    }
  });

  it('generates advanced Rock & Metal Stage 6 etudes at 110+ BPM in the session rotated key', () => {
    const et1 = generateStageMechanicEtude({ stageId: 6, rootPc: 9, scaleId: 'harmonic_minor', sessionNumber: 1 });
    const et2 = generateStageMechanicEtude({ stageId: 6, rootPc: 4, scaleId: 'harmonic_minor', sessionNumber: 2 });
    expect(et1.bpm).toBeGreaterThanOrEqual(110);
    expect(et1.pattern).toBe('arpeggio_sweep');
    expect(et2.pattern).toBe('pedal_point');
    expect(et1.beats.length).toBeGreaterThanOrEqual(12);
    expect(et2.beats.length).toBeGreaterThanOrEqual(16);
  });
});
