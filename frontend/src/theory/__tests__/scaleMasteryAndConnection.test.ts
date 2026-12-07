import { describe, expect, it } from 'vitest';
import {
  analyzeScaleConnection,
  buildHarmonizedKey,
  generateScaleMasteryStudy,
  SCALE_CONNECTION_PRESETS,
  type ScaleMasteryModeId,
} from '../index';

describe('ArtGuitar v5 — 12-Key Full-Neck Mastery, Scale A->B Connections & Harmonize Key', () => {
  it('generates all 7 full-neck scale mastery modes across different keys & scales with valid StudyBeat[] and alphaTex', () => {
    const modes: ScaleMasteryModeId[] = [
      'full_neck_connected',
      'same_zone_12keys',
      'diagonal_3oct',
      'melodic_intervals',
      'diatonic_triads',
      'groups_precision',
      'unitar_horizontal',
    ];
    for (const mode of modes) {
      const study = generateScaleMasteryStudy({
        mode,
        rootPc: 4, // E
        scaleId: 'harmonic_min',
        keyOrder: 'cycle4',
        fretWindow: [5, 9],
      });
      expect(study.beats.length).toBeGreaterThanOrEqual(8);
      expect(study.alphaTex).toContain('\\tempo');
      expect(study.dots.length).toBeGreaterThan(15);
      for (const b of study.beats) {
        for (const n of b.notes) {
          expect(n.s).toBeGreaterThanOrEqual(1);
          expect(n.s).toBeLessThanOrEqual(6);
          expect(n.f).toBeGreaterThanOrEqual(0);
          expect(n.f).toBeLessThanOrEqual(24);
        }
      }
    }
  });

  it('same_zone_12keys covers all 12 pitch classes strictly within the selected 5-fret window', () => {
    const study = generateScaleMasteryStudy({
      mode: 'same_zone_12keys',
      rootPc: 0,
      scaleId: 'dorian',
      keyOrder: 'cycle4',
      fretWindow: [5, 9],
    });
    expect(study.keysSequence).toHaveLength(12);
    expect(new Set(study.keysSequence).size).toBe(12);
    for (const b of study.beats) {
      for (const n of b.notes) {
        expect(n.f).toBeGreaterThanOrEqual(5);
        expect(n.f).toBeLessThanOrEqual(9);
      }
    }
  });

  it('analyzeScaleConnection identifies exact pivot tones and ±1 semitone voice-leading arrows', () => {
    // A Minor -> A Harmonic Minor resolves G -> G# (+1 semitone)
    const connHarm = analyzeScaleConnection({
      rootA: 9,
      scaleA: 'minor',
      rootB: 9,
      scaleB: 'harmonic_min',
      fretRange: [5, 9],
    });
    expect(connHarm.commonNoteNames).toHaveLength(6);
    expect(connHarm.halfStepResolutions.some((r) => r.fromPc === 7 && r.toPc === 8 && r.direction === 'up')).toBe(true);
    expect(connHarm.arrows.length).toBeGreaterThan(0);
    expect(connHarm.etudeBeats.length).toBe(16);

    // E Major -> E Minor resolves G# -> G (-1 semitone)
    const connPar = analyzeScaleConnection({
      rootA: 4,
      scaleA: 'major',
      rootB: 4,
      scaleB: 'minor',
      fretRange: [4, 10],
    });
    expect(connPar.halfStepResolutions.some((r) => r.fromPc === 8 && r.toPc === 7 && r.direction === 'down')).toBe(true);
    expect(SCALE_CONNECTION_PRESETS.length).toBeGreaterThanOrEqual(5);
  });

  it('buildHarmonizedKey returns 7 playable degrees across all 6 flavors (3rds..triads)', () => {
    for (const flavor of ['3rds', '4ths', '5ths', '6ths', 'octaves', 'triads'] as const) {
      const res = buildHarmonizedKey(7, 'major', flavor);
      expect(res.degrees).toHaveLength(7);
      for (const d of res.degrees) {
        expect(d.notes.length).toBeGreaterThanOrEqual(2);
        expect(d.midis.length).toBe(d.notes.length);
      }
    }
  });
});
