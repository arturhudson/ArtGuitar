import { describe, it, expect } from 'vitest';
import {
  DRUM_GROOVES,
  computeDrumStepSeconds,
  getDrumGroove,
} from '../drumMachineEngine';

describe('Sprint 2 — Studio WebAudio Drum Machine Engine (6 Grooves)', () => {
  it('defines all 6 musical grooves with valid patterns and kick/snare/cymbal coverage', () => {
    expect(DRUM_GROOVES).toHaveLength(6);
    for (const g of DRUM_GROOVES) {
      expect(g.pattern).toHaveLength(g.stepsPerBar);
      const voices = new Set(g.pattern.flat().map((h) => h.voice));
      expect(voices.has('kick')).toBe(true);
      expect(voices.has('snare') || voices.has('ghost_snare')).toBe(true);
      expect(voices.has('chh') || voices.has('ohh') || voices.has('ride')).toBe(true);
    }
  });

  it('computes accurate hardware step timing at 120 BPM', () => {
    // 1 bar at 120 BPM = 2.0s -> 8 steps = 0.25s, 16 steps = 0.125s
    expect(computeDrumStepSeconds(120, 8)).toBeCloseTo(0.25, 5);
    expect(computeDrumStepSeconds(120, 16)).toBeCloseTo(0.125, 5);
    expect(computeDrumStepSeconds(120, 12)).toBeCloseTo(2 / 12, 5);
    expect(getDrumGroove('metal_double').stepsPerBar).toBe(16);
  });
});
