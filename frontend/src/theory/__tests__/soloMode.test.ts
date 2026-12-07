import { describe, it, expect } from 'vitest';
import {
  SOLO_PROGRESSIONS,
  createSpeedTrainerState,
  generateSoloTargets,
  stepSpeedTrainerAfterTake,
} from '../soloMode';
import { mod12, type PitchClass } from '../notes';

describe('Sprint 1 — Solo Mode (Tom Quayle) & Maestro Speed Trainer Engine', () => {
  it('generates valid chord-tone targets across all 5 progressions and all 12 keys', () => {
    for (const prog of SOLO_PROGRESSIONS) {
      for (let pc = 0; pc < 12; pc++) {
        const steps = generateSoloTargets({
          rootPc: pc as PitchClass,
          progressionId: prog.id,
          pool: 'guide_3_7',
          barsCount: 8,
          seed: 7,
        });
        expect(steps).toHaveLength(8);
        for (const st of steps) {
          expect(st.expectedPc).toBe(mod12(st.chordRootPc + st.intervalSemi));
          expect(st.chordMidis.length).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it('Speed Trainer ramps +5% after 2 clean takes >= 90% and auto-isolates weak bar at -10% after 2 fails', () => {
    let st = { ...createSpeedTrainerState(100, 65, 100, 5), enabled: true };

    // 1st clean take (92%) -> streak 1/2, stays at 65%
    let r = stepSpeedTrainerAfterTake(st, { overallScore: 92, weakestBar: 1 });
    st = r.nextState;
    expect(st.cleanStreak).toBe(1);
    expect(st.currentPct).toBe(65);
    expect(r.nextBpm).toBe(65);

    // 2nd clean take (95%) -> ramps +5% to 70% (70 BPM)
    r = stepSpeedTrainerAfterTake(st, { overallScore: 95, weakestBar: 1 });
    st = r.nextState;
    expect(st.cleanStreak).toBe(0);
    expect(st.currentPct).toBe(70);
    expect(r.nextBpm).toBe(70);

    // 2 consecutive fails (<80%) on Bar 2 -> auto-isolates Bar 2 at -10% (60%)
    r = stepSpeedTrainerAfterTake(st, { overallScore: 72, weakestBar: 2 });
    st = r.nextState;
    expect(r.isolateBar).toBeNull();
    r = stepSpeedTrainerAfterTake(st, { overallScore: 70, weakestBar: 2 });
    st = r.nextState;
    expect(r.isolateBar).toBe(2);
    expect(st.autoIsolatedBar).toBe(2);
    expect(st.currentPct).toBe(60);
    expect(r.nextBpm).toBe(60);

    // 2 clean takes on isolated Bar 2 -> graduates back to full phrase at 70%!
    r = stepSpeedTrainerAfterTake(st, { overallScore: 91, weakestBar: 2 });
    st = r.nextState;
    expect(st.autoIsolatedBar).toBe(2);
    r = stepSpeedTrainerAfterTake(st, { overallScore: 94, weakestBar: 2 });
    st = r.nextState;
    expect(st.autoIsolatedBar).toBeNull();
    expect(r.isolateBar).toBeNull();
    expect(st.currentPct).toBe(70);
    expect(r.nextBpm).toBe(70);
  });
});
