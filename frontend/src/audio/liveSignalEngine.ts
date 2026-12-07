// ============================================================================
// ARTGUITAR v5 — Low-Latency Multi-Channel Live Signal & Settled Pitch Engine
//   1. AudioWorklet PCM capture (`/worklets/pcm-capture-processor.js`) with
//      Ch1 (L), Ch2 (R / Hi-Z), Mono Sum, or Auto-Detect + Input GainNode
//   2. Settled-Pitch LiveOnsetTracker (+20ms after HF pick attack)
//   3. Real-Time Note Match (±42¢), Pocket Timing Verdict & Session Summary
// ============================================================================

import { analyzeGuitarFrame, computeRecentTransientFeatures, type GuitarFrameReading } from './pitchYin';

const registeredContexts = new WeakSet<AudioContext>();
const pendingRegistrations = new WeakMap<AudioContext, Promise<boolean>>();

export type InputChannelMode = 'auto' | 'ch0' | 'ch1' | 'mono';

export interface ChannelMetersSnapshot {
  ch0Db: number;
  ch1Db: number;
  activeChannel: number;
}

export interface PcmCaptureHandle {
  mode: 'worklet' | 'script_processor';
  setChannelMode: (mode: InputChannelMode) => void;
  setInputGainDb: (db: number) => void;
  stop: () => void;
}

export function describeMediaInputError(err: unknown): string {
  const e = err as { name?: string; message?: string } | null;
  const name = String(e?.name || 'Error');
  const msg = String(e?.message || '');
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Permissão de microfone/interface negada pelo navegador ou Windows. Libere o Microfone no ícone ao lado do endereço (ou menu ⋮) e em Configurações do Windows → Privacidade → Microfone.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'Nenhuma interface de áudio ou microfone encontrada. Verifique o cabo USB e os Dispositivos de Gravação do Windows.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return 'Interface ocupada por outro aplicativo (Guitar Pro / DAW / Modo Exclusivo). Feche o outro programa ou desative o Modo Exclusivo no Windows.';
  }
  if (name === 'SecurityError') {
    return 'Entrada de áudio exige origem segura: abra em http://127.0.0.1:8766 ou http://localhost:8766.';
  }
  return msg
    ? `Falha ao iniciar entrada de guitarra (${name}): ${msg}`
    : `Falha ao iniciar entrada de guitarra (${name}).`;
}

export async function acquireGuitarMediaStream(opts: {
  deviceId?: string;
  onStaleDeviceCleared?: () => void;
}): Promise<MediaStream> {
  const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
  if (!md?.getUserMedia) {
    throw new Error('navigator.mediaDevices.getUserMedia indisponível neste ambiente.');
  }

  const target = (opts.deviceId || '').trim();
  if (target) {
    try {
      return await md.getUserMedia({
        audio: {
          deviceId: { exact: target },
          channelCount: { ideal: 2 },
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
    } catch (err) {
      const name = String((err as { name?: string })?.name || '');
      if (name === 'OverconstrainedError' || name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        opts.onStaleDeviceCleared?.();
      } else {
        throw err;
      }
    }
  }

  try {
    return await md.getUserMedia({
      audio: {
        channelCount: { ideal: 2 },
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
  } catch (err) {
    const name = String((err as { name?: string })?.name || '');
    if (name === 'OverconstrainedError' || name === 'TypeError' || name === 'NotFoundError') {
      return await md.getUserMedia({ audio: true });
    }
    throw err;
  }
}

export interface PcmCaptureOptions {
  channelMode?: InputChannelMode;
  inputGainDb?: number;
  onChannelMeters?: (m: ChannelMetersSnapshot) => void;
}

function rmsToDb(rms: number): number {
  return rms > 1e-4 ? Math.max(-60, Math.min(0, Math.round(20 * Math.log10(rms) * 10) / 10)) : -60;
}

async function ensureWorkletLoaded(ac: AudioContext): Promise<boolean> {
  if (typeof AudioWorkletNode === 'undefined' || !ac.audioWorklet) return false;
  if (registeredContexts.has(ac)) return true;

  let inflight = pendingRegistrations.get(ac);
  if (!inflight) {
    inflight = ac.audioWorklet
      .addModule('/worklets/pcm-capture-processor.js')
      .then(() => {
        registeredContexts.add(ac);
        return true;
      })
      .catch(() => false);
    pendingRegistrations.set(ac, inflight);
  }
  return inflight;
}

/**
 * Opens a low-latency 1024-sample stereo-aware mono capture graph without speaker feedback.
 * Supports Ch1 (L), Ch2 (R), Mono Sum, Auto channel selection and pre-ADC digital gain.
 */
export async function openLowLatencyPcmCapture(
  ac: AudioContext,
  stream: MediaStream,
  onChunk: (samples: Float32Array) => void,
  opts: PcmCaptureOptions = {}
): Promise<PcmCaptureHandle> {
  const src = ac.createMediaStreamSource(stream);
  const gainNode = ac.createGain();
  const initialDb = Math.max(-6, Math.min(24, opts.inputGainDb ?? 0));
  gainNode.gain.value = Math.pow(10, initialDb / 20);
  const sink = ac.createGain();
  sink.gain.value = 0;

  let curMode: InputChannelMode = opts.channelMode ?? 'auto';
  const setInputGainDb = (db: number) => {
    const clean = Math.max(-6, Math.min(24, db));
    try {
      gainNode.gain.setTargetAtTime(Math.pow(10, clean / 20), ac.currentTime, 0.01);
    } catch {
      gainNode.gain.value = Math.pow(10, clean / 20);
    }
  };

  const workletReady = await ensureWorkletLoaded(ac);
  if (workletReady) {
    try {
      const node = new AudioWorkletNode(ac, 'pcm-capture-processor', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        channelCount: 2,
        channelCountMode: 'explicit',
      });
      node.port.postMessage({ type: 'setChannelMode', mode: curMode });
      node.port.onmessage = (
        ev: MessageEvent<
          Float32Array | { samples: Float32Array; rms0?: number; rms1?: number; activeChannel?: number }
        >
      ) => {
        const d = ev.data;
        if (!d) return;
        if (d instanceof Float32Array) {
          if (d.length > 0) onChunk(d);
          return;
        }
        if (d.samples && d.samples.length > 0) {
          if (opts.onChannelMeters && typeof d.rms0 === 'number' && typeof d.rms1 === 'number') {
            opts.onChannelMeters({
              ch0Db: rmsToDb(d.rms0),
              ch1Db: rmsToDb(d.rms1),
              activeChannel: typeof d.activeChannel === 'number' ? d.activeChannel : 0,
            });
          }
          onChunk(d.samples);
        }
      };
      src.connect(gainNode);
      gainNode.connect(node);
      node.connect(sink);
      sink.connect(ac.destination);
      return {
        mode: 'worklet',
        setChannelMode: (mode: InputChannelMode) => {
          curMode = mode;
          try {
            node.port.postMessage({ type: 'setChannelMode', mode });
          } catch {}
        },
        setInputGainDb,
        stop: () => {
          try {
            node.port.onmessage = null;
            src.disconnect();
            gainNode.disconnect();
            node.disconnect();
            sink.disconnect();
          } catch {}
        },
      };
    } catch {
      // Fallback below
    }
  }

  let proc: ScriptProcessorNode;
  try {
    proc = ac.createScriptProcessor(1024, 2, 1);
  } catch {
    proc = ac.createScriptProcessor(1024, 1, 1);
  }
  let autoCh = 0;
  const tmpOut = new Float32Array(1024);
  proc.onaudioprocess = (ev) => {
    const ch0 = ev.inputBuffer.getChannelData(0);
    const ch1 = ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : null;
    if (!ch0 || ch0.length === 0) return;
    let s0 = 0;
    let s1 = 0;
    for (let i = 0; i < ch0.length; i++) {
      s0 += ch0[i] * ch0[i];
      if (ch1) s1 += ch1[i] * ch1[i];
    }
    const r0 = Math.sqrt(s0 / ch0.length);
    const r1 = ch1 ? Math.sqrt(s1 / ch0.length) : 0;
    if (curMode === 'auto' && ch1) {
      if (r1 > 0.002 && r1 > r0 * 2.2) autoCh = 1;
      else if (r0 > 0.002 && r0 > r1 * 2.2) autoCh = 0;
    } else if (curMode === 'ch0') autoCh = 0;
    else if (curMode === 'ch1') autoCh = 1;

    if (opts.onChannelMeters) {
      opts.onChannelMeters({
        ch0Db: rmsToDb(r0),
        ch1Db: rmsToDb(r1),
        activeChannel: curMode === 'mono' ? -1 : autoCh,
      });
    }

    if (curMode === 'mono' && ch1) {
      for (let i = 0; i < ch0.length; i++) tmpOut[i] = 0.5 * (ch0[i] + ch1[i]);
      onChunk(tmpOut);
    } else if (autoCh === 1 && ch1) {
      onChunk(ch1);
    } else {
      onChunk(ch0);
    }
  };
  src.connect(gainNode);
  gainNode.connect(proc);
  proc.connect(sink);
  sink.connect(ac.destination);
  return {
    mode: 'script_processor',
    setChannelMode: (mode: InputChannelMode) => {
      curMode = mode;
    },
    setInputGainDb,
    stop: () => {
      try {
        proc.onaudioprocess = null;
        src.disconnect();
        gainNode.disconnect();
        proc.disconnect();
        sink.disconnect();
      } catch {}
    },
  };
}

export interface SettledOnsetEmission {
  sec: number;
  rms: number;
  midi: number;
  cents: number;
  confidence: number;
}

/**
 * Decouples pick-attack timestamping from settled pitch estimation:
 * marks exact attack time on HF transient flux, then waits ~20ms (next 1024-sample
 * chunk) so pitch settles cleanly without click contamination.
 */
export class LiveOnsetTracker {
  private prevRms = 0;
  private prevHf = 0;
  private lastAttackSec = -1;
  private pending: { attackSec: number; peakRms: number } | null = null;

  reset(): void {
    this.prevRms = 0;
    this.prevHf = 0;
    this.lastAttackSec = -1;
    this.pending = null;
  }

  processChunk(
    chunk: Float32Array,
    ringBuf: Float32Array,
    sampleRate: number,
    nowSec: number,
    gate: number,
    latencyCompMs: number
  ): { sec: number; rms: number; midi: number; cents: number; confidence: number } | null {
    const stats = computePeakDb(chunk);
    const { hfRms } = computeRecentTransientFeatures(chunk, sampleRate);
    let emitted: { sec: number; rms: number; midi: number; cents: number; confidence: number } | null = null;

    // 1) Resolve pending onset once at least ~18ms have passed after pick transient
    if (this.pending && nowSec - this.pending.attackSec >= 0.018) {
      const reading: GuitarFrameReading | null = analyzeGuitarFrame(ringBuf, sampleRate, gate * 0.6);
      emitted = {
        sec: Math.max(0, this.pending.attackSec - Math.max(0, latencyCompMs) / 1000),
        rms: Math.max(this.pending.peakRms, stats.rms),
        midi: reading?.midi ?? -1,
        cents: reading?.cents ?? 0,
        confidence: reading?.confidence ?? 0,
      };
      this.pending = null;
    }

    // 2) Detect new sharp pick transient via HF flux + RMS rise (75ms refractory)
    const rmsRise = stats.rms - this.prevRms;
    const hfRise = hfRms - this.prevHf;
    const sharpPick =
      stats.rms >= gate &&
      (rmsRise >= gate * 0.42 || (hfRise >= gate * 0.18 && hfRms > this.prevHf * 1.38)) &&
      nowSec - this.lastAttackSec > 0.075;

    if (sharpPick) {
      this.lastAttackSec = nowSec;
      this.pending = { attackSec: nowSec, peakRms: stats.rms };
    }

    this.prevRms = stats.rms;
    this.prevHf = hfRms;
    return emitted;
  }
}

export interface SignalMeterStats {
  rms: number;
  peakDb: number;
  clipping: boolean;
}

export function computePeakDb(buf: Float32Array): SignalMeterStats {
  if (!buf.length) return { rms: 0, peakDb: -60, clipping: false };
  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < buf.length; i++) {
    const a = Math.abs(buf[i]);
    if (a > peak) peak = a;
    sumSq += a * a;
  }
  const rms = Math.sqrt(sumSq / buf.length);
  const peakDb = peak > 1e-4 ? Math.max(-60, Math.min(0, Math.round(20 * Math.log10(peak) * 10) / 10)) : -60;
  return {
    rms,
    peakDb,
    clipping: peak >= 0.96,
  };
}

export function downsampleWaveform(buf: Float32Array, points = 64): number[] {
  const n = Math.max(8, points);
  if (!buf.length) return new Array(n).fill(0);
  const out: number[] = new Array(n);
  const step = buf.length / n;
  for (let i = 0; i < n; i++) {
    const start = Math.floor(i * step);
    const end = Math.max(start + 1, Math.min(buf.length, Math.floor((i + 1) * step)));
    let best = 0;
    for (let j = start; j < end; j++) {
      if (Math.abs(buf[j]) > Math.abs(best)) best = buf[j];
    }
    out[i] = Math.max(-1, Math.min(1, best));
  }
  return out;
}

export function matchLiveNoteHit(
  expectedMidi: number,
  detectedMidi: number,
  cents: number,
  toleranceCents = 42
): boolean {
  const continuousMidi = detectedMidi + cents / 100;
  return Math.abs(continuousMidi - expectedMidi) * 100 <= toleranceCents;
}

export type LiveTimingVerdict = 'pocket' | 'rush' | 'drag';

export function computeLiveTimingVerdict(offsetMs: number, pocketWindowMs = 22): LiveTimingVerdict {
  if (offsetMs < -pocketWindowMs) return 'rush';
  if (offsetMs > pocketWindowMs) return 'drag';
  return 'pocket';
}

export interface LiveNoteAttempt {
  matched: boolean;
  offsetMs?: number | null;
  centsError?: number | null;
}

export interface LiveSessionSummary {
  overallScore: number;
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
  pitchScore: number;
  timingScore: number;
  avgOffsetMs: number;
  pocketPct: number;
  tendency: 'rush' | 'drag' | 'tight';
  hitCount: number;
  totalNotes: number;
}

export function summarizeLiveSession(results: readonly LiveNoteAttempt[]): LiveSessionSummary {
  const totalNotes = results.length;
  if (!totalNotes) {
    return {
      overallScore: 0,
      grade: 'D',
      pitchScore: 0,
      timingScore: 0,
      avgOffsetMs: 0,
      pocketPct: 0,
      tendency: 'tight',
      hitCount: 0,
      totalNotes: 0,
    };
  }

  let hitCount = 0;
  let timingSum = 0;
  let timingCount = 0;
  let offsetSum = 0;
  let pocketCount = 0;

  for (const r of results) {
    if (r.matched) hitCount++;
    if (r.matched && typeof r.offsetMs === 'number' && Number.isFinite(r.offsetMs)) {
      const absMs = Math.abs(r.offsetMs);
      const tScore = absMs <= 22 ? 100 : Math.max(0, Math.round(100 - (absMs - 22) * 1.15));
      timingSum += tScore;
      timingCount++;
      offsetSum += r.offsetMs;
      if (absMs <= 22) pocketCount++;
    }
  }

  const pitchScore = Math.round((hitCount / totalNotes) * 100);
  const timingScore = timingCount > 0 ? Math.round(timingSum / timingCount) : pitchScore;
  const overallScore = timingCount > 0 ? Math.round(pitchScore * 0.55 + timingScore * 0.45) : pitchScore;
  const avgOffsetMs = timingCount > 0 ? Math.round((offsetSum / timingCount) * 10) / 10 : 0;
  const pocketPct = timingCount > 0 ? Math.round((pocketCount / totalNotes) * 100) : pitchScore;
  const tendency: 'rush' | 'drag' | 'tight' =
    avgOffsetMs < -12 ? 'rush' : avgOffsetMs > 12 ? 'drag' : 'tight';

  const grade: LiveSessionSummary['grade'] =
    overallScore >= 94 ? 'S' : overallScore >= 85 ? 'A' : overallScore >= 73 ? 'B' : overallScore >= 60 ? 'C' : 'D';

  return {
    overallScore,
    grade,
    pitchScore,
    timingScore,
    avgOffsetMs,
    pocketPct,
    tendency,
    hitCount,
    totalNotes,
  };
}
