// ============================================================================
// ARTGUITAR v4.0 — Instant Synthetic Band Engine (12 Keys, Zero MP3) (R3.4)
//   - 8 Real Musical Styles across all 12 keys (including full 12-Bar Blues
//     and exact Neoclassical i–bVI–bVII–V7)
//   - 25ms-poll / 120ms-lookahead WebAudio scheduler on audioEngine.getCtx()
//   - Drives Drums (drumMachine.triggerVoice), Bass (triangle + LPF 480Hz),
//     and E-Piano (polyphonic sine + LPF 2200Hz) with independent mutes
// ============================================================================

import { audioEngine } from '../../audio/karplusEngine';
import { drumMachine, type DrumVoice } from '../../audio/drumMachineEngine';
import {
  CHORD_QUALITIES,
  formatChordSymbol,
  getScale,
  mod12,
  type ChordQualityId,
  type PitchClass,
} from '../../theory';

export type BandStyleId =
  | 'ii_v_i_maj'
  | 'ii_v_i_min'
  | 'dorian_fusion'
  | 'blues_12'
  | 'rock_vamp'
  | 'neoclassical_minor'
  | 'lydian_cinema'
  | 'neo_soul';

export type BandFeel = 'straight' | 'swing' | 'metal' | 'bossa';

export interface BandBarTemplate {
  degreeOffset: number;
  quality: ChordQualityId;
  roman: string;
  scaleId: string;
}

export interface BandStyleDef {
  id: BandStyleId;
  title: string;
  styleLabel: string;
  feel: BandFeel;
  defaultBpm: number;
  bars: readonly BandBarTemplate[];
}

export const BAND_STYLES: readonly BandStyleDef[] = [
  {
    id: 'ii_v_i_maj',
    title: 'II–V–I Maior',
    styleLabel: 'Jazz Standard (iim7 – V7 – IMaj7 – VI7alt)',
    feel: 'swing',
    defaultBpm: 108,
    bars: [
      { degreeOffset: 2, quality: 'm7', roman: 'iim7', scaleId: 'dorian' },
      { degreeOffset: 7, quality: '7', roman: 'V7', scaleId: 'altered' },
      { degreeOffset: 0, quality: 'Maj7', roman: 'IMaj7', scaleId: 'major' },
      { degreeOffset: 9, quality: '7', roman: 'VI7alt', scaleId: 'harmonic_min' },
    ],
  },
  {
    id: 'ii_v_i_min',
    title: 'II–V–i Menor',
    styleLabel: 'Jazz Menor / Fusion (iiø – V7(b9) – im7 – V7alt)',
    feel: 'straight',
    defaultBpm: 98,
    bars: [
      { degreeOffset: 2, quality: 'm7b5', roman: 'ii°7', scaleId: 'locrian_nat2' },
      { degreeOffset: 7, quality: '7b9', roman: 'V7(b9)', scaleId: 'phrygian_dom' },
      { degreeOffset: 0, quality: 'm7', roman: 'im7', scaleId: 'melodic_min' },
      { degreeOffset: 7, quality: '7', roman: 'V7alt', scaleId: 'altered' },
    ],
  },
  {
    id: 'dorian_fusion',
    title: 'Dorian Fusion',
    styleLabel: 'Fusion / Funk Groove (im7 – IV7)',
    feel: 'straight',
    defaultBpm: 102,
    bars: [
      { degreeOffset: 0, quality: 'm7', roman: 'im7', scaleId: 'dorian' },
      { degreeOffset: 0, quality: 'm7', roman: 'im7', scaleId: 'dorian' },
      { degreeOffset: 5, quality: '7', roman: 'IV7', scaleId: 'mixolydian' },
      { degreeOffset: 5, quality: '7', roman: 'IV7', scaleId: 'dorian' },
    ],
  },
  {
    id: 'blues_12',
    title: 'Blues 12 Compassos',
    styleLabel: 'Blues Clássico 12 Compassos (I7 – IV7 – V7)',
    feel: 'swing',
    defaultBpm: 92,
    bars: [
      { degreeOffset: 0, quality: '7', roman: 'I7', scaleId: 'blues_minor' },
      { degreeOffset: 5, quality: '7', roman: 'IV7', scaleId: 'mixolydian' },
      { degreeOffset: 0, quality: '7', roman: 'I7', scaleId: 'blues_minor' },
      { degreeOffset: 0, quality: '7', roman: 'I7', scaleId: 'penta_minor' },
      { degreeOffset: 5, quality: '7', roman: 'IV7', scaleId: 'mixolydian' },
      { degreeOffset: 5, quality: '7', roman: 'IV7', scaleId: 'blues_minor' },
      { degreeOffset: 0, quality: '7', roman: 'I7', scaleId: 'blues_minor' },
      { degreeOffset: 0, quality: '7', roman: 'I7', scaleId: 'mixolydian' },
      { degreeOffset: 7, quality: '7', roman: 'V7', scaleId: 'mixolydian' },
      { degreeOffset: 5, quality: '7', roman: 'IV7', scaleId: 'mixolydian' },
      { degreeOffset: 0, quality: '7', roman: 'I7', scaleId: 'blues_minor' },
      { degreeOffset: 7, quality: '7', roman: 'V7', scaleId: 'mixolydian' },
    ],
  },
  {
    id: 'rock_vamp',
    title: 'Rock/Metal Vamp',
    styleLabel: 'Rock & Metal Épico (i – bVI – bVII – i)',
    feel: 'metal',
    defaultBpm: 116,
    bars: [
      { degreeOffset: 0, quality: 'm', roman: 'i', scaleId: 'minor' },
      { degreeOffset: 8, quality: 'Maj', roman: 'bVI', scaleId: 'lydian' },
      { degreeOffset: 10, quality: 'Maj', roman: 'bVII', scaleId: 'mixolydian' },
      { degreeOffset: 0, quality: 'm', roman: 'i', scaleId: 'minor' },
    ],
  },
  {
    id: 'neoclassical_minor',
    title: 'Neoclássico i–bVI–bVII–V7',
    styleLabel: 'Metal Neoclássico (i – bVI – bVII – V7)',
    feel: 'metal',
    defaultBpm: 124,
    bars: [
      { degreeOffset: 0, quality: 'm', roman: 'i', scaleId: 'harmonic_min' },
      { degreeOffset: 8, quality: 'Maj', roman: 'bVI', scaleId: 'lydian' },
      { degreeOffset: 10, quality: 'Maj', roman: 'bVII', scaleId: 'mixolydian' },
      { degreeOffset: 7, quality: '7', roman: 'V7', scaleId: 'phrygian_dom' },
    ],
  },
  {
    id: 'lydian_cinema',
    title: 'Lídio',
    styleLabel: 'Cinematográfico / Vai (IMaj7#11 – II)',
    feel: 'straight',
    defaultBpm: 88,
    bars: [
      { degreeOffset: 0, quality: 'Maj7#11', roman: 'IMaj7#11', scaleId: 'lydian' },
      { degreeOffset: 0, quality: 'Maj7#11', roman: 'IMaj7#11', scaleId: 'lydian' },
      { degreeOffset: 2, quality: 'Maj', roman: 'II(#4)', scaleId: 'lydian' },
      { degreeOffset: 2, quality: 'Maj', roman: 'II(#4)', scaleId: 'lydian' },
    ],
  },
  {
    id: 'neo_soul',
    title: 'Neo-Soul',
    styleLabel: 'Neo-Soul / R&B (IVMaj7 – iiim7 – iim7 – IMaj7)',
    feel: 'bossa',
    defaultBpm: 84,
    bars: [
      { degreeOffset: 5, quality: 'Maj7', roman: 'IVMaj7', scaleId: 'lydian' },
      { degreeOffset: 4, quality: 'm7', roman: 'iiim7', scaleId: 'phrygian' },
      { degreeOffset: 2, quality: 'm7', roman: 'iim7', scaleId: 'dorian' },
      { degreeOffset: 0, quality: 'Maj7', roman: 'IMaj7', scaleId: 'major' },
    ],
  },
];

export interface RealizedBandBar {
  barIdx: number;
  roman: string;
  symbol: string;
  rootPc: PitchClass;
  quality: ChordQualityId;
  scaleId: string;
  scaleShortName: string;
  midiChord: number[];
  bassMidi: number;
  chordPcs: Set<PitchClass>;
  guideTonePcs: Set<PitchClass>;
}

export function realizeBandProgression(
  styleId: BandStyleId | string,
  tonicPc: PitchClass
): { def: BandStyleDef; bars: RealizedBandBar[] } {
  const def = BAND_STYLES.find((s) => s.id === styleId) ?? BAND_STYLES[0];
  const cleanTonic = mod12(tonicPc);
  const bars: RealizedBandBar[] = def.bars.map((b, barIdx) => {
    const r = mod12(cleanTonic + b.degreeOffset);
    const qDef = CHORD_QUALITIES[b.quality] ?? CHORD_QUALITIES.Maj;
    const intervals = qDef.intervals;
    const midiChord = intervals.map((iv) => 48 + r + iv);
    const chordPcs = new Set<PitchClass>(intervals.map((iv) => mod12(r + iv)));

    // Guide tones = 3rd (or 2nd/4th) + 7th (or 5th for triads)
    const thirdIv = intervals.find((iv) => iv === 3 || iv === 4) ?? intervals[1] ?? 0;
    const seventhIv =
      intervals.find((iv) => iv === 9 || iv === 10 || iv === 11) ??
      intervals[2] ??
      thirdIv;
    const guideTonePcs = new Set<PitchClass>([mod12(r + thirdIv), mod12(r + seventhIv)]);

    const scaleDef = getScale(b.scaleId);

    return {
      barIdx,
      roman: b.roman,
      symbol: formatChordSymbol(r, b.quality),
      rootPc: r,
      quality: b.quality,
      scaleId: scaleDef.id,
      scaleShortName: scaleDef.shortName,
      midiChord,
      bassMidi: 36 + r, // C2..B2 range
      chordPcs,
      guideTonePcs,
    };
  });
  return { def, bars };
}

export type BandLiveHitQuality = 'guide_tone' | 'chord_tone' | 'other' | 'none';

export function evaluateLiveBandHit(
  liveMidi: number | null | undefined,
  bar: RealizedBandBar | null | undefined
): BandLiveHitQuality {
  if (liveMidi === null || liveMidi === undefined || !Number.isFinite(liveMidi) || !bar) {
    return 'none';
  }
  const pc = mod12(Math.round(liveMidi));
  if (bar.guideTonePcs.has(pc)) return 'guide_tone';
  if (bar.chordPcs.has(pc)) return 'chord_tone';
  return 'other';
}

export function playSyntheticBassNote(
  midi: number,
  durSec = 0.38,
  vel = 0.34,
  when?: number
): void {
  try {
    const ac = audioEngine.getCtx();
    const t = when ?? ac.currentTime;
    const freq = 440 * Math.pow(2, (midi - 69) / 12);
    const osc = ac.createOscillator();
    const filt = ac.createBiquadFilter();
    const g = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(480, t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.02, vel), t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.06, durSec));
    osc.connect(filt);
    filt.connect(g);
    g.connect(ac.destination);
    osc.start(t);
    osc.stop(t + Math.max(0.08, durSec + 0.02));
  } catch {
    // Safe no-op in SSR / headless tests
  }
}

export function playSyntheticEPianoChord(
  midis: readonly number[],
  durSec = 1.1,
  vel = 0.14,
  when?: number
): void {
  try {
    const ac = audioEngine.getCtx();
    const t = when ?? ac.currentTime;
    const filt = ac.createBiquadFilter();
    const g = ac.createGain();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(2200, t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.01, vel), t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.1, durSec));
    filt.connect(g);
    g.connect(ac.destination);

    midis.forEach((m) => {
      const osc = ac.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440 * Math.pow(2, (m - 69) / 12), t);
      osc.connect(filt);
      osc.start(t);
      osc.stop(t + Math.max(0.12, durSec + 0.02));
    });
  } catch {
    // Safe no-op in SSR / headless tests
  }
}

export interface BandMuteState {
  drums: boolean;
  bass: boolean;
  keys: boolean;
}

export class SyntheticBandScheduler {
  private timerId: number | null = null;
  private running = false;
  private nextStepTime = 0;
  private stepIdx = 0;
  private bpm = 108;
  private feel: BandFeel = 'straight';
  private bars: readonly RealizedBandBar[] = [];
  private mutes: BandMuteState = { drums: false, bass: false, keys: false };
  private onStep: ((barIdx: number, beatInBar: number) => void) | null = null;

  public start(opts: {
    bars: readonly RealizedBandBar[];
    bpm: number;
    feel: BandFeel;
    mutes: BandMuteState;
    onStep: (barIdx: number, beatInBar: number) => void;
  }): void {
    this.stop();
    if (!opts.bars.length) return;
    this.bars = opts.bars;
    this.bpm = Math.max(45, Math.min(220, opts.bpm || 100));
    this.feel = opts.feel;
    this.mutes = { ...opts.mutes };
    this.onStep = opts.onStep;
    this.stepIdx = 0;

    const ac = audioEngine.getCtx();
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    this.nextStepTime = ac.currentTime + 0.05;
    this.running = true;

    const lookaheadSec = 0.12;
    this.timerId = window.setInterval(() => {
      if (!this.running) return;
      const now = ac.currentTime;
      while (this.nextStepTime < now + lookaheadSec) {
        this.scheduleEighth(this.stepIdx, this.nextStepTime, now);
        const eighthSec = 60 / Math.max(45, this.bpm) / 2;
        this.nextStepTime += eighthSec;
        this.stepIdx += 1;
      }
    }, 25);
  }

  public updateMutes(mutes: BandMuteState): void {
    this.mutes = { ...mutes };
  }

  public updateBpm(bpm: number): void {
    this.bpm = Math.max(45, Math.min(220, bpm || 100));
  }

  public updateBars(bars: readonly RealizedBandBar[], feel: BandFeel): void {
    this.bars = bars;
    this.feel = feel;
  }

  public stop(): void {
    this.running = false;
    if (this.timerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.timerId);
    }
    this.timerId = null;
    this.onStep = null;
  }

  private scheduleEighth(idx: number, when: number, now: number): void {
    if (!this.bars.length) return;
    const barIdx = Math.floor(idx / 8) % this.bars.length;
    const eighthInBar = idx % 8;
    const beatInBar = Math.floor(eighthInBar / 2);
    const bar = this.bars[barIdx];
    const qSec = 60 / Math.max(45, this.bpm);

    // Swing offset on off-beat eighths for swing feel
    const swingDelay = this.feel === 'swing' && eighthInBar % 2 === 1 ? qSec * 0.16 : 0;
    const t = when + swingDelay;

    if (!this.mutes.drums) {
      if (
        eighthInBar === 0 ||
        eighthInBar === 4 ||
        (this.feel === 'metal' && (eighthInBar === 3 || eighthInBar === 6))
      ) {
        drumMachine.triggerVoice('kick', t, 0.88, 0.82);
      }
      if (eighthInBar === 2 || eighthInBar === 6) {
        drumMachine.triggerVoice('snare', t, 0.85, 0.8);
      }
      const hatVoice: DrumVoice =
        this.feel === 'swing'
          ? 'ride'
          : eighthInBar === 6
          ? 'ohh'
          : 'chh';
      drumMachine.triggerVoice(hatVoice, t, eighthInBar % 2 === 0 ? 0.68 : 0.42, 0.72);
    }

    if (!this.mutes.bass && eighthInBar % 2 === 0) {
      const bassNote =
        eighthInBar === 4 && this.feel !== 'metal'
          ? bar.bassMidi + 7
          : bar.bassMidi;
      playSyntheticBassNote(bassNote, qSec * 0.85, eighthInBar === 0 ? 0.36 : 0.26, t);
    }

    if (!this.mutes.keys) {
      if (eighthInBar === 0) {
        playSyntheticEPianoChord(
          bar.midiChord,
          this.feel === 'bossa' ? qSec * 1.4 : qSec * 3.4,
          0.14,
          t
        );
      } else if (this.feel === 'swing' && eighthInBar === 5) {
        playSyntheticEPianoChord(bar.midiChord.slice(1), qSec * 0.9, 0.1, t);
      } else if (this.feel === 'bossa' && (eighthInBar === 3 || eighthInBar === 6)) {
        playSyntheticEPianoChord(bar.midiChord, qSec * 0.85, 0.11, t);
      }
    }

    if (eighthInBar % 2 === 0 && this.onStep) {
      const delayMs = Math.max(0, Math.round((t - now) * 1000));
      const cb = this.onStep;
      window.setTimeout(() => {
        if (this.running) cb(barIdx, beatInBar);
      }, delayMs);
    }
  }
}
