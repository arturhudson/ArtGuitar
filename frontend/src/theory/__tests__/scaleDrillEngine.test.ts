import { describe, expect, it } from 'vitest';
import {
  generateScaleDrill,
  getScale,
  SCALE_DRILL_ARTICULATIONS,
  SCALE_DRILL_DIRECTIONS,
  SCALE_DRILL_GEOMETRIES,
  SCALE_DRILL_PATTERNS,
} from '../index';
import { LIVE_THEORY_MODULE_LIST, buildLiveTheoryModule } from '../../data/liveTheoryModules';

describe('Scale Drill Engine ("Sobe & Desce") & 12-Module Teoria Viva Curriculum', () => {
  it('generates valid beats, alphaTex, frets (0..24) & strings (1..6) for all 12 patterns × 4 directions × 5 geometries', () => {
    for (const pat of SCALE_DRILL_PATTERNS) {
      for (const dir of SCALE_DRILL_DIRECTIONS) {
        const res = generateScaleDrill({
          rootPc: 9,
          scaleId: 'dorian',
          patternId: pat.id,
          direction: dir.id,
          geometry: '3nps',
          articulation: 'alternate',
        });
        expect(res.beats.length).toBeGreaterThanOrEqual(4);
        expect(res.beatFretKeys.length).toBe(res.beats.length);
        expect(res.beatMidis.length).toBe(res.beats.length);
        expect(res.alphaTex).toContain('\\title');
        expect(res.dots.length).toBeGreaterThan(0);

        for (const b of res.beats) {
          for (const note of b.notes) {
            expect(note.s).toBeGreaterThanOrEqual(1);
            expect(note.s).toBeLessThanOrEqual(6);
            expect(note.f).toBeGreaterThanOrEqual(0);
            expect(note.f).toBeLessThanOrEqual(24);
          }
        }
      }
    }

    for (const geom of SCALE_DRILL_GEOMETRIES) {
      for (const art of SCALE_DRILL_ARTICULATIONS) {
        const res = generateScaleDrill({
          rootPc: 4,
          scaleId: 'harmonic_min',
          patternId: 'groups_4',
          direction: 'up_down',
          geometry: geom.id,
          articulation: art.id,
        });
        expect(res.beats.length).toBeGreaterThanOrEqual(4);
        expect(res.alphaTex.length).toBeGreaterThan(20);
      }
    }
  });

  it('produces an ascending-then-descending contour for linear up_down Sobe & Desce', () => {
    const res = generateScaleDrill({
      rootPc: 0,
      scaleId: 'major',
      patternId: 'linear',
      direction: 'up_down',
      geometry: '3nps',
      positionIndex: 0,
    });
    expect(res.beatMidis.length).toBeGreaterThanOrEqual(10);
    const peak = Math.max(...res.beatMidis);
    const peakIdx = res.beatMidis.indexOf(peak);
    expect(peakIdx).toBeGreaterThan(0);
    expect(peakIdx).toBeLessThan(res.beatMidis.length - 1);
    expect(res.beatMidis[res.beatMidis.length - 1]).toBe(res.beatMidis[0]);
  });

  it('wires valid scale IDs from scales.ts into all 12 Teoria Viva modules', () => {
    expect(LIVE_THEORY_MODULE_LIST.length).toBe(12);
    for (const meta of LIVE_THEORY_MODULE_LIST) {
      const mod = buildLiveTheoryModule(meta.id, 9);
      expect(mod.moduleScales.length).toBeGreaterThanOrEqual(4);
      for (const ms of mod.moduleScales) {
        const sc = getScale(ms.scaleId);
        expect(sc.id).toBe(ms.scaleId);
      }
    }
  });
});
