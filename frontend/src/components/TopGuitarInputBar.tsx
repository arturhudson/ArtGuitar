// ============================================================================
// ARTGUITAR v5 — Compact Inline Topbar Guitar Input Widget + Multi-Channel DSP
// Replaces the permanent 2nd row bar (+115px workspace height!) while keeping
// the TopGuitarInputBar export name & all telemetry/clamp contracts intact.
// ============================================================================

import React, { useEffect, useState } from 'react';
import { Mic, MicOff, SlidersHorizontal, RefreshCw, Activity, Volume2 } from 'lucide-react';
import { useOptionalPersistentAudio } from '../context/PersistentAudioHost';
import type { InputChannelMode } from '../audio/liveSignalEngine';
import { audioEngine } from '../audio/karplusEngine';

const REF_STRINGS: readonly { label: string; midi: number }[] = [
  { label: 'E2', midi: 40 },
  { label: 'A2', midi: 45 },
  { label: 'D3', midi: 50 },
  { label: 'G3', midi: 55 },
  { label: 'B3', midi: 59 },
  { label: 'E4', midi: 64 },
];

export const TopGuitarInputBar: React.FC = () => {
  const audio = useOptionalPersistentAudio();
  const [configOpen, setConfigOpen] = useState<boolean>(false);

  const liveOn = audio?.liveInputEnabled ?? false;
  const captureMode = audio?.liveCaptureMode ?? 'off';
  const pitch = audio?.livePitch ?? null;
  const meter = audio?.inputMeter ?? { rms: 0, peakDb: -60, clipping: false, wave: [] };
  const devices = audio?.inputDevices ?? [];
  const deviceId = audio?.inputDeviceId ?? '';
  const noiseGate = audio?.noiseGate ?? 0.012;
  const latencyCompMs = audio?.latencyCompMs ?? 28;
  const inputChannelMode = audio?.inputChannelMode ?? 'auto';
  const inputGainDb = audio?.inputGainDb ?? 0;
  const chMeters = audio?.channelMeters ?? { ch0Db: -60, ch1Db: -60, activeChannel: 0 };
  const calibrating = audio?.calibratingLatency ?? false;
  const liveError = audio?.liveInputError ?? null;

  useEffect(() => {
    if (liveError) setConfigOpen(true);
  }, [liveError]);

  const safeDb = Number.isFinite(meter.peakDb) ? meter.peakDb : -60;
  const dbPct = Math.max(0, Math.min(100, Math.round(((safeDb + 60) / 60) * 100)));
  const ch0Pct = Math.max(0, Math.min(100, Math.round(((chMeters.ch0Db + 60) / 60) * 100)));
  const ch1Pct = Math.max(0, Math.min(100, Math.round(((chMeters.ch1Db + 60) / 60) * 100)));
  const inTune = pitch !== null && Math.abs(pitch.cents) <= 5;
  const nearTune = pitch !== null && Math.abs(pitch.cents) <= 12;
  const centsOffsetPct = pitch ? Math.max(-48, Math.min(48, (pitch.cents / 50) * 48)) : 0;

  return (
    <div className="top-guitar-input-bar" style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
      {/* Main Compact Inline Plug + Note/Cents + Mini Meter */}
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
          padding: '2px 5px',
          borderRadius: 7,
          background: 'var(--console-bg)',
          border: `1px solid ${liveOn ? 'var(--border-strong)' : 'var(--border)'}`,
        }}
      >
        <button
          type="button"
          className={`btn btn-sm ${liveOn ? 'btn-emerald' : 'btn-primary'}`}
          style={{ padding: '4px 9px', fontSize: 11.5 }}
          onClick={() => audio?.toggleLiveInput()}
          title="Plugar guitarra globalmente (funciona em todos os pilares)"
        >
          <span className={`led-dot ${liveOn ? 'on' : 'amber'}`} />
          {liveOn ? <MicOff size={12} /> : <Mic size={12} />}
          <span>{liveOn ? 'Guitarra ON' : 'Plugar Guitarra'}</span>
        </button>

        <span
          className="mono"
          style={{
            fontSize: 9.5,
            fontWeight: 700,
            color: liveOn ? 'var(--emerald)' : 'var(--text-dim)',
            padding: '0 3px',
          }}
        >
          {captureMode === 'worklet' ? 'WORKLET' : captureMode === 'script_processor' ? 'LIVE' : 'STANDBY'}
        </span>

        {/* Compact Note & dB OLED readout (always legible without eating vertical height) */}
        <div
          className="mono"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '0 4px',
            fontSize: 11,
            minWidth: 108,
            justifyContent: 'space-between',
          }}
        >
          <span style={{ fontWeight: 800, color: pitch ? (nearTune ? 'var(--emerald)' : 'var(--amber)') : 'var(--text-muted)' }}>
            {pitch ? `${pitch.noteName}${pitch.octave}` : '--'}
          </span>
          <span style={{ fontSize: 10.5, color: pitch ? (inTune ? 'var(--emerald)' : 'var(--amber)') : 'var(--text-muted)' }}>
            {pitch ? `${pitch.cents >= 0 ? '+' : ''}${pitch.cents}¢` : '±0¢'}
          </span>
          <div
            style={{ width: 32, height: 5, borderRadius: 3, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}
            aria-label="Medidor dB de entrada"
            title={meter.clipping ? 'CLIP!' : `${safeDb} dB`}
          >
            <div
              style={{
                width: `${dbPct}%`,
                height: '100%',
                background: meter.clipping ? '#fb7185' : dbPct > 78 ? '#f59e0b' : '#14d8a5',
              }}
            />
          </div>
        </div>

        <button
          type="button"
          className={`btn btn-sm ${configOpen ? 'btn-blue' : ''}`}
          style={{ padding: '4px 7px' }}
          onClick={() => setConfigOpen((v) => !v)}
          aria-label="Configurar entrada de guitarra"
          title="Canal L/R, Ganho, Gate, Calibração (ms) & Afinador Estroboscópico"
        >
          <SlidersHorizontal size={12} />
          <span className="mono" style={{ fontSize: 10 }}>{latencyCompMs}ms</span>
        </button>
      </div>

      {/* Hardware DSP Console Popover */}
      {configOpen && (
        <div className="ws-popover" onClick={(e) => e.stopPropagation()}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: 12.5 }}>Entrada de Guitarra &amp; Afinador DSP</strong>
            <span className="pill mono" style={{ fontSize: 9.5 }}>
              {captureMode === 'worklet' ? 'WORKLET 2CH' : captureMode === 'script_processor' ? 'PCM LIVE' : 'STANDBY'}
            </span>
          </div>

          {liveError && (
            <div
              className="card-subtle"
              style={{
                padding: '7px 9px',
                borderColor: 'var(--rose)',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                fontSize: 11,
                color: 'var(--rose)',
                lineHeight: 1.4,
              }}
            >
              <span>{liveError}</span>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => audio?.toggleLiveInput('')}
                >
                  Tentar Entrada Padrão
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => audio?.refreshInputDevices()}
                >
                  <RefreshCw size={11} /> Atualizar Dispositivos
                </button>
              </div>
            </div>
          )}

          {/* Stroboscopic Cents Bar + String References */}
          <div className="oled-display" style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span className="mono" style={{ fontSize: 22, fontWeight: 900, color: pitch ? (inTune ? 'var(--emerald)' : 'var(--text-main)') : 'var(--text-muted)' }}>
                {pitch ? `${pitch.noteName}${pitch.octave}` : '—'}
              </span>
              <span className="mono" style={{ fontSize: 12, fontWeight: 800, color: pitch ? (inTune ? 'var(--emerald)' : 'var(--amber)') : 'var(--text-muted)' }}>
                {pitch ? `${pitch.frequency.toFixed(1)} Hz • ${pitch.cents >= 0 ? '+' : ''}${pitch.cents}¢` : 'Toque uma corda'}
              </span>
            </div>

            <div style={{ position: 'relative', height: 10, borderRadius: 5, background: 'rgba(255,255,255,0.08)' }}>
              <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 2, background: 'var(--emerald)', opacity: 0.7 }} />
              {pitch && (
                <div
                  style={{
                    position: 'absolute',
                    top: 1,
                    bottom: 1,
                    width: 10,
                    borderRadius: 4,
                    left: `calc(${50 + centsOffsetPct}% - 5px)`,
                    background: inTune ? 'var(--emerald)' : 'var(--amber)',
                    transition: 'left 60ms linear',
                  }}
                />
              )}
            </div>

            <div style={{ display: 'flex', gap: 4, justifyContent: 'space-between' }}>
              {REF_STRINGS.map((st) => (
                <button
                  key={st.label}
                  type="button"
                  className="btn btn-sm mono"
                  style={{ flex: 1, padding: '3px 0', fontSize: 10.5 }}
                  onClick={() => audioEngine.playNote(st.midi, 0.9, 0.35, '')}
                  title={`Ouvir corda solta ${st.label}`}
                >
                  <Volume2 size={9} /> {st.label}
                </button>
              ))}
            </div>
          </div>

          {/* USB Interface */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <select
              className="select mono"
              style={{ fontSize: 11, padding: '4px 7px', flex: 1 }}
              value={deviceId}
              onChange={(e) => audio?.setInputDeviceId(e.target.value)}
              aria-label="Dispositivo de entrada de guitarra"
            >
              <option value="">Entrada Padrão (Sistema / Interface USB)</option>
              {devices.map((d, idx) => (
                <option key={d.deviceId || idx} value={d.deviceId}>
                  {d.label || `Entrada Áudio ${idx + 1}`}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => audio?.refreshInputDevices()}
              title="Atualizar dispositivos"
            >
              <RefreshCw size={12} />
            </button>
          </div>

          {/* Dual-Channel Selector + Live L / R Meters */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11 }}>
              <span style={{ color: 'var(--text-muted)', fontWeight: 700 }}>Canal da Interface</span>
              <span className="mono" style={{ fontSize: 10, color: 'var(--emerald)' }}>
                Ativo: {chMeters.activeChannel === -1 ? 'Soma Mono' : `Canal ${chMeters.activeChannel + 1}`}
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
              {(
                [
                  { id: 'auto', label: 'Auto' },
                  { id: 'ch0', label: 'Canal 1 (L)' },
                  { id: 'ch1', label: 'Canal 2 (R)' },
                  { id: 'mono', label: 'Soma L+R' },
                ] as { id: InputChannelMode; label: string }[]
              ).map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  className={`btn btn-sm ${inputChannelMode === ch.id ? 'btn-primary' : ''}`}
                  style={{ fontSize: 10.5, padding: '4px 4px' }}
                  onClick={() => audio?.setInputChannelMode(ch.id)}
                >
                  {ch.label}
                </button>
              ))}
            </div>
            <div className="mono" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 10, color: 'var(--text-muted)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <span>L</span>
                <div style={{ flex: 1, height: 5, borderRadius: 3, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                  <div style={{ width: `${ch0Pct}%`, height: '100%', background: 'var(--accent)' }} />
                </div>
                <span>{chMeters.ch0Db}dB</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <span>R</span>
                <div style={{ flex: 1, height: 5, borderRadius: 3, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                  <div style={{ width: `${ch1Pct}%`, height: '100%', background: 'var(--emerald)' }} />
                </div>
                <span>{chMeters.ch1Db}dB</span>
              </div>
            </div>
          </div>

          {/* Input Gain + Noise Gate + Latency Calibration */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11 }} className="mono">
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ color: 'var(--text-muted)' }}>Ganho ({inputGainDb >= 0 ? `+${inputGainDb}` : inputGainDb} dB)</span>
              <input
                type="range"
                min={-6}
                max={24}
                step={1}
                value={inputGainDb}
                onChange={(e) => audio?.setInputGainDb(Number(e.target.value))}
                style={{ width: 150 }}
                aria-label="Ganho digital de entrada"
              />
            </label>

            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ color: 'var(--text-muted)' }}>Noise Gate ({noiseGate.toFixed(3)})</span>
              <input
                type="range"
                min={0.004}
                max={0.05}
                step={0.002}
                value={noiseGate}
                onChange={(e) => audio?.setNoiseGate(Number(e.target.value))}
                style={{ width: 150 }}
                aria-label="Noise Gate"
              />
            </label>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              <span style={{ color: 'var(--text-muted)' }}>Latência (ms):</span>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="number"
                  className="input mono"
                  min={0}
                  max={200}
                  value={latencyCompMs}
                  onChange={(e) => audio?.setLatencyCompMs(Number(e.target.value) || 0)}
                  style={{ width: 58, padding: '3px 6px', fontSize: 11 }}
                  aria-label="Compensação de Latência (ms)"
                />
                <button
                  type="button"
                  className="btn btn-sm btn-blue"
                  disabled={calibrating}
                  onClick={() => audio?.runLatencyCalibration()}
                  title="Toque 4 palhetadas em cima dos 4 cliques para medir sua interface"
                >
                  <Activity size={11} /> {calibrating ? 'Ouvindo 4 cliques...' : 'Calibrar 4 Cliques'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
