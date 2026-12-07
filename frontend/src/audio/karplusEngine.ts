// ============================================================================
// ARTGUITAR — Clean Karplus-Strong Plucked String Preview Audio Engine
// 3 Lightweight Studio Preview Voices (Clean, Crunch, Violão) for hearing
// scales, arpeggios, chords, modal progressions, and TABs cleanly.
// ============================================================================

import type { StudyBeat } from '../theory';

export type PreviewVoiceId = 'clean' | 'crunch' | 'acoustic';

export interface PreviewVoiceDef {
  id: PreviewVoiceId;
  name: string;
  dsp: {
    drive: number;
    preLowCut: number;
    preMidFreq: number;
    preMidGain: number;
    cabLowPass: number;
    cabBodyFreq: number;
    cabBodyGain: number;
    cabPresFreq: number;
    cabPresGain: number;
    rev: number;
    pickupRatio: number;
    bright: number;
    decay: number;
    outGain: number;
  };
}

export const PREVIEW_VOICES: readonly PreviewVoiceDef[] = [
  {
    id: 'clean',
    name: 'Guitarra Clean',
    dsp: {
      drive: 0.05, preLowCut: 90, preMidFreq: 850, preMidGain: 1.5,
      cabLowPass: 5600, cabBodyFreq: 120, cabBodyGain: 2.4, cabPresFreq: 2800, cabPresGain: 2.8,
      rev: 0.22, pickupRatio: 0.19, bright: 0.74, decay: 0.9968, outGain: 1.05,
    },
  },
  {
    id: 'crunch',
    name: 'Guitarra Crunch / Lead',
    dsp: {
      drive: 0.56, preLowCut: 175, preMidFreq: 820, preMidGain: 7.0,
      cabLowPass: 4100, cabBodyFreq: 120, cabBodyGain: 3.5, cabPresFreq: 2100, cabPresGain: 3.5,
      rev: 0.20, pickupRatio: 0.14, bright: 0.80, decay: 0.9978, outGain: 0.86,
    },
  },
  {
    id: 'acoustic',
    name: 'Violão Aço',
    dsp: {
      drive: 0.0, preLowCut: 80, preMidFreq: 215, preMidGain: 4.2,
      cabLowPass: 7600, cabBodyFreq: 108, cabBodyGain: 4.8, cabPresFreq: 4000, cabPresGain: 3.4,
      rev: 0.25, pickupRatio: 0.22, bright: 0.85, decay: 0.9964, outGain: 1.1,
    },
  },
];

interface AudioBus {
  ctx: AudioContext;
  input: GainNode;
  preHPF: BiquadFilterNode;
  preMid: BiquadFilterNode;
  preDrive: GainNode;
  shaper: WaveShaperNode;
  cabBody: BiquadFilterNode;
  cabPres: BiquadFilterNode;
  cabLP: BiquadFilterNode;
  revWet: GainNode;
  out: GainNode;
}

class KarplusAudioEngine {
  private ctx: AudioContext | null = null;
  private bus: AudioBus | null = null;
  private activeVoiceId: PreviewVoiceId =
    ((typeof localStorage !== 'undefined' && localStorage.getItem('artguitar_voice')) as PreviewVoiceId) || 'clean';
  private masterVol = 0.88;
  private stringCache = new Map<string, AudioBuffer>();
  private seqTimers: number[] = [];
  private clickNodes: AudioScheduledSourceNode[] = [];

  getCtx(): AudioContext {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      try {
        this.ctx = new AC({ latencyHint: 'interactive' });
      } catch {
        this.ctx = new AC();
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Reports browser-reported base + output audio latency in milliseconds (0 if unsupported). */
  getOutputLatencyMs(): number {
    try {
      const ac = this.getCtx() as AudioContext & { baseLatency?: number; outputLatency?: number };
      const sec = (ac.baseLatency || 0) + (ac.outputLatency || 0);
      return Number.isFinite(sec) && sec > 0 ? Math.round(sec * 1000) : 0;
    } catch {
      return 0;
    }
  }

  getVoice(): PreviewVoiceDef {
    return PREVIEW_VOICES.find((v) => v.id === this.activeVoiceId) ?? PREVIEW_VOICES[0];
  }

  getActiveVoiceId(): PreviewVoiceId {
    return this.getVoice().id;
  }

  setVoice(id: PreviewVoiceId) {
    if (!PREVIEW_VOICES.some((v) => v.id === id)) return;
    this.activeVoiceId = id;
    if (typeof localStorage !== 'undefined') localStorage.setItem('artguitar_voice', id);
    this.ensureBus();
    this.syncBus();
  }

  setVolume(v: number) {
    this.masterVol = Math.max(0.05, Math.min(1.2, v));
    this.syncBus();
  }

  private makeTubeCurve(drive: number): Float32Array<ArrayBuffer> {
    const n = 2048;
    const c = new Float32Array(new ArrayBuffer(n * 4));
    const k = 1 + drive * 45;
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      if (drive <= 0.02) {
        c[i] = x;
        continue;
      }
      const b = x + 0.08 * drive;
      let y = b >= 0 ? Math.tanh(b * k) : Math.tanh(b * k * 0.82) * 0.94;
      y -= Math.tanh(0.08 * drive * k);
      c[i] = y * 0.92;
    }
    return c;
  }

  private createReverbIR(ac: AudioContext): AudioBuffer {
    const len = Math.floor(ac.sampleRate * 1.2);
    const buf = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, 2.5);
        lp = lp * 0.72 + (Math.random() * 2 - 1) * 0.28;
        d[i] = lp * env * 0.48;
      }
    }
    return buf;
  }

  private ensureBus(): AudioBus {
    const ac = this.getCtx();
    if (this.bus && this.bus.ctx === ac) return this.bus;

    const input = ac.createGain();
    const preHPF = ac.createBiquadFilter(); preHPF.type = 'highpass';
    const preMid = ac.createBiquadFilter(); preMid.type = 'peaking'; preMid.Q.value = 1.3;
    const preDrive = ac.createGain();
    const shaper = ac.createWaveShaper(); shaper.oversample = '4x';
    const cabBody = ac.createBiquadFilter(); cabBody.type = 'peaking'; cabBody.Q.value = 1.6;
    const cabPres = ac.createBiquadFilter(); cabPres.type = 'peaking'; cabPres.Q.value = 1.1;
    const cabLP = ac.createBiquadFilter(); cabLP.type = 'lowpass'; cabLP.Q.value = 0.8;

    const dry = ac.createGain(); dry.gain.value = 0.9;
    const revConv = ac.createConvolver(); revConv.buffer = this.createReverbIR(ac);
    const revWet = ac.createGain();

    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 18; comp.ratio.value = 4;
    const out = ac.createGain();

    input.connect(preHPF); preHPF.connect(preMid); preMid.connect(preDrive);
    preDrive.connect(shaper); shaper.connect(cabBody); cabBody.connect(cabPres); cabPres.connect(cabLP);
    cabLP.connect(dry); cabLP.connect(revConv); revConv.connect(revWet);
    dry.connect(comp); revWet.connect(comp);
    comp.connect(out); out.connect(ac.destination);

    this.bus = { ctx: ac, input, preHPF, preMid, preDrive, shaper, cabBody, cabPres, cabLP, revWet, out };
    this.syncBus();
    return this.bus;
  }

  private syncBus() {
    if (!this.bus) return;
    const d = this.getVoice().dsp;
    const now = this.bus.ctx.currentTime;
    this.bus.preHPF.frequency.setTargetAtTime(d.preLowCut, now, 0.02);
    this.bus.preMid.frequency.setTargetAtTime(d.preMidFreq, now, 0.02);
    this.bus.preMid.gain.setTargetAtTime(d.preMidGain, now, 0.02);
    this.bus.preDrive.gain.setTargetAtTime(1.0 + d.drive * 3.5, now, 0.02);
    this.bus.shaper.curve = this.makeTubeCurve(d.drive);
    this.bus.cabBody.frequency.setTargetAtTime(d.cabBodyFreq, now, 0.02);
    this.bus.cabBody.gain.setTargetAtTime(d.cabBodyGain, now, 0.02);
    this.bus.cabPres.frequency.setTargetAtTime(d.cabPresFreq, now, 0.02);
    this.bus.cabPres.gain.setTargetAtTime(d.cabPresGain, now, 0.02);
    this.bus.cabLP.frequency.setTargetAtTime(d.cabLowPass, now, 0.02);
    this.bus.revWet.gain.setTargetAtTime(d.rev, now, 0.02);
    this.bus.out.gain.setTargetAtTime(d.outGain * this.masterVol, now, 0.02);
  }

  private getStringBuf(ac: AudioContext, midi: number, voice: PreviewVoiceDef, mode: 'normal' | 'soft' | 'pm'): AudioBuffer {
    const key = `${midi}_${voice.id}_${mode}`;
    const cached = this.stringCache.get(key);
    if (cached) return cached;

    const sr = ac.sampleRate;
    const freq = 440 * Math.pow(2, (midi - 69) / 12);
    const durSec = mode === 'pm' ? 0.36 : 1.7;
    const total = Math.floor(sr * durSec);
    const buf = ac.createBuffer(1, total, sr);
    const out = buf.getChannelData(0);

    const exactPeriod = sr / freq;
    const N = Math.max(8, Math.floor(exactPeriod - 0.5));
    const frac = exactPeriod - 0.5 - N;
    const apCoeff = (1 - frac) / (1 + frac);
    const ring = new Float32Array(N);

    const bright = mode === 'soft' ? voice.dsp.bright * 0.45 : mode === 'pm' ? voice.dsp.bright * 0.52 : voice.dsp.bright;
    const smoothK = 1 - Math.max(0.15, Math.min(0.95, bright));
    let sm = 0;
    let mean = 0;
    for (let i = 0; i < N; i++) {
      sm = sm * smoothK + (Math.random() * 2 - 1) * (1 - smoothK);
      ring[i] = sm + Math.sin((2 * Math.PI * i) / N) * (midi < 55 ? 0.28 : 0.14);
      mean += ring[i];
    }
    mean /= N;
    for (let i = 0; i < N; i++) ring[i] -= mean;

    const pDel = Math.max(1, Math.floor(N * voice.dsp.pickupRatio));
    const combed = new Float32Array(N);
    for (let i = 0; i < N; i++) combed[i] = (ring[i] - ring[(i - pDel + N) % N] * 0.55) * 0.85;
    ring.set(combed);

    const decay = mode === 'pm' ? 0.962 : Math.min(0.9992, voice.dsp.decay + (midi > 62 ? (midi - 62) * 0.00012 : 0));
    const damp = mode === 'pm' ? 0.72 : mode === 'soft' ? 0.62 : 0.52 - bright * 0.22;
    let prev = 0;
    let apIn = 0;
    let apOut = 0;
    let idx = 0;
    let maxA = 0.001;

    for (let i = 0; i < total; i++) {
      const cur = ring[idx];
      const filt = (cur * (1 - damp) + prev * damp) * decay;
      prev = cur;
      const ao = apCoeff * (filt - apOut) + apIn;
      apIn = filt;
      apOut = ao;
      ring[idx] = ao;
      idx = (idx + 1) % N;

      let s = ao;
      if (mode !== 'soft' && i < 180) {
        const cEnv = 1 - i / 180;
        s += (Math.random() * 2 - 1) * cEnv * cEnv * (mode === 'pm' ? 0.22 : 0.14);
      }
      if (i < 32) s *= i / 32;
      if (i > total - 400) s *= (total - i) / 400;
      out[i] = s;
      const a = Math.abs(s);
      if (a > maxA) maxA = a;
    }

    const norm = 0.78 / maxA;
    for (let i = 0; i < total; i++) out[i] *= norm;

    if (this.stringCache.size > 220) {
      const firstKey = this.stringCache.keys().next().value;
      if (firstKey) this.stringCache.delete(firstKey);
    }
    this.stringCache.set(key, buf);
    return buf;
  }

  playNote(midi: number, dur = 0.65, vol = 0.24, tech = '') {
    try {
      const ac = this.getCtx();
      const b = this.ensureBus();
      const voice = this.getVoice();
      const now = ac.currentTime;
      const t = String(tech || '').trim();
      const safeMidi = Math.max(28, Math.min(92, Math.round(midi)));

      if (t === 'x') {
        const len = Math.floor(ac.sampleRate * 0.06);
        const buf = ac.createBuffer(1, len, ac.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
        const src = ac.createBufferSource(); src.buffer = buf;
        const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 980;
        const g = ac.createGain(); g.gain.value = Math.min(0.9, vol * 2.2);
        src.connect(bp); bp.connect(g); g.connect(b.input); src.start(now);
        return;
      }

      const mode: 'normal' | 'soft' | 'pm' =
        t === 'PM' ? 'pm' : t === 'h' || t === 'p' || t === 'T' || t === 'nh' ? 'soft' : 'normal';
      const targetMidi = t === 'nh' ? Math.min(92, safeMidi + 12) : safeMidi;
      const src = ac.createBufferSource();
      src.buffer = this.getStringBuf(ac, targetMidi, voice, mode);

      if (t === 'full' || t === 'b') {
        src.playbackRate.setValueAtTime(1.0, now);
        src.playbackRate.exponentialRampToValueAtTime(Math.pow(2, 2 / 12), now + Math.min(0.22, dur * 0.5));
      } else if (t === '1/2') {
        src.playbackRate.setValueAtTime(1.0, now);
        src.playbackRate.exponentialRampToValueAtTime(Math.pow(2, 1 / 12), now + Math.min(0.18, dur * 0.45));
      } else if (t === '/' || t === 'sl') {
        src.playbackRate.setValueAtTime(Math.pow(2, -2 / 12), now);
        src.playbackRate.exponentialRampToValueAtTime(1.0, now + Math.min(0.11, dur * 0.35));
      }

      if (t === '~' || t === 'full') {
        const lfo = ac.createOscillator();
        const lg = ac.createGain();
        lfo.frequency.value = 5.4;
        lg.gain.setValueAtTime(0, now);
        lg.gain.linearRampToValueAtTime(24, now + 0.14);
        lfo.connect(lg); lg.connect(src.detune);
        lfo.start(now); lfo.stop(now + Math.max(0.65, dur + 0.2));
      }

      const env = ac.createGain();
      const noteDur = mode === 'pm' ? Math.min(0.28, Math.max(0.14, dur)) : Math.min(1.65, Math.max(0.45, dur * 1.3));
      const gVal = Math.min(1.15, Math.max(0.18, vol * 2.5));
      env.gain.setValueAtTime(gVal, now);
      env.gain.setValueAtTime(gVal * 0.9, now + noteDur * 0.55);
      env.gain.exponentialRampToValueAtTime(0.001, now + noteDur);

      src.connect(env); env.connect(b.input);
      src.start(now); src.stop(now + noteDur + 0.04);
    } catch {}
  }

  /**
   * Sample-accurate studio woodblock/click metronome.
   * Pass `whenTime` (in AudioContext seconds) for zero-jitter hardware scheduling!
   */
  playClick(accent = false, sub = false, whenTime?: number, volumeScale = 1) {
    try {
      const ac = this.getCtx();
      const t = whenTime !== undefined ? Math.max(ac.currentTime, whenTime) : ac.currentTime;
      const vol = Math.max(0.05, Math.min(1.5, volumeScale));

      // Main crisp body tone (woodblock-like percussive pitch drop)
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'triangle';
      const baseFreq = accent ? 1560 : sub ? 760 : 1040;
      osc.frequency.setValueAtTime(baseFreq * 1.08, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq, t + 0.018);

      const peak = (accent ? 0.42 : sub ? 0.14 : 0.28) * vol;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0008, t + (accent ? 0.052 : 0.038));

      osc.connect(g);
      g.connect(ac.destination);
      osc.start(t);
      osc.stop(t + 0.06);

      // Sharp transient tick so click cuts cleanly through plugged-in guitar
      const tick = ac.createOscillator();
      const tg = ac.createGain();
      tick.type = 'sine';
      tick.frequency.setValueAtTime(accent ? 3120 : 2200, t);
      tg.gain.setValueAtTime((accent ? 0.2 : sub ? 0.06 : 0.12) * vol, t);
      tg.gain.exponentialRampToValueAtTime(0.0008, t + 0.014);
      tick.connect(tg);
      tg.connect(ac.destination);
      tick.start(t);
      tick.stop(t + 0.018);

      this.clickNodes.push(osc, tick);
      osc.onended = () => {
        this.clickNodes = this.clickNodes.filter((n) => n !== osc && n !== tick);
      };
    } catch {}
  }

  stopClicks() {
    for (const node of this.clickNodes) {
      try {
        node.stop();
        node.disconnect();
      } catch {}
    }
    this.clickNodes = [];
  }

  playSuccessBlip() {
    try {
      const ac = this.getCtx();
      const now = ac.currentTime;
      [880, 1320].forEach((freq, i) => {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        g.gain.setValueAtTime(0.12, now + i * 0.07);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.14);
        osc.connect(g); g.connect(ac.destination);
        osc.start(now + i * 0.07); osc.stop(now + i * 0.07 + 0.15);
      });
    } catch {}
  }

  stopSequence() {
    this.seqTimers.forEach((t) => window.clearTimeout(t));
    this.seqTimers = [];
    this.stopClicks();
  }

  playChord(midis: readonly number[], arp = false) {
    this.stopSequence();
    midis.forEach((m, i) => {
      const t = window.setTimeout(() => this.playNote(m, 1.25, 0.22, ''), i * (arp ? 130 : 32));
      this.seqTimers.push(t);
    });
  }

  playNoteList(
    items: readonly { midi: number; s?: number; f?: number }[],
    bpm = 100,
    onStep?: (idx: number) => void,
    onEnd?: () => void
  ) {
    this.stopSequence();
    const stepMs = Math.max(85, Math.round(30000 / Math.max(40, bpm)));
    items.forEach((item, idx) => {
      const t = window.setTimeout(() => {
        onStep?.(idx);
        this.playNote(item.midi, Math.max(0.28, stepMs / 650), 0.25, '');
      }, idx * stepMs);
      this.seqTimers.push(t);
    });
    const endT = window.setTimeout(() => onEnd?.(), items.length * stepMs + 220);
    this.seqTimers.push(endT);
  }

  playChordProgression(
    chords: readonly { midis: readonly number[] }[],
    bpm = 96,
    beatsPerChord = 4,
    loop = false,
    onChordStep?: (idx: number) => void,
    onEnd?: () => void
  ) {
    this.stopSequence();
    const chordMs = Math.round((60000 / Math.max(40, bpm)) * beatsPerChord);
    const runPass = () => {
      chords.forEach((ch, idx) => {
        const t = window.setTimeout(() => {
          onChordStep?.(idx);
          ch.midis.forEach((m, ni) => {
            window.setTimeout(() => this.playNote(m, Math.min(1.6, chordMs / 950), 0.21, ''), ni * 26);
          });
        }, idx * chordMs);
        this.seqTimers.push(t);
      });
      const finishT = window.setTimeout(() => {
        if (loop) runPass();
        else onEnd?.();
      }, chords.length * chordMs);
      this.seqTimers.push(finishT);
    };
    runPass();
  }

  playBeats(
    beats: readonly StudyBeat[],
    bpm = 100,
    deltaFret = 0,
    tuningMidis: readonly number[] = [64, 59, 55, 50, 45, 40],
    onStep?: (idx: number) => void,
    onEnd?: () => void
  ) {
    this.stopSequence();
    const qMs = 60000 / Math.max(30, bpm);
    let cursor = 0;
    beats.forEach((b, idx) => {
      const dStr = String(b.dur || '8');
      const dNum = parseInt(dStr, 10) || 8;
      const ms = (4 / dNum) * qMs * (dStr.endsWith('.') ? 1.5 : 1);
      const t = window.setTimeout(() => {
        onStep?.(idx);
        (b.notes || []).forEach((n, ni) => {
          const sIdx = Math.max(0, Math.min(5, (n.s || 1) - 1));
          const f = Math.max(0, (n.f || 0) + deltaFret);
          window.setTimeout(() => this.playNote(tuningMidis[sIdx] + f, Math.max(0.24, ms / 850), 0.24, b.tech || ''), ni * 16);
        });
      }, cursor);
      this.seqTimers.push(t);
      cursor += ms;
    });
    const endT = window.setTimeout(() => onEnd?.(), cursor + 260);
    this.seqTimers.push(endT);
  }
}

export const audioEngine = new KarplusAudioEngine();
