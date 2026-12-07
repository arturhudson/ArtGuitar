// ============================================================================
// ARTGUITAR OS — Sprint 2: Studio WebAudio Drum Machine Engine (iReal Pro Style)
//   - Zero-latency hardware-clock lookahead scheduler (AudioContext.currentTime)
//   - Realistic synthesized studio kit: Kick, Snare, Closed/Open Hi-Hat, Ride, Crash
//   - 6 Real Musical Grooves:
//       1. rock_44       — Rock Clássico (4/4)
//       2. metal_double  — Metal Double-Kick (16th)
//       3. blues_shuffle — Blues Shuffle (12/8)
//       4. jazz_swing    — Jazz Swing (Ride + Hi-Hat 2&4)
//       5. funk_sync     — Funk Syncopated (16th + Ghost Snare)
//       6. country_train — Country Train Beat (16th Brush/Snare)
// ============================================================================

import { audioEngine } from './karplusEngine';

export type DrumGrooveId =
  | 'rock_44'
  | 'metal_double'
  | 'blues_shuffle'
  | 'jazz_swing'
  | 'funk_sync'
  | 'country_train';

export type DrumVoice = 'kick' | 'snare' | 'ghost_snare' | 'chh' | 'ohh' | 'ride' | 'crash';

export interface DrumStepHit {
  voice: DrumVoice;
  vel?: number; // 0..1
}

export interface DrumGrooveDef {
  id: DrumGrooveId;
  label: string;
  shortLabel: string;
  stepsPerBar: 8 | 12 | 16;
  beatsPerBar: 4;
  defaultBpm: number;
  vibe: string;
  /** Length === stepsPerBar; each slot lists drum voices triggered on that subdivision */
  pattern: readonly (readonly DrumStepHit[])[];
}

export const DRUM_GROOVES: readonly DrumGrooveDef[] = [
  {
    id: 'rock_44',
    label: 'Rock Clássico (4/4)',
    shortLabel: 'Rock 4/4',
    stepsPerBar: 8,
    beatsPerBar: 4,
    defaultBpm: 112,
    vibe: 'Bumbo 1 & 3, Caixa forte 2 & 4, Chimbal firme em colcheias',
    pattern: [
      [{ voice: 'kick', vel: 1.0 }, { voice: 'chh', vel: 0.85 }],
      [{ voice: 'chh', vel: 0.6 }],
      [{ voice: 'snare', vel: 1.0 }, { voice: 'chh', vel: 0.8 }],
      [{ voice: 'chh', vel: 0.6 }],
      [{ voice: 'kick', vel: 0.95 }, { voice: 'chh', vel: 0.85 }],
      [{ voice: 'kick', vel: 0.72 }, { voice: 'chh', vel: 0.6 }],
      [{ voice: 'snare', vel: 1.0 }, { voice: 'chh', vel: 0.85 }],
      [{ voice: 'ohh', vel: 0.65 }],
    ],
  },
  {
    id: 'metal_double',
    label: 'Metal Double-Kick (16th)',
    shortLabel: 'Metal 2x Kick',
    stepsPerBar: 16,
    beatsPerBar: 4,
    defaultBpm: 136,
    vibe: 'Pedal duplo contínuo em semicolcheias + Caixa pesada em 2 & 4 + Ride/Chimbal aberto',
    pattern: [
      [{ voice: 'kick', vel: 1.0 }, { voice: 'ohh', vel: 0.78 }],
      [{ voice: 'kick', vel: 0.85 }],
      [{ voice: 'kick', vel: 0.92 }, { voice: 'chh', vel: 0.7 }],
      [{ voice: 'kick', vel: 0.82 }],
      [{ voice: 'snare', vel: 1.0 }, { voice: 'kick', vel: 0.85 }, { voice: 'ohh', vel: 0.72 }],
      [{ voice: 'kick', vel: 0.8 }],
      [{ voice: 'kick', vel: 0.9 }, { voice: 'chh', vel: 0.7 }],
      [{ voice: 'kick', vel: 0.82 }],
      [{ voice: 'kick', vel: 1.0 }, { voice: 'ohh', vel: 0.75 }],
      [{ voice: 'kick', vel: 0.85 }],
      [{ voice: 'kick', vel: 0.92 }, { voice: 'chh', vel: 0.7 }],
      [{ voice: 'kick', vel: 0.82 }],
      [{ voice: 'snare', vel: 1.0 }, { voice: 'kick', vel: 0.85 }, { voice: 'ohh', vel: 0.78 }],
      [{ voice: 'kick', vel: 0.8 }],
      [{ voice: 'kick', vel: 0.92 }, { voice: 'chh', vel: 0.7 }],
      [{ voice: 'kick', vel: 0.85 }],
    ],
  },
  {
    id: 'blues_shuffle',
    label: 'Blues Shuffle (12/8)',
    shortLabel: 'Blues 12/8',
    stepsPerBar: 12,
    beatsPerBar: 4,
    defaultBpm: 88,
    vibe: 'Condução shuffle em tercinas (1 - ta, 2 - ta) com caixa pesada em 2 & 4',
    pattern: [
      [{ voice: 'kick', vel: 0.95 }, { voice: 'ride', vel: 0.82 }],
      [],
      [{ voice: 'ride', vel: 0.62 }],
      [{ voice: 'snare', vel: 0.95 }, { voice: 'ride', vel: 0.8 }, { voice: 'chh', vel: 0.55 }],
      [],
      [{ voice: 'kick', vel: 0.72 }, { voice: 'ride', vel: 0.62 }],
      [{ voice: 'kick', vel: 0.92 }, { voice: 'ride', vel: 0.82 }],
      [],
      [{ voice: 'ride', vel: 0.62 }],
      [{ voice: 'snare', vel: 0.95 }, { voice: 'ride', vel: 0.8 }, { voice: 'chh', vel: 0.55 }],
      [],
      [{ voice: 'ride', vel: 0.62 }],
    ],
  },
  {
    id: 'jazz_swing',
    label: 'Jazz Swing (Ride + HH 2&4)',
    shortLabel: 'Jazz Swing',
    stepsPerBar: 12,
    beatsPerBar: 4,
    defaultBpm: 118,
    vibe: 'Ride ting-ting-a-ting autêntico + Chimbal pisado em 2 & 4 + feathering no bumbo',
    pattern: [
      [{ voice: 'ride', vel: 0.85 }, { voice: 'kick', vel: 0.42 }],
      [],
      [],
      [{ voice: 'ride', vel: 0.82 }, { voice: 'chh', vel: 0.72 }],
      [],
      [{ voice: 'ride', vel: 0.62 }],
      [{ voice: 'ride', vel: 0.85 }, { voice: 'kick', vel: 0.4 }],
      [],
      [{ voice: 'ghost_snare', vel: 0.42 }],
      [{ voice: 'ride', vel: 0.82 }, { voice: 'chh', vel: 0.75 }],
      [],
      [{ voice: 'ride', vel: 0.62 }],
    ],
  },
  {
    id: 'funk_sync',
    label: 'Funk Syncopated (16th)',
    shortLabel: 'Funk 16th',
    stepsPerBar: 16,
    beatsPerBar: 4,
    defaultBpm: 102,
    vibe: 'Ghost notes de caixa, chimbal 16th estalado e bumbo sincopado no bolso',
    pattern: [
      [{ voice: 'kick', vel: 1.0 }, { voice: 'chh', vel: 0.8 }],
      [{ voice: 'chh', vel: 0.45 }],
      [{ voice: 'chh', vel: 0.68 }],
      [{ voice: 'chh', vel: 0.45 }],
      [{ voice: 'snare', vel: 1.0 }, { voice: 'chh', vel: 0.78 }],
      [{ voice: 'chh', vel: 0.45 }],
      [{ voice: 'chh', vel: 0.65 }],
      [{ voice: 'ghost_snare', vel: 0.5 }, { voice: 'chh', vel: 0.45 }],
      [{ voice: 'chh', vel: 0.72 }],
      [{ voice: 'ghost_snare', vel: 0.45 }, { voice: 'chh', vel: 0.45 }],
      [{ voice: 'kick', vel: 0.92 }, { voice: 'chh', vel: 0.7 }],
      [{ voice: 'chh', vel: 0.45 }],
      [{ voice: 'snare', vel: 1.0 }, { voice: 'chh', vel: 0.8 }],
      [{ voice: 'chh', vel: 0.45 }],
      [{ voice: 'ohh', vel: 0.68 }],
      [{ voice: 'kick', vel: 0.75 }],
    ],
  },
  {
    id: 'country_train',
    label: 'Country Train Beat',
    shortLabel: 'Country Train',
    stepsPerBar: 16,
    beatsPerBar: 4,
    defaultBpm: 116,
    vibe: 'Caixa em semicolcheias estilo trem com acento seco em 2 & 4 + bumbo 1 & 3',
    pattern: [
      [{ voice: 'kick', vel: 0.92 }, { voice: 'ghost_snare', vel: 0.42 }, { voice: 'chh', vel: 0.55 }],
      [{ voice: 'ghost_snare', vel: 0.35 }],
      [{ voice: 'ghost_snare', vel: 0.45 }, { voice: 'chh', vel: 0.5 }],
      [{ voice: 'ghost_snare', vel: 0.35 }],
      [{ voice: 'snare', vel: 0.98 }, { voice: 'chh', vel: 0.65 }],
      [{ voice: 'ghost_snare', vel: 0.35 }],
      [{ voice: 'ghost_snare', vel: 0.45 }, { voice: 'chh', vel: 0.5 }],
      [{ voice: 'ghost_snare', vel: 0.38 }],
      [{ voice: 'kick', vel: 0.88 }, { voice: 'ghost_snare', vel: 0.42 }, { voice: 'chh', vel: 0.55 }],
      [{ voice: 'ghost_snare', vel: 0.35 }],
      [{ voice: 'ghost_snare', vel: 0.45 }, { voice: 'chh', vel: 0.5 }],
      [{ voice: 'ghost_snare', vel: 0.35 }],
      [{ voice: 'snare', vel: 0.98 }, { voice: 'chh', vel: 0.65 }],
      [{ voice: 'ghost_snare', vel: 0.35 }],
      [{ voice: 'ghost_snare', vel: 0.48 }, { voice: 'chh', vel: 0.5 }],
      [{ voice: 'ghost_snare', vel: 0.38 }],
    ],
  },
];

export function getDrumGroove(id: DrumGrooveId): DrumGrooveDef {
  return DRUM_GROOVES.find((g) => g.id === id) ?? DRUM_GROOVES[0];
}

/** Exact duration of 1 pattern step in seconds at the given BPM. */
export function computeDrumStepSeconds(bpm: number, stepsPerBar: 8 | 12 | 16): number {
  const safeBpm = Math.max(40, Math.min(260, bpm || 100));
  const barSec = (60 / safeBpm) * 4;
  return barSec / stepsPerBar;
}

class StudioDrumMachineEngine {
  private noiseBuf: AudioBuffer | null = null;
  private timerId: number | null = null;
  private running = false;
  private groove: DrumGrooveDef = DRUM_GROOVES[0];
  private bpm = 112;
  private volume = 0.78;
  private nextNoteTime = 0;
  private currentStep = 0;
  private barCount = 0;
  private onBeatCb: ((beatInBar: number, stepIdx: number) => void) | null = null;

  private ensureNoiseBuffer(ac: AudioContext): AudioBuffer {
    if (this.noiseBuf && this.noiseBuf.sampleRate === ac.sampleRate) return this.noiseBuf;
    const len = Math.floor(ac.sampleRate * 0.6);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuf = buf;
    return buf;
  }

  public triggerVoice(voice: DrumVoice, when: number, velocity = 0.85, masterVol = this.volume) {
    try {
      const ac = audioEngine.getCtx();
      const v = Math.max(0.02, Math.min(1, velocity)) * Math.max(0.01, Math.min(1.2, masterVol));

      if (voice === 'kick') {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(155, when);
        osc.frequency.exponentialRampToValueAtTime(46, when + 0.055);
        g.gain.setValueAtTime(0.001, when);
        g.gain.linearRampToValueAtTime(0.85 * v, when + 0.004);
        g.gain.exponentialRampToValueAtTime(0.001, when + 0.24);
        osc.connect(g);
        g.connect(ac.destination);
        osc.start(when);
        osc.stop(when + 0.26);

        // Beater click
        const click = ac.createOscillator();
        const cg = ac.createGain();
        click.type = 'triangle';
        click.frequency.setValueAtTime(2200, when);
        click.frequency.exponentialRampToValueAtTime(420, when + 0.014);
        cg.gain.setValueAtTime(0.26 * v, when);
        cg.gain.exponentialRampToValueAtTime(0.001, when + 0.016);
        click.connect(cg);
        cg.connect(ac.destination);
        click.start(when);
        click.stop(when + 0.02);
        return;
      }

      if (voice === 'snare' || voice === 'ghost_snare') {
        const isGhost = voice === 'ghost_snare';
        const gainMult = isGhost ? 0.42 : 0.72;
        const dur = isGhost ? 0.09 : 0.19;

        // Snare wires (filtered noise)
        const noise = ac.createBufferSource();
        noise.buffer = this.ensureNoiseBuffer(ac);
        const bp = ac.createBiquadFilter();
        bp.type = 'highpass';
        bp.frequency.setValueAtTime(1350, when);
        const ng = ac.createGain();
        ng.gain.setValueAtTime(gainMult * v, when);
        ng.gain.exponentialRampToValueAtTime(0.001, when + dur);
        noise.connect(bp);
        bp.connect(ng);
        ng.connect(ac.destination);
        noise.start(when);
        noise.stop(when + dur + 0.01);

        // Drum shell body
        const body = ac.createOscillator();
        const bg = ac.createGain();
        body.type = 'triangle';
        body.frequency.setValueAtTime(isGhost ? 210 : 185, when);
        body.frequency.exponentialRampToValueAtTime(115, when + 0.06);
        bg.gain.setValueAtTime((isGhost ? 0.2 : 0.42) * v, when);
        bg.gain.exponentialRampToValueAtTime(0.001, when + 0.09);
        body.connect(bg);
        bg.connect(ac.destination);
        body.start(when);
        body.stop(when + 0.11);
        return;
      }

      if (voice === 'chh' || voice === 'ohh' || voice === 'crash') {
        const noise = ac.createBufferSource();
        noise.buffer = this.ensureNoiseBuffer(ac);
        const hp = ac.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(voice === 'crash' ? 4800 : 7600, when);
        const g = ac.createGain();
        const dur = voice === 'chh' ? 0.048 : voice === 'ohh' ? 0.24 : 0.52;
        g.gain.setValueAtTime((voice === 'crash' ? 0.34 : 0.26) * v, when);
        g.gain.exponentialRampToValueAtTime(0.001, when + dur);
        noise.connect(hp);
        hp.connect(g);
        g.connect(ac.destination);
        noise.start(when);
        noise.stop(when + dur + 0.02);
        return;
      }

      if (voice === 'ride') {
        // Metallic ride shimmer + ping
        const ping = ac.createOscillator();
        const pg = ac.createGain();
        ping.type = 'square';
        ping.frequency.setValueAtTime(5180, when);
        const bp = ac.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(5400, when);
        bp.Q.setValueAtTime(3.2, when);
        pg.gain.setValueAtTime(0.16 * v, when);
        pg.gain.exponentialRampToValueAtTime(0.001, when + 0.22);
        ping.connect(bp);
        bp.connect(pg);
        pg.connect(ac.destination);
        ping.start(when);
        ping.stop(when + 0.24);

        const noise = ac.createBufferSource();
        noise.buffer = this.ensureNoiseBuffer(ac);
        const hp = ac.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(6400, when);
        const ng = ac.createGain();
        ng.gain.setValueAtTime(0.14 * v, when);
        ng.gain.exponentialRampToValueAtTime(0.001, when + 0.14);
        noise.connect(hp);
        hp.connect(ng);
        ng.connect(ac.destination);
        noise.start(when);
        noise.stop(when + 0.16);
      }
    } catch {
      // Safe no-op in SSR / headless tests
    }
  }

  public setGroove(id: DrumGrooveId) {
    this.groove = getDrumGroove(id);
    this.currentStep = 0;
  }

  public setBpm(bpm: number) {
    this.bpm = Math.max(40, Math.min(260, bpm || 100));
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1.2, vol));
  }

  public isRunning(): boolean {
    return this.running;
  }

  /** Plays 1 single bar of the chosen groove synchronized to a given hardware start time. */
  public scheduleBar(grooveId: DrumGrooveId, bpm: number, startSec: number, volume = 0.72, withCrash = false) {
    const g = getDrumGroove(grooveId);
    const stepSec = computeDrumStepSeconds(bpm, g.stepsPerBar);
    g.pattern.forEach((hits, idx) => {
      const t = startSec + idx * stepSec;
      for (const h of hits) {
        this.triggerVoice(h.voice, t, h.vel ?? 0.8, volume);
      }
      if (withCrash && idx === 0) {
        this.triggerVoice('crash', t, 0.75, volume);
      }
    });
  }

  public start(
    grooveId: DrumGrooveId,
    bpm: number,
    volume = 0.78,
    onBeat?: (beatInBar: number, stepIdx: number) => void
  ) {
    this.stop();
    this.groove = getDrumGroove(grooveId);
    this.bpm = Math.max(40, Math.min(260, bpm || 100));
    this.volume = volume;
    this.onBeatCb = onBeat ?? null;
    this.currentStep = 0;
    this.barCount = 0;

    const ac = audioEngine.getCtx();
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    this.nextNoteTime = ac.currentTime + 0.05;
    this.running = true;

    const lookaheadSec = 0.12;
    this.timerId = window.setInterval(() => {
      if (!this.running) return;
      const now = ac.currentTime;
      while (this.nextNoteTime < now + lookaheadSec) {
        const g = this.groove;
        const stepIdx = this.currentStep % g.stepsPerBar;
        const hits = g.pattern[stepIdx] ?? [];
        for (const h of hits) {
          this.triggerVoice(h.voice, this.nextNoteTime, h.vel ?? 0.82, this.volume);
        }
        if (stepIdx === 0 && this.barCount % 4 === 0) {
          this.triggerVoice('crash', this.nextNoteTime, 0.65, this.volume);
        }

        const stepsPerBeat = g.stepsPerBar / 4;
        if (stepIdx % stepsPerBeat === 0 && this.onBeatCb) {
          const beatNum = Math.floor(stepIdx / stepsPerBeat) + 1;
          const delayMs = Math.max(0, Math.round((this.nextNoteTime - now) * 1000));
          const cb = this.onBeatCb;
          window.setTimeout(() => {
            if (this.running) cb(beatNum, stepIdx);
          }, delayMs);
        }

        this.nextNoteTime += computeDrumStepSeconds(this.bpm, g.stepsPerBar);
        this.currentStep++;
        if (this.currentStep >= g.stepsPerBar) {
          this.currentStep = 0;
          this.barCount++;
        }
      }
    }, 25);
  }

  public stop() {
    this.running = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.onBeatCb = null;
  }
}

export const drumMachine = new StudioDrumMachineEngine();
