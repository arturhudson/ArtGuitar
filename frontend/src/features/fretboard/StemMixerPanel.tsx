// ============================================================================
// ARTGUITAR v4.0 — Offline AI Stem Separator & Synchronized 4/6-Channel Mixer
//   - Delegates to PersistentAudioHost stems when mounted in app (zero audio cut
//     across workspaces!) with local fallback for standalone unit tests.
// ============================================================================

import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, Volume2, VolumeX, Loader2, Guitar, Layers } from 'lucide-react';
import { apiClient } from '../../api/client';
import { useOptionalPersistentAudio } from '../../context/PersistentAudioHost';

interface StemItem {
  id: string;
  label: string;
  url: string;
  filename: string;
}

export interface StemMixerPanelProps {
  trackKey: string | null;
  trackTitle: string;
  playing: boolean;
  currentTime: number;
  speed: number;
  masterVolume: number;
  loopA: number | null;
  loopB: number | null;
  loopEnabled: boolean;
  onStemsActiveChange?: (active: boolean) => void;
  onNotify?: (msg: string) => void;
}

const STEM_COLORS: Record<string, string> = {
  drums: '#f59e0b',
  bass: '#38bdf8',
  vocals: '#c084fc',
  guitar: '#10e5a8',
  piano: '#f472b6',
  other: '#94a3b8',
};

export const StemMixerPanel: React.FC<StemMixerPanelProps> = ({
  trackKey,
  trackTitle,
  playing,
  currentTime,
  speed,
  masterVolume,
  loopA,
  loopB,
  loopEnabled,
  onStemsActiveChange,
  onNotify,
}) => {
  const persistent = useOptionalPersistentAudio();
  const usePersistent = Boolean(persistent);

  // Local fallback state (only used when rendered outside PersistentAudioHost)
  const [locModel, setLocModel] = useState<'htdemucs_6s' | 'htdemucs'>('htdemucs_6s');
  const [locStatus, setLocStatus] = useState<'idle' | 'running' | 'done' | 'error'>('idle');
  const [locProgress, setLocProgress] = useState<number>(0);
  const [locDevice, setLocDevice] = useState<string>('cuda');
  const [locGpuName, setLocGpuName] = useState<string>('');
  const [locDemucsReady, setLocDemucsReady] = useState<boolean>(true);
  const [locErrorMsg, setLocErrorMsg] = useState<string>('');
  const [locStems, setLocStems] = useState<StemItem[]>([]);
  const [locMixerEnabled, setLocMixerEnabled] = useState<boolean>(false);
  const [locVols, setLocVols] = useState<Record<string, number>>({});
  const [locMuted, setLocMuted] = useState<Record<string, boolean>>({});
  const [locSoloId, setLocSoloId] = useState<string | null>(null);
  const locAudioRefs = useRef<Record<string, HTMLAudioElement | null>>({});

  useEffect(() => {
    if (usePersistent) return;
    if (!trackKey) {
      setLocStatus('idle');
      setLocStems([]);
      setLocMixerEnabled(false);
      onStemsActiveChange?.(false);
      return;
    }
    let cancelled = false;
    let pollId: number | null = null;
    const check = async () => {
      const res = await apiClient.getStemStatus(trackKey, locModel);
      if (cancelled || !res) return;
      setLocDemucsReady(Boolean(res.demucs_ready));
      setLocDevice(res.device || (res.cuda_available ? 'cuda' : 'cpu'));
      setLocGpuName(res.gpu_name || '');
      setLocStatus(res.status);
      setLocProgress(res.progress_pct || 0);
      setLocErrorMsg(res.error || '');
      setLocStems(res.stems && res.stems.length > 0 ? res.stems : []);
      if (res.status === 'running') pollId = window.setTimeout(check, 1500);
    };
    check();
    return () => {
      cancelled = true;
      if (pollId) window.clearTimeout(pollId);
    };
  }, [usePersistent, trackKey, locModel]);

  const locIsLive = locMixerEnabled && locStatus === 'done' && locStems.length > 0;
  useEffect(() => {
    if (usePersistent) return;
    onStemsActiveChange?.(locIsLive);
    return () => onStemsActiveChange?.(false);
  }, [usePersistent, locIsLive]);

  useEffect(() => {
    if (usePersistent) return;
    for (const st of locStems) {
      const el = locAudioRefs.current[st.id];
      if (!el) continue;
      const isMuted = Boolean(locMuted[st.id]) || (locSoloId !== null && locSoloId !== st.id);
      const chVol = locVols[st.id] ?? 1.0;
      el.muted = !locIsLive || isMuted;
      el.volume = Math.max(0, Math.min(1, chVol * masterVolume));
    }
  }, [usePersistent, locStems, locVols, locMuted, locSoloId, masterVolume, locIsLive]);

  useEffect(() => {
    if (usePersistent) return;
    if (!locIsLive) {
      for (const st of locStems) {
        const el = locAudioRefs.current[st.id];
        if (el && !el.paused) el.pause();
      }
      return;
    }
    for (const st of locStems) {
      const el = locAudioRefs.current[st.id];
      if (!el) continue;
      if (Math.abs(el.playbackRate - speed) > 0.005) el.playbackRate = speed;
      if (Math.abs(el.currentTime - currentTime) > 0.04) {
        try {
          el.currentTime = currentTime;
        } catch {}
      }
      if (playing && el.paused) el.play().catch(() => {});
      else if (!playing && !el.paused) el.pause();
    }
  }, [usePersistent, locIsLive, playing, currentTime, speed, loopA, loopB, loopEnabled, locStems]);

  if (!trackKey) {
    return (
      <div className="card" style={{ borderColor: 'var(--border)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <span className="pill pill-accent">
              <Layers size={11} /> SEPARADOR DE STEMS OFFLINE (6 Stems • Demucs)
            </span>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
              Selecione uma Backing Track abaixo para separar Bateria, Baixo, Voz, Guitarra, Piano e Outros localmente em 6 Stems com Loop A–B.
            </div>
          </div>
          <span className="pill mono" style={{ fontSize: 10.5 }}>htdemucs_6s • Pronto</span>
        </div>
      </div>
    );
  }

  const model = persistent ? persistent.stems.model : locModel;
  const status = persistent ? persistent.stems.status : locStatus;
  const progress = persistent ? persistent.stems.progress : locProgress;
  const device = persistent ? persistent.stems.device : locDevice;
  const gpuName = persistent ? persistent.stems.gpuName : locGpuName;
  const demucsReady = persistent ? persistent.stems.demucsReady : locDemucsReady;
  const errorMsg = persistent ? persistent.stems.errorMsg : locErrorMsg;
  const stems = persistent ? persistent.stems.stems : locStems;
  const isStemsLive = persistent ? persistent.stems.isStemsLive : locIsLive;
  const vols = persistent ? persistent.stems.vols : locVols;
  const muted = persistent ? persistent.stems.muted : locMuted;
  const soloId = persistent ? persistent.stems.soloId : locSoloId;

  const handleSeparate = async () => {
    if (persistent) {
      await persistent.stems.startSeparation();
      return;
    }
    setLocStatus('running');
    setLocProgress(5);
    setLocErrorMsg('');
    const res = await apiClient.startStemSeparation(trackKey, locModel, false);
    if (!res?.ok) {
      setLocStatus('error');
      setLocErrorMsg(res?.error || 'Falha ao iniciar separação de stems.');
      return;
    }
    onNotify?.(`Separando "${trackTitle}" com ${locModel} (${locDevice.toUpperCase()})...`);
  };

  const toggleGuitarOff = () => {
    if (persistent) {
      persistent.stems.toggleGuitarOff();
      return;
    }
    setLocMixerEnabled(true);
    setLocSoloId(null);
    const hasGuitar = stems.some((s) => s.id === 'guitar');
    const targetId = hasGuitar ? 'guitar' : 'other';
    setLocMuted((prev) => ({ ...prev, [targetId]: !prev[targetId] }));
  };

  return (
    <div className="card" style={{ borderColor: isStemsLive ? 'var(--emerald)' : 'var(--border)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <div>
          <span className="pill pill-accent">
            <Layers size={11} /> SEPARADOR DE STEMS OFFLINE (DEMUCS {device.toUpperCase()})
          </span>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3 }}>
            {gpuName ? `GPU: ${gpuName} • ` : ''}
            {status === 'done'
              ? 'Stems em cache! Ative o Mixer para mutar a guitarra original com Loop A–B e Velocidade.'
              : 'Separe Bateria, Baixo, Voz, Guitarra e Teclado localmente na sua GPU.'}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            className="select"
            style={{ fontSize: 11.5 }}
            value={model}
            disabled={status === 'running'}
            onChange={(e) => {
              const v = e.target.value as 'htdemucs_6s' | 'htdemucs';
              if (persistent) persistent.stems.setModel(v);
              else setLocModel(v);
            }}
          >
            <option value="htdemucs_6s">6 Stems (Guitarra + Piano separados ★)</option>
            <option value="htdemucs">4 Stems (Clássico mais rápido)</option>
          </select>

          {status !== 'done' ? (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={status === 'running' || !demucsReady}
              onClick={handleSeparate}
            >
              {status === 'running' ? (
                <><Loader2 size={13} className="spin" /> Separando ({progress}%)...</>
              ) : (
                <><Sparkles size={13} /> Separar Stems (Offline)</>
              )}
            </button>
          ) : (
            <>
              <button
                type="button"
                className={`btn btn-sm ${isStemsLive ? 'btn-emerald' : 'btn-primary'}`}
                onClick={() => {
                  if (persistent) persistent.stems.setMixerEnabled((v) => !v);
                  else setLocMixerEnabled((v) => !v);
                }}
              >
                {isStemsLive ? '● Mixer de Stems ATIVO' : 'Ativar Mixer de Stems'}
              </button>
              <button type="button" className="btn btn-sm btn-blue" onClick={toggleGuitarOff}>
                <Guitar size={13} /> {muted[stems.some((s) => s.id === 'guitar') ? 'guitar' : 'other'] ? 'Religar Guitarra' : 'Mutar Guitarra (Tocar c/ Banda)'}
              </button>
            </>
          )}
        </div>
      </div>

      {!demucsReady && (
        <div className="card-subtle" style={{ padding: '8px 12px', fontSize: 12, color: 'var(--accent)', marginBottom: 8 }}>
          Aguardando <code>torch + demucs</code> no ambiente Python para liberar separação local.
        </div>
      )}

      {status === 'running' && (
        <div style={{ height: 7, borderRadius: 999, background: 'var(--bg-elevated)', overflow: 'hidden', marginBottom: 8 }}>
          <div style={{ width: `${Math.max(8, progress)}%`, height: '100%', background: 'var(--emerald)', transition: 'width 300ms ease' }} />
        </div>
      )}

      {errorMsg && (
        <div style={{ fontSize: 12, color: 'var(--rose)', marginBottom: 8 }}>Erro Demucs: {errorMsg}</div>
      )}

      {!usePersistent &&
        stems.map((st) => (
          <audio
            key={st.url}
            ref={(el) => {
              locAudioRefs.current[st.id] = el;
            }}
            src={st.url}
            preload="auto"
            style={{ display: 'none' }}
          />
        ))}

      {status === 'done' && stems.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
          {stems.map((st) => {
            const isMuted = Boolean(muted[st.id]) || (soloId !== null && soloId !== st.id);
            const isSolo = soloId === st.id;
            const vol = vols[st.id] ?? 1.0;
            const clr = STEM_COLORS[st.id] ?? '#38d9ff';

            return (
              <div
                key={st.id}
                className="card-subtle"
                style={{
                  padding: '9px 10px',
                  borderColor: isSolo ? clr : isMuted ? 'var(--border)' : clr,
                  opacity: isMuted ? 0.5 : 1,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <strong style={{ fontSize: 12, color: clr }}>{st.label}</strong>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      className={`btn btn-sm mono ${muted[st.id] ? 'btn-rose' : ''}`}
                      style={{ padding: '1px 6px', fontSize: 10 }}
                      onClick={() => {
                        if (persistent) persistent.stems.toggleMute(st.id);
                        else setLocMuted((p) => ({ ...p, [st.id]: !p[st.id] }));
                      }}
                      title="Mute"
                    >
                      M
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm mono ${isSolo ? 'btn-emerald' : ''}`}
                      style={{ padding: '1px 6px', fontSize: 10 }}
                      onClick={() => {
                        if (persistent) persistent.stems.toggleSolo(st.id);
                        else setLocSoloId(isSolo ? null : st.id);
                      }}
                      title="Solo"
                    >
                      S
                    </button>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {isMuted ? <VolumeX size={12} /> : <Volume2 size={12} style={{ color: clr }} />}
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={vol}
                    onChange={(e) => {
                      const nv = Number(e.target.value);
                      if (persistent) persistent.stems.setVol(st.id, nv);
                      else setLocVols((p) => ({ ...p, [st.id]: nv }));
                    }}
                    style={{ flex: 1 }}
                  />
                  <span className="mono" style={{ fontSize: 10, minWidth: 28 }}>{Math.round(vol * 100)}%</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
