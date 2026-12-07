// ============================================================================
// ARTGUITAR 3.0 — Symmetric Arpeggio Cycles & Triad Pairs in the Same Region
// Interactive Studio Panel:
//   - 12 Keys, 6 Qualities, 5 Cycle Movements (b3rds, M3rds, 2M, 4J, Triad Pairs)
//   - 3 Fixed Regions (4-9, 7-12, 10-15) & Melodic Contour (Sobe/Desce vs Asc)
//   - 3 Clickable Steps (Base -> Horizontal -> Stacked in Same Region)
//   - Live Chord HUD + Mini-Diagram + Synced Fretboard + TAB + Maestro (ms) + Studio TAB/GP8
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import {
  Play,
  Square,
  Repeat,
  Mic,
  FileMusic,
  Sparkles,
  Layers,
  ArrowUpDown,
  ArrowUp,
} from 'lucide-react';
import {
  CYCLE_MOVEMENTS,
  CYCLE_QUALITIES,
  CYCLE_REGIONS,
  SHARP_NAMES,
  TUNINGS,
  generateArpeggioCycleStudy,
  type CycleContourMode,
  type CycleMovementId,
  type CycleQualityId,
  type CycleRegionId,
  type CycleStepMode,
  type PitchClass,
  type TuningDef,
} from '../../theory';
import {
  InteractiveFretboard,
  type FretboardDot,
} from '../../components/Fretboard/InteractiveFretboard';
import { audioEngine } from '../../audio/karplusEngine';
import type { StudioScorePayload } from '../../api/client';
import type { EvaluateTargetPayload } from '../practice/PerformanceEvaluatorModal';
import { formatAsciiTab } from '../../components/Tab/TabStrip';

export interface ArpeggioCyclesPanelProps {
  rootPc: PitchClass;
  onChangeRootPc?: (pc: PitchClass) => void;
  tuning?: TuningDef;
  initialMovement?: CycleMovementId;
  initialQuality?: CycleQualityId;
  initialStep?: CycleStepMode;
  onSendToStudio: (score: StudioScorePayload) => void;
  onLaunchEvaluator?: (target: EvaluateTargetPayload) => void;
  onNotify?: (msg: string) => void;
}

export const ArpeggioCyclesPanel: React.FC<ArpeggioCyclesPanelProps> = ({
  rootPc,
  onChangeRootPc,
  tuning = TUNINGS.standard,
  initialMovement = 'minor_thirds',
  initialQuality = 'm7',
  initialStep = 3,
  onSendToStudio,
  onLaunchEvaluator,
  onNotify,
}) => {
  const [localRoot, setLocalRoot] = useState<PitchClass>(rootPc);
  const [quality, setQuality] = useState<CycleQualityId>(initialQuality);
  const [movement, setMovement] = useState<CycleMovementId>(initialMovement);
  const [regionId, setRegionId] = useState<CycleRegionId>('low');
  const [step, setStep] = useState<CycleStepMode>(initialStep);
  const [contour, setContour] = useState<CycleContourMode>('alternating');
  const [bpm, setBpm] = useState<number>(96);
  const [loop, setLoop] = useState<boolean>(false);
  const [playing, setPlaying] = useState<boolean>(false);
  const [activeBeatIdx, setActiveBeatIdx] = useState<number>(-1);
  const [focusedChordIdx, setFocusedChordIdx] = useState<number | null>(null);

  useEffect(() => {
    setLocalRoot(rootPc);
  }, [rootPc]);

  useEffect(() => {
    if (initialMovement) setMovement(initialMovement);
  }, [initialMovement]);

  useEffect(() => {
    if (initialQuality) setQuality(initialQuality);
  }, [initialQuality]);

  useEffect(() => {
    if (initialStep) setStep(initialStep);
  }, [initialStep]);

  useEffect(() => {
    return () => {
      audioEngine.stopSequence();
    };
  }, []);

  const stopPlay = () => {
    audioEngine.stopSequence();
    setPlaying(false);
    setActiveBeatIdx(-1);
  };

  const study = useMemo(
    () =>
      generateArpeggioCycleStudy({
        rootPc: localRoot,
        quality,
        movement,
        regionId,
        step,
        contour,
        tuning,
      }),
    [localRoot, quality, movement, regionId, step, contour, tuning]
  );

  // Active note & active chord during playback (or manual focus)
  const activeNote = activeBeatIdx >= 0 ? study.sequence[activeBeatIdx] : null;
  const liveChordIdx = activeNote
    ? activeNote.chordIndex
    : focusedChordIdx !== null
    ? focusedChordIdx
    : 0;
  const liveChord = study.chords[liveChordIdx] ?? study.chords[0];

  // Build fretboard dots: during playback show active chord prominently + ghost others;
  // when idle show focused chord (or all chords in Step 3 / Step 2)
  const fretboardDots = useMemo<FretboardDot[]>(() => {
    const out: FretboardDot[] = [];
    const seen = new Set<string>();

    const showOnlyActive = activeNote !== null || focusedChordIdx !== null;
    const primaryIdx = liveChordIdx;

    // First add primary chord notes
    const primaryPos = study.positionsByChord[primaryIdx] ?? [];
    for (const n of primaryPos) {
      const k = `${n.s}_${n.f}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const isPlayingNow = activeNote ? activeNote.s === n.s && activeNote.f === n.f : false;
      out.push({
        s: n.s,
        f: n.f,
        label: n.isRoot ? `${n.noteName}` : n.intervalLabel,
        role: isPlayingNow ? 'characteristic' : n.isRoot ? 'root' : 'third',
        pulse: isPlayingNow,
      });
    }

    // Add other chords in the cycle (subtle pivot/extension markers)
    if (!showOnlyActive || step === 2) {
      study.positionsByChord.forEach((arr, cIdx) => {
        if (cIdx === primaryIdx) return;
        for (const n of arr) {
          const k = `${n.s}_${n.f}`;
          if (seen.has(k)) continue;
          seen.add(k);
          out.push({
            s: n.s,
            f: n.f,
            label: n.noteName,
            role: n.isRoot ? 'pivot' : 'fifth',
          });
        }
      });
    }

    return out;
  }, [study, activeNote, focusedChordIdx, liveChordIdx, step]);

  const activeKeys = useMemo<Set<string>>(() => {
    if (!activeNote) return new Set();
    return new Set([`${activeNote.s}_${activeNote.f}`]);
  }, [activeNote]);

  const togglePlay = () => {
    if (playing) {
      stopPlay();
      return;
    }
    setPlaying(true);
    const run = () => {
      audioEngine.playBeats(
        study.beats,
        bpm,
        0,
        tuning.midi,
        (idx) => setActiveBeatIdx(idx),
        () => {
          if (loop) run();
          else {
            setPlaying(false);
            setActiveBeatIdx(-1);
          }
        }
      );
    };
    run();
  };

  const handleSendToStudio = () => {
    onSendToStudio({
      title: study.title,
      bpm,
      rootPc: localRoot,
      beats: study.beats,
      tuningMidis: tuning.midi,
    });
    onNotify?.(`Ciclo "${study.title}" enviado para o Estúdio TAB / GP8!`);
  };

  const handleEvaluateMaestro = () => {
    if (!onLaunchEvaluator) return;
    stopPlay();
    onLaunchEvaluator({
      itemKey: `cycle:${movement}:${quality}:${localRoot}:s${step}`,
      category: 'custom',
      title: study.title,
      bpm,
      beats: study.beats,
    });
  };

  const handleRootChange = (pc: PitchClass) => {
    stopPlay();
    setLocalRoot(pc);
    onChangeRootPc?.(pc);
  };

  // Compact Mini-Diagram frets for the currently active chord
  const miniPositions = study.positionsByChord[liveChordIdx] ?? [];
  const miniMinFret =
    miniPositions.length > 0 ? Math.max(1, Math.min(...miniPositions.map((n) => n.f))) : study.region.minFret;
  const miniSpan = 6;
  const moveInfo = CYCLE_MOVEMENTS.find((m) => m.id === movement) ?? CYCLE_MOVEMENTS[0];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Header & Controls Card */}
      <div className="card" style={{ borderColor: 'var(--border-strong)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <div>
            <span className="pill pill-accent">
              <Sparkles size={11} /> CICLOS SIMÉTRICOS &amp; TRIAD PAIRS NA MESMA REGIÃO (OUTSIDE / FUSION / SHRED)
            </span>
            <h3 style={{ margin: '6px 0 2px', fontSize: 17 }}>{study.title}</h3>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{moveInfo.vibe}</div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button
              type="button"
              className={`btn btn-sm ${playing ? 'btn-rose' : 'btn-primary'}`}
              onClick={togglePlay}
            >
              {playing ? <><Square size={13} /> Parar</> : <><Play size={13} /> Ouvir Ciclo</>}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${loop ? 'btn-emerald' : ''}`}
              onClick={() => setLoop((v) => !v)}
              title="Repetir ciclo continuamente"
            >
              <Repeat size={13} /> Loop
            </button>
            {onLaunchEvaluator && (
              <button
                type="button"
                className="btn btn-sm btn-emerald"
                onClick={handleEvaluateMaestro}
              >
                <Mic size={13} /> Avaliar no Maestro (ms)
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm btn-blue"
              onClick={handleSendToStudio}
            >
              <FileMusic size={13} /> Enviar para o Estúdio TAB / GP8
            </button>
          </div>
        </div>

        {/* 12-Key Strip */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center', marginBottom: 10 }}>
          <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-muted)', marginRight: 4 }}>TOM (12):</span>
          {SHARP_NAMES.map((nm, pc) => (
            <button
              key={pc}
              type="button"
              className={`btn btn-sm mono ${localRoot === pc ? 'btn-primary' : ''}`}
              style={{ padding: '3px 8px' }}
              onClick={() => handleRootChange(pc as PitchClass)}
            >
              {nm}
            </button>
          ))}
        </div>

        {/* Quality, Movement, Region, Contour & BPM Controls */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 12 }}>
          <label style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 5 }}>
            <strong>Qualidade:</strong>
            <select
              className="btn btn-sm"
              value={quality}
              onChange={(e) => {
                stopPlay();
                setQuality(e.target.value as CycleQualityId);
              }}
            >
              {CYCLE_QUALITIES.map((q) => (
                <option key={q.id} value={q.id}>{q.label}</option>
              ))}
            </select>
          </label>

          <label style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 5 }}>
            <strong>Ciclo:</strong>
            <select
              className="btn btn-sm"
              value={movement}
              onChange={(e) => {
                stopPlay();
                setMovement(e.target.value as CycleMovementId);
              }}
            >
              {CYCLE_MOVEMENTS.map((m) => (
                <option key={m.id} value={m.id}>{m.label}</option>
              ))}
            </select>
          </label>

          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <strong style={{ fontSize: 11.5 }}>Região:</strong>
            {CYCLE_REGIONS.map((r) => (
              <button
                key={r.id}
                type="button"
                className={`btn btn-sm mono ${regionId === r.id ? 'btn-emerald' : ''}`}
                onClick={() => {
                  stopPlay();
                  setRegionId(r.id);
                }}
              >
                {r.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <strong style={{ fontSize: 11.5 }}>Contorno:</strong>
            <button
              type="button"
              className={`btn btn-sm ${contour === 'alternating' ? 'btn-primary' : ''}`}
              onClick={() => {
                stopPlay();
                setContour('alternating');
              }}
              title="Sobe um arpejo e desce o próximo + nota de resolução final"
            >
              <ArrowUpDown size={12} /> Alternado (Sobe/Desce)
            </button>
            <button
              type="button"
              className={`btn btn-sm ${contour === 'ascending' ? 'btn-blue' : ''}`}
              onClick={() => {
                stopPlay();
                setContour('ascending');
              }}
            >
              <ArrowUp size={12} /> Sempre Ascendente
            </button>
          </div>

          <label className="mono" style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 5 }}>
            BPM: <strong>{bpm}</strong>
            <input
              type="range"
              min={60}
              max={160}
              step={4}
              value={bpm}
              onChange={(e) => setBpm(Number(e.target.value))}
              style={{ width: 84 }}
            />
          </label>
        </div>

        {/* 3 Clickable Pedagogical Steps */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 8 }}>
          {[
            {
              s: 1 as CycleStepMode,
              title: 'Passo 1 — Arpejo Base Isolado',
              desc: `Consolide ${study.chords[0]?.symbol} dentro de ${study.region.label}.`,
            },
            {
              s: 2 as CycleStepMode,
              title: 'Passo 2 — Mesmo Shape Horizontal',
              desc: `Mova o mesmo desenho pelo braço (${study.chords.map((c) => c.symbol).join(' → ')}).`,
            },
            {
              s: 3 as CycleStepMode,
              title: 'Passo 3 — Todos na Mesma Região ★',
              desc: `Empilhe o ciclo inteiro em ${study.region.label} sem deslocar a mão!`,
            },
          ].map((item) => (
            <button
              key={item.s}
              type="button"
              className="card-subtle"
              onClick={() => {
                stopPlay();
                setFocusedChordIdx(null);
                setStep(item.s);
              }}
              style={{
                textAlign: 'left',
                cursor: 'pointer',
                padding: '10px 12px',
                borderColor: step === item.s ? 'var(--accent)' : 'var(--border)',
                background:
                  step === item.s
                    ? 'color-mix(in srgb, var(--accent) 16%, var(--bg-subtle))'
                    : undefined,
              }}
            >
              <div style={{ fontSize: 12.5, fontWeight: 800, color: step === item.s ? 'var(--accent)' : 'var(--text-main)' }}>
                {item.title}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>{item.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Live Chord Chain HUD + Mini-Diagram of Active Arpeggio */}
      <div className="grid-2" style={{ gap: 12, alignItems: 'stretch' }}>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-muted)', marginBottom: 6 }}>
              <Layers size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              SEQUÊNCIA DO CICLO (CLIQUE EM UM ARPEJO PARA INSPECIONAR):
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {study.chords.map((ch, idx) => {
                const isLive = liveChordIdx === idx;
                return (
                  <button
                    key={`${ch.symbol}_${idx}`}
                    type="button"
                    className="card-subtle mono"
                    onClick={() => setFocusedChordIdx(focusedChordIdx === idx ? null : idx)}
                    style={{
                      cursor: 'pointer',
                      padding: '8px 12px',
                      borderColor: isLive ? ch.color : 'var(--border)',
                      borderWidth: isLive ? 2 : 1,
                      background: isLive
                        ? `color-mix(in srgb, ${ch.color} 22%, var(--bg-subtle))`
                        : undefined,
                    }}
                  >
                    <div style={{ fontSize: 14, fontWeight: 900, color: ch.color }}>{ch.symbol}</div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{ch.noteNames.join(' · ')}</div>
                  </button>
                );
              })}
              {focusedChordIdx !== null && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setFocusedChordIdx(null)}
                >
                  Ver Todos
                </button>
              )}
            </div>
          </div>

          <div
            className="card-subtle"
            style={{
              padding: '10px 12px',
              borderColor: liveChord?.color ?? 'var(--accent)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <div>
              <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--text-muted)' }}>
                {activeNote ? 'TOCANDO AGORA NO CICLO' : 'ARPEJO EM FOCO'}
              </div>
              <div className="mono" style={{ fontSize: 18, fontWeight: 900, color: liveChord?.color ?? 'var(--accent)' }}>
                {activeNote ? activeNote.chordSymbol : liveChord?.symbol}
              </div>
            </div>
            <div className="mono" style={{ fontSize: 12, textAlign: 'right' }}>
              <div>Notas: <strong>{liveChord?.noteNames.join(' – ')}</strong></div>
              {activeNote && (
                <div style={{ color: 'var(--emerald)' }}>
                  Corda {activeNote.s + 1} • Casa {activeNote.f} ({activeNote.noteName} / {activeNote.intervalLabel})
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Compact Mini-Diagram SVG for the Live Active Arpeggio */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: liveChord?.color ?? 'var(--accent)' }}>
              MINI-DIAGRAMA AO VIVO: {liveChord?.symbol} (Casas {miniMinFret}–{miniMinFret + miniSpan - 1})
            </span>
            <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
              {miniPositions.length} notas
            </span>
          </div>
          <svg
            viewBox="0 0 260 112"
            style={{ width: '100%', height: 112, background: 'var(--console-bg)', borderRadius: 10 }}
          >
            {/* 6 horizontal strings (e top -> E bottom) */}
            {[0, 1, 2, 3, 4, 5].map((s) => (
              <line
                key={s}
                x1={28}
                y1={14 + s * 16}
                x2={244}
                y2={14 + s * 16}
                stroke="rgba(226,232,240,0.38)"
                strokeWidth={0.8 + s * 0.16}
              />
            ))}
            {/* Vertical frets */}
            {Array.from({ length: miniSpan + 1 }).map((_, idx) => {
              const x = 28 + idx * 36;
              return (
                <g key={idx}>
                  <line x1={x} y1={14} x2={x} y2={94} stroke="rgba(148,163,184,0.35)" strokeWidth={1} />
                  {idx < miniSpan && (
                    <text
                      x={x + 18}
                      y={107}
                      textAnchor="middle"
                      fontSize={9}
                      fill="#94a3b8"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {miniMinFret + idx}
                    </text>
                  )}
                </g>
              );
            })}
            {/* Active chord dots */}
            {miniPositions.map((n, idx) => {
              const col = n.f - miniMinFret;
              if (col < 0 || col >= miniSpan) return null;
              const cx = 28 + col * 36 + 18;
              const cy = 14 + n.s * 16;
              const isHit = activeNote && activeNote.s === n.s && activeNote.f === n.f;
              return (
                <g key={`${n.s}_${n.f}_${idx}`}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isHit ? 7.5 : 6}
                    fill={isHit ? '#ffffff' : n.isRoot ? liveChord.color : '#1e293b'}
                    stroke={liveChord.color}
                    strokeWidth={isHit ? 2.5 : 1.6}
                  />
                  <text
                    x={cx}
                    y={cy + 3}
                    textAnchor="middle"
                    fontSize={7.5}
                    fontWeight={900}
                    fill={isHit || n.isRoot ? '#0c0b0a' : '#f8fafc'}
                  >
                    {n.intervalLabel}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Synced Full Interactive Fretboard */}
      <div className="card">
        <InteractiveFretboard
          tuning={tuning}
          dots={fretboardDots}
          activeKeys={activeKeys}
          maxFret={step === 2 ? 19 : 16}
          compact
        />
      </div>

      {/* Synced 6-String TAB */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <strong style={{ fontSize: 12 }}>
            TABLATURA SINCRONIZADA ({study.beats.length} notas • {contour === 'alternating' ? 'Sobe/Desce + Resolução' : 'Ascendente + Resolução'})
          </strong>
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            {study.subtitle}
          </span>
        </div>
        <pre
          className="mono"
          style={{
            margin: 0,
            padding: '10px 12px',
            borderRadius: 10,
            background: 'var(--console-bg)',
            color: 'var(--console-fg)',
            fontSize: 12,
            overflowX: 'auto',
            lineHeight: 1.55,
          }}
        >
          {formatAsciiTab(study.beats, { activeIdx: activeBeatIdx, maxBeats: study.beats.length, barSize: 7 })}
        </pre>
      </div>
    </div>
  );
};
