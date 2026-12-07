// ============================================================================
// ARTGUITAR v4.0 — Space 4: Treino Plugado (Guitar-First Real-Time Arena)
// Consolidates 5 surgical real-time workspaces under ONE Audio / DI strip:
//   1. Arena & Técnica (Live AudioWorklet Signal Bar, 8 Technique Families,
//      Wait Mode Ao Vivo, Groove Ao Vivo + Maestro 5ms PCM)
//   2. Métricas & Evolução (Tier Matrix, Bottlenecks, BPM Curve & History)
//   3. Modo Solo (Tom Quayle functional interval targets on live chords)
//   4. Reflexo & Ouvido (GuitarTrainerPanel + Scale Dash & SQLite Error Log)
//   5. Bends & Afinador (Bends em Cents ±12¢ + Afinador Cromático OLED)
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import {
  Mic,
  MicOff,
  Target,
  Zap,
  Volume2,
  Sliders,
  Activity,
  TrendingUp,
  CheckCircle2,
  Compass,
} from 'lucide-react';
import { audioEngine } from '../../audio/karplusEngine';
import { TUNINGS, type PitchClass, type TechniqueFamily } from '../../theory';
import { type StudioScorePayload } from '../../api/client';
import { useStudioStore, type PluggedSubTab } from '../../store/useStudioStore';
import { useOptionalPersistentAudio } from '../../context/PersistentAudioHost';
import { LiveTechniqueArena } from './LiveTechniqueArena';
import { TechniqueMetricsPanel } from './TechniqueMetricsPanel';
import { GuitarTrainerPanel } from '../practice/GuitarTrainerPanel';
import { SoloModePanel } from '../practice/SoloModePanel';
import { ScaleDashPanel } from '../practice/ScaleDashPanel';
import { BendIntonationPanel } from '../practice/BendIntonationPanel';
import { AudioDiBridgeCard } from '../practice/AudioDiBridgeCard';
import type { EvaluateTargetPayload } from '../practice/PerformanceEvaluatorModal';

export interface PluggedWorkspaceProps {
  refreshKey?: number;
  onLaunchEvaluator: (target: EvaluateTargetPayload) => void;
  onSendToStudio?: (score: StudioScorePayload) => void;
  onNotify: (msg: string) => void;
}

export const PluggedWorkspace: React.FC<PluggedWorkspaceProps> = ({
  refreshKey = 0,
  onLaunchEvaluator,
  onSendToStudio,
  onNotify,
}) => {
  const pluggedSubTab = useStudioStore((s) => s.pluggedSubTab);
  const setPluggedSubTab = useStudioStore((s) => s.setPluggedSubTab);
  const setSelectedTechniqueFamily = useStudioStore((s) => s.setSelectedTechniqueFamily);
  const openTabStudio = useStudioStore((s) => s.openTabStudio);
  const trainerTarget = useStudioStore((s) => s.trainerTarget);
  const rootPc = useStudioStore((s) => s.rootPc);
  const openFretboard = useStudioStore((s) => s.openFretboard);

  const [diOpen, setDiOpen] = useState<boolean>(false);
  const [reflexMode, setReflexMode] = useState<'trainer' | 'dash'>('trainer');
  const [bendsTunerMode, setBendsTunerMode] = useState<'bends' | 'tuner'>('bends');
  const [localRefresh, setLocalRefresh] = useState<number>(0);

  const normalizedSubTab: PluggedSubTab =
    pluggedSubTab === 'maestro' ? 'arena' : pluggedSubTab === 'tuner' ? 'bends' : pluggedSubTab;

  useEffect(() => {
    if (pluggedSubTab === 'tuner') setBendsTunerMode('tuner');
  }, [pluggedSubTab]);

  // OLED Tuner state (coupled to PersistentAudioHost global guitar input)
  const persistent = useOptionalPersistentAudio();
  const tunerOn = persistent?.liveInputEnabled ?? false;
  const pitch = persistent?.livePitch ?? null;

  const toggleTuner = async () => {
    if (!persistent) {
      onNotify('Host de áudio global indisponível.');
      return;
    }
    await persistent.toggleLiveInput();
  };

  const tabItems: { id: PluggedSubTab; label: string; icon: React.ReactNode }[] = useMemo(
    () => [
      { id: 'arena', label: '1. Arena & Técnica', icon: <Activity size={14} /> },
      { id: 'metrics', label: '2. Métricas & Evolução', icon: <TrendingUp size={14} /> },
      { id: 'solo', label: '3. Modo Solo (Alvos)', icon: <Target size={14} /> },
      { id: 'reflex', label: '4. Reflexo & Ouvido', icon: <Zap size={14} /> },
      { id: 'bends', label: '5. Bends & Afinador', icon: <Mic size={14} /> },
    ],
    []
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Single Audio / DI Config Strip + 5 Clean Sub-Tabs */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div className="mode-tabs" style={{ marginBottom: 0 }}>
          {tabItems.map((it) => (
            <button
              key={it.id}
              type="button"
              className={`mode-tab ${normalizedSubTab === it.id ? 'active' : ''}`}
              onClick={() => setPluggedSubTab(it.id)}
            >
              {it.icon} {it.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className={`btn btn-sm ${diOpen ? 'btn-blue' : ''}`}
          onClick={() => setDiOpen((v) => !v)}
          title="Configurar Interface USB / Canal DI Seco (WASAPI / ASIO)"
        >
          <Sliders size={13} /> {diOpen ? 'Ocultar Entrada / DI' : 'Entrada / Ponte DI'}
        </button>
      </div>

      {diOpen && <AudioDiBridgeCard onNotify={onNotify} />}

      {/* 1. LIVE TECHNIQUE ARENA + MAESTRO */}
      {normalizedSubTab === 'arena' && (
        <LiveTechniqueArena
          onLaunchEvaluator={onLaunchEvaluator}
          onSendToStudio={(sc) => {
            if (onSendToStudio) onSendToStudio(sc);
            else openTabStudio(sc);
          }}
          onTakeSaved={() => setLocalRefresh((k) => k + 1)}
          onNotify={onNotify}
        />
      )}

      {/* 2. METRICS, TIER MATRIX & EVOLUTION */}
      {normalizedSubTab === 'metrics' && (
        <TechniqueMetricsPanel
          refreshKey={refreshKey + localRefresh}
          onTrainFamily={(fam: TechniqueFamily) => {
            setSelectedTechniqueFamily(fam);
            setPluggedSubTab('arena');
          }}
        />
      )}

      {/* 3. MODO SOLO (TOM QUAYLE) */}
      {normalizedSubTab === 'solo' && (
        <SoloModePanel initialRootPc={rootPc} onNotify={onNotify} />
      )}

      {/* 4. REFLEXO & OUVIDO (GUITAR TRAINER + SCALE DASH + ERROR LOG) */}
      {normalizedSubTab === 'reflex' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className={`btn btn-sm ${reflexMode === 'trainer' ? 'btn-primary' : ''}`}
              onClick={() => setReflexMode('trainer')}
            >
              <CheckCircle2 size={13} /> Treino Guiado (Braço, Intervalos, Ouvido &amp; Arpejos)
            </button>
            <button
              type="button"
              className={`btn btn-sm ${reflexMode === 'dash' ? 'btn-primary' : ''}`}
              onClick={() => setReflexMode('dash')}
            >
              <Zap size={13} /> Scale Dash 60s + Log de Erros SQLite
            </button>
            <button
              type="button"
              className="btn btn-sm btn-blue"
              style={{ marginLeft: 'auto' }}
              onClick={() => openFretboard({ rootPc, subTab: 'scales' })}
            >
              <Compass size={13} /> Ver no Braço
            </button>
          </div>

          {reflexMode === 'trainer' ? (
            <GuitarTrainerPanel
              onNotify={onNotify}
              onLaunchEvaluator={onLaunchEvaluator}
              initialTarget={trainerTarget}
            />
          ) : (
            <ScaleDashPanel
              onReviewInFretboard={(rpc: PitchClass, scId: string) =>
                openFretboard({ rootPc: rpc, scaleId: scId, subTab: 'scales' })
              }
              onNotify={onNotify}
            />
          )}
        </div>
      )}

      {/* 5. EXPRESSÃO & AFINAÇÃO (BENDS EM CENTS + AFINADOR OLED) */}
      {normalizedSubTab === 'bends' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${bendsTunerMode === 'bends' ? 'btn-primary' : ''}`}
              onClick={() => setBendsTunerMode('bends')}
            >
              <Activity size={13} /> Bends em Cents (±12¢)
            </button>
            <button
              type="button"
              className={`btn btn-sm ${bendsTunerMode === 'tuner' ? 'btn-primary' : ''}`}
              onClick={() => setBendsTunerMode('tuner')}
            >
              <Mic size={13} /> Afinador Cromático OLED
            </button>
          </div>

          {bendsTunerMode === 'bends' ? (
            <BendIntonationPanel onNotify={onNotify} />
          ) : (
            <div className="card">
              <span className="pill pill-accent">AFINADOR CROMÁTICO YIN — DISPLAY OLED</span>
              <h3 style={{ margin: '7px 0 10px', fontSize: 17 }}>Referência E Standard (440 Hz)</h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                {TUNINGS.standard.midi.map((m, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className="btn btn-sm mono"
                    onClick={() => audioEngine.playNote(m, 1.8, 0.28, '')}
                  >
                    <Volume2 size={13} /> {idx + 1}ª {TUNINGS.standard.labels[idx]}
                  </button>
                ))}
              </div>
              <div className="oled-display" style={{ padding: '16px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '0.06em' }}>
                    SINAL AO VIVO (A = 440 HZ)
                  </div>
                  <div
                    className="mono"
                    style={{
                      fontSize: 38,
                      fontWeight: 800,
                      color: pitch && Math.abs(pitch.cents) <= 6 ? 'var(--emerald)' : 'var(--accent)',
                      lineHeight: 1.1,
                    }}
                  >
                    {pitch ? `${pitch.noteName}${pitch.octave}` : '--'}
                  </div>
                  <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                    {pitch
                      ? `${pitch.frequency.toFixed(1)} Hz • ${pitch.cents > 0 ? `+${pitch.cents}` : pitch.cents} cents ${
                          Math.abs(pitch.cents) <= 6 ? '✓ CRAVADO!' : pitch.cents < 0 ? '↑ Subir' : '↓ Baixar'
                        }`
                      : 'Clique em Ligar Afinador e toque uma corda solta'}
                  </div>
                </div>
                <button
                  type="button"
                  className={`btn ${tunerOn ? 'btn-rose' : 'btn-primary'}`}
                  onClick={toggleTuner}
                >
                  {tunerOn ? <MicOff size={15} /> : <Mic size={15} />} {tunerOn ? 'Desligar' : 'Ligar Afinador'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
