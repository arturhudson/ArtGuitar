// ============================================================================
// ARTGUITAR v4.0 — Phase 3: Interactive Polyrhythm & Odd-Meter Lab Card
// Dual-Voice Hardware WebAudio Clicks + Synchronized OLED LED Step Sequencer
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Square, Activity, Volume2, VolumeX } from 'lucide-react';
import { audioEngine } from '../../audio/karplusEngine';
import {
  POLYRHYTHM_PRESETS,
  buildPolyrhythmGrid,
  type PolyrhythmPresetId,
} from '../../theory';

export const PolyrhythmLabCard: React.FC = () => {
  const [presetId, setPresetId] = useState<PolyrhythmPresetId>('3_2');
  const [bpm, setBpm] = useState<number>(92);
  const [playing, setPlaying] = useState<boolean>(false);
  const [muteA, setMuteA] = useState<boolean>(false);
  const [muteB, setMuteB] = useState<boolean>(false);
  const [activeStep, setActiveStep] = useState<number>(-1);

  const grid = useMemo(() => buildPolyrhythmGrid(presetId), [presetId]);
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const muteARef = useRef(muteA);
  muteARef.current = muteA;
  const muteBRef = useRef(muteB);
  muteBRef.current = muteB;

  const timerRef = useRef<number | null>(null);
  const stepCounterRef = useRef<number>(0);

  const stop = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    audioEngine.stopClicks();
    setPlaying(false);
    setActiveStep(-1);
  };

  useEffect(() => {
    return () => stop();
  }, []);

  const handleSelectPreset = (id: PolyrhythmPresetId) => {
    stop();
    setPresetId(id);
    const nextGrid = buildPolyrhythmGrid(id);
    setBpm(nextGrid.preset.defaultBpm);
  };

  const togglePlay = async () => {
    if (playing) {
      stop();
      return;
    }
    const ac = audioEngine.getCtx();
    if (ac.state === 'suspended') await ac.resume();

    stepCounterRef.current = 0;
    setPlaying(true);

    const stepMs = (60000 / Math.max(40, bpm)) / Math.max(1, grid.preset.subdivisionPerQuarter);

    const tick = () => {
      const idx = stepCounterRef.current % grid.totalSteps;
      const st = grid.steps[idx];
      setActiveStep(idx);

      const when = ac.currentTime + 0.015;
      if (st.voiceA && !muteARef.current) {
        audioEngine.playClick(true, st.isAccent, when, 0.95);
      }
      if (st.voiceB && !muteBRef.current) {
        audioEngine.playClick(false, false, when, 0.72);
      }
      stepCounterRef.current += 1;
    };

    tick();
    timerRef.current = window.setInterval(tick, Math.max(45, Math.round(stepMs)));
  };

  // Restart interval cleanly if BPM changes mid-playback
  useEffect(() => {
    if (!playing) return;
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
    }
    const ac = audioEngine.getCtx();
    const stepMs = (60000 / Math.max(40, bpm)) / Math.max(1, grid.preset.subdivisionPerQuarter);
    timerRef.current = window.setInterval(() => {
      const idx = stepCounterRef.current % grid.totalSteps;
      const st = grid.steps[idx];
      setActiveStep(idx);
      const when = ac.currentTime + 0.015;
      if (st.voiceA && !muteARef.current) audioEngine.playClick(true, st.isAccent, when, 0.95);
      if (st.voiceB && !muteBRef.current) audioEngine.playClick(false, false, when, 0.72);
      stepCounterRef.current += 1;
    }, Math.max(45, Math.round(stepMs)));

    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [bpm, grid, playing]);

  return (
    <div className="card" style={{ borderColor: 'var(--blue)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <div>
          <span className="pill pill-blue">
            <Activity size={11} /> LABORATÓRIO POLIRRÍTMICO &amp; COMPASSOS ÍMPARES
          </span>
          <h3 style={{ margin: '6px 0 2px', fontSize: 16 }}>{grid.preset.label}</h3>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {grid.preset.description} • <strong style={{ color: 'var(--accent)' }}>{grid.preset.musicalRef}</strong>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-sm mono" onClick={() => setBpm((b) => Math.max(45, b - 6))}>-6</button>
          <span className="mono" style={{ fontSize: 13, fontWeight: 900, minWidth: 64, textAlign: 'center' }}>{bpm} BPM</span>
          <button type="button" className="btn btn-sm mono" onClick={() => setBpm((b) => Math.min(180, b + 6))}>+6</button>
          <button type="button" className={`btn btn-sm ${playing ? 'btn-rose' : 'btn-primary'}`} onClick={togglePlay}>
            {playing ? <Square size={13} /> : <Play size={13} />} {playing ? 'Parar' : 'Tocar Polirritmia'}
          </button>
        </div>
      </div>

      {/* Preset Switcher */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 12 }}>
        {POLYRHYTHM_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`btn btn-sm mono ${presetId === p.id ? 'btn-blue' : ''}`}
            onClick={() => handleSelectPreset(p.id)}
          >
            {p.shortLabel}
          </button>
        ))}
      </div>

      {/* Dual OLED LED Grid */}
      <div className="oled-display" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {/* Voice A */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className={`btn btn-sm ${muteA ? '' : 'btn-blue'}`}
            style={{ minWidth: 148, justifyContent: 'flex-start', fontSize: 11 }}
            onClick={() => setMuteA((v) => !v)}
          >
            {muteA ? <VolumeX size={12} /> : <Volume2 size={12} />} {grid.preset.voiceALabel}
          </button>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${grid.totalSteps}, minmax(14px, 1fr))`, gap: 4, flex: 1 }}>
            {grid.steps.map((st) => {
              const isCur = st.index === activeStep;
              return (
                <div
                  key={`a-${st.index}`}
                  style={{
                    height: 20,
                    borderRadius: 4,
                    border: isCur ? '2px solid #f8fafc' : '1px solid rgba(255,255,255,0.1)',
                    background: st.voiceA
                      ? isCur
                        ? '#22d3ee'
                        : 'rgba(34, 211, 238, 0.42)'
                      : isCur
                      ? 'rgba(255,255,255,0.12)'
                      : 'rgba(255,255,255,0.03)',
                  }}
                />
              );
            })}
          </div>
        </div>

        {/* Voice B */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className={`btn btn-sm ${muteB ? '' : 'btn-primary'}`}
            style={{ minWidth: 148, justifyContent: 'flex-start', fontSize: 11 }}
            onClick={() => setMuteB((v) => !v)}
          >
            {muteB ? <VolumeX size={12} /> : <Volume2 size={12} />} {grid.preset.voiceBLabel}
          </button>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${grid.totalSteps}, minmax(14px, 1fr))`, gap: 4, flex: 1 }}>
            {grid.steps.map((st) => {
              const isCur = st.index === activeStep;
              return (
                <div
                  key={`b-${st.index}`}
                  style={{
                    height: 20,
                    borderRadius: 4,
                    border: isCur ? '2px solid #f8fafc' : '1px solid rgba(255,255,255,0.1)',
                    background: st.voiceB
                      ? isCur
                        ? '#f59e0b'
                        : 'rgba(245, 158, 11, 0.42)'
                      : isCur
                      ? 'rgba(255,255,255,0.12)'
                      : 'rgba(255,255,255,0.03)',
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
