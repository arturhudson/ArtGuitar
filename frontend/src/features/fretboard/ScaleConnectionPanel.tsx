// ============================================================================
// ARTGUITAR v5 — Pillar 2: Scale A -> Scale B Connector (Pivots & Voice-Leading)
// Shows Common Pivot Tones, Exclusive Colors, Half-Step (±1) SVG Arrows on
// the Pinned Fretboard, and a 4-bar Playable Transition Etude + Wait Mode!
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Download, Guitar, Play, Repeat, Square } from 'lucide-react';
import {
  analyzeScaleConnection,
  mod12,
  PT_NOTE_LABELS,
  SCALE_CONNECTION_PRESETS,
  SCALE_LIST,
  spellPitchClass,
  type PitchClass,
  type TuningDef,
} from '../../theory';
import { apiClient } from '../../api/client';
import { audioEngine } from '../../audio/karplusEngine';
import { useOptionalPersistentAudio } from '../../context/PersistentAudioHost';
import { AlphaTabStage, type AlphaTabStageHandle } from '../../components/SoloDeconstructor/AlphaTabStage';
import type { FretboardArrow, FretboardDot } from '../../components/Fretboard/InteractiveFretboard';

export interface ScaleConnectionOverlayPayload {
  dots: FretboardDot[];
  arrows: FretboardArrow[];
  highlightWindow: [number, number] | null;
}

export interface ScaleConnectionPanelProps {
  rootPc: PitchClass;
  tuning: TuningDef;
  onOverlayChange: (overlay: ScaleConnectionOverlayPayload) => void;
  onNotify: (msg: string) => void;
}

const REGIONS: readonly { id: string; label: string; range: [number, number] }[] = [
  { id: '0_6', label: 'Casas 0–6', range: [0, 6] },
  { id: '4_10', label: 'Casas 4–10', range: [4, 10] },
  { id: '7_13', label: 'Casas 7–13', range: [7, 13] },
  { id: '9_16', label: 'Casas 9–16', range: [9, 16] },
];

export const ScaleConnectionPanel: React.FC<ScaleConnectionPanelProps> = ({
  rootPc,
  tuning,
  onOverlayChange,
  onNotify,
}) => {
  const persistent = useOptionalPersistentAudio();
  const alphaRef = useRef<AlphaTabStageHandle | null>(null);

  const [rootA, setRootA] = useState<PitchClass>(rootPc);
  const [scaleA, setScaleA] = useState<string>('minor');
  const [rootB, setRootB] = useState<PitchClass>(rootPc);
  const [scaleB, setScaleB] = useState<string>('harmonic_min');
  const [regionId, setRegionId] = useState<string>('4_10');
  const [speedPct, setSpeedPct] = useState<number>(85);
  const [loopOn, setLoopOn] = useState<boolean>(true);
  const [playing, setPlaying] = useState<boolean>(false);
  const [activeBeatIdx, setActiveBeatIdx] = useState<number>(-1);
  const [waitMode, setWaitMode] = useState<boolean>(false);
  const [waitCursor, setWaitCursor] = useState<number>(0);
  const [alphaReady, setAlphaReady] = useState<boolean>(false);

  const region = useMemo(() => REGIONS.find((r) => r.id === regionId) ?? REGIONS[1], [regionId]);

  const result = useMemo(
    () =>
      analyzeScaleConnection({
        rootA,
        scaleA,
        rootB,
        scaleB,
        fretRange: region.range,
        tuning,
      }),
    [rootA, scaleA, rootB, scaleB, region.range, tuning]
  );

  useEffect(() => {
    onOverlayChange({
      dots: result.dots,
      arrows: result.arrows,
      highlightWindow: result.highlightWindow,
    });
  }, [result, onOverlayChange]);

  useEffect(() => {
    setWaitCursor(0);
    setActiveBeatIdx(-1);
  }, [rootA, scaleA, rootB, scaleB, regionId]);

  const stopPlay = () => {
    audioEngine.stopSequence();
    alphaRef.current?.stop();
    setPlaying(false);
    setActiveBeatIdx(-1);
  };

  useEffect(() => () => audioEngine.stopSequence(), []);

  useEffect(() => {
    if (!waitMode || !persistent?.liveInputEnabled) return;
    const liveMidi = persistent.livePitch?.midi;
    const conf = persistent.livePitch?.confidence ?? 0;
    if (!liveMidi || conf < 0.72 || !result.etudeBeats.length) return;
    const targetBeat = result.etudeBeats[waitCursor];
    const n = targetBeat?.notes?.[0];
    if (!n) return;
    const targetMidi = tuning.midi[Math.max(0, Math.min(5, n.s - 1))] + n.f;
    if (mod12(liveMidi) === mod12(targetMidi)) {
      if (waitCursor + 1 >= result.etudeBeats.length) {
        onNotify('Etude de conexão concluído!');
        setWaitCursor(0);
      } else {
        setWaitCursor((c) => c + 1);
      }
    }
  }, [waitMode, waitCursor, persistent?.liveInputEnabled, persistent?.livePitch, result.etudeBeats, tuning, onNotify]);

  const applyPreset = (presetId: string) => {
    const p = SCALE_CONNECTION_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    stopPlay();
    setRootA(rootPc);
    setScaleA(p.scaleA);
    setRootB(mod12(rootPc + p.offsetB));
    setScaleB(p.scaleB);
  };

  const handleTogglePlay = () => {
    if (alphaReady && alphaRef.current) {
      alphaRef.current.playPause();
      return;
    }
    if (playing) {
      stopPlay();
      return;
    }
    if (!result.etudeBeats.length) return;
    setPlaying(true);
    const effBpm = Math.max(40, Math.round((92 * speedPct) / 100));
    audioEngine.playBeats(
      result.etudeBeats,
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
      title: `Conexao_${result.nameA}_para_${result.nameB}`,
      bpm: 92,
      beats: result.etudeBeats,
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
      a.download = `Conexao_${result.nameA}_${result.nameB}.gp5`.replace(/[^a-zA-Z0-9_-]+/g, '_');
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }
    onNotify('Etude de conexão exportado (.gp5)!');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Presets */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '12px 14px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <strong style={{ fontSize: 14.5 }}>Conectar Duas Escalas no Braço (Pivôs &amp; Condução de Vozes ±½ Tom)</strong>
          <select
            className="select"
            value={regionId}
            onChange={(e) => {
              stopPlay();
              setRegionId(e.target.value);
            }}
            style={{ fontSize: 11.5 }}
          >
            {REGIONS.map((r) => (
              <option key={r.id} value={r.id}>{r.label}</option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {SCALE_CONNECTION_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className="btn btn-sm"
              onClick={() => applyPreset(p.id)}
              title={p.musicalContextPt}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Scale A -> Scale B Manual Pickers */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <span className="pill" style={{ fontSize: 10, color: 'var(--amber)' }}>ESCALA A</span>
            <select className="select mono" value={rootA} onChange={(e) => setRootA(Number(e.target.value) as PitchClass)}>
              {PT_NOTE_LABELS.map((lbl, pc) => (
                <option key={pc} value={pc}>{lbl.split(' ')[0]}</option>
              ))}
            </select>
            <select className="select" value={scaleA} onChange={(e) => setScaleA(e.target.value)} style={{ maxWidth: 190 }}>
              {SCALE_LIST.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          <ArrowRight size={15} style={{ color: 'var(--accent)' }} />

          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <span className="pill" style={{ fontSize: 10, color: 'var(--emerald)' }}>ESCALA B</span>
            <select className="select mono" value={rootB} onChange={(e) => setRootB(Number(e.target.value) as PitchClass)}>
              {PT_NOTE_LABELS.map((lbl, pc) => (
                <option key={pc} value={pc}>{lbl.split(' ')[0]}</option>
              ))}
            </select>
            <select className="select" value={scaleB} onChange={(e) => setScaleB(e.target.value)} style={{ maxWidth: 190 }}>
              {SCALE_LIST.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Pivots & Voice Leading Summary */}
      <div className="grid-3">
        <div className="card-subtle" style={{ padding: '10px 12px' }}>
          <div className="mono" style={{ fontSize: 10, fontWeight: 800, color: 'var(--emerald)' }}>
            NOTAS-PIVÔ COMUNS (A ∩ B)
          </div>
          <div className="mono" style={{ fontSize: 14, fontWeight: 800, marginTop: 4 }}>
            {result.commonNoteNames.length ? result.commonNoteNames.join(' · ') : 'Nenhuma'}
          </div>
        </div>

        <div className="card-subtle" style={{ padding: '10px 12px' }}>
          <div className="mono" style={{ fontSize: 10, fontWeight: 800, color: 'var(--amber)' }}>
            EXCLUSIVAS DE A ({result.nameA})
          </div>
          <div className="mono" style={{ fontSize: 14, fontWeight: 800, marginTop: 4 }}>
            {result.onlyANoteNames.length ? result.onlyANoteNames.join(' · ') : 'Todas em comum'}
          </div>
        </div>

        <div className="card-subtle" style={{ padding: '10px 12px' }}>
          <div className="mono" style={{ fontSize: 10, fontWeight: 800, color: '#38bdf8' }}>
            CORES NOVAS EM B ({result.nameB})
          </div>
          <div className="mono" style={{ fontSize: 14, fontWeight: 800, marginTop: 4 }}>
            {result.onlyBNoteNames.length ? result.onlyBNoteNames.join(' · ') : 'Nenhuma'}
          </div>
        </div>
      </div>

      {/* Half-Step Resolutions + Musical Takeaway */}
      <div className="card" style={{ padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ fontSize: 12.5, lineHeight: 1.5 }}>{result.takeawayPt}</div>
        {result.halfStepResolutions.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
            {result.halfStepResolutions.map((r, i) => (
              <span key={i} className="pill mono" style={{ fontSize: 10.5, textTransform: 'none', color: '#2dd4bf', borderColor: '#2dd4bf' }}>
                {r.fromName} → {r.toName} ({r.direction === 'up' ? '+½ tom' : '-½ tom'})
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 4-Bar Playable Connection Etude */}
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
            <strong style={{ fontSize: 12.5 }}>Etude de Transição (4 compassos)</strong>
            <button type="button" className="btn btn-sm btn-primary" onClick={handleTogglePlay}>
              {playing ? <Square size={12} /> : <Play size={12} />}
              {playing ? 'Parar' : `Tocar (${Math.round((92 * speedPct) / 100)} BPM)`}
            </button>
            {[75, 85, 100].map((p) => (
              <button key={p} type="button" className={`btn btn-sm mono ${speedPct === p ? 'btn-blue' : ''}`} onClick={() => setSpeedPct(p)}>
                {p}%
              </button>
            ))}
            <button type="button" className={`btn btn-sm ${loopOn ? 'btn-emerald' : ''}`} onClick={() => setLoopOn((v) => !v)}>
              <Repeat size={12} /> Loop
            </button>
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className={`btn btn-sm ${waitMode ? 'btn-emerald' : ''}`}
              onClick={() => {
                setWaitMode((w) => !w);
                setWaitCursor(0);
              }}
            >
              <Guitar size={12} /> {waitMode ? 'Espera ON' : 'Modo Espera'}
            </button>
            <button type="button" className="btn btn-sm" onClick={handleExportGp5}>
              <Download size={12} /> .gp5
            </button>
          </div>
        </div>

        <AlphaTabStage
          ref={alphaRef}
          alphaTex={result.etudeAlphaTex}
          speedPct={speedPct}
          loopOn={loopOn}
          metronomeOn={false}
          staveProfile="Default"
          onReadyChange={setAlphaReady}
          onPlayingChange={setPlaying}
          heightStyle={{ minHeight: 200, maxHeight: 300 }}
        />

        {!alphaReady && (
          <div className="mono" style={{ padding: '8px 12px', fontSize: 11, color: 'var(--text-muted)', display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {result.etudeBeats.slice(0, 24).map((b, i) => {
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
            {waitMode && persistent?.liveInputEnabled && result.etudeBeats[waitCursor]?.notes?.[0] && (
              <span style={{ color: 'var(--emerald)' }}>
                • Alvo: {spellPitchClass(mod12(tuning.midi[result.etudeBeats[waitCursor].notes[0].s - 1] + result.etudeBeats[waitCursor].notes[0].f), false)}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
