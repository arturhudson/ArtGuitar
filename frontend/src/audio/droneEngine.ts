// ============================================================================
// ARTGUITAR 2.0 — Warm Analog Studio Harmonic Drone Pad (WebAudio)
// Plays a smooth continuous harmonic drone (Power 1+5, Major, Minor, Sus2)
// in any of the 12 keys for modal ear immersion, modal interchange & bend pitch!
// ============================================================================

import { audioEngine } from './karplusEngine';
import type { PitchClass } from '../theory';

export type DroneFlavor = 'power' | 'major' | 'minor' | 'sus2';

const FLAVOR_SEMITONES: Record<DroneFlavor, number[]> = {
  power: [0, 7, 12],
  major: [0, 4, 7, 12],
  minor: [0, 3, 7, 12],
  sus2: [0, 2, 7, 12],
};

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class HarmonicDroneEngine {
  private active = false;
  private rootPc: PitchClass = 9; // A default
  private flavor: DroneFlavor = 'power';
  private volume = 0.22;
  private oscs: OscillatorNode[] = [];
  private lfo: OscillatorNode | null = null;
  private masterGain: GainNode | null = null;

  public isActive(): boolean {
    return this.active;
  }

  public getState() {
    return { active: this.active, rootPc: this.rootPc, flavor: this.flavor, volume: this.volume };
  }

  public start(rootPc: PitchClass = this.rootPc, flavor: DroneFlavor = this.flavor): void {
    this.stop();
    this.rootPc = rootPc;
    this.flavor = flavor;
    const ac = audioEngine.getCtx();
    const now = ac.currentTime;

    const master = ac.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(Math.max(0.01, this.volume), now + 0.55);

    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, now);
    filter.Q.setValueAtTime(1.2, now);

    // Subtle analog breathing LFO on cutoff frequency
    const lfo = ac.createOscillator();
    const lfoGain = ac.createGain();
    lfo.frequency.setValueAtTime(0.16, now);
    lfoGain.gain.setValueAtTime(135, now);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(now);

    filter.connect(master);
    master.connect(ac.destination);

    // Bass anchor around C2..B2 (MIDI 36..47)
    const baseMidi = 36 + rootPc;
    const intervals = FLAVOR_SEMITONES[flavor] ?? FLAVOR_SEMITONES.power;
    const oscs: OscillatorNode[] = [];

    intervals.forEach((semi, idx) => {
      const freq = midiToHz(baseMidi + semi);
      // Warm detuned pair for rich studio pad width
      [-4, 4].forEach((detuneCents) => {
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.type = idx === 0 ? 'sawtooth' : 'triangle';
        o.frequency.setValueAtTime(freq, now);
        o.detune.setValueAtTime(detuneCents, now);
        g.gain.setValueAtTime(idx === 0 ? 0.24 : 0.14, now);
        o.connect(g);
        g.connect(filter);
        o.start(now);
        oscs.push(o);
      });
    });

    this.oscs = oscs;
    this.lfo = lfo;
    this.masterGain = master;
    this.active = true;
  }

  public stop(): void {
    if (!this.active && !this.masterGain) return;
    try {
      const ac = audioEngine.getCtx();
      const now = ac.currentTime;
      if (this.masterGain) {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
        this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      }
      const oldOscs = this.oscs;
      const oldLfo = this.lfo;
      window.setTimeout(() => {
        oldOscs.forEach((o) => { try { o.stop(); o.disconnect(); } catch {} });
        try { oldLfo?.stop(); oldLfo?.disconnect(); } catch {}
      }, 220);
    } catch {}
    this.oscs = [];
    this.lfo = null;
    this.masterGain = null;
    this.active = false;
  }

  public setParams(rootPc: PitchClass, flavor: DroneFlavor): void {
    this.rootPc = rootPc;
    this.flavor = flavor;
    if (this.active) this.start(rootPc, flavor);
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0.04, Math.min(0.45, v));
    if (this.active && this.masterGain) {
      const ac = audioEngine.getCtx();
      this.masterGain.gain.setTargetAtTime(this.volume, ac.currentTime, 0.06);
    }
  }
}

export const droneEngine = new HarmonicDroneEngine();
