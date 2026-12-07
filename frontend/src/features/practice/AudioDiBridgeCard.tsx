// ============================================================================
// ARTGUITAR OS — Sprint 2: Low-Latency DI Audio Capture Bridge Diagnostics Card
//   - Lists WASAPI / ASIO / PortAudio input devices & channel counts via sounddevice
//   - Lets guitarist choose dry DI channel (e.g. USB Channels 3/4) while monitoring wet
//   - Live 1.2s DI capture probe showing driver latency (ms), RMS, peak dB & pitch
//   - 100% transparent fallback to standard browser WebAudio
// ============================================================================

import React, { useEffect, useState } from 'react';
import { Sliders, Radio, Activity, CheckCircle2, RefreshCw } from 'lucide-react';
import { apiClient } from '../../api/client';

interface DiDevice {
  id: number;
  name: string;
  hostapi: string;
  max_input_channels: number;
  default_samplerate: number;
  default_low_input_latency_ms: number;
  is_low_latency_api: boolean;
  is_guitar_interface: boolean;
}

export const AudioDiBridgeCard: React.FC<{ onNotify?: (msg: string) => void }> = ({ onNotify }) => {
  const [ready, setReady] = useState<boolean>(false);
  const [devices, setDevices] = useState<DiDevice[]>([]);
  const [selectedDev, setSelectedDev] = useState<number | null>(null);
  const [channel, setChannel] = useState<number>(1);
  const [enabled, setEnabled] = useState<boolean>(false);
  const [probing, setProbing] = useState<boolean>(false);
  const [probeRes, setProbeRes] = useState<{
    ok?: boolean;
    device_name?: string;
    channel?: number;
    latency_ms?: number;
    rms?: number;
    peak_db?: number;
    signal_detected?: boolean;
    detected_hz?: number | null;
    detected_note?: string;
    error?: string;
  } | null>(null);

  const loadDevices = async () => {
    const res = await apiClient.listAudioDiDevices();
    if (!res) return;
    setReady(Boolean(res.sounddevice_ready));
    setDevices(res.devices ?? []);
    if (res.config) {
      setSelectedDev(res.config.device_id);
      setChannel(res.config.channel || 1);
      setEnabled(Boolean(res.config.enabled));
    }
    if (res.config?.device_id === null && (res.devices?.length ?? 0) > 0) {
      setSelectedDev(res.devices[0].id);
    }
  };

  useEffect(() => {
    loadDevices();
  }, []);

  const curDev = devices.find((d) => d.id === selectedDev) ?? null;
  const maxCh = Math.max(1, curDev?.max_input_channels ?? 4);

  const handleSave = async (nextEnabled = enabled) => {
    await apiClient.saveAudioDiConfig({ device_id: selectedDev, channel, enabled: nextEnabled });
    setEnabled(nextEnabled);
    onNotify?.(`Preferência DI salva (Canal ${channel}${curDev ? ` • ${curDev.name}` : ''}).`);
  };

  const handleProbe = async () => {
    setProbing(true);
    setProbeRes(null);
    const res = await apiClient.probeAudioDiChannel({ device_id: selectedDev, channel, duration_sec: 1.2 });
    setProbing(false);
    if (res) {
      setProbeRes(res);
      if (res.ok && res.signal_detected) {
        onNotify?.(`Sinal DI limpo detectado (${res.detected_note} • ${res.latency_ms}ms)!`);
      }
    }
  };

  return (
    <div className="card" style={{ borderColor: enabled ? 'var(--emerald)' : 'var(--border)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <div>
          <span className="pill pill-emerald">
            <Radio size={11} /> PONTE DE CAPTURA DI DE BAIXA LATÊNCIA (WASAPI / ASIO)
          </span>
          <h3 style={{ margin: '5px 0 2px', fontSize: 15.5 }}>
            Captura Paralela de Canal DI Seco (ex.: Canais 3/4 USB enquanto toca com distorção)
          </h3>
        </div>
        <button type="button" className="btn btn-sm" onClick={loadDevices}>
          <RefreshCw size={12} /> Atualizar Dispositivos
        </button>
      </div>

      {!ready ? (
        <div className="card-subtle" style={{ padding: '10px 12px', fontSize: 12, color: 'var(--text-muted)' }}>
          Modo <strong>WebAudio Padrão</strong> ativo. Assim que <code>sounddevice</code> estiver disponível no backend, os dispositivos WASAPI/ASIO aparecem aqui automaticamente.
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 10 }}>
            <select
              className="select"
              style={{ flex: '1 1 260px', fontSize: 12 }}
              value={selectedDev ?? ''}
              onChange={(e) => setSelectedDev(e.target.value === '' ? null : Number(e.target.value))}
            >
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  [{d.hostapi}] {d.name} ({d.max_input_channels}ch • ~{d.default_low_input_latency_ms}ms)
                </option>
              ))}
            </select>

            <label className="mono" style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Sliders size={13} /> Canal DI:
              <select
                className="select mono"
                style={{ fontSize: 12 }}
                value={channel}
                onChange={(e) => setChannel(Number(e.target.value))}
              >
                {Array.from({ length: Math.min(8, maxCh) }, (_, i) => i + 1).map((ch) => (
                  <option key={ch} value={ch}>
                    Canal {ch} {ch >= 3 ? '(DI Seco USB)' : '(Main / Wet)'}
                  </option>
                ))}
              </select>
            </label>

            <button type="button" className="btn btn-sm btn-blue" disabled={probing} onClick={handleProbe}>
              <Activity size={13} /> {probing ? 'Captando 1.2s...' : 'Testar Sinal DI (Toque uma nota!)'}
            </button>

            <button
              type="button"
              className={`btn btn-sm ${enabled ? 'btn-emerald' : 'btn-primary'}`}
              onClick={() => handleSave(!enabled)}
            >
              <CheckCircle2 size={13} /> {enabled ? 'Ponte DI Preferencial: ON' : 'Salvar como Preferencial'}
            </button>
          </div>

          {probeRes && (
            <div
              className="card-subtle mono"
              style={{
                padding: '9px 12px',
                fontSize: 12,
                borderColor: probeRes.ok && probeRes.signal_detected ? 'var(--emerald)' : 'var(--accent)',
              }}
            >
              {probeRes.error ? (
                <span style={{ color: 'var(--rose)' }}>Erro na captura DI: {probeRes.error}</span>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center' }}>
                  <span>Dispositivo: <strong>{probeRes.device_name}</strong> (Ch {probeRes.channel})</span>
                  <span>Latência Driver: <strong style={{ color: 'var(--emerald)' }}>{probeRes.latency_ms}ms</strong></span>
                  <span>Pico: <strong>{probeRes.peak_db} dB</strong></span>
                  <span>
                    Nota DI: <strong style={{ color: 'var(--accent)' }}>{probeRes.detected_note}</strong>
                    {probeRes.detected_hz ? ` (${probeRes.detected_hz} Hz)` : ''}
                  </span>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
