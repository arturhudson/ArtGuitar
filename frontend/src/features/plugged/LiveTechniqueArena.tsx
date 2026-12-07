// ============================================================================
// ARTGUITAR v4.0 — Neural DSP Live Plugged Technique Arena
// 8 Pure Technique Families x 3 Levels x 12 Keys with:
//   - AudioWorklet Low-Latency Live Signal Bar (Oscilloscope, Input dB/CLIP, OLED Note & Cents)
//   - Wait Mode Ao Vivo (advances note-by-note only on true guitar pitch match)
//   - Live Groove Mode (WebAudio Click + Rush / Pocket / Drag LED + Direct Save)
//   - 1-Click Maestro 5ms PCM Audit, Audio Demo & Estúdio TAB Export
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Square,
  Award,
  FileMusic,
  Volume2,
  Target,
  Activity,
  SlidersHorizontal,
  Save,
} from 'lucide-react';
import {
  CALIBRATION_EXERCISES,
} from '../../audio/performanceEvaluator';
import { audioEngine } from '../../audio/karplusEngine';
import {
  computeLiveTimingVerdict,
  matchLiveNoteHit,
  summarizeLiveSession,
  type LiveNoteAttempt,
  type LiveSessionSummary,
  type LiveTimingVerdict,
} from '../../audio/liveSignalEngine';
import {
  PT_NOTE_LABELS,
  TECHNIQUE_FAMILIES,
  TUNINGS,
  buildTechniqueExerciseSpec,
  exerciseToEvaluatorPayload,
  exerciseToStudioPayload,
  getDrillsForFamily,
  getFretMidi,
  mod12,
  spellPitchClass,
  type DrillLevel,
  type PitchClass,
  type TechniqueFamily,
} from '../../theory';
import {
  InteractiveFretboard,
  computeLiveDegreeLabel,
  type FretboardDot,
} from '../../components/Fretboard/InteractiveFretboard';
import { TabStrip } from '../../components/Tab/TabStrip';
import { TimingHighwayCanvas, type TimingHighwayNote } from './TimingHighwayCanvas';
import { apiClient, type StudioScorePayload } from '../../api/client';
import { useStudioStore } from '../../store/useStudioStore';
import { useOptionalPersistentAudio } from '../../context/PersistentAudioHost';
import type { EvaluateTargetPayload } from '../practice/PerformanceEvaluatorModal';

export interface LiveTechniqueArenaProps {
  onLaunchEvaluator: (target: EvaluateTargetPayload) => void;
  onSendToStudio: (score: StudioScorePayload) => void;
  onTakeSaved: () => void;
  onNotify: (msg: string) => void;
}

const LEVEL_LABELS: { id: DrillLevel; label: string }[] = [
  { id: 'foundation', label: '1. Fundação' },
  { id: 'intermediate', label: '2. Intermediário' },
  { id: 'advanced', label: '3. Extremo' },
];

export const LiveTechniqueArena: React.FC<LiveTechniqueArenaProps> = ({
  onLaunchEvaluator,
  onSendToStudio,
  onTakeSaved,
  onNotify,
}) => {
  const rootPc = useStudioStore((s) => s.rootPc);
  const scaleId = useStudioStore((s) => s.scaleId);
  const wood = useStudioStore((s) => s.wood);
  const leftHanded = useStudioStore((s) => s.leftHanded);
  const selectedFamily = useStudioStore((s) => s.selectedTechniqueFamily);
  const setSelectedFamily = useStudioStore((s) => s.setSelectedTechniqueFamily);
  const setStoreRootPc = useStudioStore((s) => s.setRootPc);

  const [level, setLevel] = useState<DrillLevel>('foundation');
  const [bpm, setBpm] = useState<number>(80);
  const [showCalibration, setShowCalibration] = useState<boolean>(false);

  // Global persistent guitar input state
  const persistent = useOptionalPersistentAudio();
  const devices = persistent?.inputDevices ?? [];
  const deviceId = persistent?.inputDeviceId ?? '';
  const setDeviceId = persistent?.setInputDeviceId ?? (() => {});
  const gate = persistent?.noiseGate ?? 0.012;
  const setGate = persistent?.setNoiseGate ?? (() => {});
  const latencyCompMs = persistent?.latencyCompMs ?? 28;
  const setLatencyCompMs = persistent?.setLatencyCompMs ?? (() => {});
  const liveOn = persistent?.liveInputEnabled ?? false;
  const captureMode = persistent?.liveCaptureMode ?? 'off';
  const inputMeter = persistent?.inputMeter ?? {
    rms: 0,
    peakDb: -60,
    clipping: false,
    wave: new Array(64).fill(0),
  };
  const peakDb = inputMeter.peakDb;
  const clipping = inputMeter.clipping;
  const pitch = persistent?.livePitch ?? null;
  const lastOnset = persistent?.lastOnset ?? null;

  // Execution state ('idle' | 'wait' | 'groove' | 'demo')
  const [runMode, setRunMode] = useState<'idle' | 'wait' | 'groove' | 'demo'>('idle');
  const [cursorIdx, setCursorIdx] = useState<number>(-1);
  const [highwayActiveIdx, setHighwayActiveIdx] = useState<number>(-1);
  const [timingVerdict, setTimingVerdict] = useState<LiveTimingVerdict | null>(null);
  const [lastOffsetMs, setLastOffsetMs] = useState<number | null>(null);
  const [sessionSummary, setSessionSummary] = useState<LiveSessionSummary | null>(null);
  const [savingTake, setSavingTake] = useState<boolean>(false);

  // Canvas & runner refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const grooveRafRef = useRef<number | null>(null);
  const demoTimersRef = useRef<number[]>([]);

  // Live Wait / Groove runner refs
  const runModeRef = useRef(runMode);
  runModeRef.current = runMode;
  const cursorIdxRef = useRef(cursorIdx);
  cursorIdxRef.current = cursorIdx;
  const waitCooldownUntilRef = useRef<number>(0);
  const waitStartedMsRef = useRef<number>(0);
  const waitAttemptsRef = useRef<LiveNoteAttempt[]>([]);

  const grooveTimelineRef = useRef<{ expectedSec: number; midi: number }[]>([]);
  const grooveRecordedRef = useRef<Map<number, LiveNoteAttempt>>(new Map());
  const lastGrooveOnsetNonceRef = useRef<number>(0);
  const acStartSecRef = useRef<number>(0);

  const familyDrills = useMemo(() => getDrillsForFamily(selectedFamily), [selectedFamily]);
  const activeDrill = useMemo(
    () => familyDrills.find((d) => d.level === level) ?? familyDrills[0],
    [familyDrills, level]
  );

  useEffect(() => {
    if (activeDrill) setBpm(activeDrill.defaultBpm);
    stopExecution();
  }, [activeDrill?.drillId]);

  const spec = useMemo(
    () =>
      buildTechniqueExerciseSpec({
        drillId: activeDrill?.drillId ?? 'spider_1234',
        rootPc,
        scaleId,
        bpm,
        tuning: TUNINGS.standard,
      }),
    [activeDrill?.drillId, rootPc, scaleId, bpm]
  );

  const expectedNotes = useMemo(() => {
    return spec.beats.map((b, idx) => {
      const primary = b.notes[0] ?? { s: 1, f: 0 };
      const midi = getFretMidi(TUNINGS.standard, primary.s - 1, primary.f);
      return {
        idx,
        s: primary.s - 1,
        f: primary.f,
        midi,
        noteName: spellPitchClass(mod12(midi), false),
        dur: b.dur || '8',
      };
    });
  }, [spec]);

  const expectedNotesRef = useRef(expectedNotes);
  expectedNotesRef.current = expectedNotes;

  const highwayNotes = useMemo<TimingHighwayNote[]>(() => {
    const durQuarters = (d: string) =>
      d === '1' ? 4 : d === '2' ? 2 : d === '4' ? 1 : d === '16' ? 0.25 : 0.5;
    let accQ = 0;
    return expectedNotes.map((n) => {
      const qLen = durQuarters(n.dur);
      const out: TimingHighwayNote = {
        index: n.idx,
        s: n.s,
        f: n.f,
        midi: n.midi,
        noteName: n.noteName,
        quarterOffset: accQ,
        quarterLen: qLen,
      };
      accQ += qLen;
      return out;
    });
  }, [expectedNotes]);

  useEffect(() => {
    return () => {
      stopExecution();
    };
  }, []);

  const drawOscilloscope = (samples: number[]) => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext?.('2d');
    if (!ctx) return;
    const w = cv.width;
    const h = cv.height;
    ctx.fillStyle = '#080b0f';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    samples.forEach((v, i) => {
      const x = (i / Math.max(1, samples.length - 1)) * w;
      const y = h / 2 - v * (h * 0.44);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  };

  useEffect(() => {
    drawOscilloscope(inputMeter.wave);
  }, [inputMeter.wave]);

  const stopExecution = () => {
    demoTimersRef.current.forEach((t) => window.clearTimeout(t));
    demoTimersRef.current = [];
    if (grooveRafRef.current !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(grooveRafRef.current);
    }
    grooveRafRef.current = null;
    audioEngine.stopSequence();
    audioEngine.stopClicks();
    setRunMode('idle');
    setCursorIdx(-1);
  };

  // Live Wait Mode evaluation driven by global PersistentAudioHost pitch
  useEffect(() => {
    if (runMode !== 'wait' || !pitch || expectedNotesRef.current.length === 0) return;
    const idx = cursorIdxRef.current;
    const nowPerf = performance.now();
    if (idx < 0 || idx >= expectedNotesRef.current.length || nowPerf < waitCooldownUntilRef.current) {
      return;
    }
    const target = expectedNotesRef.current[idx];
    if (matchLiveNoteHit(target.midi, pitch.midi, pitch.cents, 42)) {
      waitAttemptsRef.current.push({
        matched: true,
        centsError: pitch.cents,
      });
      const nextIdx = idx + 1;
      waitCooldownUntilRef.current = nowPerf + 185;
      if (nextIdx >= expectedNotesRef.current.length) {
        const summary = summarizeLiveSession(waitAttemptsRef.current);
        setSessionSummary(summary);
        setRunMode('idle');
        setCursorIdx(-1);
        onNotify(`Wait Mode concluído: ${summary.overallScore}% (${summary.hitCount}/${summary.totalNotes} notas)!`);
      } else {
        setCursorIdx(nextIdx);
      }
    }
  }, [runMode, pitch, onNotify]);

  // Live Groove Mode onset evaluation driven by PersistentAudioHost lastOnset
  useEffect(() => {
    if (runMode !== 'groove' || !lastOnset || lastOnset.nonce === lastGrooveOnsetNonceRef.current) return;
    lastGrooveOnsetNonceRef.current = lastOnset.nonce;

    const timeline = grooveTimelineRef.current;
    if (!timeline.length) return;

    const adjSec = lastOnset.sec - latencyCompMs / 1000;
    let bestIdx = -1;
    let bestAbs = Infinity;
    for (let i = 0; i < timeline.length; i++) {
      const diff = Math.abs(adjSec - timeline[i].expectedSec);
      if (diff < bestAbs && diff < 0.28) {
        bestAbs = diff;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0 && !grooveRecordedRef.current.has(bestIdx)) {
      const target = timeline[bestIdx];
      const offMs = Math.round((adjSec - target.expectedSec) * 1000);
      const detectedMidi = pitch?.midi ?? (lastOnset.midi >= 0 ? lastOnset.midi : target.midi);
      const detectedCents = pitch?.cents ?? 0;
      const matched = matchLiveNoteHit(target.midi, detectedMidi, detectedCents, 48);
      grooveRecordedRef.current.set(bestIdx, { matched, offsetMs: offMs });
      setLastOffsetMs(offMs);
      setTimingVerdict(computeLiveTimingVerdict(offMs, 22));
    }
  }, [runMode, lastOnset, latencyCompMs, pitch]);

  // Live Groove Mode visual cursor + completion check
  useEffect(() => {
    if (runMode !== 'groove') return;
    const ac = persistent?.audioCtx ?? audioEngine.getCtx();
    let cancelled = false;
    const step = () => {
      if (cancelled || runModeRef.current !== 'groove') return;
      const timeline = grooveTimelineRef.current;
      if (timeline.length > 0) {
        const elapsed = ac.currentTime - acStartSecRef.current;
        let active = -1;
        for (let i = 0; i < timeline.length; i++) {
          if (ac.currentTime >= timeline[i].expectedSec - 0.04) active = i;
        }
        setCursorIdx(active);

        const lastExpected = timeline[timeline.length - 1].expectedSec;
        if (ac.currentTime >= lastExpected + 0.48 && elapsed > 0) {
          const attempts: LiveNoteAttempt[] = timeline.map(
            (_, i) => grooveRecordedRef.current.get(i) ?? { matched: false }
          );
          const summary = summarizeLiveSession(attempts);
          setSessionSummary(summary);
          audioEngine.stopClicks();
          setRunMode('idle');
          setCursorIdx(-1);
          onNotify(`Groove Ao Vivo concluído: ${summary.overallScore}% • Pocket ${summary.pocketPct}%!`);
          return;
        }
      }
      if (typeof requestAnimationFrame !== 'undefined') {
        grooveRafRef.current = requestAnimationFrame(step);
      }
    };
    if (typeof requestAnimationFrame !== 'undefined') {
      grooveRafRef.current = requestAnimationFrame(step);
    }
    return () => {
      cancelled = true;
      if (grooveRafRef.current !== null && typeof cancelAnimationFrame !== 'undefined') {
        cancelAnimationFrame(grooveRafRef.current);
      }
      grooveRafRef.current = null;
    };
  }, [runMode, persistent?.audioCtx, onNotify]);

  const toggleLiveCapture = () => {
    if (liveOn) {
      stopExecution();
    }
    void persistent?.toggleLiveInput();
  };

  const startWaitMode = async () => {
    stopExecution();
    const ac = persistent?.ensureLiveInput ? await persistent.ensureLiveInput() : null;
    if (!ac) return;
    waitAttemptsRef.current = [];
    waitStartedMsRef.current = performance.now();
    waitCooldownUntilRef.current = performance.now() + 200;
    setSessionSummary(null);
    setTimingVerdict(null);
    setLastOffsetMs(null);
    setCursorIdx(0);
    setRunMode('wait');
    onNotify('Modo Espera ativo! Toque a nota destacada para avançar.');
  };

  const startGrooveMode = async () => {
    stopExecution();
    const ac = persistent?.ensureLiveInput ? await persistent.ensureLiveInput() : null;
    if (!ac) return;

    const qSec = 60 / Math.max(40, bpm);
    const durQuarters = (d: string) => (d === '1' ? 4 : d === '2' ? 2 : d === '4' ? 1 : d === '16' ? 0.25 : 0.5);
    const countStart = ac.currentTime + 0.08;
    const grooveOrigin = countStart + 4 * qSec;

    for (let i = 0; i < 4; i++) {
      audioEngine.playClick(i === 0, false, countStart + i * qSec, 1.05);
    }

    let accQ = 0;
    const tl: { expectedSec: number; midi: number }[] = expectedNotes.map((n) => {
      const sec = grooveOrigin + accQ * qSec;
      accQ += durQuarters(n.dur);
      return { expectedSec: sec, midi: n.midi };
    });

    const totalBeats = Math.ceil(accQ) + 1;
    for (let b = 0; b < totalBeats; b++) {
      audioEngine.playClick(b % 4 === 0, false, grooveOrigin + b * qSec, 0.92);
    }

    grooveTimelineRef.current = tl;
    grooveRecordedRef.current = new Map();
    acStartSecRef.current = grooveOrigin;
    lastGrooveOnsetNonceRef.current = lastOnset?.nonce ?? 0;
    setSessionSummary(null);
    setTimingVerdict(null);
    setLastOffsetMs(null);
    setCursorIdx(-1);
    setRunMode('groove');
    onNotify(`Groove Ao Vivo (${bpm} BPM): 4 cliques de contagem e toque junto!`);
  };

  const playDemo = () => {
    if (runMode === 'demo') {
      stopExecution();
      return;
    }
    stopExecution();
    const qMs = 60000 / Math.max(40, bpm);
    const durMs = (d: string) => (d === '1' ? qMs * 4 : d === '2' ? qMs * 2 : d === '4' ? qMs : d === '16' ? qMs * 0.25 : qMs * 0.5);
    setRunMode('demo');
    let elapsed = 0;
    const timers: number[] = [];
    expectedNotes.forEach((n, idx) => {
      const len = durMs(n.dur);
      timers.push(
        window.setTimeout(() => {
          setCursorIdx(idx);
          audioEngine.playNote(n.midi, Math.max(0.18, (len / 1000) * 0.9), 0.35);
        }, elapsed)
      );
      elapsed += len;
    });
    timers.push(
      window.setTimeout(() => {
        setRunMode('idle');
        setCursorIdx(-1);
      }, elapsed + 120)
    );
    demoTimersRef.current = timers;
  };

  const handleSaveSessionTake = async () => {
    if (!sessionSummary) return;
    setSavingTake(true);
    const res = await apiClient.saveTake({
      item_key: spec.id,
      title: spec.title,
      category: 'custom',
      bpm: spec.bpm,
      overall_score: sessionSummary.overallScore,
      grade: sessionSummary.grade,
      pitch_score: sessionSummary.pitchScore,
      timing_score: sessionSummary.timingScore,
      avg_offset_ms: sessionSummary.avgOffsetMs,
      tendency: sessionSummary.tendency,
      weakest_bar: 1,
      technique_family: spec.techniqueFamily,
    });
    setSavingTake(false);
    if (res?.ok) {
      onTakeSaved();
      onNotify(`Take salvo nas Métricas de Maestria (${sessionSummary.overallScore}% @ ${spec.bpm} BPM)!`);
    } else {
      onNotify('Erro ao salvar take no banco local.');
    }
  };

  // Fretboard dots from exercise + active note highlight
  const fretboardData = useMemo(() => {
    const map = new Map<string, FretboardDot>();
    for (const n of expectedNotes) {
      const k = `${n.s}_${n.f}`;
      if (!map.has(k)) {
        const isRoot = mod12(n.midi) === rootPc;
        map.set(k, {
          s: n.s,
          f: n.f,
          label: n.noteName,
          role: isRoot ? 'root' : 'scale',
        });
      }
    }
    const activeKeys = new Set<string>();
    const activeIdx = highwayActiveIdx >= 0 ? highwayActiveIdx : cursorIdx;
    if (activeIdx >= 0 && activeIdx < expectedNotes.length) {
      const cur = expectedNotes[activeIdx];
      const k = `${cur.s}_${cur.f}`;
      activeKeys.add(k);
      map.set(k, {
        s: cur.s,
        f: cur.f,
        label: cur.noteName,
        role: 'active',
        pulse: true,
      });
    }
    return { dots: Array.from(map.values()), activeKeys };
  }, [expectedNotes, cursorIdx, highwayActiveIdx, rootPc]);

  const meterPct = Math.max(0, Math.min(100, Math.round(((peakDb + 60) / 60) * 100)));
  const centsOffsetPct = pitch ? Math.max(4, Math.min(96, 50 + pitch.cents)) : 50;
  const activeFamSpec = TECHNIQUE_FAMILIES.find((f) => f.id === selectedFamily) ?? TECHNIQUE_FAMILIES[0];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* NEURAL DSP HARDWARE LIVE SIGNAL BAR */}
      <div className="oled-display" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${liveOn ? 'btn-emerald' : 'btn-primary'}`}
              onClick={toggleLiveCapture}
            >
              {liveOn ? <MicOff size={14} /> : <Mic size={14} />}
              {liveOn ? 'Desligar Guitarra' : 'Ligar Guitarra (Ao Vivo)'}
            </button>

            <span className="pill mono" style={{ fontSize: 10 }}>
              ENGINE: {captureMode === 'worklet' ? 'AUDIOWORKLET' : captureMode === 'script_processor' ? 'PCM FALLBACK' : 'STANDBY'}
            </span>

            {devices.length > 0 && (
              <select
                className="select mono"
                style={{ maxWidth: 220, fontSize: 11, padding: '4px 8px' }}
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value)}
                aria-label="Selecionar entrada de áudio"
              >
                <option value="">Entrada Padrão do Sistema</option>
                {devices.map((d, i) => (
                  <option key={d.deviceId || i} value={d.deviceId}>
                    {d.label || `Entrada Audio ${i + 1}`}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', fontSize: 11 }}>
            <label className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              Gate:
              <input
                type="range"
                min={0.005}
                max={0.05}
                step={0.002}
                value={gate}
                onChange={(e) => setGate(Number(e.target.value))}
                style={{ width: 70 }}
              />
              <span>{gate.toFixed(3)}</span>
            </label>

            <label className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              Latência:
              <input
                type="number"
                className="input mono"
                min={0}
                max={200}
                value={latencyCompMs}
                onChange={(e) => setLatencyCompMs(Math.max(0, Math.min(200, Number(e.target.value) || 0)))}
                style={{ width: 52, padding: '2px 5px', fontSize: 11 }}
              />
              ms
            </label>
          </div>
        </div>

        {/* Live Meters Grid: Input dB + Oscilloscope + OLED Note + Cents + Timing LED */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 10, alignItems: 'center' }}>
          {/* Input dB + Clip */}
          <div style={{ background: 'rgba(0,0,0,0.28)', padding: '8px 10px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.06)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10.5, marginBottom: 4 }}>
              <span className="mono" style={{ color: 'var(--text-muted)' }}>NÍVEL DE ENTRADA</span>
              <span
                className="mono"
                style={{
                  fontWeight: 800,
                  color: clipping ? '#fb7185' : peakDb > -24 ? '#2dd4bf' : 'var(--text-muted)',
                }}
              >
                {clipping ? 'CLIP!' : `${peakDb} dB`}
              </span>
            </div>
            <div style={{ height: 8, borderRadius: 4, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${meterPct}%`,
                  height: '100%',
                  background: clipping
                    ? '#fb7185'
                    : meterPct > 78
                    ? '#f59e0b'
                    : 'linear-gradient(90deg, #22d3ee, #2dd4bf)',
                  transition: 'width 0.06s linear',
                }}
              />
            </div>
          </div>

          {/* Oscilloscope */}
          <div style={{ background: '#080b0f', padding: 4, borderRadius: 8, border: '1px solid rgba(255,255,255,0.08)' }}>
            <canvas ref={canvasRef} width={220} height={36} style={{ width: '100%', height: 34, display: 'block' }} />
          </div>

          {/* Detected Note + Cents Gauge */}
          <div style={{ background: 'rgba(0,0,0,0.28)', padding: '6px 10px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.06)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span className="mono" style={{ fontSize: 17, fontWeight: 900, color: pitch ? 'var(--blue)' : 'var(--text-muted)' }}>
                {pitch ? `${pitch.noteName}${pitch.octave}` : '--'}
              </span>
              <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                {pitch ? `${Math.round(pitch.frequency * 10) / 10} Hz (${pitch.cents >= 0 ? '+' : ''}${pitch.cents}¢)` : 'Aguardando sinal'}
              </span>
            </div>
            <div style={{ position: 'relative', height: 7, borderRadius: 4, background: 'rgba(255,255,255,0.08)', marginTop: 4 }}>
              <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 2, background: '#2dd4bf', transform: 'translateX(-50%)' }} />
              <div
                style={{
                  position: 'absolute',
                  left: `${centsOffsetPct}%`,
                  top: -2,
                  width: 8,
                  height: 11,
                  borderRadius: 3,
                  background: pitch && Math.abs(pitch.cents) <= 12 ? '#2dd4bf' : '#f59e0b',
                  transform: 'translateX(-50%)',
                }}
              />
            </div>
          </div>

          {/* Live Groove Rush/Pocket/Drag LED */}
          <div style={{ background: 'rgba(0,0,0,0.28)', padding: '7px 10px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.06)' }}>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 700 }} className="mono">
              VEREDITO RÍTMICO AO VIVO
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 3 }}>
              <span
                className="mono"
                style={{
                  fontSize: 13,
                  fontWeight: 900,
                  color:
                    timingVerdict === 'pocket'
                      ? '#2dd4bf'
                      : timingVerdict === 'rush'
                      ? '#38bdf8'
                      : timingVerdict === 'drag'
                      ? '#f59e0b'
                      : 'var(--text-muted)',
                }}
              >
                {timingVerdict === 'pocket'
                  ? '● NO POCKET'
                  : timingVerdict === 'rush'
                  ? '◀ RUSH (ADIANTADO)'
                  : timingVerdict === 'drag'
                  ? '▶ DRAG (ATRASADO)'
                  : 'PRONTO'}
              </span>
              <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {lastOffsetMs !== null ? `${lastOffsetMs >= 0 ? '+' : ''}${lastOffsetMs}ms` : '-- ms'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 8-FAMILY TECHNIQUE BROWSER + 12 KEYS + LEVEL + BPM */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {TECHNIQUE_FAMILIES.map((fam) => {
              const active = fam.id === selectedFamily;
              return (
                <button
                  key={fam.id}
                  type="button"
                  className={`btn btn-sm ${active ? 'btn-primary' : ''}`}
                  onClick={() => setSelectedFamily(fam.id as TechniqueFamily)}
                >
                  {fam.shortLabel}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            className={`btn btn-sm ${showCalibration ? 'btn-blue' : ''}`}
            onClick={() => setShowCalibration((v) => !v)}
          >
            <SlidersHorizontal size={12} /> Calibração Rápida
          </button>
        </div>

        {showCalibration && (
          <div className="card-subtle" style={{ padding: 10, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
            {CALIBRATION_EXERCISES.map((cal) => (
              <div key={cal.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cal.title}</div>
                  <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{cal.bpm} BPM • {cal.beats.length} notas</div>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() =>
                    onLaunchEvaluator({
                      itemKey: `cal:${cal.id}`,
                      title: cal.title,
                      category: 'custom',
                      bpm: cal.bpm,
                      beats: cal.beats,
                    })
                  }
                >
                  <Mic size={12} /> Maestro
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Drill Level, 12-Key & BPM Controls */}
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            {LEVEL_LABELS.map((lv) => (
              <button
                key={lv.id}
                type="button"
                className={`btn btn-sm ${level === lv.id ? 'btn-emerald' : ''}`}
                onClick={() => setLevel(lv.id)}
              >
                {lv.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <label className="mono" style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              Tom:
              <select
                className="select mono"
                style={{ fontSize: 12, padding: '4px 7px' }}
                value={rootPc}
                onChange={(e) => setStoreRootPc(Number(e.target.value) as PitchClass)}
                aria-label="Tom do exercício técnico"
              >
                {PT_NOTE_LABELS.map((lbl, pc) => (
                  <option key={pc} value={pc}>
                    {lbl}
                  </option>
                ))}
              </select>
            </label>

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <button type="button" className="btn btn-sm mono" onClick={() => setBpm((b) => Math.max(40, b - 5))}>
                -5
              </button>
              <input
                type="number"
                className="input mono"
                min={40}
                max={240}
                value={bpm}
                onChange={(e) => setBpm(Math.max(40, Math.min(240, Number(e.target.value) || 80)))}
                style={{ width: 58, textAlign: 'center', fontSize: 12 }}
                aria-label="BPM do exercício"
              />
              <button type="button" className="btn btn-sm mono" onClick={() => setBpm((b) => Math.min(240, b + 5))}>
                +5
              </button>
              <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>BPM</span>
            </div>
          </div>
        </div>

        {/* Active Exercise Summary & Biomechanics Tip */}
        <div className="card-subtle" style={{ padding: '10px 12px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 800 }}>{spec.title}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{spec.subtitle}</div>
            <div className="mono" style={{ fontSize: 11, color: 'var(--accent)', marginTop: 4 }}>
              Palhetada/Técnica: {spec.pickingGuide} • {spec.beats.length} notas
            </div>
          </div>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {(['Bronze', 'Prata', 'Ouro', 'Mestre'] as const).map((tierName, ti) => (
              <span key={tierName} className="pill mono" style={{ fontSize: 10 }}>
                {tierName}: {spec.tierBpms[ti]} BPM
              </span>
            ))}
          </div>
        </div>

        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          <strong>Biomecânica ({activeFamSpec.shortLabel}):</strong> {activeFamSpec.biomechanicsTip} — <em>{spec.focusTip}</em>
        </div>

        {/* Interactive Neck + TAB */}
        <InteractiveFretboard
          tuning={TUNINGS.standard}
          dots={fretboardData.dots}
          activeKeys={fretboardData.activeKeys}
          wood={wood}
          leftHanded={leftHanded}
          liveMidi={liveOn ? (pitch?.midi ?? null) : null}
          liveCents={liveOn ? (pitch?.cents ?? null) : null}
          liveDegreeLabel={liveOn ? computeLiveDegreeLabel(pitch?.midi, rootPc) : null}
          compact
        />

        <TabStrip beats={spec.beats} activeIdx={highwayActiveIdx >= 0 ? highwayActiveIdx : cursorIdx} maxBeats={32} />

        {/* Execution Action Bar */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <button
            type="button"
            className={`btn btn-sm ${runMode === 'wait' ? 'btn-emerald' : 'btn-primary'}`}
            onClick={runMode === 'wait' ? stopExecution : startWaitMode}
          >
            {runMode === 'wait' ? <Square size={13} /> : <Target size={13} />}
            {runMode === 'wait'
              ? `Parar Wait Mode (${Math.max(0, cursorIdx + 1)}/${expectedNotes.length})`
              : 'Modo Espera (Wait Mode Ao Vivo)'}
          </button>

          <button
            type="button"
            className={`btn btn-sm ${runMode === 'groove' ? 'btn-emerald' : 'btn-blue'}`}
            onClick={runMode === 'groove' ? stopExecution : startGrooveMode}
          >
            {runMode === 'groove' ? <Square size={13} /> : <Activity size={13} />}
            {runMode === 'groove' ? 'Parar Groove Ao Vivo' : 'Groove Ao Vivo (Metrônomo + LED)'}
          </button>

          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() =>
              onLaunchEvaluator({
                ...exerciseToEvaluatorPayload(spec),
                techniqueFamily: spec.techniqueFamily,
              })
            }
          >
            <Award size={13} /> Abrir no Maestro 5ms (Auditoria Completa)
          </button>

          <button type="button" className="btn btn-sm" onClick={playDemo}>
            {runMode === 'demo' ? <Square size={13} /> : <Volume2 size={13} />}
            {runMode === 'demo' ? 'Parar Demo' : 'Ouvir Demo'}
          </button>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onSendToStudio(exerciseToStudioPayload(spec))}
          >
            <FileMusic size={13} /> Estúdio TAB
          </button>
        </div>

        {/* Live Session Completed Result Banner */}
        {sessionSummary && (
          <div
            className="oled-display"
            style={{
              padding: '10px 14px',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              borderColor: sessionSummary.overallScore >= 85 ? 'var(--emerald)' : 'var(--accent)',
            }}
          >
            <div>
              <div className="mono" style={{ fontSize: 12.5, fontWeight: 900, color: 'var(--emerald)' }}>
                SESSÃO AO VIVO: {sessionSummary.overallScore}% (Nota {sessionSummary.grade}) • {spec.bpm} BPM
              </div>
              <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                Acertos {sessionSummary.hitCount}/{sessionSummary.totalNotes} ({sessionSummary.pitchScore}%) • Groove {sessionSummary.timingScore}% • Offset médio {sessionSummary.avgOffsetMs >= 0 ? '+' : ''}{sessionSummary.avgOffsetMs}ms
              </div>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-emerald"
              disabled={savingTake}
              onClick={handleSaveSessionTake}
            >
              <Save size={13} /> {savingTake ? 'Salvando...' : 'Salvar Take na Metrificação'}
            </button>
          </div>
        )}
      </div>

      {/* 60FPS VISUAL TIMING HIGHWAY (R3.3) */}
      <TimingHighwayCanvas
        title={spec.title}
        notes={highwayNotes}
        bpm={bpm}
        onChangeBpm={setBpm}
        onActiveNoteChange={setHighwayActiveIdx}
        onRunComplete={(res) => {
          onNotify(
            `Timing Highway: ${res.hitCount}/${res.totalNotes} • Pocket ${res.pocketPct}%${
              res.rampedToBpm ? ` • Subiu para ${res.rampedToBpm} BPM!` : ''
            }`
          );
        }}
      />
    </div>
  );
};
