// ============================================================================
// ARTGUITAR v5 — Pillar 2: 12-Key & Full-Neck Scale Mastery Trainer
// Teaches connecting positions across all 24 frets + rotating 12 keys inside
// a fixed hand zone ("Sem Tirar a Mão"), with AlphaTab, Wait Mode & Maestro 5ms!
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Square, Download, Target, Repeat, Guitar } from 'lucide-react';
import {
  generateScaleMasteryStudy,
  mod12,
  SCALE_MASTERY_MODES,
  spellPitchClass,
  type KeyRotationOrder,
  type PitchClass,
  type ScaleMasteryModeId,
  type TuningDef,
} from '../../theory';
import { apiClient } from '../../api/client';
import { audioEngine } from '../../audio/karplusEngine';
import { useOptionalPersistentAudio } from '../../context/PersistentAudioHost';
import { AlphaTabStage, type AlphaTabStageHandle } from '../../components/SoloDeconstructor/AlphaTabStage';
import type { FretboardArrow, FretboardDot } from '../../components/Fretboard/InteractiveFretboard';
import type { EvaluateTargetPayload } from '../practice/PerformanceEvaluatorModal';

export interface MasteryOverlayPayload {
  dots: FretboardDot[];
  arrows: FretboardArrow[];
  highlightWindow: [number, number] | null;
}

export interface ScaleMastery12KeysPanelProps {
  rootPc: PitchClass;
  scaleId: string;
  tuning: TuningDef;
  onOverlayChange: (overlay: MasteryOverlayPayload) => void;
  onLaunchEvaluator?: (target: EvaluateTargetPayload) => void;
  onNotify: (msg: string) => void;
}

const KEY_ORDERS: readonly { id: KeyRotationOrder; label: string }[] = [
  { id: 'cycle4', label: 'Ciclo de 4ªs (C → F → Bb...)' },
  { id: 'cycle5', label: 'Ciclo de 5ªs (C → G → D...)' },
  { id: 'chromatic', label: 'Cromático (+1 semitom)' },
  { id: 'major3rds', label: '3ªs Maiores (Coltrane)' },
  { id: 'single', label: 'Tom Atual Apenas' },
];

const FRET_ZONES: readonly { id: string; label: string; range: [number, number] }[] = [
  { id: '0_5', label: 'Casas 0–5 (Aberta)', range: [0, 5] },
  { id: '4_9', label: 'Casas 4–9 (Central)', range: [4, 9] },
  { id: '7_12', label: 'Casas 7–12 (Média-Aguda)', range: [7, 12] },
  { id: '9_15', label: 'Casas 9–15 (Solo)', range: [9, 15] },
  { id: '12_18', label: 'Casas 12–18 (Oitava)', range: [12, 18] },
];

export const ScaleMastery12KeysPanel: React.FC<ScaleMastery12KeysPanelProps> = ({
  rootPc,
  scaleId,
  tuning,
  onOverlayChange,
  onLaunchEvaluator,
  onNotify,
}) => {
  const persistent = useOptionalPersistentAudio();
  const alphaRef = useRef<AlphaTabStageHandle | null>(null);

  const [mode, setMode] = useState<ScaleMasteryModeId>('full_neck_connected');
  const [keyOrder, setKeyOrder] = useState<KeyRotationOrder>('cycle4');
  const [zoneId, setZoneId] = useState<string>('4_9');
  const [intervalStep, setIntervalStep] = useState<2 | 3 | 5>(2);
  const [unitarStringIdx, setUnitarStringIdx] = useState<number>(1);
  const [speedPct, setSpeedPct] = useState<number>(85);
  const [loopOn, setLoopOn] = useState<boolean>(true);
  const [playing, setPlaying] = useState<boolean>(false);
  const [activeBeatIdx, setActiveBeatIdx] = useState<number>(-1);
  const [waitMode, setWaitMode] = useState<boolean>(false);
  const [waitCursor, setWaitCursor] = useState<number>(0);
  const [waitCompleted, setWaitCompleted] = useState<boolean>(false);
  const [alphaReady, setAlphaReady] = useState<boolean>(false);

  const activeZone = useMemo(
    () => FRET_ZONES.find((z) => z.id === zoneId) ?? FRET_ZONES[1],
    [zoneId]
  );

  const study = useMemo(
    () =>
      generateScaleMasteryStudy({
        mode,
        rootPc,
        scaleId,
        keyOrder: mode === 'full_neck_connected' || mode === 'diagonal_3oct' || mode === 'diatonic_triads' ? 'single' : keyOrder,
        fretWindow: activeZone.range,
        intervalStep,
        unitarStringIdx,
        bpm: 100,
        tuning,
      }),
    [mode, rootPc, scaleId, keyOrder, activeZone.range, intervalStep, unitarStringIdx, tuning]
  );

  useEffect(() => {
    onOverlayChange({
      dots: study.dots,
      arrows: study.arrows,
      highlightWindow: study.highlightWindow,
    });
  }, [study, onOverlayChange]);

  useEffect(() => {
    setWaitCursor(0);
    setWaitCompleted(false);
    setActiveBeatIdx(-1);
  }, [study.title, study.beats.length]);

  const stopPlay = () => {
    audioEngine.stopSequence();
    alphaRef.current?.stop();
    setPlaying(false);
    setActiveBeatIdx(-1);
  };

  useEffect(() => () => audioEngine.stopSequence(), []);

  // Wait Mode — listens to live guitar pitch via PersistentAudioHost
  useEffect(() => {
    if (!waitMode || waitCompleted || !persistent?.liveInputEnabled) return;
    const liveMidi = persistent.livePitch?.midi;
    const conf = persistent.livePitch?.confidence ?? 0;
    if (!liveMidi || conf < 0.72 || !study.beats.length) return;
    const targetBeat = study.beats[waitCursor];
    const n = targetBeat?.notes?.[0];
    if (!n) return;
    const s0 = Math.max(0, Math.min(5, n.s - 1));
    const targetMidi = tuning.midi[s0] + n.f;
    if (mod12(liveMidi) === mod12(targetMidi)) {
      if (waitCursor + 1 >= study.beats.length) {
        setWaitCompleted(true);
        onNotify('Estudo concluído no Modo Espera com a guitarra!');
      } else {
        setWaitCursor((c) => c + 1);
      }
    }
  }, [waitMode, waitCompleted, waitCursor, persistent?.liveInputEnabled, persistent?.livePitch, study.beats, tuning, onNotify]);

  const handleTogglePlay = () => {
    if (alphaReady && alphaRef.current) {
      alphaRef.current.playPause();
      return;
    }
    if (playing) {
      stopPlay();
      return;
    }
    if (!study.beats.length) return;
    setPlaying(true);
    const effBpm = Math.max(40, Math.round((study.bpm * speedPct) / 100));
    audioEngine.playBeats(
      study.beats,
      effBpm,
      0,
      tuning.midi,
      (bi) => setActiveBeatIdx(bi),
      () => {
        setPlaying(false);
        setActiveBeatIdx(-1);
      }
    );
  };

  const handleExportGp5 = async () => {
    const blob = await apiClient.exportGp5({
      title: study.title,
      bpm: study.bpm,
      beats: study.beats,
      tuning: [...tuning.midi],
    });
    if (!blob) {
      onNotify('Falha ao exportar .gp5.');
      return;
    }
    if (typeof document !== 'undefined' && typeof URL !== 'undefined') {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${study.title.replace(/[^a-zA-Z0-9_-]+/g, '_')}.gp5`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }
    onNotify('Estudo exportado em .gp5!');
  };

  const modeMeta = SCALE_MASTERY_MODES.find((m) => m.id === mode) ?? SCALE_MASTERY_MODES[0];

  const handleOpenMaestro = () => {
    if (!onLaunchEvaluator) return;
    onLaunchEvaluator({
      itemKey: `mastery_${mode}_${rootPc}_${scaleId}`,
      title: study.title,
      category: 'custom',
      bpm: study.bpm,
      beats: study.beats,
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Top Mode & Config Card */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '12px 14px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {SCALE_MASTERY_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`btn btn-sm ${mode === m.id ? 'btn-primary' : ''}`}
              onClick={() => {
                stopPlay();
                setMode(m.id);
              }}
              title={m.desc}
            >
              {m.shortLabel}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)', flex: '1 1 280px' }}>
            <strong style={{ color: 'var(--text-main)' }}>{modeMeta.label}:</strong> {modeMeta.desc}
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {(mode === 'same_zone_12keys' || mode === 'melodic_intervals' || mode === 'groups_precision' || mode === 'unitar_horizontal') && (
              <select
                className="select"
                value={keyOrder}
                onChange={(e) => {
                  stopPlay();
                  setKeyOrder(e.target.value as KeyRotationOrder);
                }}
                style={{ fontSize: 11.5 }}
              >
                {KEY_ORDERS.map((ko) => (
                  <option key={ko.id} value={ko.id}>{ko.label}</option>
                ))}
              </select>
            )}

            {mode === 'same_zone_12keys' && (
              <select
                className="select"
                value={zoneId}
                onChange={(e) => {
                  stopPlay();
                  setZoneId(e.target.value);
                }}
                style={{ fontSize: 11.5 }}
              >
                {FRET_ZONES.map((z) => (
                  <option key={z.id} value={z.id}>{z.label}</option>
                ))}
              </select>
            )}

            {mode === 'melodic_intervals' && (
              <div style={{ display: 'flex', gap: 4 }}>
                {([2, 3, 5] as const).map((iv) => (
                  <button
                    key={iv}
                    type="button"
                    className={`btn btn-sm ${intervalStep === iv ? 'btn-emerald' : ''}`}
                    onClick={() => setIntervalStep(iv)}
                  >
                    {iv === 2 ? '3ªs' : iv === 3 ? '4ªs' : '6ªs'}
                  </button>
                ))}
              </div>
            )}

            {mode === 'unitar_horizontal' && (
              <select
                className="select mono"
                value={unitarStringIdx}
                onChange={(e) => setUnitarStringIdx(Number(e.target.value))}
                style={{ fontSize: 11.5 }}
              >
                {[0, 1, 2, 3, 4, 5].map((sIdx) => (
                  <option key={sIdx} value={sIdx}>Corda {sIdx + 1}</option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Keys sequence strip */}
        {study.stepsSummary.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {study.stepsSummary.map((st, idx) => (
              <span
                key={`${st.keyName}_${idx}`}
                className="pill mono"
                style={{
                  fontSize: 10,
                  textTransform: 'none',
                  borderColor: 'var(--border-active)',
                }}
              >
                c.{st.barStart}: {st.label}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Controls + AlphaTab + Wait Mode */}
      <div className="card" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            padding: '8px 12px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-subtle)',
          }}
        >
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm btn-primary" onClick={handleTogglePlay}>
              {playing ? <Square size={12} /> : <Play size={12} />}
              {playing ? 'Parar' : `Tocar (${Math.round((study.bpm * speedPct) / 100)} BPM)`}
            </button>
            {[65, 75, 85, 100].map((p) => (
              <button
                key={p}
                type="button"
                className={`btn btn-sm mono ${speedPct === p ? 'btn-blue' : ''}`}
                onClick={() => setSpeedPct(p)}
              >
                {p}%
              </button>
            ))}
            <button
              type="button"
              className={`btn btn-sm ${loopOn ? 'btn-emerald' : ''}`}
              onClick={() => setLoopOn((v) => !v)}
            >
              <Repeat size={12} /> Loop
            </button>
          </div>

          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${waitMode ? 'btn-emerald' : ''}`}
              onClick={() => {
                setWaitMode((w) => !w);
                setWaitCursor(0);
                setWaitCompleted(false);
              }}
              title="Avança automaticamente a partitura quando você acertar cada nota na guitarra"
            >
              <Guitar size={12} /> {waitMode ? 'Modo Espera ON' : 'Modo Espera'}
            </button>
            {onLaunchEvaluator && (
              <button type="button" className="btn btn-sm btn-emerald" onClick={handleOpenMaestro}>
                <Target size={12} /> Maestro 5ms
              </button>
            )}
            <button type="button" className="btn btn-sm" onClick={handleExportGp5}>
              <Download size={12} /> .gp5
            </button>
          </div>
        </div>

        {/* Wait Mode Live Banner */}
        {waitMode && (
          <div
            style={{
              padding: '6px 12px',
              background: 'rgba(20, 216, 165, 0.08)',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: 12,
            }}
          >
            <span>
              {persistent?.liveInputEnabled ? (
                waitCompleted ? (
                  <strong style={{ color: 'var(--emerald)' }}>Estudo 100% concluído!</strong>
                ) : (
                  <>
                    Nota alvo{' '}
                    <strong className="mono" style={{ color: 'var(--accent)' }}>
                      {(() => {
                        const n = study.beats[waitCursor]?.notes?.[0];
                        if (!n) return '—';
                        const midi = tuning.midi[Math.max(0, Math.min(5, n.s - 1))] + n.f;
                        return `${spellPitchClass(mod12(midi), false)} (C${n.s}·c${n.f})`;
                      })()}
                    </strong>{' '}
                    • {waitCursor + 1}/{study.beats.length}
                  </>
                )
              ) : (
                <span style={{ color: 'var(--amber)' }}>Clique em "Plugar Guitarra" no topo para usar o Modo Espera ao vivo.</span>
              )}
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setWaitCursor(0);
                setWaitCompleted(false);
              }}
            >
              Reiniciar
            </button>
          </div>
        )}

        <AlphaTabStage
          ref={alphaRef}
          alphaTex={study.alphaTex}
          speedPct={speedPct}
          loopOn={loopOn}
          metronomeOn={false}
          staveProfile="Default"
          onReadyChange={setAlphaReady}
          onPlayingChange={setPlaying}
          heightStyle={{ minHeight: 230, maxHeight: 340 }}
        />

        {/* Compact SSR-safe TabStrip summary */}
        {!alphaReady && (
          <div className="mono" style={{ padding: '8px 12px', fontSize: 11, color: 'var(--text-muted)', display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {study.beats.slice(0, 32).map((b, i) => {
              const n = b.notes[0];
              if (!n) return null;
              const isCur = i === activeBeatIdx || (waitMode && i === waitCursor);
              return (
                <span
                  key={i}
                  style={{
                    padding: '2px 5px',
                    borderRadius: 4,
                    background: isCur ? 'var(--accent)' : 'var(--bg-subtle)',
                    color: isCur ? '#081018' : 'var(--text-main)',
                    fontWeight: isCur ? 800 : 500,
                  }}
                >
                  C{n.s}:{n.f}
                </span>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
