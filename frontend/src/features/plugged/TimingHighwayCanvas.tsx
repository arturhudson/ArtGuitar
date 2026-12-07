// ============================================================================
// ARTGUITAR v4.0 — 60fps Visual Timing Highway & Auto-Speed Ramp (R3.3)
// Coupled to PersistentAudioHost AudioContext clock + low-latency onset engine.
// ============================================================================

import React, { useEffect, useRef, useState } from 'react';
import { Play, Square, Zap } from 'lucide-react';
import { audioEngine } from '../../audio/karplusEngine';
import { useOptionalPersistentAudio } from '../../context/PersistentAudioHost';

export interface TimingHighwayNote {
  index: number;
  s: number; // 0..5 (0 = high e, 5 = low E)
  f: number; // 0..24
  midi: number;
  noteName: string;
  quarterOffset: number;
  quarterLen: number;
}

export interface TimingHighwayRunSummary {
  hitCount: number;
  totalNotes: number;
  pocketPct: number;
  avgOffsetMs: number;
  accuracyPct: number;
  rampedToBpm?: number;
}

export interface TimingHighwayCanvasProps {
  title: string;
  notes: readonly TimingHighwayNote[];
  bpm: number;
  onChangeBpm: (bpm: number) => void;
  onActiveNoteChange?: (noteIdx: number) => void;
  onRunComplete?: (summary: TimingHighwayRunSummary) => void;
}

interface StampPoint {
  noteIdx: number;
  verdict: 'pocket' | 'early' | 'late';
  offsetMs: number;
}

export function evaluateHighwayHit(
  offsetMs: number,
  pocketWindowMs = 22
): { verdict: 'pocket' | 'early' | 'late'; score: number } {
  const abs = Math.abs(offsetMs);
  if (abs <= pocketWindowMs) return { verdict: 'pocket', score: 100 };
  const verdict = offsetMs < 0 ? 'early' : 'late';
  const score = Math.max(40, Math.round(100 - (abs - pocketWindowMs) * 0.9));
  return { verdict, score };
}

export function nextAutoRampState(
  currentBpm: number,
  cleanStreak: number,
  avgScore: number,
  autoRamp: boolean
): { nextBpm: number; nextStreak: number; ramped: boolean } {
  if (!autoRamp || avgScore < 85) {
    return { nextBpm: currentBpm, nextStreak: 0, ramped: false };
  }
  const incremented = cleanStreak + 1;
  if (incremented >= 2) {
    return {
      nextBpm: Math.min(240, Math.round(currentBpm + 4)),
      nextStreak: 0,
      ramped: true,
    };
  }
  return { nextBpm: currentBpm, nextStreak: incremented, ramped: false };
}

export function computeHighwayNoteX(
  noteQuarterOffset: number,
  currentQuarter: number,
  strikeX = 130,
  pxPerQuarter = 96
): number {
  return strikeX + (noteQuarterOffset - currentQuarter) * pxPerQuarter;
}

export const TimingHighwayCanvas: React.FC<TimingHighwayCanvasProps> = ({
  title,
  notes,
  bpm,
  onChangeBpm,
  onActiveNoteChange,
  onRunComplete,
}) => {
  const audio = useOptionalPersistentAudio();
  const lastOnset = audio?.lastOnset ?? null;
  const latencyCompMs = audio?.latencyCompMs ?? 28;

  const [running, setRunning] = useState<boolean>(false);
  const [autoRamp, setAutoRamp] = useState<boolean>(true);
  const [cleanStreak, setCleanStreak] = useState<number>(0);
  const [stamps, setStamps] = useState<StampPoint[]>([]);
  const [lastRunBanner, setLastRunBanner] = useState<string>('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const originSecRef = useRef<number>(0);
  const recordedSetRef = useRef<Set<number>>(new Set());
  const stampsRef = useRef<StampPoint[]>([]);
  const lastOnsetNonceRef = useRef<number>(0);
  const cleanStreakRef = useRef<number>(0);
  cleanStreakRef.current = cleanStreak;

  const stopHighway = () => {
    if (rafRef.current !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = null;
    audioEngine.stopClicks();
    setRunning(false);
    onActiveNoteChange?.(-1);
  };

  useEffect(() => {
    return () => stopHighway();
  }, []);

  // Process incoming real-time guitar onset while Highway runs
  useEffect(() => {
    if (!running || !lastOnset || lastOnset.nonce === lastOnsetNonceRef.current) return;
    lastOnsetNonceRef.current = lastOnset.nonce;

    const qSec = 60 / Math.max(40, bpm);
    let bestIdx = -1;
    let bestAbs = Infinity;
    for (const n of notes) {
      if (recordedSetRef.current.has(n.index)) continue;
      const expSec = originSecRef.current + n.quarterOffset * qSec;
      const diffMs = (lastOnset.sec - expSec) * 1000 - latencyCompMs;
      if (Math.abs(diffMs) < 165 && Math.abs(diffMs) < bestAbs) {
        bestAbs = Math.abs(diffMs);
        bestIdx = n.index;
      }
    }

    if (bestIdx >= 0) {
      recordedSetRef.current.add(bestIdx);
      const n = notes[bestIdx];
      const expSec = originSecRef.current + n.quarterOffset * qSec;
      const offsetMs = Math.round((lastOnset.sec - expSec) * 1000 - latencyCompMs);
      const { verdict } = evaluateHighwayHit(offsetMs, 22);
      const nextStamps = [...stampsRef.current, { noteIdx: bestIdx, verdict, offsetMs }];
      stampsRef.current = nextStamps;
      setStamps(nextStamps);
    }
  }, [running, lastOnset, notes, bpm, latencyCompMs]);

  const startHighway = async () => {
    stopHighway();
    let ac = audio?.audioCtx ?? null;
    if (!audio?.liveInputEnabled && audio?.ensureLiveInput) {
      ac = await audio.ensureLiveInput();
    }
    if (!ac) {
      try {
        ac = audioEngine.getCtx();
      } catch {
        return;
      }
    }
    if (ac.state === 'suspended') {
      await ac.resume().catch(() => {});
    }

    const qSec = 60 / Math.max(40, bpm);
    const countStart = ac.currentTime + 0.08;
    const origin = countStart + 4 * qSec;
    originSecRef.current = origin;
    recordedSetRef.current = new Set();
    stampsRef.current = [];
    setStamps([]);
    setLastRunBanner('');

    for (let i = 0; i < 4; i++) {
      audioEngine.playClick(i === 0, false, countStart + i * qSec, 1.0);
    }
    const totalQuarters = notes.length > 0 ? notes[notes.length - 1].quarterOffset + 2 : 8;
    for (let b = 0; b < Math.ceil(totalQuarters); b++) {
      audioEngine.playClick(b % 4 === 0, false, origin + b * qSec, 0.88);
    }

    setRunning(true);

    const renderFrame = () => {
      const now = ac!.currentTime;
      const curQ = (now - origin) / qSec;
      const strikeX = 130;
      const pxPerQ = 96;

      let active = -1;
      for (const n of notes) {
        if (Math.abs(curQ - n.quarterOffset) <= 0.35) active = n.index;
      }
      onActiveNoteChange?.(active);

      const cv = canvasRef.current;
      if (cv) {
        const ctx = cv.getContext?.('2d');
        if (ctx) {
          const w = cv.width;
          const h = cv.height;
          ctx.fillStyle = '#06080c';
          ctx.fillRect(0, 0, w, h);

          // 6 String rails
          for (let s = 0; s < 6; s++) {
            const y = 20 + s * 22;
            ctx.strokeStyle = 'rgba(255,255,255,0.08)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
          }

          // Pocket corridor (±22ms visual guide around strike line)
          const pocketHalfPx = Math.max(4, (0.022 / qSec) * pxPerQ);
          ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
          ctx.fillRect(strikeX - pocketHalfPx, 8, pocketHalfPx * 2, h - 16);

          // Cyan Strike Line
          ctx.strokeStyle = '#06b6d4';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(strikeX, 8);
          ctx.lineTo(strikeX, h - 8);
          ctx.stroke();

          // Scrolling Notes
          for (const n of notes) {
            const x = computeHighwayNoteX(n.quarterOffset, curQ, strikeX, pxPerQ);
            if (x < -30 || x > w + 30) continue;
            const y = 20 + n.s * 22;
            const stamp = stampsRef.current.find((st) => st.noteIdx === n.index);
            ctx.fillStyle = stamp
              ? stamp.verdict === 'pocket'
                ? '#10b981'
                : stamp.verdict === 'early'
                ? '#06b6d4'
                : '#f59e0b'
              : n.index === active
              ? '#f59e0b'
              : '#1e293b';
            ctx.beginPath();
            ctx.arc(x, y, 10, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 10px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(String(n.f), x, y + 3.5);
          }
        }
      }

      if (curQ >= totalQuarters) {
        stopHighway();
        const doneStamps = stampsRef.current;
        const total = Math.max(1, notes.length);
        const hitPct = Math.round((doneStamps.length / total) * 100);
        const pocketCnt = doneStamps.filter((s) => s.verdict === 'pocket').length;
        const pocketPct = Math.round((pocketCnt / total) * 100);
        const avgOff = doneStamps.length
          ? Math.round(doneStamps.reduce((a, b) => a + b.offsetMs, 0) / doneStamps.length)
          : 0;
        const avgScore = doneStamps.length
          ? Math.round(
              doneStamps.reduce((a, b) => a + evaluateHighwayHit(b.offsetMs, 22).score, 0) / total
            )
          : 0;

        const ramp = nextAutoRampState(bpm, cleanStreakRef.current, avgScore, autoRamp);
        setCleanStreak(ramp.nextStreak);
        if (ramp.ramped) {
          onChangeBpm(ramp.nextBpm);
        }

        let msg = `Rodada concluída: ${doneStamps.length}/${notes.length} ataques • Pocket ${pocketPct}% • Offset ${avgOff >= 0 ? '+' : ''}${avgOff}ms`;
        if (ramp.ramped) {
          msg += ` • AUTO-RAMP +4 BPM (${ramp.nextBpm} BPM)!`;
        }
        setLastRunBanner(msg);

        onRunComplete?.({
          hitCount: doneStamps.length,
          totalNotes: notes.length,
          pocketPct,
          avgOffsetMs: avgOff,
          accuracyPct: Math.max(hitPct, avgScore),
          rampedToBpm: ramp.ramped ? ramp.nextBpm : undefined,
        });
        return;
      }

      if (typeof requestAnimationFrame !== 'undefined') {
        rafRef.current = requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();
  };

  const pocketCount = stamps.filter((s) => s.verdict === 'pocket').length;
  const earlyCount = stamps.filter((s) => s.verdict === 'early').length;
  const lateCount = stamps.filter((s) => s.verdict === 'late').length;

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <span className="pill pill-emerald">TIMING HIGHWAY 60FPS &amp; AUTO-RAMP (+4 BPM)</span>
          <h3 style={{ margin: '6px 0 2px', fontSize: 16 }}>
            {title} • {bpm} BPM
          </h3>
          <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Acoplado ao clock WebAudio + Onset Engine ({latencyCompMs}ms comp.) • Janela Pocket ±22ms
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <label className="mono" style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={autoRamp}
              onChange={(e) => setAutoRamp(e.target.checked)}
            />
            Auto-Ramp (+4 BPM)
          </label>
          <button
            type="button"
            className={`btn btn-sm ${running ? 'btn-rose' : 'btn-emerald'}`}
            onClick={running ? stopHighway : startHighway}
          >
            {running ? <Square size={13} /> : <Play size={13} />}
            {running ? 'Parar Highway' : 'Iniciar Highway 60fps'}
          </button>
        </div>
      </div>

      <div className="oled-display" style={{ padding: 6 }}>
        <canvas
          ref={canvasRef}
          width={760}
          height={148}
          aria-label="Timing Highway 60fps"
          style={{ width: '100%', height: 148, display: 'block', borderRadius: 4 }}
        />
      </div>

      {lastRunBanner && (
        <div
          className="oled-display mono"
          style={{
            padding: '8px 12px',
            borderColor: 'var(--emerald)',
            color: 'var(--emerald)',
            fontSize: 12,
          }}
        >
          <Zap size={13} style={{ verticalAlign: 'middle', marginRight: 6 }} />
          {lastRunBanner}
        </div>
      )}

      <div className="mono" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 11 }}>
        <span className="pill pill-emerald">Pocket (±22ms): {pocketCount}</span>
        <span className="pill pill-blue">Adiantado: {earlyCount}</span>
        <span className="pill pill-accent">Atrasado: {lateCount}</span>
        <span className="pill">Série limpa p/ Ramp: {cleanStreak}/2</span>
      </div>
    </div>
  );
};
