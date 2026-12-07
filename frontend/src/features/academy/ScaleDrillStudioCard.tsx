// ============================================================================
// ARTGUITAR v5 — Tab 4 ("Teoria Viva"): Dedicated "Sobe & Desce" Scale Drill Studio
// Trains every scale in each Conservatory module up/down across 12 melodic &
// technical patterns, 4 directions, 5 fretboard geometries & 3 articulations!
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Square,
  Repeat,
  Download,
  Target,
  FileMusic,
  Guitar,
  Radio,
  Compass,
  Volume2,
  Zap,
} from 'lucide-react';
import {
  generateScaleDrill,
  mod12,
  SCALE_CATEGORIES,
  SCALE_DRILL_ARTICULATIONS,
  SCALE_DRILL_DIRECTIONS,
  SCALE_DRILL_GEOMETRIES,
  SCALE_DRILL_PATTERNS,
  SCALE_LIST,
  spellScale,
  TUNINGS,
  type PitchClass,
  type ScaleDrillArticulation,
  type ScaleDrillDirection,
  type ScaleDrillGeometry,
  type ScaleDrillPatternId,
} from '../../theory';
import type { ModuleScaleLink } from '../../data/liveTheoryModules';
import { apiClient, type StudioScorePayload } from '../../api/client';
import { audioEngine } from '../../audio/karplusEngine';
import { droneEngine } from '../../audio/droneEngine';
import { useOptionalPersistentAudio } from '../../context/PersistentAudioHost';
import { useStudioStore } from '../../store/useStudioStore';
import {
  InteractiveFretboard,
  computeLiveDegreeLabel,
} from '../../components/Fretboard/InteractiveFretboard';
import { AlphaTabStage, type AlphaTabStageHandle } from '../../components/SoloDeconstructor/AlphaTabStage';
import { TabStrip } from '../../components/Tab/TabStrip';
import type { EvaluateTargetPayload } from '../practice/PerformanceEvaluatorModal';

export interface ScaleDrillStudioCardProps {
  rootPc: PitchClass;
  moduleTitle: string;
  moduleScales: readonly ModuleScaleLink[];
  defaultScaleId: string;
  onLaunchEvaluator?: (target: EvaluateTargetPayload) => void;
  onSendToStudio?: (score: StudioScorePayload) => void;
  onOpenInFretboard?: (rootPc: PitchClass, scaleId: string) => void;
  onNotify?: (msg: string) => void;
}

export const ScaleDrillStudioCard: React.FC<ScaleDrillStudioCardProps> = ({
  rootPc,
  moduleTitle,
  moduleScales,
  defaultScaleId,
  onLaunchEvaluator,
  onSendToStudio,
  onOpenInFretboard,
  onNotify,
}) => {
  const persistent = useOptionalPersistentAudio();
  const wood = useStudioStore((s) => s.wood);
  const leftHanded = useStudioStore((s) => s.leftHanded);
  const droneOn = useStudioStore((s) => s.droneOn);
  const setDroneState = useStudioStore((s) => s.setDroneState);

  const alphaRef = useRef<AlphaTabStageHandle | null>(null);

  const [scaleId, setScaleId] = useState<string>(defaultScaleId || 'major');
  const [patternId, setPatternId] = useState<ScaleDrillPatternId>('linear');
  const [direction, setDirection] = useState<ScaleDrillDirection>('up_down');
  const [geometry, setGeometry] = useState<ScaleDrillGeometry>('3nps');
  const [positionIndex, setPositionIndex] = useState<number>(0);
  const [articulation, setArticulation] = useState<ScaleDrillArticulation>('alternate');
  const [subdivision, setSubdivision] = useState<'8' | '16'>('8');
  const [bpm, setBpm] = useState<number>(92);
  const [speedPct, setSpeedPct] = useState<number>(85);
  const [displayMode, setDisplayMode] = useState<'notes' | 'intervals'>('notes');
  const [loopOn, setLoopOn] = useState<boolean>(true);
  const [autoRamp, setAutoRamp] = useState<boolean>(false);
  const [playing, setPlaying] = useState<boolean>(false);
  const [activeBeatIdx, setActiveBeatIdx] = useState<number>(-1);
  const [alphaReady, setAlphaReady] = useState<boolean>(false);
  const [waitMode, setWaitMode] = useState<boolean>(false);
  const [waitCursor, setWaitCursor] = useState<number>(0);

  const loopCountRef = useRef<number>(0);
  const playbackCfgRef = useRef({ loopOn, autoRamp, bpm, speedPct });
  playbackCfgRef.current = { loopOn, autoRamp, bpm, speedPct };

  // Reset active scale when switching curriculum modules
  useEffect(() => {
    setScaleId(defaultScaleId || moduleScales[0]?.scaleId || 'major');
    setPositionIndex(0);
  }, [defaultScaleId, moduleScales]);

  const stopPlay = () => {
    audioEngine.stopSequence();
    alphaRef.current?.stop();
    setPlaying(false);
    setActiveBeatIdx(-1);
  };

  useEffect(() => () => audioEngine.stopSequence(), []);

  const spelledScale = useMemo(() => spellScale(rootPc, scaleId), [rootPc, scaleId]);

  const drill = useMemo(
    () =>
      generateScaleDrill({
        rootPc,
        scaleId,
        patternId,
        direction,
        geometry,
        positionIndex,
        articulation,
        subdivision,
        bpm,
        tuning: TUNINGS.standard,
      }),
    [rootPc, scaleId, patternId, direction, geometry, positionIndex, articulation, subdivision, bpm]
  );

  // Adjust position index smoothly if geometry changed & clamped
  useEffect(() => {
    if (drill.positionOptions.length && positionIndex >= drill.positionOptions.length) {
      setPositionIndex(0);
    }
  }, [drill.positionOptions.length, positionIndex]);

  useEffect(() => {
    setWaitCursor(0);
    setActiveBeatIdx(-1);
  }, [drill.title, drill.beats.length]);

  // Display mode remap for dots (Notas vs Intervalos)
  const fretboardDots = useMemo(() => {
    if (displayMode === 'notes') return drill.dots;
    return drill.dots.map((d) => ({
      ...d,
      label: d.subLabel || d.label,
    }));
  }, [drill.dots, displayMode]);

  const activeFretKeys = useMemo(() => {
    const idx = waitMode ? waitCursor : activeBeatIdx;
    if (idx < 0 || idx >= drill.beatFretKeys.length) return new Set<string>();
    return new Set([drill.beatFretKeys[idx]]);
  }, [waitMode, waitCursor, activeBeatIdx, drill.beatFretKeys]);

  // Live guitar Wait Mode — listens to pitch and advances each note of "Sobe & Desce"
  useEffect(() => {
    if (!waitMode || !persistent?.liveInputEnabled) return;
    const liveMidi = persistent.livePitch?.midi;
    const conf = persistent.livePitch?.confidence ?? 0;
    if (!liveMidi || conf < 0.72 || !drill.beatMidis.length) return;
    const expectedMidi = drill.beatMidis[waitCursor];
    if (expectedMidi === undefined) return;
    if (mod12(liveMidi) === mod12(expectedMidi)) {
      if (waitCursor + 1 >= drill.beatMidis.length) {
        setWaitCursor(0);
        onNotify?.(`Ciclo "${drill.title}" concluído na guitarra!`);
      } else {
        setWaitCursor((c) => c + 1);
      }
    }
  }, [waitMode, persistent?.liveInputEnabled, persistent?.livePitch, drill.beatMidis, drill.title, waitCursor, onNotify]);

  const togglePlay = () => {
    if (alphaReady && alphaRef.current) {
      alphaRef.current.playPause();
      return;
    }
    if (playing) {
      stopPlay();
      return;
    }
    if (!drill.beats.length) return;
    loopCountRef.current = 0;
    setPlaying(true);

    const runCycle = (curPct: number, curBpm: number) => {
      const effBpm = Math.max(40, Math.round((curBpm * curPct) / 100));
      audioEngine.playBeats(
        drill.beats,
        effBpm,
        0,
        TUNINGS.standard.midi,
        (bi) => setActiveBeatIdx(bi),
        () => {
          const cfg = playbackCfgRef.current;
          if (!cfg.loopOn) {
            stopPlay();
            return;
          }
          loopCountRef.current += 1;
          let nextPct = cfg.speedPct;
          if (cfg.autoRamp && loopCountRef.current % 2 === 0) {
            nextPct = Math.min(100, cfg.speedPct + 5);
            setSpeedPct(nextPct);
          }
          runCycle(nextPct, cfg.bpm);
        }
      );
    };
    runCycle(speedPct, bpm);
  };

  const handleToggleDrone = () => {
    const cleanPc = mod12(rootPc);
    if (droneOn) {
      droneEngine.stop();
      setDroneState({ on: false });
    } else {
      const flav = spelledScale.scale.isMinorType ? 'minor' : 'major';
      droneEngine.start(cleanPc, flav);
      setDroneState({ on: true, root: cleanPc, flavor: flav });
    }
  };

  const handleExportGp5 = async () => {
    const blob = await apiClient.exportGp5({
      title: drill.title,
      bpm: Math.round((bpm * speedPct) / 100),
      beats: drill.beats,
      tuning: [...TUNINGS.standard.midi],
    });
    if (!blob) {
      onNotify?.('Falha ao gerar arquivo .gp5.');
      return;
    }
    if (typeof document !== 'undefined' && typeof URL !== 'undefined') {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${drill.title.replace(/[^a-zA-Z0-9_-]+/g, '_')}.gp5`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }
    onNotify?.('Treino "Sobe & Desce" exportado em .gp5!');
  };

  const groupedAllScales = useMemo(
    () =>
      SCALE_CATEGORIES.map((cat) => ({
        cat,
        items: SCALE_LIST.filter((s) => s.category === cat.id),
      })),
    []
  );

  return (
    <div className="card" style={{ borderColor: 'var(--border-strong)', display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <span className="pill pill-emerald mono">ESTÚDIO DE ESCALAS • SOBE &amp; DESCE</span>
          <h3 style={{ margin: '5px 0 2px', fontSize: 16 }}>
            {drill.title}
          </h3>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {moduleTitle} • {drill.subtitle}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            className="select"
            value={scaleId}
            onChange={(e) => {
              stopPlay();
              setScaleId(e.target.value);
              setPositionIndex(0);
            }}
            aria-label="Selecionar qualquer escala para treinar"
            style={{ fontSize: 11.5, maxWidth: 230 }}
          >
            {groupedAllScales.map(({ cat, items }) => (
              <optgroup key={cat.id} label={cat.label}>
                {items.map((sc) => (
                  <option key={sc.id} value={sc.id}>{sc.name}</option>
                ))}
              </optgroup>
            ))}
          </select>

          {onOpenInFretboard && (
            <button type="button" className="btn btn-sm btn-blue" onClick={() => onOpenInFretboard(rootPc, scaleId)}>
              <Compass size={12} /> Ver no Braço
            </button>
          )}
        </div>
      </div>

      {/* Module Scales Quick Chips */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
        <span className="mono" style={{ fontSize: 10, fontWeight: 800, color: 'var(--text-muted)', marginRight: 2 }}>
          ESCALAS DA AULA:
        </span>
        {moduleScales.map((ms) => {
          const active = scaleId === ms.scaleId;
          return (
            <button
              key={ms.scaleId}
              type="button"
              className={`btn btn-sm ${active ? 'btn-primary' : ''}`}
              onClick={() => {
                stopPlay();
                setScaleId(ms.scaleId);
                setPositionIndex(0);
              }}
            >
              {ms.roleLabel}
            </button>
          );
        })}
      </div>

      {/* Interactive Interval & Note Ruler (hear Tônica -> Grau) */}
      <div className="card-subtle" style={{ padding: '8px 10px', display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <span className="mono" style={{ fontSize: 10, fontWeight: 800, color: 'var(--accent)', marginRight: 4 }}>
          GRAUS ({spelledScale.scale.shortName}):
        </span>
        {spelledScale.notes.map((sn, idx) => (
          <button
            key={`${sn.name}_${idx}`}
            type="button"
            className="btn btn-sm mono"
            style={{
              padding: '3px 8px',
              borderColor: sn.isCharacteristic ? 'var(--pink)' : sn.degree.semi === 0 ? 'var(--amber)' : 'var(--border)',
              color: sn.isCharacteristic ? 'var(--pink)' : sn.degree.semi === 0 ? 'var(--amber)' : 'var(--text-main)',
            }}
            onClick={() => {
              const rMidi = 48 + rootPc;
              const degMidi = rMidi + sn.degree.semi;
              audioEngine.playNote(rMidi, 0.32, 0.25, '');
              window.setTimeout(() => audioEngine.playNote(degMidi, 0.55, 0.3, ''), 240);
            }}
            title={`Ouvir intervalo ${sn.degree.label} (${sn.name}) em relação à tônica`}
          >
            <strong>{sn.name}</strong>
            <span style={{ opacity: 0.72, fontSize: 10 }}>({sn.degree.label})</span>
            <Volume2 size={10} style={{ opacity: 0.65 }} />
          </button>
        ))}
        <span className="mono" style={{ marginLeft: 'auto', fontSize: 10.5, color: 'var(--text-muted)' }}>
          Fórmula: {spelledScale.scale.formula}
        </span>
      </div>

      {/* 12 "Sobe & Desce" Patterns Grid */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div className="mono" style={{ fontSize: 10, fontWeight: 800, color: 'var(--emerald)' }}>
          PADRÕES MELÓDICOS &amp; TÉCNICOS (SOBE &amp; DESCE):
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {SCALE_DRILL_PATTERNS.map((pat) => (
            <button
              key={pat.id}
              type="button"
              className={`btn btn-sm ${patternId === pat.id ? 'btn-emerald' : ''}`}
              onClick={() => {
                stopPlay();
                setPatternId(pat.id);
                setSubdivision(pat.defaultSubdivision);
              }}
              title={`${pat.label} — ${pat.musicalGoalPt}`}
            >
              {pat.shortLabel}
            </button>
          ))}
        </div>
      </div>

      {/* Direction, Geometry, Position, Articulation, Subdivision Row */}
      <div
        className="card-subtle"
        style={{
          padding: '8px 10px',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
          alignItems: 'center',
        }}
      >
        <select
          className="select"
          value={direction}
          onChange={(e) => {
            stopPlay();
            setDirection(e.target.value as ScaleDrillDirection);
          }}
          aria-label="Direção do estudo"
          style={{ fontSize: 11.5 }}
        >
          {SCALE_DRILL_DIRECTIONS.map((d) => (
            <option key={d.id} value={d.id}>{d.label}</option>
          ))}
        </select>

        <select
          className="select"
          value={geometry}
          onChange={(e) => {
            stopPlay();
            setGeometry(e.target.value as ScaleDrillGeometry);
            setPositionIndex(0);
          }}
          aria-label="Geometria no braço"
          style={{ fontSize: 11.5 }}
        >
          {SCALE_DRILL_GEOMETRIES.map((g) => (
            <option key={g.id} value={g.id}>{g.label}</option>
          ))}
        </select>

        {drill.positionOptions.length > 0 && (
          <select
            className="select mono"
            value={drill.positionIndex}
            onChange={(e) => {
              stopPlay();
              setPositionIndex(Number(e.target.value));
            }}
            aria-label="Posição ou corda"
            style={{ fontSize: 11.5 }}
          >
            {drill.positionOptions.map((po) => (
              <option key={po.index} value={po.index}>{po.label}</option>
            ))}
          </select>
        )}

        <select
          className="select"
          value={articulation}
          onChange={(e) => {
            stopPlay();
            setArticulation(e.target.value as ScaleDrillArticulation);
          }}
          aria-label="Articulação"
          style={{ fontSize: 11.5 }}
        >
          {SCALE_DRILL_ARTICULATIONS.map((a) => (
            <option key={a.id} value={a.id}>{a.label}</option>
          ))}
        </select>

        <div style={{ display: 'inline-flex', border: '1px solid var(--border)', borderRadius: 7, padding: 2 }}>
          <button
            type="button"
            className={`btn btn-sm ${subdivision === '8' ? 'btn-primary' : ''}`}
            style={{ border: 'none', padding: '2px 7px' }}
            onClick={() => setSubdivision('8')}
          >
            Colcheias (♪)
          </button>
          <button
            type="button"
            className={`btn btn-sm ${subdivision === '16' ? 'btn-primary' : ''}`}
            style={{ border: 'none', padding: '2px 7px' }}
            onClick={() => setSubdivision('16')}
          >
            Semicolcheias (♬)
          </button>
        </div>

        <div style={{ display: 'inline-flex', border: '1px solid var(--border)', borderRadius: 7, padding: 2, marginLeft: 'auto' }}>
          <button
            type="button"
            className={`btn btn-sm ${displayMode === 'notes' ? 'btn-blue' : ''}`}
            style={{ border: 'none', padding: '2px 7px' }}
            onClick={() => setDisplayMode('notes')}
          >
            Notas
          </button>
          <button
            type="button"
            className={`btn btn-sm ${displayMode === 'intervals' ? 'btn-blue' : ''}`}
            style={{ border: 'none', padding: '2px 7px' }}
            onClick={() => setDisplayMode('intervals')}
          >
            Graus
          </button>
        </div>
      </div>

      {/* Synchronized Interactive SVG Fretboard */}
      <InteractiveFretboard
        tuning={TUNINGS.standard}
        dots={fretboardDots}
        arrows={drill.arrows}
        maxFret={22}
        highlightWindow={drill.highlightWindow}
        activeKeys={activeFretKeys}
        leftHanded={leftHanded}
        wood={wood}
        compact
        liveMidi={persistent?.liveInputEnabled ? (persistent.livePitch?.midi ?? null) : null}
        liveCents={persistent?.liveInputEnabled ? (persistent.livePitch?.cents ?? null) : null}
        liveDegreeLabel={
          persistent?.liveInputEnabled
            ? computeLiveDegreeLabel(persistent.livePitch?.midi, rootPc)
            : null
        }
      />

      <div style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
        <span>{drill.summaryPt}</span>
        <span className="mono" style={{ color: 'var(--emerald)' }}>
          {drill.beats.length} notas no ciclo ({direction === 'up_down' ? 'Sobe → Desce' : direction === 'down_up' ? 'Desce → Sobe' : 'Passe Único'})
        </span>
      </div>

      {/* Score & DAW Training Bar */}
      <div style={{ border: '1px solid var(--border-subtle)', borderRadius: 10, overflow: 'hidden' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
            padding: '8px 12px',
            background: 'var(--bg-subtle)',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="button" className="btn btn-sm btn-primary" onClick={togglePlay}>
              {playing ? <Square size={12} /> : <Play size={12} />}
              {playing ? 'Parar' : `Tocar (${Math.round((bpm * speedPct) / 100)} BPM)`}
            </button>

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5 }} className="mono">
              <span>BPM:</span>
              <input
                type="range"
                min={45}
                max={200}
                value={bpm}
                onChange={(e) => setBpm(Number(e.target.value))}
                style={{ width: 82 }}
                aria-label="BPM do treino de escala"
              />
              <strong>{bpm}</strong>
            </div>

            {[60, 75, 85, 100].map((pct) => (
              <button
                key={pct}
                type="button"
                className={`btn btn-sm mono ${speedPct === pct ? 'btn-blue' : ''}`}
                onClick={() => setSpeedPct(pct)}
              >
                {pct}%
              </button>
            ))}

            <button
              type="button"
              className={`btn btn-sm ${loopOn ? 'btn-emerald' : ''}`}
              onClick={() => setLoopOn((v) => !v)}
            >
              <Repeat size={12} /> Loop
            </button>

            <button
              type="button"
              className={`btn btn-sm ${autoRamp ? 'btn-blue' : ''}`}
              onClick={() => setAutoRamp((v) => !v)}
              title="Aumenta +5% de velocidade automaticamente a cada 2 voltas no loop"
            >
              <Zap size={12} /> Auto-Ramp
            </button>

            <button
              type="button"
              className={`btn btn-sm ${droneOn ? 'btn-emerald' : ''}`}
              onClick={handleToggleDrone}
              title="Ligar/Desligar Drone na Tônica atual para treinar afinação modal"
            >
              <Radio size={12} /> Drone
            </button>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className={`btn btn-sm ${waitMode ? 'btn-emerald' : ''}`}
              onClick={() => {
                setWaitMode((w) => !w);
                setWaitCursor(0);
              }}
              title="Avança cada nota conforme você acerta na guitarra plugada"
            >
              <Guitar size={12} /> {waitMode ? 'Espera ON' : 'Modo Espera'}
            </button>

            {onLaunchEvaluator && (
              <button
                type="button"
                className="btn btn-sm btn-emerald"
                onClick={() =>
                  onLaunchEvaluator({
                    itemKey: `drill:${scaleId}:${patternId}:${direction}:pc${rootPc}`,
                    title: drill.title,
                    category: 'custom',
                    bpm: Math.round((bpm * speedPct) / 100),
                    beats: drill.beats,
                    techniqueFamily: 'alternate_picking',
                  })
                }
              >
                <Target size={12} /> Maestro 5ms
              </button>
            )}

            {onSendToStudio && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  onSendToStudio({
                    title: drill.title,
                    bpm: Math.round((bpm * speedPct) / 100),
                    rootPc,
                    beats: drill.beats,
                  })
                }
              >
                <FileMusic size={12} /> TAB
              </button>
            )}

            <button type="button" className="btn btn-sm" onClick={handleExportGp5}>
              <Download size={12} /> .gp5
            </button>
          </div>
        </div>

        {/* Wait Mode HUD */}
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
                <>
                  Próxima nota esperada:{' '}
                  <strong className="mono" style={{ color: 'var(--accent)' }}>
                    {drill.beatNoteNames[waitCursor] ?? '—'} (
                    {drill.beats[waitCursor]?.notes[0]
                      ? `C${drill.beats[waitCursor].notes[0].s}·c${drill.beats[waitCursor].notes[0].f}`
                      : '—'}
                    )
                  </strong>{' '}
                  • {waitCursor + 1}/{drill.beats.length}
                </>
              ) : (
                <span style={{ color: 'var(--amber)' }}>
                  Clique em &quot;Plugar Guitarra&quot; na barra superior para usar o Modo Espera com sua guitarra!
                </span>
              )}
            </span>
            <button type="button" className="btn btn-sm" onClick={() => setWaitCursor(0)}>
              Reiniciar
            </button>
          </div>
        )}

        <AlphaTabStage
          ref={alphaRef}
          alphaTex={drill.alphaTex}
          speedPct={speedPct}
          loopOn={loopOn}
          metronomeOn={false}
          staveProfile="Default"
          onReadyChange={setAlphaReady}
          onPlayingChange={setPlaying}
          onBeatPlayed={(_bar, keys) => {
            if (!playing) return;
            // Sync active note highlight from AlphaTab cursor when playing in browser
            const firstKey = Array.from(keys)[0];
            if (firstKey) {
              const hitIdx = drill.beatFretKeys.indexOf(firstKey);
              if (hitIdx >= 0) setActiveBeatIdx(hitIdx);
            }
          }}
          heightStyle={{ minHeight: 210, maxHeight: 320 }}
        />

        {!alphaReady && (
          <div style={{ padding: '8px 10px' }}>
            <TabStrip
              beats={drill.beats}
              activeIdx={waitMode ? waitCursor : activeBeatIdx}
              maxBeats={32}
            />
          </div>
        )}
      </div>
    </div>
  );
};
