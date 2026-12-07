// ============================================================================
// ARTGUITAR 2.2 — DAW-Grade Maestro Performance Evaluator Modal
//   - Sample-Accurate PCM Capture + 5ms High-Pass Pick-Transient Detector
//     decoupled from Settled YIN Pitch (+16..+62ms) — 0ms rAF blur!
//   - 5-Second 4-Click Hardware Latency Calibration Wizard (0..350ms range!)
//   - Instant Live Re-Grade when sliding Latency + 1-Click Auto-Adjust
//   - "Ouvir Meu Take + Clique" replay aligning your guitar against metronome!
//   - Groove Spread (±ms) + Synced 6-String TAB + Exercise Switcher
//   - Upgrade 2: Auto-Ramp (+5 BPM at >= 88%) + Exercise BPM × Score History!
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  Square,
  X,
  Play,
  RotateCcw,
  Target,
  Activity,
  Award,
  Sparkles,
  Volume2,
  SlidersHorizontal,
  Radio,
  Zap,
  TrendingUp,
  Headphones,
} from 'lucide-react';
import {
  TUNINGS,
  createSpeedTrainerState,
  computeSpeedTrainerBpm,
  stepSpeedTrainerAfterTake,
  mod12,
  spellPitchClass,
  type SpeedTrainerState,
  type StudyBeat,
  type TechniqueFamily,
} from '../../theory';
import { InteractiveFretboard, type FretboardDot } from '../../components/Fretboard/InteractiveFretboard';
import { audioEngine } from '../../audio/karplusEngine';
import { analyzeAudioFrame } from '../../audio/pitchYin';
import { openLowLatencyPcmCapture, type PcmCaptureHandle } from '../../audio/liveSignalEngine';
import {
  CALIBRATION_EXERCISES,
  buildExpectedTimeline,
  evaluateRecordedTake,
  settleCapturedOnsets,
  type CapturedOnsetEvent,
  type EvaluatedNoteResult,
  type ExpectedNoteEvent,
  type TakeEvaluationReport,
} from '../../audio/performanceEvaluator';
import {
  analyzeRecordedTakePcm,
  computeGrooveSpreadMs,
  measureCalibrationLatencyMs,
  type CalibrationMeasurement,
} from '../../audio/pcmOnsetAnalyzer';
import { MASTERS_LICKS, SYNNER_COURSES } from '../../data/academyData';
import {
  apiClient,
  type PerformanceTakeRecord,
  type UserLickRecord,
} from '../../api/client';

export interface EvaluateTargetPayload {
  itemKey: string;
  title: string;
  category: 'lesson' | 'lick' | 'custom';
  bpm: number;
  beats: StudyBeat[];
  deltaFret?: number;
  techniqueFamily?: TechniqueFamily;
  examStageId?: number;
  onExamTakeComplete?: (res: { pitchPct: number; spreadMs: number; bpm: number; overallScore: number }) => void;
}

type MetronomeMode = 'quarter' | 'eighth' | 'countin_only';

interface PerformanceEvaluatorModalProps {
  target: EvaluateTargetPayload | null;
  onClose: () => void;
  onTakeSaved: () => void;
  onNotify: (msg: string) => void;
}

const STRING_LABELS = ['e', 'B', 'G', 'D', 'A', 'E'] as const;

interface SyncedTabStripProps {
  events: readonly ExpectedNoteEvent[];
  activeIdx: number;
  evaluatedNotes?: readonly EvaluatedNoteResult[];
  onIsolateBar?: (barNum: number) => void;
}

const SyncedTabStrip: React.FC<SyncedTabStripProps> = ({
  events,
  activeIdx,
  evaluatedNotes,
  onIsolateBar,
}) => {
  const activeColRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeIdx >= 0 && activeColRef.current && typeof activeColRef.current.scrollIntoView === 'function') {
      activeColRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [activeIdx]);

  if (!events.length) {
    return (
      <div className="dark-console mono" style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
        Nenhuma nota disponível neste exercício.
      </div>
    );
  }

  return (
    <div
      className="dark-console"
      style={{ padding: '10px 12px', overflowX: 'auto', border: '1px solid var(--border)' }}
      aria-label="Tablatura sincronizada do exercício"
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8 }}>
        <span className="mono" style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--accent)', letterSpacing: '0.06em' }}>
          TABLATURA SINCRONIZADA ({events.length} NOTAS)
        </span>
        <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
          {evaluatedNotes
            ? 'Verde = Cravado • Âmbar = Desvio (ms) • Rosa = Nota errada/perdida (clique em C1/C2 p/ isolar)'
            : 'Cursor acompanha cada nota em tempo real junto do metrônomo'}
        </span>
      </div>

      <div style={{ display: 'inline-flex', alignItems: 'stretch', minWidth: '100%' }}>
        <div
          className="mono"
          style={{
            display: 'flex',
            flexDirection: 'column',
            paddingRight: 8,
            marginRight: 4,
            borderRight: '2px solid rgba(255,245,232,0.28)',
            flexShrink: 0,
            userSelect: 'none',
          }}
        >
          <div style={{ height: 18, fontSize: 9, color: 'var(--text-muted)' }}>TÉC</div>
          {STRING_LABELS.map((lbl) => (
            <div
              key={lbl}
              style={{
                height: 20,
                lineHeight: '20px',
                fontSize: 11,
                fontWeight: 800,
                color: 'var(--blue)',
                textAlign: 'center',
                width: 16,
              }}
            >
              {lbl}
            </div>
          ))}
          <div style={{ height: 22, lineHeight: '22px', fontSize: 9, color: 'var(--text-muted)' }}>NOTA</div>
        </div>

        {events.map((ev, idx) => {
          const isBarStart = idx === 0 || events[idx - 1].barNumber !== ev.barNumber;
          const isActive = idx === activeIdx;
          const evalRes = evaluatedNotes?.[idx];

          let accentBg = 'transparent';
          let borderClr = 'transparent';
          let badgeText = ev.expectedNoteName;
          let badgeColor = '#a39b91';

          if (isActive) {
            accentBg = 'color-mix(in srgb, var(--accent) 26%, transparent)';
            borderClr = 'var(--accent)';
            badgeColor = '#f5f1eb';
          } else if (evalRes) {
            if (evalRes.status === 'perfect') {
              accentBg = 'rgba(45, 212, 191, 0.14)';
              borderClr = 'rgba(45, 212, 191, 0.45)';
              badgeText = `${evalRes.offsetMs !== null && evalRes.offsetMs >= 0 ? '+' : ''}${evalRes.offsetMs ?? 0}ms`;
              badgeColor = '#2dd4bf';
            } else if (evalRes.status === 'early' || evalRes.status === 'late') {
              accentBg = 'rgba(243, 169, 107, 0.16)';
              borderClr = 'rgba(243, 169, 107, 0.48)';
              badgeText = `${evalRes.offsetMs !== null && evalRes.offsetMs >= 0 ? '+' : ''}${evalRes.offsetMs ?? 0}ms`;
              badgeColor = '#f3a96b';
            } else if (evalRes.status === 'wrong_pitch') {
              accentBg = 'rgba(251, 113, 133, 0.18)';
              borderClr = 'rgba(251, 113, 133, 0.55)';
              badgeText = `≠${evalRes.playedNoteName ?? '?'}`;
              badgeColor = '#fb7185';
            } else {
              accentBg = 'rgba(251, 113, 133, 0.08)';
              borderClr = 'rgba(251, 113, 133, 0.25)';
              badgeText = '×';
              badgeColor = '#fb7185';
            }
          }

          return (
            <React.Fragment key={`${ev.barNumber}-${idx}`}>
              {isBarStart && idx > 0 && (
                <div
                  style={{
                    width: 2,
                    background: 'rgba(255,245,232,0.26)',
                    margin: '18px 5px 22px',
                    flexShrink: 0,
                  }}
                />
              )}
              <div
                ref={isActive ? activeColRef : null}
                className="mono"
                title={
                  evalRes
                    ? `Nota #${idx + 1} • Esperada: ${ev.expectedNoteName} (C${ev.string} Casa ${ev.fret}) • Tocada: ${evalRes.playedNoteName ?? 'Não captada'}${evalRes.offsetMs !== null ? ` (${evalRes.offsetMs >= 0 ? '+' : ''}${evalRes.offsetMs}ms)` : ''}`
                    : `Nota #${idx + 1} • ${ev.expectedNoteName} (Corda ${ev.string}, Casa ${ev.fret})`
                }
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  minWidth: 38,
                  padding: '0 3px',
                  borderRadius: 6,
                  background: accentBg,
                  border: `1px solid ${borderClr}`,
                  flexShrink: 0,
                  transition: 'background 0.08s ease',
                }}
              >
                <div style={{ height: 18, display: 'flex', alignItems: 'center', gap: 3, fontSize: 9.5 }}>
                  {isBarStart && onIsolateBar ? (
                    <button
                      type="button"
                      onClick={() => onIsolateBar(ev.barNumber)}
                      style={{
                        background: 'rgba(224,123,66,0.2)',
                        color: 'var(--accent)',
                        border: 'none',
                        borderRadius: 4,
                        padding: '0 4px',
                        fontSize: 9,
                        fontWeight: 800,
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                      }}
                      title={`Clique para isolar o Compasso ${ev.barNumber}`}
                    >
                      C{ev.barNumber}
                    </button>
                  ) : (
                    <span style={{ color: 'var(--accent)', fontWeight: 700 }}>{ev.tech || ''}</span>
                  )}
                </div>

                {[1, 2, 3, 4, 5, 6].map((strNum) => {
                  const hasNote = ev.string === strNum;
                  return (
                    <div
                      key={strNum}
                      style={{
                        width: '100%',
                        height: 20,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        position: 'relative',
                      }}
                    >
                      <div
                        style={{
                          position: 'absolute',
                          left: 0,
                          right: 0,
                          height: 1,
                          background: 'rgba(255,245,232,0.16)',
                        }}
                      />
                      {hasNote && (
                        <span
                          style={{
                            position: 'relative',
                            zIndex: 1,
                            padding: '1px 5px',
                            borderRadius: 4,
                            fontSize: 11.5,
                            fontWeight: 800,
                            background: isActive
                              ? 'var(--accent)'
                              : evalRes?.status === 'perfect'
                              ? '#0f766e'
                              : evalRes?.status === 'wrong_pitch' || evalRes?.status === 'missed'
                              ? '#be123c'
                              : '#27231f',
                            color: isActive ? '#120d09' : '#f5f1eb',
                            boxShadow: isActive ? '0 0 10px rgba(224,123,66,0.75)' : undefined,
                          }}
                        >
                          {ev.fret}
                        </span>
                      )}
                    </div>
                  );
                })}

                <div
                  style={{
                    height: 22,
                    lineHeight: '22px',
                    fontSize: 9.5,
                    fontWeight: 800,
                    color: badgeColor,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {badgeText}
                </div>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

interface LastRecordedTakeCache {
  pcm: Float32Array;
  sampleRate: number;
  bufferOriginMs: number;
  rawOnsets: CapturedOnsetEvent[];
  bpm: number;
  title: string;
  itemKey: string;
  category: 'lesson' | 'lick' | 'custom';
  events: ExpectedNoteEvent[];
  totalDurationMs: number;
}

export const PerformanceEvaluatorModal: React.FC<PerformanceEvaluatorModalProps> = ({
  target,
  onClose,
  onTakeSaved,
  onNotify,
}) => {
  const [activeTarget, setActiveTarget] = useState<EvaluateTargetPayload | null>(target);
  const [vaultLicks, setVaultLicks] = useState<UserLickRecord[]>([]);
  const [exerciseHistory, setExerciseHistory] = useState<PerformanceTakeRecord[]>([]);

  const [bpm, setBpm] = useState<number>(96);
  const [barRange, setBarRange] = useState<[number, number] | null>(null);
  const [metronomeMode, setMetronomeMode] = useState<MetronomeMode>('quarter');
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState<string>('');
  const [gate, setGate] = useState<number>(0.015);
  const [latencyMs, setLatencyMs] = useState<number>(() => {
    const saved = Number(localStorage.getItem('artguitar_latency_ms'));
    return Number.isFinite(saved) && saved >= 0 && saved <= 350 ? saved : 140;
  });

  const [phase, setPhase] = useState<'ready' | 'calibrating' | 'countin' | 'recording' | 'done'>('ready');
  const [calStepText, setCalStepText] = useState<string>('');
  const [calResult, setCalResult] = useState<CalibrationMeasurement | null>(null);
  const [monitoring, setMonitoring] = useState<boolean>(false);
  const [previewing, setPreviewing] = useState<boolean>(false);
  const [replaying, setReplaying] = useState<boolean>(false);
  const [countBeat, setCountBeat] = useState<number>(0);
  const [metronomeBeat, setMetronomeBeat] = useState<number>(0);
  const [activeExpIdx, setActiveExpIdx] = useState<number>(-1);
  const [liveRms, setLiveRms] = useState<number>(0);
  const [liveNote, setLiveNote] = useState<string>('--');
  const [liveFreqHz, setLiveFreqHz] = useState<number>(0);
  const [liveCents, setLiveCents] = useState<number>(0);
  const [report, setReport] = useState<TakeEvaluationReport | null>(null);
  const [speedTrainer, setSpeedTrainer] = useState<SpeedTrainerState>(() => createSpeedTrainerState(target?.bpm ?? 100));
  const speedTrainerRef = useRef<SpeedTrainerState>(speedTrainer);
  speedTrainerRef.current = speedTrainer;

  // Audio capture refs (Sample-Accurate PCM!)
  const streamRef = useRef<MediaStream | null>(null);
  const captureHandleRef = useRef<PcmCaptureHandle | null>(null);
  const replaySrcRef = useRef<AudioBufferSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const timersRef = useRef<number[]>([]);

  const pcmChunksRef = useRef<Float32Array[]>([]);
  const pcmFirstChunkSecRef = useRef<number>(-1);
  const recArmedRef = useRef<boolean>(false);
  const ringBufRef = useRef<Float32Array>(new Float32Array(2048));
  const lastTakeRef = useRef<LastRecordedTakeCache | null>(null);
  const latencyRef = useRef<number>(latencyMs);
  latencyRef.current = latencyMs;

  const academyLessons = useMemo(() => {
    const out: { id: string; label: string; bpm: number; beats: StudyBeat[] }[] = [];
    for (const c of SYNNER_COURSES) {
      for (const u of c.units) {
        for (const l of u.lessons) {
          if (l.beats?.length) {
            out.push({
              id: `synner_lesson:${l.id}`,
              label: `[${c.level}] ${l.num}. ${l.title}`,
              bpm: l.bpm[0] ?? 90,
              beats: l.beats,
            });
          }
        }
      }
    }
    return out;
  }, []);

  const loadExerciseHistory = async (itemKey: string) => {
    const res = await apiClient.listTakes(itemKey);
    if (res?.ok) setExerciseHistory(res.takes.slice(0, 12));
  };

  useEffect(() => {
    if (!target) {
      setActiveTarget(null);
      cleanupCapture();
      return;
    }
    setActiveTarget(target);
    setBpm(target.bpm || 90);
    setBarRange(null);
    setPhase('ready');
    setReport(null);
    setCalResult(null);
    setActiveExpIdx(-1);
    setMetronomeBeat(0);
    lastTakeRef.current = null;

    navigator.mediaDevices
      ?.enumerateDevices?.()
      .then((list) => setDevices(list.filter((d) => d.kind === 'audioinput')))
      .catch(() => {});

    apiClient.listUserLicks().then((res) => {
      if (res?.ok) setVaultLicks(res.licks);
    });
    loadExerciseHistory(target.itemKey);

    return () => cleanupCapture();
  }, [target]);

  useEffect(() => {
    localStorage.setItem('artguitar_latency_ms', String(latencyMs));
  }, [latencyMs]);

  // LIVE INSTANT RE-GRADE when adjusting Latency slider while viewing a completed take!
  useEffect(() => {
    if (phase !== 'done' || !lastTakeRef.current) return;
    const cached = lastTakeRef.current;
    const settled = settleCapturedOnsets(cached.rawOnsets, latencyMs, 60);
    const nextRep = evaluateRecordedTake(cached.events, settled, cached.bpm, cached.title);
    setReport(nextRep);
  }, [latencyMs, phase]);

  const timeline = useMemo(() => {
    if (!activeTarget) return { events: [], totalDurationMs: 0, totalBars: 1 };
    return buildExpectedTimeline(activeTarget.beats, bpm, activeTarget.deltaFret ?? 0, TUNINGS.standard, barRange);
  }, [activeTarget, bpm, barRange]);

  const fretboardDots = useMemo<FretboardDot[]>(() => {
    const seen = new Set<string>();
    const out: FretboardDot[] = [];
    for (const ev of timeline.events) {
      const s = ev.string - 1;
      const key = `${s}_${ev.fret}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        s,
        f: ev.fret,
        label: spellPitchClass(mod12(ev.expectedMidi), false),
        role: ev.index === 0 ? 'root' : 'fifth',
      });
    }
    return out;
  }, [timeline.events]);

  const activeKeys = useMemo<Set<string>>(() => {
    if (activeExpIdx < 0 || !timeline.events[activeExpIdx]) return new Set();
    const ev = timeline.events[activeExpIdx];
    return new Set([`${ev.string - 1}_${ev.fret}`]);
  }, [activeExpIdx, timeline.events]);

  const stopReplay = () => {
    try {
      replaySrcRef.current?.stop();
      replaySrcRef.current?.disconnect();
    } catch {}
    replaySrcRef.current = null;
    audioEngine.stopClicks();
    setReplaying(false);
  };

  const cleanupCapture = () => {
    recArmedRef.current = false;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
    try {
      captureHandleRef.current?.stop();
    } catch {}
    captureHandleRef.current = null;
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    stopReplay();
    audioEngine.stopSequence();
    audioEngine.stopClicks();
    setMonitoring(false);
    setPreviewing(false);
    setMetronomeBeat(0);
  };

  const handleSwitchExercise = (value: string) => {
    cleanupCapture();
    setPhase('ready');
    setReport(null);
    setBarRange(null);
    setActiveExpIdx(-1);
    lastTakeRef.current = null;

    const cal = CALIBRATION_EXERCISES.find((c) => `cal:${c.id}` === value);
    if (cal) {
      const next: EvaluateTargetPayload = {
        itemKey: `cal:${cal.id}`,
        title: cal.title,
        category: 'custom',
        bpm: cal.bpm,
        beats: cal.beats,
      };
      setActiveTarget(next);
      setBpm(cal.bpm);
      loadExerciseHistory(next.itemKey);
      return;
    }

    const lick = MASTERS_LICKS.find((l) => `lick:${l.id}` === value);
    if (lick) {
      const next: EvaluateTargetPayload = {
        itemKey: `lick:${lick.id}`,
        title: `${lick.artist} — ${lick.title}`,
        category: 'lick',
        bpm: lick.bpm,
        beats: lick.beats,
      };
      setActiveTarget(next);
      setBpm(lick.bpm);
      loadExerciseHistory(next.itemKey);
      return;
    }

    const lesson = academyLessons.find((l) => l.id === value);
    if (lesson) {
      const next: EvaluateTargetPayload = {
        itemKey: lesson.id,
        title: lesson.label,
        category: 'lesson',
        bpm: lesson.bpm,
        beats: lesson.beats,
      };
      setActiveTarget(next);
      setBpm(lesson.bpm);
      loadExerciseHistory(next.itemKey);
      return;
    }

    const vl = vaultLicks.find((v) => `user_lick:${v.id}` === value);
    if (vl) {
      const next: EvaluateTargetPayload = {
        itemKey: `user_lick:${vl.id}`,
        title: vl.title,
        category: 'lick',
        bpm: vl.bpm,
        beats: vl.beats,
      };
      setActiveTarget(next);
      setBpm(vl.bpm);
      loadExerciseHistory(next.itemKey);
    }
  };

  const openPcmStream = async () => {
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
    streamRef.current = stream;

    pcmChunksRef.current = [];
    pcmFirstChunkSecRef.current = -1;
    ringBufRef.current = new Float32Array(2048);

    captureHandleRef.current = await openLowLatencyPcmCapture(ac, stream, (ch) => {
      // Shift 2048-sample live monitor ring buffer
      const ring = ringBufRef.current;
      ring.copyWithin(0, ch.length);
      ring.set(ch, ring.length - ch.length);

      let sum = 0;
      for (let i = 0; i < ch.length; i++) sum += ch[i] * ch[i];
      setLiveRms(Math.sqrt(sum / ch.length));

      if (recArmedRef.current) {
        if (pcmFirstChunkSecRef.current < 0) {
          // block fires at the END of the chunk -> exact start timestamp of sample 0!
          pcmFirstChunkSecRef.current = ac.currentTime - ch.length / ac.sampleRate;
        }
        pcmChunksRef.current.push(new Float32Array(ch));
      }
    });
    return ac;
  };

  // Pre-take live guitar monitor
  const toggleLiveMonitor = async () => {
    if (monitoring) {
      cleanupCapture();
      setLiveRms(0);
      setLiveNote('--');
      setLiveFreqHz(0);
      return;
    }
    cleanupCapture();
    try {
      const ac = await openPcmStream();
      setMonitoring(true);
      const tick = () => {
        if (!streamRef.current) return;
        const r = analyzeAudioFrame(ringBufRef.current, ac.sampleRate, gate);
        if (r && r.midi >= 38 && r.midi <= 90) {
          setLiveNote(`${r.noteName}${r.octave}`);
          setLiveFreqHz(Math.round(r.frequency * 10) / 10);
          setLiveCents(r.cents);
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      cleanupCapture();
      onNotify('Não foi possível abrir sua interface de áudio / microfone.');
    }
  };

  // 5-Second 4-Click Hardware Latency Calibration Wizard!
  const runLatencyCalibration = async () => {
    cleanupCapture();
    setCalResult(null);
    setReport(null);
    try {
      const ac = await openPcmStream();
      const calBpm = 90;
      const qSec = 60 / calBpm; // 0.6667s
      const startSec = ac.currentTime + 0.1;
      const measureOriginSec = startSec + 4 * qSec;
      const endSec = measureOriginSec + 4 * qSec + 0.45;

      // 4 prep clicks + 4 measurement clicks on hardware WebAudio clock!
      for (let i = 0; i < 4; i++) {
        audioEngine.playClick(i === 0, false, startSec + i * qSec, 1.0);
      }
      const clickTimesMs: number[] = [];
      for (let i = 0; i < 4; i++) {
        audioEngine.playClick(true, false, measureOriginSec + i * qSec, 1.25);
        clickTimesMs.push(Math.round(i * qSec * 1000));
      }

      setPhase('calibrating');
      setCalStepText('PREPARE A PALHETA (1 - 2 - 3 - 4)...');

      const tick = () => {
        if (!streamRef.current) return;
        const now = ac.currentTime;

        if (now >= measureOriginSec - 0.18 && !recArmedRef.current) {
          recArmedRef.current = true;
        }

        if (now < measureOriginSec) {
          const b = Math.min(4, Math.max(1, Math.floor((now - startSec) / qSec) + 1));
          setMetronomeBeat(b);
          setCalStepText(`CONTAGEM (${b}/4) — Prepare uma corda solta ou abafada...`);
        } else if (now < endSec) {
          const b = Math.min(4, Math.max(1, Math.floor((now - measureOriginSec) / qSec) + 1));
          setMetronomeBeat(b);
          setCalStepText(`PALHETE AGORA EM CIMA DO CLIQUE! (${b}/4)`);
        } else {
          const chunks = pcmChunksRef.current;
          const firstSec = pcmFirstChunkSecRef.current;
          const sr = ac.sampleRate;
          cleanupCapture();
          const total = chunks.reduce((a, c) => a + c.length, 0);
          const flat = new Float32Array(total);
          let off = 0;
          for (const c of chunks) {
            flat.set(c, off);
            off += c.length;
          }
          const originMs = firstSec >= 0 ? (firstSec - measureOriginSec) * 1000 : 0;
          const res = measureCalibrationLatencyMs(flat, sr, clickTimesMs, gate, originMs);
          setCalResult(res);
          setPhase('ready');
          if (res.ok) {
            setLatencyMs(res.latencyMs);
            onNotify(res.message);
          } else {
            onNotify(res.message);
          }
          return;
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      cleanupCapture();
      setPhase('ready');
      onNotify('Não foi possível acessar sua interface de áudio / microfone.');
    }
  };

  const finishTakeAndAnalyze = async (recStartSec: number, sampleRate: number, overrideBpm?: number) => {
    const chunks = pcmChunksRef.current;
    const firstSec = pcmFirstChunkSecRef.current;
    cleanupCapture();
    if (!activeTarget) return;

    const totalLen = chunks.reduce((a, c) => a + c.length, 0);
    const flat = new Float32Array(totalLen);
    let off = 0;
    for (const c of chunks) {
      flat.set(c, off);
      off += c.length;
    }

    const bufferOriginMs = firstSec >= 0 ? (firstSec - recStartSec) * 1000 : -180;
    const rawOnsets = analyzeRecordedTakePcm(flat, sampleRate, {
      gate,
      minGapMs: 70,
      bufferOriginMs,
    });

    const curBpm = overrideBpm ?? bpm;
    const curLatency = latencyRef.current;
    const settled = settleCapturedOnsets(rawOnsets, curLatency, 60);
    const evalRep = evaluateRecordedTake(timeline.events, settled, curBpm, activeTarget.title);

    lastTakeRef.current = {
      pcm: flat,
      sampleRate,
      bufferOriginMs,
      rawOnsets,
      bpm: curBpm,
      title: activeTarget.title,
      itemKey: activeTarget.itemKey,
      category: activeTarget.category,
      events: timeline.events,
      totalDurationMs: timeline.totalDurationMs,
    };

    setReport(evalRep);
    setPhase('done');
    setActiveExpIdx(-1);

    // Sprint 1: Automatic Speed Trainer (GP8 / Soundslice: +5% after 2x >= 90%, auto-isolate weak bar at -10%!)
    const curST = speedTrainerRef.current;
    if (curST.enabled) {
      const stepRes = stepSpeedTrainerAfterTake(curST, {
        overallScore: evalRep.overallScore,
        weakestBar: evalRep.weakestBar,
      });
      setSpeedTrainer(stepRes.nextState);
      setBpm(stepRes.nextBpm);
      setBarRange(stepRes.isolateBar ? [stepRes.isolateBar, stepRes.isolateBar] : null);
      if (stepRes.banner) onNotify(stepRes.banner);
    }

    // Sprint 1: Stage Promotion Exam Gate 2 callback (USB-latency-immune Groove Spread ±ms!)
    if (activeTarget.onExamTakeComplete) {
      const spreadMs = computeGrooveSpreadMs(evalRep.notes);
      activeTarget.onExamTakeComplete({
        pitchPct: evalRep.pitchScore,
        spreadMs,
        bpm: curBpm,
        overallScore: evalRep.overallScore,
      });
    }

    await apiClient.saveTake({
      item_key: activeTarget.itemKey,
      title: activeTarget.title,
      category: activeTarget.category,
      bpm: curBpm,
      overall_score: evalRep.overallScore,
      grade: evalRep.grade,
      pitch_score: evalRep.pitchScore,
      timing_score: evalRep.timingScore,
      avg_offset_ms: evalRep.avgOffsetMs,
      tendency: evalRep.tendency,
      weakest_bar: evalRep.weakestBar,
      weak_bars: evalRep.barBreakdown,
      notes_detail: evalRep.notes.slice(0, 64),
      technique_family: activeTarget.techniqueFamily,
    });
    await loadExerciseHistory(activeTarget.itemKey);
    onTakeSaved();
  };

  // Sample-accurate PCM take recording with hardware metronome!
  const startTake = async (customBpm?: number) => {
    const useBpm = customBpm ?? bpm;
    if (customBpm !== undefined) setBpm(customBpm);
    if (!activeTarget) return;
    const activeTimeline = buildExpectedTimeline(activeTarget.beats, useBpm, activeTarget.deltaFret ?? 0, TUNINGS.standard, barRange);
    if (!activeTimeline.events.length) return;

    cleanupCapture();
    setReport(null);
    setCalResult(null);

    try {
      const ac = await openPcmStream();
      const quarterSec = 60 / Math.max(40, useBpm);
      const countStartSec = ac.currentTime + 0.09;
      const recStartSec = countStartSec + 4 * quarterSec;
      const totalTakeSec = activeTimeline.totalDurationMs / 1000;
      // Extra tail accommodates up to 350ms USB latency on the final note!
      const endSec = recStartSec + totalTakeSec + Math.max(0.45, quarterSec * 0.85);

      for (let i = 0; i < 4; i++) {
        audioEngine.playClick(i === 0, false, countStartSec + i * quarterSec, 1.1);
      }

      if (metronomeMode !== 'countin_only') {
        const totalBeats = Math.ceil((totalTakeSec + quarterSec * 0.5) / quarterSec);
        for (let b = 0; b < totalBeats; b++) {
          const beatTime = recStartSec + b * quarterSec;
          audioEngine.playClick(b % 4 === 0, false, beatTime, 1.0);
          if (metronomeMode === 'eighth') {
            audioEngine.playClick(false, true, beatTime + quarterSec * 0.5, 0.9);
          }
        }
      }

      setPhase('countin');
      setCountBeat(1);

      let lastPhaseLocal: 'countin' | 'recording' = 'countin';
      let lastVisualBeat = 0;
      let lastActiveIdx = -1;

      const tick = () => {
        if (!streamRef.current) return;
        const nowSec = ac.currentTime;

        // Arm PCM recording 200ms BEFORE beat 1 so early beat-1 hits are never clipped!
        if (nowSec >= recStartSec - 0.2 && !recArmedRef.current) {
          recArmedRef.current = true;
        }

        if (nowSec >= endSec) {
          finishTakeAndAnalyze(recStartSec, ac.sampleRate, useBpm);
          return;
        }

        if (nowSec < recStartSec) {
          const cBeat = Math.min(4, Math.max(1, Math.floor((nowSec - countStartSec) / quarterSec) + 1));
          if (cBeat !== lastVisualBeat) {
            lastVisualBeat = cBeat;
            setCountBeat(cBeat);
            setMetronomeBeat(cBeat);
          }
        } else {
          if (lastPhaseLocal !== 'recording') {
            lastPhaseLocal = 'recording';
            setPhase('recording');
          }
          const recBeat = (Math.floor((nowSec - recStartSec) / quarterSec) % 4) + 1;
          if (recBeat !== lastVisualBeat) {
            lastVisualBeat = recBeat;
            setMetronomeBeat(recBeat);
          }
          const elapsedMs = (nowSec - recStartSec) * 1000;
          let curIdx = -1;
          for (let i = activeTimeline.events.length - 1; i >= 0; i--) {
            if (elapsedMs >= activeTimeline.events[i].expectedMs) {
              curIdx = i;
              break;
            }
          }
          if (curIdx !== lastActiveIdx) {
            lastActiveIdx = curIdx;
            setActiveExpIdx(curIdx);
          }
        }

        // Lightweight visual pitch readout during recording
        const r = analyzeAudioFrame(ringBufRef.current, ac.sampleRate, gate);
        if (r && r.midi >= 38 && r.midi <= 90) {
          setLiveNote(`${r.noteName}${r.octave}`);
          setLiveFreqHz(Math.round(r.frequency * 10) / 10);
          setLiveCents(r.cents);
        }

        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      cleanupCapture();
      setPhase('ready');
      onNotify('Não foi possível acessar sua interface de áudio / microfone.');
    }
  };

  // Replay recorded guitar take aligned against hardware metronome click!
  const toggleReplayTake = () => {
    if (replaying) {
      stopReplay();
      return;
    }
    const cached = lastTakeRef.current;
    if (!cached || !cached.pcm.length) return;
    stopReplay();

    const ac = audioEngine.getCtx();
    const buf = ac.createBuffer(1, cached.pcm.length, cached.sampleRate);
    buf.getChannelData(0).set(cached.pcm);

    const src = ac.createBufferSource();
    src.buffer = buf;
    const g = ac.createGain();
    g.gain.value = 1.05;
    src.connect(g);
    g.connect(ac.destination);

    // Align recorded guitar buffer so Beat 1 (shifted by latencyMs) lands right on click 0!
    const startWhen = ac.currentTime + 0.08;
    const beat1OffsetInBufferSec = Math.max(0, (latencyMs - cached.bufferOriginMs) / 1000);
    const playDurSec = Math.max(0.2, cached.pcm.length / cached.sampleRate - beat1OffsetInBufferSec);

    const qSec = 60 / Math.max(40, cached.bpm);
    const totalBeats = Math.ceil((cached.totalDurationMs / 1000) / qSec);
    for (let b = 0; b < totalBeats; b++) {
      audioEngine.playClick(b % 4 === 0, false, startWhen + b * qSec, 0.72);
    }

    src.start(startWhen, beat1OffsetInBufferSec, playDurSec);
    replaySrcRef.current = src;
    setReplaying(true);
    src.onended = () => {
      setReplaying(false);
      replaySrcRef.current = null;
    };
  };

  const togglePreviewGuide = () => {
    if (previewing) {
      cleanupCapture();
      setActiveExpIdx(-1);
      return;
    }
    if (!activeTarget || !timeline.events.length) return;
    cleanupCapture();
    setPreviewing(true);

    const ac = audioEngine.getCtx();
    const quarterSec = 60 / Math.max(40, bpm);
    const startSec = ac.currentTime + 0.08;
    const totalTakeSec = timeline.totalDurationMs / 1000;

    if (metronomeMode !== 'countin_only') {
      const totalBeats = Math.ceil(totalTakeSec / quarterSec);
      for (let b = 0; b < totalBeats; b++) {
        audioEngine.playClick(b % 4 === 0, false, startSec + b * quarterSec, 0.72);
        if (metronomeMode === 'eighth') {
          audioEngine.playClick(false, true, startSec + (b + 0.5) * quarterSec, 0.6);
        }
      }
    }

    timeline.events.forEach((ev, idx) => {
      const delayMs = Math.max(0, Math.round(80 + ev.expectedMs));
      const tid = window.setTimeout(() => {
        setActiveExpIdx(idx);
        const beatNum = (Math.floor(ev.expectedMs / (quarterSec * 1000)) % 4) + 1;
        setMetronomeBeat(beatNum);
        audioEngine.playNote(ev.expectedMidi, Math.max(0.24, ev.durationMs / 850), 0.25, ev.tech || '');
      }, delayMs);
      timersRef.current.push(tid);
    });

    const endTid = window.setTimeout(() => {
      setPreviewing(false);
      setActiveExpIdx(-1);
      setMetronomeBeat(0);
    }, Math.round(timeline.totalDurationMs + 340));
    timersRef.current.push(endTid);
  };

  if (!activeTarget) return null;

  const isBusy = phase === 'recording' || phase === 'countin' || phase === 'calibrating';
  const gatePct = Math.min(100, Math.round(gate * 700));
  const rmsPct = Math.min(100, Math.round(liveRms * 700));
  const grooveSpreadMs = report ? computeGrooveSpreadMs(report.notes) : 0;

  // Detect uniform hardware latency shift on a clean take -> offer 1-click Auto-Adjust!
  const suggestedLatency =
    report && report.hitCount >= 3 && Math.abs(report.avgOffsetMs) >= 48
      ? Math.max(0, Math.min(350, Math.round(latencyMs + report.avgOffsetMs)))
      : null;

  return (
    <div className="modal-backdrop" onClick={() => { cleanupCapture(); onClose(); }} style={{ zIndex: 95 }}>
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{ width: 'min(1160px, 96vw)', maxHeight: '94vh', overflowY: 'auto', padding: 20 }}
      >
        {/* SPRINT 1: AUTOMATIC SPEED TRAINER BAR (GP8 / SOUNDSLICE) */}
        <div
          className="card-subtle"
          style={{
            padding: '8px 12px',
            marginBottom: 12,
            borderColor: speedTrainer.enabled ? 'var(--emerald)' : 'var(--border)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 800, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={speedTrainer.enabled}
                disabled={isBusy}
                onChange={(e) => {
                  const on = e.target.checked;
                  const orig = activeTarget.bpm || bpm;
                  const next = {
                    ...speedTrainer,
                    enabled: on,
                    originalBpm: orig,
                    currentPct: speedTrainer.startPct,
                    cleanStreak: 0,
                    weakBarFailCounts: {},
                    autoIsolatedBar: null,
                    preIsolatePct: null,
                    lastBanner: on ? `Speed Trainer ativo: ${speedTrainer.startPct}% → ${speedTrainer.targetPct}% (+${speedTrainer.stepPct}% a cada 2x ≥ 90%)` : '',
                  };
                  setSpeedTrainer(next);
                  if (on) setBpm(computeSpeedTrainerBpm(orig, next.startPct));
                }}
              />
              <TrendingUp size={13} style={{ color: 'var(--emerald)' }} /> Speed Trainer Automático (GP8)
            </label>

            {speedTrainer.enabled && (
              <div className="mono" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, flexWrap: 'wrap' }}>
                <label>
                  Início:{' '}
                  <input
                    type="number"
                    min={40}
                    max={100}
                    step={5}
                    disabled={isBusy}
                    value={speedTrainer.startPct}
                    onChange={(e) => {
                      const v = Math.max(40, Math.min(100, Number(e.target.value) || 65));
                      setSpeedTrainer((s) => ({ ...s, startPct: v, currentPct: v }));
                      setBpm(computeSpeedTrainerBpm(speedTrainer.originalBpm, v));
                    }}
                    style={{ width: 52 }}
                  />%
                </label>
                <label>
                  Meta:{' '}
                  <input
                    type="number"
                    min={50}
                    max={150}
                    step={5}
                    disabled={isBusy}
                    value={speedTrainer.targetPct}
                    onChange={(e) => setSpeedTrainer((s) => ({ ...s, targetPct: Math.max(50, Math.min(150, Number(e.target.value) || 100)) }))}
                    style={{ width: 54 }}
                  />%
                </label>
                <span className="pill pill-emerald">
                  Atual: {speedTrainer.currentPct}% ({bpm} BPM) • Limpos: {speedTrainer.cleanStreak}/2
                </span>
              </div>
            )}
          </div>

          {speedTrainer.enabled && speedTrainer.lastBanner && (
            <span style={{ fontSize: 11.5, color: speedTrainer.autoIsolatedBar ? 'var(--accent)' : 'var(--emerald)', fontWeight: 700 }}>
              {speedTrainer.lastBanner}
            </span>
          )}
        </div>

        {/* Header + Built-in Exercise Switcher */}
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 12 }}>
          <div style={{ flex: '1 1 420px', minWidth: 0 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 6 }}>
              <span className="pill pill-accent">AVALIADOR DE DESEMPENHO NOTA-POR-NOTA (MAESTRO 2.2)</span>
              <span className="pill mono">{timeline.events.length} notas • {timeline.totalBars} compasso(s)</span>
              <span className="pill pill-emerald mono">Motor PCM 5ms</span>
              {barRange && (
                <button className="pill pill-blue" style={{ cursor: 'pointer' }} onClick={() => setBarRange(null)}>
                  Compasso {barRange[0]} isolado ×
                </button>
              )}
            </div>
            <select
              className="select"
              style={{ width: '100%', fontWeight: 700, fontSize: 13.5 }}
              value={activeTarget.itemKey}
              disabled={isBusy}
              aria-label="Escolher exercício para avaliar"
              onChange={(e) => handleSwitchExercise(e.target.value)}
            >
              {![
                ...CALIBRATION_EXERCISES.map((c) => `cal:${c.id}`),
                ...MASTERS_LICKS.map((l) => `lick:${l.id}`),
                ...academyLessons.map((l) => l.id),
                ...vaultLicks.map((v) => `user_lick:${v.id}`),
              ].includes(activeTarget.itemKey) && (
                <option value={activeTarget.itemKey}>Atual: {activeTarget.title}</option>
              )}
              <optgroup label="🎯 Calibração & Teste Rápido de Captação">
                {CALIBRATION_EXERCISES.map((c) => (
                  <option key={c.id} value={`cal:${c.id}`}>
                    {c.title} ({c.bpm} BPM)
                  </option>
                ))}
              </optgroup>
              <optgroup label={`🎸 Licks dos Mestres (${MASTERS_LICKS.length})`}>
                {MASTERS_LICKS.map((l) => (
                  <option key={l.id} value={`lick:${l.id}`}>
                    {l.artist} — {l.title} ({l.bpm} BPM)
                  </option>
                ))}
              </optgroup>
              <optgroup label={`🎓 Aulas da Academia ArtGuitar (${academyLessons.length})`}>
                {academyLessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label} ({l.bpm} BPM)
                  </option>
                ))}
              </optgroup>
              {vaultLicks.length > 0 && (
                <optgroup label={`💾 Meu Cofre Pessoal (${vaultLicks.length})`}>
                  {vaultLicks.map((v) => (
                    <option key={v.id} value={`user_lick:${v.id}`}>
                      {v.title} ({v.bpm} BPM)
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>
          <button className="btn btn-sm" onClick={() => { cleanupCapture(); onClose(); }}>
            <X size={15} />
          </button>
        </div>

        {/* Transport, Hardware Metronome & 5-Second Latency Calibration Bar */}
        <div className="card-subtle" style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <select
              className="select"
              style={{ minWidth: 190, flex: '1 1 200px' }}
              value={deviceId}
              disabled={isBusy}
              onChange={(e) => setDeviceId(e.target.value)}
            >
              <option value="">Entrada Padrão (Interface USB / Mic)</option>
              {devices.map((d, i) => (
                <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Entrada ${i + 1}`}</option>
              ))}
            </select>

            <button
              className={`btn btn-sm ${monitoring ? 'btn-emerald' : ''}`}
              disabled={isBusy}
              onClick={toggleLiveMonitor}
            >
              <Radio size={13} /> {monitoring ? 'Monitor Ligado' : 'Testar Entrada'}
            </button>

            <button
              className={`btn btn-sm ${phase === 'calibrating' ? 'btn-rose' : 'btn-blue'}`}
              disabled={phase === 'recording' || phase === 'countin'}
              onClick={phase === 'calibrating' ? () => { cleanupCapture(); setPhase('ready'); } : runLatencyCalibration}
              title="Mede em 5 segundos a latência exata da sua interface USB (Ampero / Scarlett / Windows)!"
            >
              <Zap size={13} /> {phase === 'calibrating' ? 'Cancelar Calibração' : 'Calibrar Latência (4 cliques)'}
            </button>

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <button className="btn btn-sm" disabled={isBusy} onClick={() => setBpm((v) => Math.max(40, v - 5))}>-5</button>
              <span className="mono" style={{ fontSize: 13, fontWeight: 800, minWidth: 66, textAlign: 'center' }}>{bpm} BPM</span>
              <button className="btn btn-sm" disabled={isBusy} onClick={() => setBpm((v) => Math.min(220, v + 5))}>+5</button>
            </div>

            <select
              className="select"
              value={metronomeMode}
              disabled={isBusy}
              aria-label="Modo do metrônomo"
              onChange={(e) => setMetronomeMode(e.target.value as MetronomeMode)}
            >
              <option value="quarter">Metrônomo 1/4 (Semínimas)</option>
              <option value="eighth">Metrônomo 1/8 (Colcheias)</option>
              <option value="countin_only">Só Contagem (1-2-3-4)</option>
            </select>

            {timeline.totalBars > 1 && (
              <select
                className="select"
                value={barRange ? `${barRange[0]}-${barRange[1]}` : 'all'}
                disabled={isBusy}
                onChange={(e) => {
                  if (e.target.value === 'all') setBarRange(null);
                  else {
                    const [a, b] = e.target.value.split('-').map(Number);
                    setBarRange([a, b]);
                  }
                }}
              >
                <option value="all">Todos os {timeline.totalBars} Compassos</option>
                {Array.from({ length: timeline.totalBars }, (_, i) => i + 1).map((b) => (
                  <option key={b} value={`${b}-${b}`}>Isolar Compasso {b}</option>
                ))}
              </select>
            )}

            <button className={`btn btn-sm ${previewing ? 'btn-blue' : ''}`} onClick={togglePreviewGuide} disabled={isBusy}>
              {previewing ? <Square size={13} /> : <Play size={13} />} {previewing ? 'Parar Guia' : 'Ouvir Guia'}
            </button>

            {phase === 'recording' || phase === 'countin' ? (
              <button
                className="btn btn-sm btn-rose"
                onClick={() => {
                  const ac = audioEngine.getCtx();
                  finishTakeAndAnalyze(pcmFirstChunkSecRef.current >= 0 ? pcmFirstChunkSecRef.current : ac.currentTime, ac.sampleRate);
                }}
              >
                <Square size={13} /> Parar &amp; Avaliar
              </button>
            ) : (
              <button className="btn btn-sm btn-primary" disabled={phase === 'calibrating'} onClick={() => startTake()}>
                <Mic size={14} /> {report ? 'Gravar Novo Take' : 'Gravar & Avaliar Take'}
              </button>
            )}
          </div>

          {/* Fine Audio Calibration Row: Gate + Expanded Latency 0..350ms + Visual Beat LEDs */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center', justifyContent: 'space-between', paddingTop: 6, borderTop: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center', fontSize: 11.5 }} className="mono">
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <SlidersHorizontal size={12} style={{ color: 'var(--accent)' }} />
                <span style={{ color: 'var(--text-muted)' }}>Gate:</span>
                <input
                  type="range"
                  min={0.006}
                  max={0.06}
                  step={0.002}
                  value={gate}
                  onChange={(e) => setGate(Number(e.target.value))}
                  style={{ width: 78 }}
                />
                <span>{Math.round(gate * 1000)}</span>
              </label>

              <label
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                title="Latência real de ida-e-volta da sua interface USB no Windows/Chrome (0–350ms). Mova após gravar para reavaliar ao vivo!"
              >
                <span style={{ color: 'var(--text-muted)' }}>Latência (USB/WASAPI):</span>
                <input
                  type="range"
                  min={0}
                  max={350}
                  step={5}
                  value={latencyMs}
                  disabled={isBusy}
                  onChange={(e) => setLatencyMs(Number(e.target.value))}
                  style={{ width: 120 }}
                />
                <span style={{ color: 'var(--blue)', fontWeight: 800, minWidth: 44 }}>{latencyMs}ms</span>
              </label>
            </div>

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Volume2 size={13} style={{ color: metronomeBeat > 0 ? 'var(--emerald)' : 'var(--text-muted)' }} />
              <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)', marginRight: 2 }}>
                {phase === 'calibrating' ? 'CALIBRANDO' : phase === 'countin' ? 'CONTAGEM' : 'METRÔNOMO'}
              </span>
              {[1, 2, 3, 4].map((b) => {
                const lit = metronomeBeat === b;
                const accentBeat = b === 1;
                return (
                  <div
                    key={b}
                    className="mono"
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 7,
                      display: 'grid',
                      placeItems: 'center',
                      fontSize: 11,
                      fontWeight: 800,
                      border: `1px solid ${lit ? (accentBeat ? 'var(--accent)' : 'var(--emerald)') : 'var(--border)'}`,
                      background: lit ? (accentBeat ? 'var(--accent)' : 'var(--emerald)') : 'var(--bg-card)',
                      color: lit ? '#0c0b0a' : 'var(--text-muted)',
                      transform: lit ? 'scale(1.12)' : 'scale(1)',
                      transition: 'transform 0.06s ease',
                    }}
                  >
                    {b}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Calibration Result Feedback Banner */}
        {calResult && (
          <div
            className="card-subtle"
            style={{
              marginBottom: 12,
              borderColor: calResult.ok ? 'var(--emerald)' : 'var(--rose)',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <div style={{ fontSize: 12.5 }}>
              <strong style={{ color: calResult.ok ? 'var(--emerald)' : 'var(--rose)' }}>
                {calResult.ok ? '🎯 Calibração Concluída: ' : '⚠️ Calibração: '}
              </strong>
              {calResult.message}
              {calResult.perClickMs.length > 0 && (
                <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 8 }}>
                  (Cliques: {calResult.perClickMs.map((m) => `${m}ms`).join(', ')})
                </span>
              )}
            </div>
            <button className="btn btn-sm" onClick={() => setCalResult(null)}>OK</button>
          </div>
        )}

        {/* Live Recording / Calibrating / Ready Stage */}
        {(phase === 'ready' || phase === 'calibrating' || phase === 'countin' || phase === 'recording') && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="dark-console" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div
                  className="mono"
                  style={{
                    fontSize: 28,
                    fontWeight: 800,
                    color: phase === 'recording' ? 'var(--emerald)' : phase === 'calibrating' ? 'var(--blue)' : 'var(--accent)',
                    minWidth: 74,
                  }}
                >
                  {phase === 'countin' ? `${countBeat}...` : phase === 'calibrating' ? `C.${metronomeBeat}` : liveNote}
                </div>
                <div>
                  <div style={{ fontSize: 12.5, fontWeight: 800 }}>
                    {phase === 'calibrating' && calStepText}
                    {phase === 'ready' &&
                      (monitoring
                        ? `MONITOR ATIVO — ${liveFreqHz ? `${liveFreqHz} Hz • ${liveCents >= 0 ? '+' : ''}${liveCents}¢` : 'toque uma corda para testar'}`
                        : `PRONTO — Latência calibrada em ${latencyMs}ms • Clique em "Calibrar Latência" se trocar de interface ou fone!`)}
                    {phase === 'countin' && `CONTAGEM (${countBeat}/4) — Metrônomo travado em ${bpm} BPM!`}
                    {phase === 'recording' && `GRAVANDO PCM (5ms) • Nota ${Math.max(1, activeExpIdx + 1)}/${timeline.events.length} • ${bpm} BPM`}
                  </div>

                  <div style={{ position: 'relative', width: 240, height: 8, background: '#1e1b18', borderRadius: 99, overflow: 'hidden', marginTop: 6 }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${rmsPct}%`,
                        background: liveRms >= gate ? 'var(--emerald)' : 'var(--accent)',
                        transition: 'width 0.04s linear',
                      }}
                    />
                    <div
                      style={{ position: 'absolute', top: 0, bottom: 0, left: `${gatePct}%`, width: 2, background: '#ffffff' }}
                      title="Linha de corte do Gate"
                    />
                  </div>
                </div>
              </div>

              <span className="pill mono">PCM Sample-Accurate • {latencyMs}ms</span>
            </div>

            <SyncedTabStrip
              events={timeline.events}
              activeIdx={activeExpIdx}
              onIsolateBar={(bNum) => setBarRange([bNum, bNum])}
            />

            <InteractiveFretboard tuning={TUNINGS.standard} dots={fretboardDots} activeKeys={activeKeys} maxFret={22} compact />
          </div>
        )}

        {/* SURGICAL TELEMETRY REPORT VIEW (WITH REPLAY, INSTANT RE-GRADE & AUTO-RAMP!) */}
        {phase === 'done' && report && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Smart 1-Click Hardware Latency Auto-Adjust Banner if uniform shift detected! */}
            {suggestedLatency !== null && suggestedLatency !== latencyMs && (
              <div
                className="card-subtle"
                style={{
                  borderColor: 'var(--blue)',
                  background: 'color-mix(in srgb, var(--blue) 10%, var(--bg-subtle))',
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <div style={{ fontSize: 12.5 }}>
                  <strong style={{ color: 'var(--blue)' }}>💡 Dica de Latência Detectada:</strong>{' '}
                  suas notas tiveram desvio médio constante de{' '}
                  <strong className="mono">{report.avgOffsetMs >= 0 ? '+' : ''}{report.avgOffsetMs}ms</strong>{' '}
                  (consistência interna ±{grooveSpreadMs}ms). Se você tocou no tempo, isso é atraso físico USB/Windows!
                </div>
                <button
                  className="btn btn-sm btn-blue"
                  onClick={() => {
                    setLatencyMs(suggestedLatency);
                    onNotify(`Latência ajustada para ${suggestedLatency}ms e nota recalculada ao vivo!`);
                  }}
                >
                  <Zap size={13} /> Auto-Ajustar Latência ({suggestedLatency}ms) &amp; Recalcular
                </button>
              </div>
            )}

            {/* Replay Take + Upgrade 2 Auto-Ramp (+5 BPM) Action Strip */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                {lastTakeRef.current && (
                  <button
                    className={`btn btn-sm ${replaying ? 'btn-rose' : 'btn-blue'}`}
                    onClick={toggleReplayTake}
                  >
                    {replaying ? <Square size={13} /> : <Headphones size={13} />}{' '}
                    {replaying ? 'Parar Replay' : 'Ouvir Meu Take + Clique'}
                  </button>
                )}
                {report.overallScore >= 88 && (
                  <button
                    className="btn btn-sm btn-emerald"
                    onClick={() => startTake(Math.min(220, bpm + 5))}
                  >
                    <TrendingUp size={13} /> Subir p/ {Math.min(220, bpm + 5)} BPM &amp; Gravar Próximo!
                  </button>
                )}
              </div>
              <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                Arraste o slider <strong>Latência</strong> acima para recalcular este take em tempo real!
              </span>
            </div>

            {/* Top 4 Telemetry KPIs (including Groove Spread!) */}
            <div className="grid-4">
              <div className="card-subtle" style={{ textAlign: 'center', borderColor: report.overallScore >= 84 ? 'var(--emerald)' : 'var(--accent)' }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--text-muted)' }}>NOTA DO TAKE</div>
                <div className="display-num" style={{ fontSize: 34, fontWeight: 800, color: report.overallScore >= 84 ? 'var(--emerald)' : 'var(--accent)' }}>
                  {report.overallScore}% <span style={{ fontSize: 18 }}>({report.grade})</span>
                </div>
              </div>
              <div className="card-subtle" style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--text-muted)' }}>PRECISÃO DE NOTAS (PITCH)</div>
                <div className="display-num" style={{ fontSize: 30, fontWeight: 800, color: 'var(--blue)' }}>{report.pitchScore}%</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{report.hitCount}/{report.totalNotes} acertos</div>
              </div>
              <div className="card-subtle" style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--text-muted)' }}>PRECISÃO RÍTMICA (TIMING)</div>
                <div className="display-num" style={{ fontSize: 30, fontWeight: 800, color: 'var(--emerald)' }}>{report.timingScore}%</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Média: {report.avgOffsetMs >= 0 ? '+' : ''}{report.avgOffsetMs}ms • Pulso: ±{grooveSpreadMs}ms
                </div>
              </div>
              <div className="card-subtle" style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--text-muted)' }}>COMPASSO FOCO</div>
                <div className="display-num" style={{ fontSize: 30, fontWeight: 800, color: 'var(--rose)' }}>
                  #{report.weakestBar}
                </div>
                <button
                  className="btn btn-sm btn-primary"
                  style={{ marginTop: 4 }}
                  onClick={() => {
                    setBarRange([report.weakestBar, report.weakestBar]);
                    setBpm(report.coach.recommendedBpm);
                    setPhase('ready');
                    setReport(null);
                  }}
                >
                  <RotateCcw size={12} /> Isolar a {report.coach.recommendedBpm} BPM
                </button>
              </div>
            </div>

            <SyncedTabStrip
              events={timeline.events}
              activeIdx={-1}
              evaluatedNotes={report.notes}
              onIsolateBar={(bNum) => {
                setBarRange([bNum, bNum]);
                setPhase('ready');
                setReport(null);
              }}
            />

            {/* Per-Note Millisecond Deviation Timeline (SVG) */}
            <div className="card-subtle">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--accent)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Activity size={14} /> TIMELINE DE DESVIO RÍTMICO NOTA-POR-NOTA (MILISSEGUNDOS)
                </span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Acima = Atrasado (+ms) • Abaixo = Apressado (−ms) • Verde = ±32ms • Latência: {latencyMs}ms
                </span>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <svg
                  viewBox={`0 0 ${Math.max(520, report.notes.length * 30 + 40)} 114`}
                  style={{ width: '100%', minWidth: 480, height: 114, display: 'block' }}
                >
                  <line x1="20" y1="55" x2={Math.max(500, report.notes.length * 30 + 20)} y2="55" stroke="rgba(255,255,255,0.22)" strokeDasharray="4 4" />
                  {report.notes.map((n, i) => {
                    const cx = 32 + i * 30;
                    const clamped = n.offsetMs !== null ? Math.max(-120, Math.min(120, n.offsetMs)) : 0;
                    const barH = Math.abs(clamped) * 0.34;
                    const y = clamped >= 0 ? 55 - barH : 55;
                    const fill =
                      n.status === 'perfect'
                        ? '#2dd4bf'
                        : n.status === 'early' || n.status === 'late'
                        ? '#f3a96b'
                        : '#fb7185';
                    return (
                      <g key={i}>
                        {n.offsetMs !== null ? (
                          <rect x={cx - 6} y={y} width={12} height={Math.max(4, barH)} rx={3} fill={fill} />
                        ) : (
                          <circle cx={cx} cy={55} r={5} fill="none" stroke="#fb7185" strokeWidth={2} />
                        )}
                        <text x={cx} y={102} textAnchor="middle" fontSize="9" fill="#f5f1eb" fontFamily="JetBrains Mono, monospace">
                          {n.expectedNoteName}
                        </text>
                        <text x={cx} y={112} textAnchor="middle" fontSize="8" fill={fill} fontFamily="JetBrains Mono, monospace">
                          {n.playedNoteName ?? '×'}
                        </text>
                        <title>
                          {`Nota #${i + 1} • Esperada: ${n.expectedNoteName} (C${n.string} Casa ${n.fret}) • Captada: ${n.playedNoteName ?? 'Perdida'}${n.offsetMs !== null ? ` (${n.offsetMs >= 0 ? '+' : ''}${n.offsetMs}ms)` : ''}`}
                        </title>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Upgrade 2: Exercise BPM × Accuracy Progression History */}
            {exerciseHistory.length > 0 && (
              <div className="card-subtle">
                <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--emerald)', marginBottom: 7, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <TrendingUp size={13} /> HISTÓRICO DE EVOLUÇÃO NESTE EXERCÍCIO ({exerciseHistory.length} TAKES)
                </div>
                <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
                  {exerciseHistory.slice(0, 8).reverse().map((tk) => (
                    <div
                      key={tk.id}
                      className="mono"
                      style={{
                        padding: '6px 9px',
                        borderRadius: 8,
                        background: 'var(--bg-card)',
                        border: `1px solid ${tk.overall_score >= 88 ? 'var(--emerald)' : 'var(--border)'}`,
                        fontSize: 11,
                        flexShrink: 0,
                      }}
                    >
                      <div style={{ fontWeight: 800, color: tk.overall_score >= 88 ? 'var(--emerald)' : 'var(--accent)' }}>
                        {tk.bpm} BPM → {tk.overall_score}% ({tk.grade})
                      </div>
                      <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>
                        Pitch {tk.pitch_score}% • {tk.avg_offset_ms >= 0 ? '+' : ''}{tk.avg_offset_ms}ms
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Maestro ArtGuitar — Offline Contextual Coach Prescription */}
            <div className="card" style={{ borderColor: 'var(--border-strong)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 6 }}>
                <Sparkles size={16} style={{ color: 'var(--accent)' }} />
                <span className="pill pill-accent">MAESTRO ARTGUITAR — PLANO CIRÚRGICO DE 20 MIN (100% OFFLINE)</span>
              </div>
              <h3 style={{ margin: '4px 0 4px', fontSize: 15.5 }}>{report.coach.headline}</h3>
              <p style={{ margin: '0 0 12px', fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                {report.coach.diagnosis}
              </p>
              <div className="grid-2">
                {report.coach.steps.map((st, i) => (
                  <div key={i} className="card-subtle" style={{ padding: '10px 12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <strong style={{ fontSize: 12.5 }}>{i + 1}. {st.title}</strong>
                      <span className="pill mono">{st.minutes} min • {st.bpm} BPM</span>
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>{st.detail}</div>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    setBpm(report.coach.recommendedBpm);
                    setBarRange(report.overallScore < 90 ? [report.weakestBar, report.weakestBar] : null);
                    setPhase('ready');
                    setReport(null);
                  }}
                >
                  <Target size={14} /> Aplicar Plano Agora ({report.coach.recommendedBpm} BPM)
                </button>
                <button className="btn btn-sm btn-primary" onClick={onClose}>
                  <Award size={14} /> Concluir &amp; Ver no Painel
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
