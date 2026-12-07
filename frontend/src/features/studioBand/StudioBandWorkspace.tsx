// ============================================================================
// ARTGUITAR v4.0 — Space 3: Estúdio & Banda (Persistent Studio Audio)
//   1. Backing Tracks & Stems (Moises Offline 6-Stem Demucs + EQ + Loop A-B)
//   2. Bateria Real & Progressões (Studio Drum Machine + ChordProgressionTrainer)
//   3. Looper 4 Camadas (Hands-free Quantized/Free Guitar Looper)
//   4. Projetos de Repertório (Gym-Style Song Mastery 60% -> 100%)
//   5. Estúdio TAB & GP8 (AlphaTab Local SoundFont + PDF->TAB + Guitar->TAB)
// ============================================================================

import React, { useMemo, useState } from 'react';
import {
  Disc3,
  Drum,
  Layers,
  Target,
  FileMusic,
  Play,
  Square,
  Compass,
  Gauge,
  Keyboard,
  Eye,
} from 'lucide-react';
import { DRUM_GROOVES } from '../../audio/drumMachineEngine';
import {
  CHORD_QUALITIES,
  TUNINGS,
  buildFretboardShape,
  formatChordSymbol,
  getScale,
  mod12,
  spellPitchClass,
  type ChordQualityId,
  type PitchClass,
  type StudyBeat,
} from '../../theory';
import {
  InteractiveFretboard,
  computeLiveDegreeLabel,
  type FretboardDot,
} from '../../components/Fretboard/InteractiveFretboard';
import { useStudioStore, type StudioBandSubTab } from '../../store/useStudioStore';
import { useOptionalPersistentAudio } from '../../context/PersistentAudioHost';
import { BackingTracksPanel } from '../fretboard/BackingTracksPanel';
import { StemMixerPanel } from '../fretboard/StemMixerPanel';
import { ChordProgressionTrainer } from '../fretboard/ChordProgressionTrainer';
import { SyntheticBandPanel } from './SyntheticBandPanel';
import { RepertoireProjectsPanel } from '../dashboard/RepertoireProjectsPanel';
import { TabStudioView } from '../tabStudio/TabStudioView';

export interface StudioBandWorkspaceProps {
  onExportGP8: (title: string, bpm: number, beats: StudyBeat[]) => void;
  onOpenLocalGP8: (mediaId?: number, fullPath?: string) => void;
  onNotify: (msg: string) => void;
}

export const StudioBandWorkspace: React.FC<StudioBandWorkspaceProps> = ({
  onExportGP8,
  onOpenLocalGP8,
  onNotify,
}) => {
  const subTab = useStudioStore((s) => s.studioBandSubTab);
  const setSubTab = useStudioStore((s) => s.setStudioBandSubTab);
  const rootPc = useStudioStore((s) => s.rootPc);
  const scaleId = useStudioStore((s) => s.scaleId);
  const wood = useStudioStore((s) => s.wood);
  const leftHanded = useStudioStore((s) => s.leftHanded);
  const studioPayload = useStudioStore((s) => s.studioPayload);
  const openFretboard = useStudioStore((s) => s.openFretboard);
  const openStudioBand = useStudioStore((s) => s.openStudioBand);
  const navNonce = useStudioStore((s) => s.navNonce);

  const [showLiveNeck, setShowLiveNeck] = useState<boolean>(true);
  const persistent = useOptionalPersistentAudio();

  const liveNeckDots = useMemo<FretboardDot[]>(() => {
    const sc = getScale(scaleId);
    const shape = buildFretboardShape({
      rootPc,
      degrees: sc.degrees,
      tuning: TUNINGS.standard,
      system: 'full',
      positionIndex: 0,
    });
    const activeChord =
      subTab === 'drums' ? persistent?.liveChordState.current : persistent?.liveTrackChord.current;
    const chordPcs = new Set<number>();
    let chordRoot = -1;
    if (activeChord && 'rootPc' in activeChord) {
      chordRoot = mod12(activeChord.rootPc);
      const q = CHORD_QUALITIES[(activeChord.quality as ChordQualityId) ?? 'Maj'] ?? CHORD_QUALITIES.Maj;
      q.intervals.forEach((iv) => chordPcs.add(mod12(chordRoot + iv)));
    }
    return shape.notes.map((n) => {
      const pc = mod12(n.midi);
      const inChord = chordPcs.has(pc);
      return {
        s: n.s,
        f: n.f,
        label: spellPitchClass(pc as PitchClass, false),
        role: pc === chordRoot ? 'active' : inChord ? 'third' : n.degree.semi === 0 ? 'root' : 'scale',
        pulse: pc === chordRoot,
      };
    });
  }, [rootPc, scaleId, subTab, persistent?.liveChordState.current, persistent?.liveTrackChord.current]);

  const tabs: { id: StudioBandSubTab; label: string; icon: React.ReactNode; activeLed?: boolean }[] = [
    {
      id: 'backing',
      label: '1. Backing Tracks & Stems',
      icon: <Disc3 size={14} />,
      activeLed: Boolean(persistent?.bt.playing),
    },
    {
      id: 'drums',
      label: '2. Bateria & Progressões',
      icon: <Drum size={14} />,
      activeLed: Boolean(persistent?.drumOn),
    },
    {
      id: 'looper',
      label: '3. Looper 4 Camadas',
      icon: <Layers size={14} />,
      activeLed: persistent?.looperSnap.phase === 'playing' || persistent?.looperSnap.phase === 'recording',
    },
    { id: 'repertoire', label: '4. Projetos de Repertório', icon: <Target size={14} /> },
    { id: 'tab', label: '5. Estúdio TAB & GP8', icon: <FileMusic size={14} /> },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="mode-tabs">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`mode-tab ${subTab === t.id ? 'active' : ''}`}
            onClick={() => setSubTab(t.id)}
          >
            {t.icon} {t.label}
            {t.activeLed && <span className="led-dot on" style={{ marginLeft: 3 }} />}
          </button>
        ))}
      </div>

      {/* 1. BACKING TRACKS & STEMS (DEMUCS) */}
      {subTab === 'backing' && persistent && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Phase 4: Smart Speed-Ramp A-B Loop & Keyboard Shortcuts + Live Neck Toggle */}
          <div className="oled-display" style={{ padding: '10px 14px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <button
                type="button"
                className={`btn btn-sm ${persistent.speedRampEnabled ? 'btn-emerald' : 'btn-primary'}`}
                onClick={() => persistent.setSpeedRampEnabled(!persistent.speedRampEnabled)}
              >
                <Gauge size={13} /> Speed-Ramp Automático: {persistent.speedRampEnabled ? 'ON' : 'OFF'}
              </button>
              <label className="mono" style={{ fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                +{Math.round(persistent.speedRampStep * 100)}% a cada
                <select
                  className="select mono"
                  style={{ padding: '2px 5px', fontSize: 11 }}
                  value={persistent.speedRampEvery}
                  onChange={(e) => persistent.setSpeedRampEvery(Number(e.target.value))}
                >
                  <option value={1}>1 loop</option>
                  <option value={2}>2 loops</option>
                  <option value={3}>3 loops</option>
                  <option value={4}>4 loops</option>
                </select>
              </label>
              <span className="pill mono" style={{ fontSize: 10.5 }}>
                Voltas: {persistent.speedRampLoopsDone} • Velocidade: {Math.round(persistent.bt.speed * 100)}%
              </span>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Keyboard size={12} /> Espaço=Play • [ / ]=Loop A–B • Shift+Espaço=Stop
              </span>
              <button
                type="button"
                className={`btn btn-sm ${showLiveNeck ? 'btn-blue' : ''}`}
                onClick={() => setShowLiveNeck((v) => !v)}
              >
                <Eye size={12} /> Braço Vivo Sincronizado
              </button>
            </div>
          </div>

          {showLiveNeck && (
            <div className="card" style={{ padding: '10px 14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span className="pill pill-emerald mono">
                  BRAÇO VIVO SINCRONIZADO — {spellPitchClass(rootPc, false)} ({getScale(scaleId).shortName})
                  {persistent.liveTrackChord.current ? ` • Acorde: ${persistent.liveTrackChord.current.chord}` : ''}
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => openFretboard({ rootPc, scaleId, subTab: 'scales' })}
                >
                  <Compass size={12} /> Abrir Braço Completo
                </button>
              </div>
              <InteractiveFretboard
                tuning={TUNINGS.standard}
                dots={liveNeckDots}
                wood={wood}
                leftHanded={leftHanded}
                liveMidi={persistent.liveInputEnabled ? (persistent.livePitch?.midi ?? null) : null}
                liveCents={persistent.liveInputEnabled ? (persistent.livePitch?.cents ?? null) : null}
                liveDegreeLabel={
                  persistent.liveInputEnabled
                    ? computeLiveDegreeLabel(
                        persistent.livePitch?.midi,
                        (persistent.liveTrackChord.current?.root_pc as PitchClass | undefined) ?? rootPc
                      )
                    : null
                }
                compact
              />
            </div>
          )}

          <StemMixerPanel
            trackKey={persistent.bt.track?.track_key ?? null}
            trackTitle={persistent.bt.track?.title ?? ''}
            playing={persistent.bt.playing}
            currentTime={persistent.bt.currentTime}
            speed={persistent.bt.speed}
            masterVolume={persistent.bt.volume}
            loopA={persistent.bt.loopA}
            loopB={persistent.bt.loopB}
            loopEnabled={persistent.bt.loopEnabled}
            onNotify={onNotify}
          />
          <BackingTracksPanel
            currentRootPc={rootPc}
            currentScaleId={scaleId}
            bt={persistent.bt}
            looper={persistent.looper}
            looperSnap={persistent.looperSnap}
            initialSubMode="tracks"
            subModeNonce={navNonce}
            onApplyKeyToFretboard={(rpc, scId) => {
              useStudioStore.getState().setRootPc(rpc);
              if (scId) useStudioStore.getState().setScaleId(scId);
              onNotify(`Tom aplicado ao contexto global: ${spellPitchClass(rpc, false)}${scId ? ` (${scId})` : ''}`);
            }}
            onNotify={onNotify}
          />
        </div>
      )}

      {/* 2. STUDIO DRUM MACHINE + CHORD PROGRESSION TRAINER */}
      {subTab === 'drums' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {persistent && (
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                <div>
                  <span className="pill pill-accent">BATERIA REAL DE ESTÚDIO (PERSISTENTE ENTRE ESPAÇOS)</span>
                  <h3 style={{ margin: '6px 0 2px', fontSize: 17 }}>
                    {persistent.drumBpm} BPM • {DRUM_GROOVES.find((g) => g.id === persistent.drumGroove)?.label}
                  </h3>
                </div>
                <button
                  type="button"
                  className={`btn btn-sm ${persistent.drumOn ? 'btn-rose' : 'btn-primary'}`}
                  onClick={() => persistent.setDrumOn((v) => !v)}
                >
                  {persistent.drumOn ? <><Square size={13} /> Parar Bateria</> : <><Play size={13} /> Ligar Bateria</>}
                </button>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                {DRUM_GROOVES.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    className={`btn btn-sm ${persistent.drumGroove === g.id ? 'btn-primary' : ''}`}
                    onClick={() => {
                      persistent.setDrumGroove(g.id);
                      if (!persistent.drumOn) persistent.setDrumBpm(g.defaultBpm);
                    }}
                  >
                    {g.label}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center' }} className="mono">
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12, flex: '1 1 220px' }}>
                  <span>BPM: <strong>{persistent.drumBpm}</strong></span>
                  <input
                    type="range"
                    min={40}
                    max={240}
                    value={persistent.drumBpm}
                    onChange={(e) => persistent.setDrumBpm(Number(e.target.value))}
                    style={{ flex: 1 }}
                  />
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12 }}>
                  <span>Volume: <strong>{Math.round(persistent.drumVol * 100)}%</strong></span>
                  <input
                    type="range"
                    min={0.1}
                    max={1.1}
                    step={0.05}
                    value={persistent.drumVol}
                    onChange={(e) => persistent.setDrumVol(Number(e.target.value))}
                    style={{ width: 110 }}
                  />
                </label>
                <div style={{ display: 'flex', gap: 6 }}>
                  {[0, 1, 2, 3].map((b) => (
                    <span
                      key={b}
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: '50%',
                        display: 'grid',
                        placeItems: 'center',
                        fontSize: 11,
                        fontWeight: 800,
                        background:
                          persistent.drumBeat === b
                            ? b === 0
                              ? 'var(--amber)'
                              : 'var(--accent)'
                            : 'var(--console-bg)',
                        color: persistent.drumBeat === b ? '#041016' : 'var(--text-muted)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      {b + 1}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          <SyntheticBandPanel onNotify={onNotify} />

          <ChordProgressionTrainer
            rootPc={rootPc}
            onActiveChange={(st) => persistent?.setLiveChordState(st)}
            onSelectScale={(rpc, scId) => {
              openFretboard({ rootPc: rpc, scaleId: scId, subTab: 'scales' });
              onNotify(`Escala aberta no Braço: ${spellPitchClass(rpc, false)} (${scId})`);
            }}
          />

          {showLiveNeck && (
            <div className="card" style={{ padding: '10px 14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span className="pill pill-emerald mono">
                  BRAÇO VIVO SINCRONIZADO — {spellPitchClass(rootPc, false)} ({getScale(scaleId).shortName})
                  {persistent?.liveChordState.current
                    ? ` • Acorde: ${formatChordSymbol(persistent.liveChordState.current.rootPc, persistent.liveChordState.current.quality)}`
                    : ''}
                </span>
              </div>
              <InteractiveFretboard
                tuning={TUNINGS.standard}
                dots={liveNeckDots}
                wood={wood}
                leftHanded={leftHanded}
                liveMidi={persistent?.liveInputEnabled ? (persistent.livePitch?.midi ?? null) : null}
                liveCents={persistent?.liveInputEnabled ? (persistent.livePitch?.cents ?? null) : null}
                liveDegreeLabel={
                  persistent?.liveInputEnabled
                    ? computeLiveDegreeLabel(
                        persistent.livePitch?.midi,
                        persistent.liveChordState.current?.rootPc ?? rootPc
                      )
                    : null
                }
                compact
              />
            </div>
          )}
        </div>
      )}

      {/* 3. LOOPER 4 CAMADAS */}
      {subTab === 'looper' && persistent && (
        <BackingTracksPanel
          currentRootPc={rootPc}
          currentScaleId={scaleId}
          bt={persistent.bt}
          looper={persistent.looper}
          looperSnap={persistent.looperSnap}
          initialSubMode="looper"
          subModeNonce={navNonce}
          onApplyKeyToFretboard={(rpc, scId) => {
            openFretboard({ rootPc: rpc, scaleId: scId, subTab: 'scales' });
          }}
          onNotify={onNotify}
        />
      )}

      {/* 4. PROJETOS DE REPERTÓRIO */}
      {subTab === 'repertoire' && (
        <RepertoireProjectsPanel
          onOpenBackingLoop={(link) =>
            openStudioBand({
              subTab: 'backing',
              trackKey: link.trackKey,
              loopA: link.loopA,
              loopB: link.loopB,
              speed: link.speed,
            })
          }
          onNotify={onNotify}
        />
      )}

      {/* 5. ESTÚDIO TAB & GP8 */}
      {subTab === 'tab' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-sm btn-blue"
              onClick={() => openFretboard({ rootPc, scaleId, subTab: 'scales' })}
            >
              <Compass size={13} /> Abrir Braço &amp; Teoria no Tom Ativo
            </button>
          </div>
          <TabStudioView
            incomingScore={studioPayload}
            onExportGP8={onExportGP8}
            onOpenLocalGP8={onOpenLocalGP8}
            onNotify={onNotify}
          />
        </div>
      )}
    </div>
  );
};
