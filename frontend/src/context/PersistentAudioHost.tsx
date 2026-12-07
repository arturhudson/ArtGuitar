// ============================================================================
// ARTGUITAR v4.0 — Persistent Global Audio Host
// Keeps Backing Track + 6-Stem Demucs Sync + 4-Layer Looper + Studio Drum
// Machine + Harmonic Drone ALIVE when switching across all 5 workspaces!
// ============================================================================

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Play, Pause, Square, Radio, Disc3, Drum, Layers } from 'lucide-react';
import {
  apiClient,
  type BackingTrackItem,
  type DetectedChordSegment,
} from '../api/client';
import { audioEngine } from '../audio/karplusEngine';
import { DRUM_GROOVES, drumMachine, type DrumGrooveId } from '../audio/drumMachineEngine';
import { GuitarLooperEngine, type LooperSnapshot } from '../audio/looperEngine';
import {
  acquireGuitarMediaStream,
  computePeakDb,
  describeMediaInputError,
  downsampleWaveform,
  LiveOnsetTracker,
  openLowLatencyPcmCapture,
  type ChannelMetersSnapshot,
  type InputChannelMode,
  type PcmCaptureHandle,
} from '../audio/liveSignalEngine';
import { analyzeGuitarFrame, GuitarPitchStabilizer, type GuitarFrameReading } from '../audio/pitchYin';
import { measureCalibrationLatencyMs, type CalibrationMeasurement } from '../audio/pcmOnsetAnalyzer';
import { mod12, SCALE_LIST, spellPitchClass, getScale, type PitchClass } from '../theory';
import { useStudioStore } from '../store/useStudioStore';
import type { BackingEqPreset, PersistentBackingControls } from '../features/fretboard/BackingTracksPanel';
import { formatAudioTime } from '../features/fretboard/BackingTracksPanel';
import type { LiveChordBar } from '../features/fretboard/ChordProgressionTrainer';

export interface StemItem {
  id: string;
  label: string;
  url: string;
  filename: string;
}

export interface PersistentStemControls {
  model: 'htdemucs_6s' | 'htdemucs';
  status: 'idle' | 'running' | 'done' | 'error';
  progress: number;
  device: string;
  gpuName: string;
  demucsReady: boolean;
  errorMsg: string;
  stems: StemItem[];
  mixerEnabled: boolean;
  isStemsLive: boolean;
  vols: Record<string, number>;
  muted: Record<string, boolean>;
  soloId: string | null;
  setModel: (m: 'htdemucs_6s' | 'htdemucs') => void;
  setMixerEnabled: (fn: boolean | ((v: boolean) => boolean)) => void;
  setVol: (id: string, v: number) => void;
  toggleMute: (id: string) => void;
  toggleSolo: (id: string) => void;
  toggleGuitarOff: () => void;
  startSeparation: () => Promise<void>;
}

export interface LiveOnsetEvent {
  sec: number;
  rms: number;
  midi: number;
  nonce: number;
}

export interface InputMeterState {
  rms: number;
  peakDb: number;
  clipping: boolean;
  wave: number[];
}

export type LiveCaptureMode = 'off' | 'worklet' | 'script_processor';

export interface PersistentAudioContextValue {
  bt: PersistentBackingControls;
  stems: PersistentStemControls;
  looper: GuitarLooperEngine | null;
  looperSnap: LooperSnapshot;
  pulseChordOnNeck: boolean;
  setPulseChordOnNeck: (v: boolean) => void;
  liveTrackChord: {
    idx: number;
    prev: DetectedChordSegment | null;
    current: DetectedChordSegment | null;
    next: DetectedChordSegment | null;
    progress: number;
  };
  editTrackChord: (segIndex: number, updatedSeg: DetectedChordSegment) => Promise<void>;
  liveChordState: {
    playing: boolean;
    current: LiveChordBar | null;
    next: LiveChordBar | null;
  };
  setLiveChordState: React.Dispatch<
    React.SetStateAction<{ playing: boolean; current: LiveChordBar | null; next: LiveChordBar | null }>
  >;
  // Persistent Studio Drum Machine
  drumOn: boolean;
  drumGroove: DrumGrooveId;
  drumBpm: number;
  drumVol: number;
  drumBeat: number;
  setDrumOn: (fn: boolean | ((v: boolean) => boolean)) => void;
  setDrumGroove: (g: DrumGrooveId) => void;
  setDrumBpm: (fn: number | ((v: number) => number)) => void;
  setDrumVol: (v: number) => void;
  // Phase 4: Smart Speed-Ramp A-B Loop
  speedRampEnabled: boolean;
  setSpeedRampEnabled: (v: boolean) => void;
  speedRampStep: number;
  setSpeedRampStep: (v: number) => void;
  speedRampEvery: number;
  setSpeedRampEvery: (v: number) => void;
  speedRampTarget: number;
  setSpeedRampTarget: (v: number) => void;
  speedRampLoopsDone: number;
  stopAllAudio: () => void;
  // Global Persistent Top Guitar Input (R3.1)
  liveInputEnabled: boolean;
  liveCaptureMode: LiveCaptureMode;
  toggleLiveInput: (deviceId?: string) => Promise<void>;
  ensureLiveInput: (deviceId?: string) => Promise<AudioContext | null>;
  livePitch: GuitarFrameReading | null;
  inputMeter: InputMeterState;
  lastOnset: LiveOnsetEvent | null;
  audioCtx: AudioContext | null;
  inputDevices: MediaDeviceInfo[];
  refreshInputDevices: () => Promise<void>;
  inputDeviceId: string;
  setInputDeviceId: (id: string) => void;
  noiseGate: number;
  setNoiseGate: (gate: number) => void;
  latencyCompMs: number;
  setLatencyCompMs: (ms: number) => void;
  inputChannelMode: InputChannelMode;
  setInputChannelMode: (mode: InputChannelMode) => void;
  inputGainDb: number;
  setInputGainDb: (db: number) => void;
  channelMeters: ChannelMetersSnapshot;
  calibratingLatency: boolean;
  runLatencyCalibration: () => Promise<CalibrationMeasurement>;
  liveInputError: string | null;
}

const PersistentAudioContext = createContext<PersistentAudioContextValue | null>(null);

export const usePersistentAudio = (): PersistentAudioContextValue => {
  const ctx = useContext(PersistentAudioContext);
  if (!ctx) {
    throw new Error('usePersistentAudio must be used inside <PersistentAudioHost>');
  }
  return ctx;
};

/** Safe optional hook for components tested standalone outside <PersistentAudioHost> */
export const useOptionalPersistentAudio = (): PersistentAudioContextValue | null => {
  return useContext(PersistentAudioContext);
};

interface PersistentAudioHostProps {
  children: React.ReactNode;
  onNotify: (msg: string) => void;
}

export const PersistentAudioHost: React.FC<PersistentAudioHostProps> = ({ children, onNotify }) => {
  const activeSpace = useStudioStore((s) => s.activeSpace);
  const pendingTrack = useStudioStore((s) => s.pendingTrack);
  const setRootPc = useStudioStore((s) => s.setRootPc);
  const setScaleId = useStudioStore((s) => s.setScaleId);
  const openStudioBand = useStudioStore((s) => s.openStudioBand);

  // ---- 1. Backing Track HTML5 Audio + 3-Band WebAudio EQ ----
  const btAudioRef = useRef<HTMLAudioElement | null>(null);
  const [btTrack, setBtTrack] = useState<BackingTrackItem | null>(null);
  const [btAnalyzing, setBtAnalyzing] = useState<boolean>(false);
  const [btPlaying, setBtPlaying] = useState<boolean>(false);
  const [pulseChordOnNeck, setPulseChordOnNeck] = useState<boolean>(true);
  const [btCurrentTime, setBtCurrentTime] = useState<number>(0);
  const [btDuration, setBtDuration] = useState<number>(0);
  const [btSpeed, setBtSpeed] = useState<number>(1);
  const [btVolume, setBtVolume] = useState<number>(0.85);
  const [btLoopA, setBtLoopA] = useState<number | null>(null);
  const [btLoopB, setBtLoopB] = useState<number | null>(null);
  const [btLoopEnabled, setBtLoopEnabled] = useState<boolean>(false);

  const [eqPreset, setEqPresetState] = useState<BackingEqPreset>('flat');
  const [eqLow, setEqLow] = useState<number>(0);
  const [eqMid, setEqMid] = useState<number>(0);
  const [eqHigh, setEqHigh] = useState<number>(0);
  const eqChainRef = useRef<{ low: BiquadFilterNode; mid: BiquadFilterNode; high: BiquadFilterNode } | null>(null);

  // ---- 2. Persistent 6-Stem Demucs Engine ----
  const [stemModel, setStemModel] = useState<'htdemucs_6s' | 'htdemucs'>('htdemucs_6s');
  const [stemStatus, setStemStatus] = useState<'idle' | 'running' | 'done' | 'error'>('idle');
  const [stemProgress, setStemProgress] = useState<number>(0);
  const [stemDevice, setStemDevice] = useState<string>('cuda');
  const [stemGpuName, setStemGpuName] = useState<string>('');
  const [demucsReady, setDemucsReady] = useState<boolean>(true);
  const [stemErrorMsg, setStemErrorMsg] = useState<string>('');
  const [stemsList, setStemsList] = useState<StemItem[]>([]);
  const [stemMixerEnabled, setStemMixerEnabled] = useState<boolean>(false);
  const [stemVols, setStemVols] = useState<Record<string, number>>({});
  const [stemMuted, setStemMuted] = useState<Record<string, boolean>>({});
  const [stemSoloId, setStemSoloId] = useState<string | null>(null);
  const stemAudioRefs = useRef<Record<string, HTMLAudioElement | null>>({});

  const isStemsLive = stemMixerEnabled && stemStatus === 'done' && stemsList.length > 0;

  // ---- 3. Persistent 4-Layer Looper ----
  const looperRef = useRef<GuitarLooperEngine | null>(null);
  const [looperSnap, setLooperSnap] = useState<LooperSnapshot>({
    phase: 'idle',
    layers: [],
    loopDurationSec: 0,
    progress: 0,
    currentBeat: 0,
    currentBar: 1,
    countBeat: 0,
    liveRms: 0,
  });

  // ---- 4. Persistent Live Chord Trainer state ----
  const [liveChordState, setLiveChordState] = useState<{
    playing: boolean;
    current: LiveChordBar | null;
    next: LiveChordBar | null;
  }>({ playing: false, current: null, next: null });

  // ---- 5. Persistent Studio Drum Machine ----
  const [drumOn, setDrumOn] = useState<boolean>(false);
  const [drumGroove, setDrumGroove] = useState<DrumGrooveId>('rock_44');
  const [drumBpm, setDrumBpm] = useState<number>(112);
  const [drumVol, setDrumVol] = useState<number>(0.8);
  const [drumBeat, setDrumBeat] = useState<number>(-1);

  // ---- 6. Phase 4: Smart Speed-Ramp A-B Loop ----
  const [speedRampEnabled, setSpeedRampEnabledState] = useState<boolean>(false);
  const [speedRampStep, setSpeedRampStep] = useState<number>(0.05);
  const [speedRampEvery, setSpeedRampEvery] = useState<number>(2);
  const [speedRampTarget, setSpeedRampTarget] = useState<number>(1.0);
  const [speedRampLoopsDone, setSpeedRampLoopsDone] = useState<number>(0);
  const speedRampCountRef = useRef<number>(0);
  const lastWrapAtRef = useRef<number>(0);
  const setSpeedRampEnabled = (v: boolean) => {
    speedRampCountRef.current = 0;
    setSpeedRampLoopsDone(0);
    setSpeedRampEnabledState(v);
  };

  // ---- 7. Global Persistent Guitar Input (R3.1) ----
  const [liveInputEnabled, setLiveInputEnabled] = useState<boolean>(false);
  const [liveCaptureMode, setLiveCaptureMode] = useState<LiveCaptureMode>('off');
  const [livePitch, setLivePitch] = useState<GuitarFrameReading | null>(null);
  const [inputMeter, setInputMeter] = useState<InputMeterState>(() => ({
    rms: 0,
    peakDb: -60,
    clipping: false,
    wave: new Array(64).fill(0),
  }));
  const [lastOnset, setLastOnset] = useState<LiveOnsetEvent | null>(null);
  const [audioCtx, setAudioCtx] = useState<AudioContext | null>(null);
  const [inputDevices, setInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [inputDeviceId, setInputDeviceIdState] = useState<string>(() => {
    if (typeof localStorage === 'undefined') return '';
    return localStorage.getItem('artguitar_input_device') ?? '';
  });
  const [noiseGate, setNoiseGateState] = useState<number>(() => {
    if (typeof localStorage === 'undefined') return 0.012;
    const raw = Number(localStorage.getItem('artguitar_noise_gate'));
    return Number.isFinite(raw) && raw >= 0.002 && raw <= 0.1 ? raw : 0.012;
  });
  const [latencyCompMs, setLatencyCompMsState] = useState<number>(() => {
    if (typeof localStorage === 'undefined') return 28;
    const raw = Number(localStorage.getItem('artguitar_latency_ms'));
    return Number.isFinite(raw) && raw >= 0 && raw <= 200 ? raw : 28;
  });
  const [inputChannelMode, setInputChannelModeState] = useState<InputChannelMode>(() => {
    if (typeof localStorage === 'undefined') return 'auto';
    const raw = localStorage.getItem('artguitar_input_channel');
    return raw === 'auto' || raw === 'ch0' || raw === 'ch1' || raw === 'mono' ? raw : 'auto';
  });
  const [inputGainDb, setInputGainDbState] = useState<number>(() => {
    if (typeof localStorage === 'undefined') return 0;
    const raw = Number(localStorage.getItem('artguitar_input_gain_db'));
    return Number.isFinite(raw) && raw >= -6 && raw <= 24 ? raw : 0;
  });
  const [channelMeters, setChannelMeters] = useState<ChannelMetersSnapshot>({
    ch0Db: -60,
    ch1Db: -60,
    activeChannel: 0,
  });
  const [calibratingLatency, setCalibratingLatency] = useState<boolean>(false);
  const [liveInputError, setLiveInputError] = useState<string | null>(null);

  const liveStreamRef = useRef<MediaStream | null>(null);
  const liveCaptureRef = useRef<PcmCaptureHandle | null>(null);
  const liveRingRef = useRef<Float32Array>(new Float32Array(4096));
  const liveWaveRef = useRef<number[]>(new Array(64).fill(0));
  const liveRafRef = useRef<number | null>(null);
  const liveOnsetNonceRef = useRef<number>(0);
  const pitchStabilizerRef = useRef<GuitarPitchStabilizer>(new GuitarPitchStabilizer());
  const onsetTrackerRef = useRef<LiveOnsetTracker>(new LiveOnsetTracker());
  const calCaptureRef = useRef<{ active: boolean; chunks: Float32Array[]; totalSamples: number }>({
    active: false,
    chunks: [],
    totalSamples: 0,
  });
  const noiseGateRef = useRef<number>(noiseGate);
  noiseGateRef.current = noiseGate;
  const latencyCompMsRef = useRef<number>(latencyCompMs);
  latencyCompMsRef.current = latencyCompMs;
  const inputChannelModeRef = useRef<InputChannelMode>(inputChannelMode);
  inputChannelModeRef.current = inputChannelMode;
  const inputGainDbRef = useRef<number>(inputGainDb);
  inputGainDbRef.current = inputGainDb;
  const inputDeviceIdRef = useRef<string>(inputDeviceId);
  inputDeviceIdRef.current = inputDeviceId;

  const setNoiseGate = useCallback((gate: number) => {
    const clean = Math.max(0.002, Math.min(0.1, gate));
    setNoiseGateState(clean);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem('artguitar_noise_gate', String(clean));
      } catch {}
    }
  }, []);

  const setLatencyCompMs = useCallback((ms: number) => {
    const clean = Math.max(0, Math.min(200, Math.round(ms)));
    setLatencyCompMsState(clean);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem('artguitar_latency_ms', String(clean));
      } catch {}
    }
  }, []);

  const setInputChannelMode = useCallback((mode: InputChannelMode) => {
    setInputChannelModeState(mode);
    inputChannelModeRef.current = mode;
    liveCaptureRef.current?.setChannelMode(mode);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem('artguitar_input_channel', mode);
      } catch {}
    }
  }, []);

  const setInputGainDb = useCallback((db: number) => {
    const clean = Math.max(-6, Math.min(24, Math.round(db)));
    setInputGainDbState(clean);
    inputGainDbRef.current = clean;
    liveCaptureRef.current?.setInputGainDb(clean);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem('artguitar_input_gain_db', String(clean));
      } catch {}
    }
  }, []);

  const refreshInputDevices = useCallback(async () => {
    try {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
      const list = await navigator.mediaDevices.enumerateDevices();
      setInputDevices(list.filter((d) => d.kind === 'audioinput'));
    } catch {}
  }, []);

  const stopLiveInput = useCallback(() => {
    if (liveRafRef.current !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(liveRafRef.current);
    }
    liveRafRef.current = null;
    try {
      liveCaptureRef.current?.stop();
    } catch {}
    liveCaptureRef.current = null;
    try {
      liveStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    } catch {}
    liveStreamRef.current = null;
    setLiveInputEnabled(false);
    setLiveCaptureMode('off');
    setLivePitch(null);
    setInputMeter({ rms: 0, peakDb: -60, clipping: false, wave: new Array(64).fill(0) });
  }, []);

  const ensureLiveInput = useCallback(
    async (deviceOverride?: string): Promise<AudioContext | null> => {
      const targetDevice = deviceOverride !== undefined ? deviceOverride : inputDeviceIdRef.current;
      if (liveStreamRef.current && liveCaptureRef.current && deviceOverride === undefined) {
        try {
          const ac = audioEngine.getCtx();
          if (ac.state === 'suspended') await ac.resume();
          setAudioCtx(ac);
          return ac;
        } catch {
          return null;
        }
      }

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        const msg = 'Entrada de áudio indisponível neste ambiente.';
        setLiveInputError(msg);
        onNotify(msg);
        return null;
      }

      if (liveStreamRef.current) {
        stopLiveInput();
      }

      try {
        setLiveInputError(null);
        const ac = audioEngine.getCtx();
        if (ac.state === 'suspended') await ac.resume();
        setAudioCtx(ac);

        const stream = await acquireGuitarMediaStream({
          deviceId: targetDevice,
          onStaleDeviceCleared: () => {
            setInputDeviceIdState('');
            inputDeviceIdRef.current = '';
            if (typeof localStorage !== 'undefined') {
              try {
                localStorage.removeItem('artguitar_input_device');
              } catch {}
            }
          },
        });
        liveStreamRef.current = stream;
        void refreshInputDevices();

        liveRingRef.current = new Float32Array(4096);
        pitchStabilizerRef.current.reset();
        onsetTrackerRef.current.reset();

        const handle = await openLowLatencyPcmCapture(
          ac,
          stream,
          (chunk) => {
            const ring = liveRingRef.current;
            if (chunk.length >= ring.length) {
              ring.set(chunk.subarray(chunk.length - ring.length));
            } else {
              ring.copyWithin(0, chunk.length);
              ring.set(chunk, ring.length - chunk.length);
            }
            liveWaveRef.current = downsampleWaveform(ring, 64);

            if (calCaptureRef.current.active) {
              const copy = new Float32Array(chunk.length);
              copy.set(chunk);
              calCaptureRef.current.chunks.push(copy);
              calCaptureRef.current.totalSamples += copy.length;
            }

            const emission = onsetTrackerRef.current.processChunk(
              chunk,
              ring,
              ac.sampleRate,
              ac.currentTime,
              noiseGateRef.current,
              latencyCompMsRef.current
            );
            if (emission) {
              const nonce = ++liveOnsetNonceRef.current;
              setLastOnset({
                sec: emission.sec,
                rms: emission.rms,
                midi: emission.midi,
                nonce,
              });
            }
          },
          {
            channelMode: inputChannelModeRef.current,
            inputGainDb: inputGainDbRef.current,
            onChannelMeters: (m) => setChannelMeters(m),
          }
        );

        liveCaptureRef.current = handle;
        setLiveCaptureMode(handle.mode);
        setLiveInputEnabled(true);
        onNotify(
          `Guitarra conectada (${handle.mode === 'worklet' ? 'AudioWorklet 2-Canais' : 'PCM Baixa Latência'})!`
        );

        const tick = () => {
          if (!liveStreamRef.current) return;
          try {
            const ring = liveRingRef.current;
            const stats = computePeakDb(ring);
            setInputMeter({
              rms: stats.rms,
              peakDb: stats.peakDb,
              clipping: stats.clipping,
              wave: liveWaveRef.current,
            });
            const rawReading = analyzeGuitarFrame(ring, ac.sampleRate, noiseGateRef.current);
            const stabilized = pitchStabilizerRef.current.push(rawReading);
            setLivePitch(stabilized);
          } catch {}
          if (typeof requestAnimationFrame !== 'undefined') {
            liveRafRef.current = requestAnimationFrame(tick);
          }
        };
        tick();
        return ac;
      } catch (err) {
        stopLiveInput();
        void refreshInputDevices();
        const msg = describeMediaInputError(err);
        setLiveInputError(msg);
        onNotify(msg);
        return null;
      }
    },
    [onNotify, refreshInputDevices, stopLiveInput]
  );

  const toggleLiveInput = useCallback(
    async (deviceId?: string) => {
      if (liveStreamRef.current && (deviceId === undefined || deviceId === inputDeviceIdRef.current)) {
        stopLiveInput();
        onNotify('Entrada global de guitarra desligada.');
        return;
      }
      if (deviceId !== undefined) {
        setInputDeviceIdState(deviceId);
        if (typeof localStorage !== 'undefined') {
          try {
            localStorage.setItem('artguitar_input_device', deviceId);
          } catch {}
        }
      }
      await ensureLiveInput(deviceId);
    },
    [ensureLiveInput, onNotify, stopLiveInput]
  );

  const setInputDeviceId = useCallback(
    (id: string) => {
      setInputDeviceIdState(id);
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem('artguitar_input_device', id);
        } catch {}
      }
      if (liveStreamRef.current) {
        void ensureLiveInput(id);
      }
    },
    [ensureLiveInput]
  );

  useEffect(() => {
    void refreshInputDevices();
    return () => {
      stopLiveInput();
    };
  }, [refreshInputDevices, stopLiveInput]);

  useEffect(() => {
    const eng = new GuitarLooperEngine((snap) => setLooperSnap(snap));
    looperRef.current = eng;
    return () => {
      eng.stop();
      drumMachine.stop();
      looperRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!drumOn) {
      drumMachine.stop();
      setDrumBeat(-1);
      return;
    }
    drumMachine.start(drumGroove, drumBpm, drumVol, (beatInBar) => {
      setDrumBeat(beatInBar - 1);
    });
    return () => drumMachine.stop();
  }, [drumOn, drumGroove, drumBpm, drumVol]);

  const ensureBackingEq = () => {
    if (eqChainRef.current) return eqChainRef.current;
    const el = btAudioRef.current;
    if (!el) return null;
    try {
      const ac = audioEngine.getCtx();
      const src = ac.createMediaElementSource(el);
      const low = ac.createBiquadFilter();
      low.type = 'lowshelf';
      low.frequency.value = 120;
      const mid = ac.createBiquadFilter();
      mid.type = 'peaking';
      mid.frequency.value = 1400;
      mid.Q.value = 1.1;
      const high = ac.createBiquadFilter();
      high.type = 'highshelf';
      high.frequency.value = 6000;
      src.connect(low);
      low.connect(mid);
      mid.connect(high);
      high.connect(ac.destination);
      eqChainRef.current = { low, mid, high };
      return eqChainRef.current;
    } catch {
      return null;
    }
  };

  useEffect(() => {
    if (eqLow === 0 && eqMid === 0 && eqHigh === 0 && !eqChainRef.current) return;
    const eq = ensureBackingEq();
    if (!eq) return;
    const now = audioEngine.getCtx().currentTime;
    eq.low.gain.setTargetAtTime(eqLow, now, 0.02);
    eq.mid.gain.setTargetAtTime(eqMid, now, 0.02);
    eq.high.gain.setTargetAtTime(eqHigh, now, 0.02);
  }, [eqLow, eqMid, eqHigh]);

  useEffect(() => {
    const el = btAudioRef.current;
    if (!el) return;
    el.playbackRate = btSpeed;
    const anyEl = el as HTMLAudioElement & { preservesPitch?: boolean; webkitPreservesPitch?: boolean };
    if ('preservesPitch' in anyEl) anyEl.preservesPitch = true;
    if ('webkitPreservesPitch' in anyEl) anyEl.webkitPreservesPitch = true;
  }, [btSpeed, btTrack?.track_key]);

  useEffect(() => {
    if (btAudioRef.current) {
      btAudioRef.current.volume = btVolume;
      btAudioRef.current.muted = isStemsLive;
    }
  }, [btVolume, isStemsLive]);

  // High-precision A-B loop monitor + Smart Speed-Ramp
  useEffect(() => {
    speedRampCountRef.current = 0;
    setSpeedRampLoopsDone(0);
  }, [btTrack?.track_key]);

  useEffect(() => {
    if (!btPlaying || !btLoopEnabled || btLoopA === null || btLoopB === null || btLoopB <= btLoopA) return;
    let id = 0;
    const check = () => {
      const el = btAudioRef.current;
      if (el && el.currentTime >= btLoopB) {
        const now = performance.now();
        el.currentTime = btLoopA;
        if (now - lastWrapAtRef.current > 250) {
          lastWrapAtRef.current = now;
          if (speedRampEnabled) {
            speedRampCountRef.current += 1;
            const cnt = speedRampCountRef.current;
            setSpeedRampLoopsDone(cnt);
            if (cnt % Math.max(1, speedRampEvery) === 0 && btSpeed < speedRampTarget - 0.005) {
              const nextSpeed = Math.min(speedRampTarget, Math.round((btSpeed + speedRampStep) * 100) / 100);
              setBtSpeed(nextSpeed);
              onNotify(`Speed-Ramp A–B: subiu para ${Math.round(nextSpeed * 100)}%!`);
            }
          }
        }
      }
      id = requestAnimationFrame(check);
    };
    id = requestAnimationFrame(check);
    return () => cancelAnimationFrame(id);
  }, [btPlaying, btLoopEnabled, btLoopA, btLoopB, speedRampEnabled, speedRampEvery, speedRampStep, speedRampTarget, btSpeed]);

  // Global Studio Keyboard Shortcuts (Shift+Space panic stop; Space / [ / ] / L inside Estúdio & Banda)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tgt = e.target as HTMLElement | null;
      if (
        tgt &&
        (tgt.tagName === 'INPUT' ||
          tgt.tagName === 'TEXTAREA' ||
          tgt.tagName === 'SELECT' ||
          tgt.isContentEditable)
      ) {
        return;
      }

      if (e.shiftKey && e.code === 'Space') {
        e.preventDefault();
        stopAllAudio();
        onNotify('Áudio pausado (Stop Geral Shift+Espaço).');
        return;
      }

      if (activeSpace !== 'studio_band' || !btTrack) return;

      if (e.code === 'Space' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        bt.togglePlay();
      } else if (e.key === '[') {
        const cur = btAudioRef.current?.currentTime ?? 0;
        setBtLoopA(cur);
        onNotify(`Loop A marcado em ${formatAudioTime(cur)}`);
      } else if (e.key === ']') {
        const cur = btAudioRef.current?.currentTime ?? 0;
        setBtLoopB(cur);
        if (btLoopA !== null && cur > btLoopA) setBtLoopEnabled(true);
        onNotify(`Loop B marcado em ${formatAudioTime(cur)}`);
      } else if (e.code === 'KeyL' && btLoopA !== null && btLoopB !== null && btLoopB > btLoopA) {
        setBtLoopEnabled((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSpace, btTrack, btLoopA, btLoopB]);

  // Poll stem status when track or model changes
  useEffect(() => {
    const tk = btTrack?.track_key ?? null;
    if (!tk) {
      setStemStatus('idle');
      setStemsList([]);
      setStemMixerEnabled(false);
      return;
    }
    let cancelled = false;
    let pollId: number | null = null;
    const check = async () => {
      const res = await apiClient.getStemStatus(tk, stemModel);
      if (cancelled || !res) return;
      setDemucsReady(Boolean(res.demucs_ready));
      setStemDevice(res.device || (res.cuda_available ? 'cuda' : 'cpu'));
      setStemGpuName(res.gpu_name || '');
      setStemStatus(res.status);
      setStemProgress(res.progress_pct || 0);
      setStemErrorMsg(res.error || '');
      setStemsList(res.stems && res.stems.length > 0 ? res.stems : []);
      if (res.status === 'running') {
        pollId = window.setTimeout(check, 1500);
      }
    };
    check();
    return () => {
      cancelled = true;
      if (pollId) window.clearTimeout(pollId);
    };
  }, [btTrack?.track_key, stemModel]);

  // Sync stem volumes & mute/solo
  useEffect(() => {
    for (const st of stemsList) {
      const el = stemAudioRefs.current[st.id];
      if (!el) continue;
      const isMuted = Boolean(stemMuted[st.id]) || (stemSoloId !== null && stemSoloId !== st.id);
      const chVol = stemVols[st.id] ?? 1.0;
      el.muted = !isStemsLive || isMuted;
      el.volume = Math.max(0, Math.min(1, chVol * btVolume));
    }
  }, [stemsList, stemVols, stemMuted, stemSoloId, btVolume, isStemsLive]);

  // Sync stem playback state & drift <= 40ms
  useEffect(() => {
    if (!isStemsLive) {
      for (const st of stemsList) {
        const el = stemAudioRefs.current[st.id];
        if (el && !el.paused) el.pause();
      }
      return;
    }
    for (const st of stemsList) {
      const el = stemAudioRefs.current[st.id];
      if (!el) continue;
      if (Math.abs(el.playbackRate - btSpeed) > 0.005) el.playbackRate = btSpeed;
      if (Math.abs(el.currentTime - btCurrentTime) > 0.04) {
        try {
          el.currentTime = btCurrentTime;
        } catch {}
      }
      if (btPlaying && el.paused) el.play().catch(() => {});
      else if (!btPlaying && !el.paused) el.pause();
    }
  }, [isStemsLive, btPlaying, btCurrentTime, btSpeed, btLoopA, btLoopB, btLoopEnabled, stemsList]);

  const applyTrackKeyToGlobal = (rpc: PitchClass, scId?: string, silent = false) => {
    const cleanRoot = mod12(rpc);
    const validScale = scId && SCALE_LIST.some((s) => s.id === scId) ? scId : undefined;
    setRootPc(cleanRoot);
    if (validScale) setScaleId(validScale);
    if (!silent) {
      onNotify(
        `Contexto musical sincronizado para ${spellPitchClass(cleanRoot, false)}${
          validScale ? ` (${getScale(validScale).shortName})` : ''
        }!`
      );
    }
  };

  const runTrackAudioAnalysis = async (tr: BackingTrackItem, force = false) => {
    setBtAnalyzing(true);
    const res = await apiClient.analyzeBackingTrack(tr.track_key, force);
    setBtAnalyzing(false);
    if (res?.ok && res.root_pc !== undefined) {
      const updated: BackingTrackItem = {
        ...tr,
        root_pc: res.root_pc,
        scale_id: res.scale_id || tr.scale_id,
        bpm: res.bpm || tr.bpm,
        waveform: res.waveform?.length ? res.waveform : tr.waveform,
        candidates: res.candidates?.length ? res.candidates : tr.candidates,
        chords: res.chords?.length ? res.chords : tr.chords,
        progressions: res.progressions?.length ? res.progressions : tr.progressions,
        chord_stats: res.chord_stats?.length ? res.chord_stats : tr.chord_stats,
        analyzed: true,
      };
      setBtTrack((cur) => (cur?.track_key === tr.track_key ? updated : cur));
      applyTrackKeyToGlobal(mod12(updated.root_pc!), updated.scale_id || undefined, true);
      const lbl =
        res.label ||
        `${spellPitchClass(mod12(updated.root_pc!), false)} ${updated.scale_id ? getScale(updated.scale_id).shortName : ''}`;
      onNotify(
        `Áudio analisado: ${lbl}${res.confidence ? ` (${res.confidence}%)` : ''}${updated.bpm ? ` • ${updated.bpm} BPM` : ''}`
      );
    } else if (res?.error) {
      onNotify(res.error);
    }
  };

  const bt: PersistentBackingControls = {
    track: btTrack,
    analyzing: btAnalyzing,
    playing: btPlaying,
    currentTime: btCurrentTime,
    duration: btDuration,
    speed: btSpeed,
    volume: btVolume,
    loopA: btLoopA,
    loopB: btLoopB,
    loopEnabled: btLoopEnabled,
    eqPreset,
    eqLow,
    eqMid,
    eqHigh,
    selectTrack: (tr, autoPlay = true) => {
      setBtTrack(tr);
      setBtCurrentTime(0);
      setBtDuration(0);
      const hasSavedLoop = tr.loop_a !== null && tr.loop_b !== null && tr.loop_b > tr.loop_a;
      setBtLoopA(hasSavedLoop ? tr.loop_a : null);
      setBtLoopB(hasSavedLoop ? tr.loop_b : null);
      setBtLoopEnabled(Boolean(hasSavedLoop));

      if (tr.root_pc !== null && tr.root_pc !== undefined) {
        applyTrackKeyToGlobal(mod12(tr.root_pc), tr.scale_id || undefined, true);
      }
      if (!tr.analyzed && !tr.is_drum_loop) {
        runTrackAudioAnalysis(tr, false);
      }

      window.setTimeout(() => {
        const el = btAudioRef.current;
        if (!el) return;
        el.src = tr.audio_url;
        el.playbackRate = btSpeed;
        el.volume = btVolume;
        el.load();
        if (autoPlay) el.play().catch(() => {});
      }, 20);
    },
    analyzeCurrentTrack: async (force = true) => {
      if (!btTrack) return;
      await runTrackAudioAnalysis(btTrack, force);
    },
    togglePlay: () => {
      const el = btAudioRef.current;
      if (!el || !btTrack) return;
      if (el.paused) {
        if (!el.src) el.src = btTrack.audio_url;
        el.play().catch(() => {});
      } else {
        el.pause();
      }
    },
    seek: (sec) => {
      const el = btAudioRef.current;
      if (!el) return;
      el.currentTime = Math.max(0, sec);
      setBtCurrentTime(el.currentTime);
    },
    setSpeed: (s) => setBtSpeed(s),
    setVolume: (v) => setBtVolume(v),
    setLoopA: (sec) => setBtLoopA(sec),
    setLoopB: (sec) => setBtLoopB(sec),
    setLoopEnabled: (on) => setBtLoopEnabled(on),
    clearLoop: () => {
      setBtLoopA(null);
      setBtLoopB(null);
      setBtLoopEnabled(false);
    },
    setEqPreset: (p) => {
      setEqPresetState(p);
      if (p === 'flat') {
        setEqLow(0);
        setEqMid(0);
        setEqHigh(0);
      } else if (p === 'guitar_cut') {
        setEqLow(2);
        setEqMid(-7);
        setEqHigh(-2);
      } else if (p === 'bass_drums') {
        setEqLow(5);
        setEqMid(-4);
        setEqHigh(3);
      } else if (p === 'bright') {
        setEqLow(0);
        setEqMid(1);
        setEqHigh(5);
      }
    },
    setEqBands: (bands) => {
      if (bands.low !== undefined) setEqLow(bands.low);
      if (bands.mid !== undefined) setEqMid(bands.mid);
      if (bands.high !== undefined) setEqHigh(bands.high);
    },
  };

  // Auto-load deep-linked track (e.g. from Repertoire Projects)
  useEffect(() => {
    if (!pendingTrack?.trackKey) return;
    let cancelled = false;
    const kind = pendingTrack.trackKey.startsWith('user:') ? 'uploads' : 'all';
    apiClient.listBackingTracks({ kind, limit: 1200 }).then((res) => {
      if (cancelled || !res?.tracks) return;
      const found = res.tracks.find((t) => t.track_key === pendingTrack.trackKey);
      if (found) {
        bt.selectTrack(found, false);
        if (pendingTrack.speed && pendingTrack.speed > 0.3 && pendingTrack.speed <= 1.5) {
          setBtSpeed(pendingTrack.speed);
        }
        if (
          pendingTrack.loopA !== null &&
          pendingTrack.loopA !== undefined &&
          pendingTrack.loopB !== null &&
          pendingTrack.loopB !== undefined &&
          pendingTrack.loopB > pendingTrack.loopA
        ) {
          setBtLoopA(pendingTrack.loopA);
          setBtLoopB(pendingTrack.loopB);
          setBtLoopEnabled(true);
        }
        onNotify(
          `Backing Track pronta: ${found.title}${pendingTrack.speed ? ` (${Math.round(pendingTrack.speed * 100)}%)` : ''}`
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [pendingTrack?.trackKey, pendingTrack?.nonce]);

  const liveTrackChord = useMemo(() => {
    const list = btTrack?.chords ?? [];
    if (list.length > 0) {
      let idx = list.findIndex((c) => btCurrentTime >= c.start && btCurrentTime < c.end);
      if (idx < 0) {
        const nextIdx = list.findIndex((c) => c.start > btCurrentTime);
        idx = nextIdx >= 0 ? Math.max(0, nextIdx - 1) : list.length - 1;
      }
      const current = list[idx] ?? null;
      const prev = idx > 0 ? list[idx - 1] : null;
      const next = idx + 1 < list.length ? list[idx + 1] : null;
      const segDur = current ? Math.max(0.1, current.end - current.start) : 1;
      const progress = current ? Math.min(1, Math.max(0, (btCurrentTime - current.start) / segDur)) : 0;
      return { idx, prev, current, next, progress };
    }
    return { idx: -1, prev: null, current: null, next: null, progress: 0 };
  }, [btTrack?.chords, btCurrentTime]);

  const editTrackChord = async (segIndex: number, updatedSeg: DetectedChordSegment) => {
    if (!btTrack?.chords) return;
    const nextChords = btTrack.chords.map((c, i) => (i === segIndex ? updatedSeg : c));
    setBtTrack({ ...btTrack, chords: nextChords });
    await apiClient.updateBackingTrackMeta({
      track_key: btTrack.track_key,
      chords: nextChords,
    });
    onNotify(`Acorde atualizado para ${updatedSeg.chord}!`);
  };

  const stems: PersistentStemControls = {
    model: stemModel,
    status: stemStatus,
    progress: stemProgress,
    device: stemDevice,
    gpuName: stemGpuName,
    demucsReady,
    errorMsg: stemErrorMsg,
    stems: stemsList,
    mixerEnabled: stemMixerEnabled,
    isStemsLive,
    vols: stemVols,
    muted: stemMuted,
    soloId: stemSoloId,
    setModel: setStemModel,
    setMixerEnabled: setStemMixerEnabled,
    setVol: (id, v) => setStemVols((prev) => ({ ...prev, [id]: v })),
    toggleMute: (id) => {
      setStemSoloId(null);
      setStemMuted((prev) => ({ ...prev, [id]: !prev[id] }));
    },
    toggleSolo: (id) => setStemSoloId((prev) => (prev === id ? null : id)),
    toggleGuitarOff: () => {
      setStemMixerEnabled(true);
      setStemSoloId(null);
      const hasGuitar = stemsList.some((s) => s.id === 'guitar');
      const targetId = hasGuitar ? 'guitar' : 'other';
      setStemMuted((prev) => ({ ...prev, [targetId]: !prev[targetId] }));
    },
    startSeparation: async () => {
      const tk = btTrack?.track_key;
      if (!tk) return;
      setStemStatus('running');
      setStemProgress(5);
      setStemErrorMsg('');
      const res = await apiClient.startStemSeparation(tk, stemModel, false);
      if (!res?.ok) {
        setStemStatus('error');
        setStemErrorMsg(res?.error || 'Falha ao iniciar separação de stems.');
        return;
      }
      onNotify(`Separando "${btTrack?.title}" com ${stemModel} (${stemDevice.toUpperCase()})...`);
      const poll = async () => {
        const st = await apiClient.getStemStatus(tk, stemModel);
        if (!st) return;
        setStemStatus(st.status);
        setStemProgress(st.progress_pct || 0);
        setStemErrorMsg(st.error || '');
        if (st.stems?.length) setStemsList(st.stems);
        if (st.status === 'running') {
          window.setTimeout(poll, 1500);
        } else if (st.status === 'done') {
          setStemMixerEnabled(true);
          onNotify(`Stems prontos para "${btTrack?.title}"! Mixer ativado.`);
        }
      };
      window.setTimeout(poll, 1200);
    },
  };

  const stopAllAudio = () => {
    if (btAudioRef.current && !btAudioRef.current.paused) btAudioRef.current.pause();
    setBtPlaying(false);
    setDrumOn(false);
    drumMachine.stop();
    if (looperSnap.phase === 'playing') looperRef.current?.stop();
  };

  const value: PersistentAudioContextValue = {
    bt,
    stems,
    looper: looperRef.current,
    looperSnap,
    pulseChordOnNeck,
    setPulseChordOnNeck,
    liveTrackChord,
    editTrackChord,
    liveChordState,
    setLiveChordState,
    drumOn,
    drumGroove,
    drumBpm,
    drumVol,
    drumBeat,
    setDrumOn,
    setDrumGroove,
    setDrumBpm,
    setDrumVol,
    speedRampEnabled,
    setSpeedRampEnabled,
    speedRampStep,
    setSpeedRampStep,
    speedRampEvery,
    setSpeedRampEvery,
    speedRampTarget,
    setSpeedRampTarget,
    speedRampLoopsDone,
    stopAllAudio,
    liveInputEnabled,
    liveCaptureMode,
    toggleLiveInput,
    ensureLiveInput,
    livePitch,
    inputMeter,
    lastOnset,
    audioCtx,
    inputDevices,
    refreshInputDevices,
    inputDeviceId,
    setInputDeviceId,
    noiseGate,
    setNoiseGate,
    latencyCompMs,
    setLatencyCompMs,
    inputChannelMode,
    setInputChannelMode,
    inputGainDb,
    setInputGainDb,
    channelMeters,
    calibratingLatency,
    runLatencyCalibration: async (): Promise<CalibrationMeasurement> => {
      const ac = await ensureLiveInput();
      if (!ac) {
        return {
          ok: false,
          latencyMs: latencyCompMsRef.current,
          detectedClicks: 0,
          perClickMs: [],
          spreadMs: 0,
          message: 'Plugue sua guitarra antes de calibrar a latência.',
        };
      }
      setCalibratingLatency(true);
      calCaptureRef.current = { active: true, chunks: [], totalSamples: 0 };
      const clickTimesMs = [450, 1050, 1650, 2250];
      const baseTime = ac.currentTime;
      for (const cms of clickTimesMs) {
        const when = baseTime + cms / 1000;
        try {
          const osc = ac.createOscillator();
          const g = ac.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(1400, when);
          g.gain.setValueAtTime(0.001, when);
          g.gain.exponentialRampToValueAtTime(0.28, when + 0.004);
          g.gain.exponentialRampToValueAtTime(0.0001, when + 0.045);
          osc.connect(g);
          g.connect(ac.destination);
          osc.start(when);
          osc.stop(when + 0.05);
        } catch {}
      }
      await new Promise((r) => window.setTimeout(r, 2750));
      calCaptureRef.current.active = false;
      const total = calCaptureRef.current.totalSamples;
      const merged = new Float32Array(total);
      let off = 0;
      for (const ch of calCaptureRef.current.chunks) {
        merged.set(ch, off);
        off += ch.length;
      }
      calCaptureRef.current.chunks = [];
      const res = measureCalibrationLatencyMs(merged, ac.sampleRate, clickTimesMs, noiseGateRef.current, 0);
      setCalibratingLatency(false);
      if (res.ok) {
        setLatencyCompMs(res.latencyMs);
      }
      onNotify(res.message);
      return res;
    },
    liveInputError,
  };

  const showMiniBar =
    activeSpace !== 'studio_band' &&
    (btPlaying || drumOn || looperSnap.phase === 'playing' || looperSnap.phase === 'recording');

  return (
    <PersistentAudioContext.Provider value={value}>
      {/* Persistent Backing Track <audio> element */}
      <audio
        ref={btAudioRef}
        crossOrigin="anonymous"
        preload="auto"
        onPlay={() => setBtPlaying(true)}
        onPause={() => setBtPlaying(false)}
        onEnded={() => setBtPlaying(false)}
        onLoadedMetadata={() => {
          if (btAudioRef.current) setBtDuration(btAudioRef.current.duration || 0);
        }}
        onTimeUpdate={() => {
          if (btAudioRef.current) setBtCurrentTime(btAudioRef.current.currentTime || 0);
        }}
        style={{ display: 'none' }}
      />

      {/* Persistent Stem <audio> elements (never cut across workspaces!) */}
      {stemsList.map((st) => (
        <audio
          key={st.url}
          ref={(el) => {
            stemAudioRefs.current[st.id] = el;
          }}
          src={st.url}
          preload="auto"
          style={{ display: 'none' }}
        />
      ))}

      {/* Persistent Global OLED Mini-Transport Bar when audio plays outside Estúdio & Banda */}
      {showMiniBar && (
        <div className="mini-transport-bar" style={{ marginInline: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 12 }}>
            <span className="led-dot on" />
            <span className="pill pill-emerald" style={{ fontSize: 9.5 }}>ÁUDIO PERSISTENTE ATIVO</span>
            {btTrack && btPlaying && (
              <span className="mono">
                <Disc3 size={12} style={{ verticalAlign: -2, marginRight: 4, color: 'var(--accent)' }} />
                <strong>{btTrack.title}</strong> ({formatAudioTime(btCurrentTime)} / {formatAudioTime(btDuration)} • {Math.round(btSpeed * 100)}%)
                {isStemsLive && <span style={{ color: 'var(--emerald)', marginLeft: 6 }}>[Stems ON]</span>}
              </span>
            )}
            {drumOn && (
              <span className="mono">
                <Drum size={12} style={{ verticalAlign: -2, marginRight: 4, color: 'var(--amber)' }} />
                <strong>{DRUM_GROOVES.find((g) => g.id === drumGroove)?.shortLabel}</strong> ({drumBpm} BPM)
              </span>
            )}
            {(looperSnap.phase === 'playing' || looperSnap.phase === 'recording') && (
              <span className="mono">
                <Layers size={12} style={{ verticalAlign: -2, marginRight: 4, color: 'var(--emerald)' }} />
                Looper ({looperSnap.layers.length} camadas)
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            {btTrack && (
              <button type="button" className="btn btn-sm" onClick={() => bt.togglePlay()}>
                {btPlaying ? <Pause size={12} /> : <Play size={12} />} {btPlaying ? 'Pausar Track' : 'Retomar'}
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm btn-blue"
              onClick={() => openStudioBand({ subTab: btPlaying ? 'backing' : drumOn ? 'drums' : 'looper' })}
            >
              <Radio size={12} /> Abrir Estúdio &amp; Banda
            </button>
            <button type="button" className="btn btn-sm btn-rose" onClick={stopAllAudio}>
              <Square size={12} /> Parar Tudo
            </button>
          </div>
        </div>
      )}

      {children}
    </PersistentAudioContext.Provider>
  );
};
