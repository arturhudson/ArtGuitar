// ============================================================================
// ARTGUITAR 2.1 — Ultra-Lightweight WebAudio 4-Layer Guitar Looper Pedal Engine
//   - Quantized (2 / 4 / 8 / 16 bars locked to hardware WebAudio metronome)
//     OR Free-length (press to record, press again to seal seamless loop!)
//   - Automatic input latency trimming (`latencyMs`) + 5ms raised-cosine
//     edge crossfade eliminating loop clicks/pops
//   - Sample-locked Overdubs (up to 4 layers) with Mute / Solo / Volume / Undo
//   - Zero dry-input echo/feedback monitoring
//   - Native browser 16-bit PCM WAV exporter to save your loop as a Backing Track!
// ============================================================================

import { audioEngine } from './karplusEngine';

export type LooperPhase = 'idle' | 'countin' | 'recording' | 'playing' | 'overdubbing';

export interface LooperLayer {
  id: number;
  name: string;
  samples: Float32Array;
  sampleRate: number;
  volume: number;
  muted: boolean;
  solo: boolean;
  peaks: number[]; // 64 normalized amplitude buckets for mini waveform rendering
}

export interface LooperSnapshot {
  phase: LooperPhase;
  layers: LooperLayer[];
  loopDurationSec: number;
  progress: number; // 0..1 playhead inside loop
  currentBeat: number; // 1..4
  currentBar: number; // 1..N
  countBeat: number; // 1..4 during count-in
  liveRms: number;
}

/**
 * Pure DSP utility: trims `latencyMs` from the head of recorded PCM, fits cleanly
 * into `targetLen` samples, and applies a 5ms raised-cosine crossfade at both
 * ends to guarantee zero click/pop on loop wrap-around!
 */
export function trimAndCrossfadePcm(
  rawSamples: Float32Array,
  sampleRate: number,
  latencyMs = 25,
  targetLen?: number,
  crossfadeMs = 5
): Float32Array {
  if (!rawSamples.length) return new Float32Array(0);
  const trimSamples = Math.max(0, Math.min(rawSamples.length - 1, Math.round((latencyMs / 1000) * sampleRate)));
  const trimmed = rawSamples.subarray(trimSamples);
  const finalLen = targetLen && targetLen > 0 ? Math.max(128, Math.round(targetLen)) : Math.max(128, trimmed.length);

  const out = new Float32Array(finalLen);
  const copyLen = Math.min(trimmed.length, finalLen);
  out.set(trimmed.subarray(0, copyLen), 0);

  // Raised-cosine 5ms fade-in & fade-out for seamless click-free loop boundaries
  const fadeSamples = Math.min(Math.floor(finalLen / 4), Math.max(16, Math.round((crossfadeMs / 1000) * sampleRate)));
  for (let i = 0; i < fadeSamples; i++) {
    const gain = 0.5 * (1 - Math.cos((Math.PI * i) / fadeSamples));
    out[i] *= gain;
    out[finalLen - 1 - i] *= gain;
  }
  return out;
}

/**
 * Computes 64 normalized amplitude bars (0..1) for lightweight UI waveform strips.
 */
export function computePeaks(samples: Float32Array, buckets = 64): number[] {
  if (!samples.length) return new Array(buckets).fill(0);
  const step = Math.max(1, Math.floor(samples.length / buckets));
  const out: number[] = [];
  let globalMax = 0.01;
  for (let b = 0; b < buckets; b++) {
    const start = b * step;
    const end = Math.min(samples.length, start + step);
    let pk = 0;
    for (let i = start; i < end; i++) {
      const a = Math.abs(samples[i]);
      if (a > pk) pk = a;
    }
    if (pk > globalMax) globalMax = pk;
    out.push(pk);
  }
  return out.map((v) => Math.min(1, Math.round((v / globalMax) * 100) / 100));
}

/**
 * Mixes all active (non-muted, respecting solo) layers with gentle soft-clipping
 * and encodes a standard 16-bit PCM mono RIFF `.wav` byte array!
 */
export function mixLayersToWavBytes(
  layers: readonly { samples: Float32Array; volume: number; muted: boolean; solo?: boolean }[],
  sampleRate: number
): Uint8Array {
  const hasSolo = layers.some((l) => l.solo);
  const active = layers.filter((l) => (hasSolo ? Boolean(l.solo) : !l.muted));
  const maxLen = active.reduce((m, l) => Math.max(m, l.samples.length), 0);
  const numSamples = Math.max(1, maxLen);

  const mixed = new Float32Array(numSamples);
  for (const l of active) {
    const vol = l.volume ?? 1;
    const len = l.samples.length;
    if (!len) continue;
    for (let i = 0; i < numSamples; i++) {
      mixed[i] += l.samples[i % len] * vol;
    }
  }

  const dataBytes = numSamples * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);

  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  for (let i = 0; i < numSamples; i++) {
    // Gentle soft-clip avoids harsh digital clipping when stacking 3-4 layers
    const s = Math.tanh(mixed[i] * 0.95);
    view.setInt16(44 + i * 2, Math.max(-32768, Math.min(32767, Math.round(s * 32767))), true);
  }
  return new Uint8Array(buf);
}

export function uint8ToBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(bin);
}

export class GuitarLooperEngine {
  private phase: LooperPhase = 'idle';
  private layers: LooperLayer[] = [];
  private nextLayerId = 1;
  private loopDurationSec = 0;
  private loopOriginAudioSec = 0;

  private activeSources = new Map<number, { src: AudioBufferSourceNode; gain: GainNode }>();
  private stream: MediaStream | null = null;
  private procNode: ScriptProcessorNode | null = null;
  private muteSink: GainNode | null = null;
  private recChunks: Float32Array[] = [];
  private recArmed = false;
  private recStartAudioSec = 0;
  private recStopAudioSec = 0;
  private recOverdubPhaseOffsetSamples = 0;
  private recTargetSamples = 0;
  private recLatencyMs = 25;
  private recBpm = 100;

  private rafId: number | null = null;
  private liveRms = 0;
  private countStartSec = 0;
  private countBeat = 0;
  private currentBeat = 0;
  private currentBar = 1;

  private onUpdate: (snap: LooperSnapshot) => void;

  constructor(onUpdate: (snap: LooperSnapshot) => void) {
    this.onUpdate = onUpdate;
  }

  private emit() {
    let progress = 0;
    if (this.loopDurationSec > 0 && (this.phase === 'playing' || this.phase === 'overdubbing')) {
      try {
        const ac = audioEngine.getCtx();
        const elapsed = Math.max(0, ac.currentTime - this.loopOriginAudioSec);
        progress = (elapsed % this.loopDurationSec) / this.loopDurationSec;
      } catch {}
    } else if (this.phase === 'recording' && this.recTargetSamples > 0) {
      try {
        const ac = audioEngine.getCtx();
        const targetSec = this.recTargetSamples / ac.sampleRate;
        progress = Math.min(1, Math.max(0, (ac.currentTime - this.recStartAudioSec) / targetSec));
      } catch {}
    }

    this.onUpdate({
      phase: this.phase,
      layers: [...this.layers],
      loopDurationSec: this.loopDurationSec,
      progress,
      currentBeat: this.currentBeat,
      currentBar: this.currentBar,
      countBeat: this.countBeat,
      liveRms: this.liveRms,
    });
  }

  private stopMicCapture() {
    this.recArmed = false;
    try {
      this.procNode?.disconnect();
      this.muteSink?.disconnect();
    } catch {}
    this.procNode = null;
    this.muteSink = null;
    this.stream?.getTracks().forEach((tr) => tr.stop());
    this.stream = null;
  }

  private stopAllSources() {
    for (const { src, gain } of this.activeSources.values()) {
      try {
        src.stop();
        src.disconnect();
        gain.disconnect();
      } catch {}
    }
    this.activeSources.clear();
  }

  private startLoopPlayback(startWhenSec?: number) {
    if (!this.layers.length || this.loopDurationSec <= 0) return;
    this.stopAllSources();
    const ac = audioEngine.getCtx();
    const t0 = startWhenSec !== undefined ? Math.max(ac.currentTime, startWhenSec) : ac.currentTime + 0.03;
    this.loopOriginAudioSec = t0;

    for (const layer of this.layers) {
      this.attachLayerSource(layer, t0, 0);
    }
    this.applyMixerGains();
    this.ensureRaf();
  }

  private attachLayerSource(layer: LooperLayer, startAtSec: number, offsetSec: number) {
    const ac = audioEngine.getCtx();
    const buf = ac.createBuffer(1, layer.samples.length, layer.sampleRate);
    buf.getChannelData(0).set(layer.samples);
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = ac.createGain();
    src.connect(gain);
    gain.connect(ac.destination);
    src.start(startAtSec, offsetSec % Math.max(0.05, this.loopDurationSec));
    this.activeSources.set(layer.id, { src, gain });
  }

  private applyMixerGains() {
    const hasSolo = this.layers.some((l) => l.solo);
    for (const l of this.layers) {
      const node = this.activeSources.get(l.id);
      if (!node) continue;
      const audible = hasSolo ? l.solo : !l.muted;
      node.gain.gain.value = audible ? l.volume : 0;
    }
  }

  private ensureRaf() {
    if (this.rafId !== null) return;
    const step = () => {
      if (this.phase === 'idle') {
        this.rafId = null;
        return;
      }
      const ac = audioEngine.getCtx();
      const now = ac.currentTime;
      const qSec = 60 / Math.max(40, this.recBpm);

      if (this.phase === 'countin') {
        if (now >= this.recStartAudioSec) {
          this.phase = 'recording';
          this.recArmed = true;
          this.countBeat = 0;
        } else {
          this.countBeat = Math.min(4, Math.max(1, Math.floor((now - this.countStartSec) / qSec) + 1));
        }
      } else if (this.phase === 'recording') {
        const el = Math.max(0, now - this.recStartAudioSec);
        this.currentBeat = (Math.floor(el / qSec) % 4) + 1;
        this.currentBar = Math.floor(el / (qSec * 4)) + 1;
        if (this.recStopAudioSec > 0 && now >= this.recStopAudioSec) {
          this.finishCaptureAndLoop();
          return;
        }
      } else if (this.phase === 'overdubbing') {
        const el = Math.max(0, now - this.loopOriginAudioSec) % Math.max(0.1, this.loopDurationSec);
        this.currentBeat = (Math.floor(el / qSec) % 4) + 1;
        this.currentBar = Math.floor(el / (qSec * 4)) + 1;
        if (this.recStopAudioSec > 0 && now >= this.recStopAudioSec) {
          this.finishCaptureAndLoop();
          return;
        }
      } else if (this.phase === 'playing') {
        const el = Math.max(0, now - this.loopOriginAudioSec) % Math.max(0.1, this.loopDurationSec);
        this.currentBeat = (Math.floor(el / qSec) % 4) + 1;
        this.currentBar = Math.floor(el / (qSec * 4)) + 1;
      }

      this.emit();
      this.rafId = requestAnimationFrame(step);
    };
    this.rafId = requestAnimationFrame(step);
  }

  private async openCapturePipeline(deviceId: string) {
    const ac = audioEngine.getCtx();
    if (ac.state === 'suspended') await ac.resume();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    this.stream = stream;
    const src = ac.createMediaStreamSource(stream);
    const proc = ac.createScriptProcessor(2048, 1, 1);
    const sink = ac.createGain();
    sink.gain.value = 0; // ZERO dry echo back to speakers!

    proc.onaudioprocess = (ev) => {
      const ch = ev.inputBuffer.getChannelData(0);
      let sum = 0;
      for (let i = 0; i < ch.length; i++) sum += ch[i] * ch[i];
      this.liveRms = Math.sqrt(sum / ch.length);
      if (this.recArmed) {
        this.recChunks.push(new Float32Array(ch));
      }
    };

    src.connect(proc);
    proc.connect(sink);
    sink.connect(ac.destination);
    this.procNode = proc;
    this.muteSink = sink;
    return ac;
  }

  /**
   * Main Pedal Action:
   * - If idle & empty -> Start Count-In & Record Layer 1
   * - If recording (Free mode) -> Seal Layer 1 & immediately start looping!
   * - If playing -> Start Overdub Layer N (up to 4 layers)
   * - If overdubbing -> Seal Overdub immediately
   * - If idle & has layers -> Resume playback
   */
  async triggerPedal(opts: {
    bpm: number;
    bars: number; // 0 = Free mode, 2 | 4 | 8 | 16 = quantized bars
    deviceId: string;
    latencyMs: number;
    clickWhileRecording: boolean;
  }): Promise<{ ok: boolean; error?: string }> {
    if (this.phase === 'recording' || this.phase === 'overdubbing') {
      this.finishCaptureAndLoop();
      return { ok: true };
    }

    if (this.phase === 'countin') {
      this.stop();
      return { ok: true };
    }

    // Resume playback if paused with existing layers
    if (this.phase === 'idle' && this.layers.length > 0) {
      this.play();
      return { ok: true };
    }

    // Overdubbing on top of running loop (max 4 layers)
    if (this.phase === 'playing') {
      if (this.layers.length >= 4) {
        return { ok: false, error: 'Limite de 4 camadas atingido. Use Desfazer ou remova uma camada.' };
      }
      try {
        const ac = await this.openCapturePipeline(opts.deviceId);
        this.recChunks = [];
        this.recLatencyMs = opts.latencyMs;
        this.recTargetSamples = Math.round(this.loopDurationSec * ac.sampleRate);
        const elapsed = Math.max(0, ac.currentTime - this.loopOriginAudioSec) % this.loopDurationSec;
        this.recOverdubPhaseOffsetSamples = Math.round(elapsed * ac.sampleRate) % Math.max(1, this.recTargetSamples);
        this.recStartAudioSec = ac.currentTime;
        this.recStopAudioSec = ac.currentTime + this.loopDurationSec;
        this.recArmed = true;
        this.phase = 'overdubbing';
        this.ensureRaf();
        this.emit();
        return { ok: true };
      } catch {
        this.stopMicCapture();
        return { ok: false, error: 'Não foi possível acessar sua interface de áudio / microfone.' };
      }
    }

    // Fresh Layer 1 recording!
    try {
      const ac = await this.openCapturePipeline(opts.deviceId);
      this.recChunks = [];
      this.recBpm = Math.max(40, opts.bpm || 100);
      this.recLatencyMs = opts.latencyMs;
      this.recOverdubPhaseOffsetSamples = 0;

      const qSec = 60 / this.recBpm;
      const countStart = ac.currentTime + 0.08;
      const recStart = countStart + 4 * qSec;
      this.countStartSec = countStart;
      this.recStartAudioSec = recStart;

      // 4-beat hardware count-in
      for (let i = 0; i < 4; i++) {
        audioEngine.playClick(i === 0, false, countStart + i * qSec, 1.05);
      }

      if (opts.bars > 0) {
        const durSec = opts.bars * 4 * qSec;
        this.recTargetSamples = Math.round(durSec * ac.sampleRate);
        this.recStopAudioSec = recStart + durSec;
        if (opts.clickWhileRecording) {
          const totalBeats = opts.bars * 4;
          for (let b = 0; b < totalBeats; b++) {
            audioEngine.playClick(b % 4 === 0, false, recStart + b * qSec, 0.85);
          }
        }
      } else {
        // Free mode: no fixed stop time; user presses Space/Pedal again to close the loop!
        this.recTargetSamples = 0;
        this.recStopAudioSec = 0;
        if (opts.clickWhileRecording) {
          for (let b = 0; b < 64; b++) {
            audioEngine.playClick(b % 4 === 0, false, recStart + b * qSec, 0.8);
          }
        }
      }

      this.phase = 'countin';
      this.countBeat = 1;
      this.ensureRaf();
      this.emit();
      return { ok: true };
    } catch {
      this.stopMicCapture();
      return { ok: false, error: 'Não foi possível acessar sua interface de áudio / microfone.' };
    }
  }

  private finishCaptureAndLoop() {
    const wasOverdub = this.phase === 'overdubbing';
    const chunks = this.recChunks;
    this.recChunks = [];
    this.stopMicCapture();
    audioEngine.stopClicks();

    const ac = audioEngine.getCtx();
    const sr = ac.sampleRate;
    const totalLen = chunks.reduce((a, c) => a + c.length, 0);

    if (totalLen < sr * 0.25) {
      // Too short (< 250ms) — ignore accidental tap
      this.phase = this.layers.length > 0 ? 'playing' : 'idle';
      this.emit();
      return;
    }

    const flat = new Float32Array(totalLen);
    let off = 0;
    for (const c of chunks) {
      flat.set(c, off);
      off += c.length;
    }

    const targetLen = this.recTargetSamples > 0 ? this.recTargetSamples : undefined;
    let processed = trimAndCrossfadePcm(flat, sr, this.recLatencyMs, targetLen, 5);

    // If overdubbing mid-loop, circularly rotate samples back so index 0 aligns with Layer 1 beat 1!
    if (wasOverdub && this.recOverdubPhaseOffsetSamples > 0 && processed.length > 0) {
      const rotated = new Float32Array(processed.length);
      const shift = this.recOverdubPhaseOffsetSamples % processed.length;
      for (let i = 0; i < processed.length; i++) {
        rotated[(i + shift) % processed.length] = processed[i];
      }
      processed = rotated;
    }

    const layerId = this.nextLayerId++;
    const layer: LooperLayer = {
      id: layerId,
      name: this.layers.length === 0 ? 'Camada 1 (Base)' : `Overdub ${this.layers.length + 1}`,
      samples: processed,
      sampleRate: sr,
      volume: 0.9,
      muted: false,
      solo: false,
      peaks: computePeaks(processed, 64),
    };

    this.layers.push(layer);

    if (!wasOverdub) {
      this.loopDurationSec = processed.length / sr;
      this.phase = 'playing';
      this.startLoopPlayback();
    } else {
      const elapsed = Math.max(0, ac.currentTime - this.loopOriginAudioSec) % Math.max(0.1, this.loopDurationSec);
      this.attachLayerSource(layer, ac.currentTime + 0.01, elapsed);
      this.applyMixerGains();
      this.phase = 'playing';
    }

    this.emit();
  }

  play() {
    if (!this.layers.length) return;
    this.phase = 'playing';
    this.startLoopPlayback();
    this.emit();
  }

  stop() {
    this.stopMicCapture();
    this.stopAllSources();
    audioEngine.stopClicks();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.phase = 'idle';
    this.currentBeat = 0;
    this.countBeat = 0;
    this.liveRms = 0;
    this.emit();
  }

  undoLastLayer() {
    if (!this.layers.length) return;
    const removed = this.layers.pop()!;
    const node = this.activeSources.get(removed.id);
    if (node) {
      try {
        node.src.stop();
        node.src.disconnect();
        node.gain.disconnect();
      } catch {}
      this.activeSources.delete(removed.id);
    }
    if (!this.layers.length) {
      this.loopDurationSec = 0;
      this.stop();
    } else {
      this.applyMixerGains();
      this.emit();
    }
  }

  removeLayer(id: number) {
    this.layers = this.layers.filter((l) => l.id !== id);
    const node = this.activeSources.get(id);
    if (node) {
      try {
        node.src.stop();
        node.src.disconnect();
        node.gain.disconnect();
      } catch {}
      this.activeSources.delete(id);
    }
    if (!this.layers.length) {
      this.loopDurationSec = 0;
      this.stop();
    } else {
      this.applyMixerGains();
      this.emit();
    }
  }

  clearAll() {
    this.stop();
    this.layers = [];
    this.loopDurationSec = 0;
    this.emit();
  }

  setLayerVolume(id: number, vol: number) {
    const l = this.layers.find((x) => x.id === id);
    if (!l) return;
    l.volume = Math.max(0, Math.min(1.4, vol));
    this.applyMixerGains();
    this.emit();
  }

  toggleMute(id: number) {
    const l = this.layers.find((x) => x.id === id);
    if (!l) return;
    l.muted = !l.muted;
    this.applyMixerGains();
    this.emit();
  }

  toggleSolo(id: number) {
    const l = this.layers.find((x) => x.id === id);
    if (!l) return;
    l.solo = !l.solo;
    this.applyMixerGains();
    this.emit();
  }

  exportMixWavBase64(): { base64: string; durationSec: number } | null {
    if (!this.layers.length) return null;
    const sr = this.layers[0].sampleRate;
    const wavBytes = mixLayersToWavBytes(this.layers, sr);
    return {
      base64: uint8ToBase64(wavBytes),
      durationSec: this.loopDurationSec,
    };
  }
}
