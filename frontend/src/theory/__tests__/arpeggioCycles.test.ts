import { describe, it, expect } from 'vitest';
import {
  CYCLE_MOVEMENTS,
  CYCLE_REGIONS,
  buildCycleChords,
  generateArpeggioCycleStudy,
  type CycleQualityId,
} from '../arpeggioCycles';
import type { PitchClass } from '../notes';

describe('Symmetric Arpeggio Cycles & Triad Pairs Engine (ArtGuitar 3.0)', () => {
  it('generates Am7 -> Cm7 -> Ebm7 -> F#m7 (b3rds cycle) in A minor 7', () => {
    const chords = buildCycleChords(9, 'm7', 'minor_thirds');
    expect(chords.map((c) => c.symbol)).toEqual(['Am7', 'Cm7', 'Ebm7', 'F#m7']);
  });

  it('guarantees Triad Pairs have ZERO shared pitch classes across all qualities', () => {
    const qualities: CycleQualityId[] = ['m7', 'Maj7', '7', 'm7b5', 'Maj', 'm'];
    for (const q of qualities) {
      const pair = buildCycleChords(9, q, 'triad_pairs');
      expect(pair).toHaveLength(2);
      const setA = new Set(pair[0].pitchClasses);
      for (const pc of pair[1].pitchClasses) {
        expect(setA.has(pc)).toBe(false);
      }
    }
  });

  it('keeps 100% of Step 3 notes strictly inside [minFret, maxFret] across all 12 keys, 5 cycles & 3 regions', () => {
    for (const region of CYCLE_REGIONS) {
      for (const move of CYCLE_MOVEMENTS) {
        for (let pc = 0; pc < 12; pc++) {
          const res = generateArpeggioCycleStudy({
            rootPc: pc as PitchClass,
            quality: 'm7',
            movement: move.id,
            regionId: region.id,
            step: 3,
            contour: 'alternating',
          });
          expect(res.sequence.length).toBeGreaterThanOrEqual(16);
          expect(res.beats.length).toBe(res.sequence.length);
          for (const n of res.sequence) {
            expect(n.f).toBeGreaterThanOrEqual(region.minFret);
            expect(n.f).toBeLessThanOrEqual(region.maxFret);
          }
          // Last note must be the final musical resolution note
          const last = res.sequence[res.sequence.length - 1];
          expect(last.isResolution).toBe(true);
        }
      }
    }
  });

  it('alternating contour (Sobe/Desce) climbs arpeggio 0 and descends arpeggio 1 in Step 3', () => {
    const res = generateArpeggioCycleStudy({
      rootPc: 9, // A
      quality: 'm7',
      movement: 'minor_thirds',
      regionId: 'low',
      step: 3,
      contour: 'alternating',
    });
    const c0 = res.sequence.filter((n) => n.chordIndex === 0 && !n.isResolution);
    const c1 = res.sequence.filter((n) => n.chordIndex === 1);
    expect(c0.length).toBeGreaterThanOrEqual(4);
    expect(c1.length).toBeGreaterThanOrEqual(4);
    // Chord 0 ascends: last MIDI > first MIDI
    expect(c0[c0.length - 1].midi).toBeGreaterThan(c0[0].midi);
    // Chord 1 descends: last MIDI < first MIDI
    expect(c1[c1.length - 1].midi).toBeLessThan(c1[0].midi);

    // Ascending contour climbs BOTH chord 0 and chord 1
    const asc = generateArpeggioCycleStudy({
      rootPc: 9,
      quality: 'm7',
      movement: 'minor_thirds',
      regionId: 'low',
      step: 3,
      contour: 'ascending',
    });
    const asc1 = asc.sequence.filter((n) => n.chordIndex === 1);
    expect(asc1[asc1.length - 1].midi).toBeGreaterThan(asc1[0].midi);
  });

  it('generates valid Step 1 (isolated base) and Step 2 (horizontal same-shape shift) studies', () => {
    const s1 = generateArpeggioCycleStudy({
      rootPc: 4, // E
      quality: 'm7',
      movement: 'minor_thirds',
      regionId: 'mid',
      step: 1,
    });
    expect(s1.beats.length).toBeGreaterThanOrEqual(8);

    const s2 = generateArpeggioCycleStudy({
      rootPc: 9, // A
      quality: 'm7',
      movement: 'minor_thirds',
      regionId: 'low',
      step: 2,
    });
    expect(s2.positionsByChord).toHaveLength(4);
    expect(s2.beats.length).toBeGreaterThanOrEqual(16);
  });
});
