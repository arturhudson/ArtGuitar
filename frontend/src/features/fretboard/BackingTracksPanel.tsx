// ============================================================================
// ARTGUITAR 2.1 — Backing Tracks Studio & 4-Layer Guitar Looper Panel
// Hosted inside Braço & Harmonia (Tab 6) while audio/looper live in parent
// FretboardWorkspace so playback NEVER stops when switching fretboard tabs!
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  Repeat,
  Upload,
  Star,
  Trash2,
  Compass,
  Volume2,
  Mic,
  Undo2,
  Save,
  Music,
  Disc3,
  Search,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Loader2,
} from 'lucide-react';
import {
  PT_NOTE_LABELS,
  SCALE_LIST,
  mod12,
  spellPitchClass,
  type PitchClass,
} from '../../theory';
import {
  apiClient,
  type BackingTrackItem,
  type BackingTracksListResponse,
} from '../../api/client';
import type { GuitarLooperEngine, LooperSnapshot } from '../../audio/looperEngine';

export type BackingEqPreset = 'flat' | 'guitar_cut' | 'bass_drums' | 'bright';

export interface PersistentBackingControls {
  track: BackingTrackItem | null;
  analyzing: boolean;
  playing: boolean;
  currentTime: number;
  duration: number;
  speed: number;
  volume: number;
  loopA: number | null;
  loopB: number | null;
  loopEnabled: boolean;
  eqPreset: BackingEqPreset;
  eqLow: number;
  eqMid: number;
  eqHigh: number;
  selectTrack: (tr: BackingTrackItem, autoPlay?: boolean) => void;
  analyzeCurrentTrack: (force?: boolean) => Promise<void>;
  togglePlay: () => void;
  seek: (sec: number) => void;
  setSpeed: (s: number) => void;
  setVolume: (v: number) => void;
  setLoopA: (sec: number | null) => void;
  setLoopB: (sec: number | null) => void;
  setLoopEnabled: (on: boolean) => void;
  clearLoop: () => void;
  setEqPreset: (p: BackingEqPreset) => void;
  setEqBands: (bands: { low?: number; mid?: number; high?: number }) => void;
}

interface BackingTracksPanelProps {
  currentRootPc: PitchClass;
  currentScaleId: string;
  bt: PersistentBackingControls;
  looper: GuitarLooperEngine | null;
  looperSnap: LooperSnapshot;
  initialSubMode?: 'tracks' | 'looper';
  subModeNonce?: number;
  onApplyKeyToFretboard: (rootPc: PitchClass, scaleId?: string) => void;
  onNotify: (msg: string) => void;
}

const SPEED_OPTIONS = [0.5, 0.65, 0.75, 0.85, 0.9, 1, 1.1, 1.25] as const;

const QUICK_SCALES = [
  { id: '', label: 'Escala: Auto' },
  { id: 'minor', label: 'Menor Natural (Eólio)' },
  { id: 'major', label: 'Maior (Jônio)' },
  { id: 'dorian', label: 'Dórico' },
  { id: 'mixolydian', label: 'Mixolídio' },
  { id: 'lydian', label: 'Lídio' },
  { id: 'phrygian', label: 'Frígio' },
  { id: 'blues_minor', label: 'Blues Menor' },
  { id: 'pent_minor', label: 'Pentatônica Menor' },
  { id: 'pent_major', label: 'Pentatônica Maior' },
  { id: 'harmonic_minor', label: 'Menor Harmônica' },
  { id: 'melodic_minor', label: 'Menor Melódica' },
];

export function formatAudioTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Erro ao ler arquivo'));
    reader.readAsDataURL(file);
  });
}

// Deterministic lightweight waveform bars derived from track key when full PCM isn't decoded yet
function buildVisualWaveBars(seedKey: string, count = 72): number[] {
  let h = 2166136261;
  for (let i = 0; i < seedKey.length; i++) {
    h ^= seedKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < count; i++) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    const raw = (Math.abs(h) % 100) / 100;
    const env = Math.sin((i / count) * Math.PI); // natural intro/outro taper
    bars.push(Math.max(0.16, Math.min(1, 0.25 + raw * 0.65 * (0.45 + 0.55 * env))));
  }
  return bars;
}

export const BackingTracksPanel: React.FC<BackingTracksPanelProps> = ({
  currentRootPc,
  currentScaleId,
  bt,
  looper,
  looperSnap,
  initialSubMode = 'tracks',
  subModeNonce = 0,
  onApplyKeyToFretboard,
  onNotify,
}) => {
  const [subMode, setSubMode] = useState<'tracks' | 'looper'>(initialSubMode);

  useEffect(() => {
    setSubMode(initialSubMode);
  }, [initialSubMode, subModeNonce]);

  // Backing tracks catalog state
  const [catalog, setCatalog] = useState<BackingTracksListResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [search, setSearch] = useState<string>('');
  const [kindFilter, setKindFilter] = useState<'all' | 'favorites' | 'uploads' | 'bt' | 'drums'>('all');
  const [courseFilter, setCourseFilter] = useState<string>('');
  const [uploading, setUploading] = useState<boolean>(false);
  const [dragOver, setDragOver] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Harmonic tag editor + Tap Tempo for selected track
  const [editRoot, setEditRoot] = useState<string>('');
  const [editScale, setEditScale] = useState<string>('');
  const [editBpm, setEditBpm] = useState<number>(0);
  const tapTimesRef = useRef<number[]>([]);

  const handleTapTempo = () => {
    const now = performance.now();
    const arr = tapTimesRef.current.filter((t) => now - t < 2400);
    arr.push(now);
    tapTimesRef.current = arr.slice(-6);
    if (arr.length >= 2) {
      let sum = 0;
      for (let i = 1; i < arr.length; i++) sum += arr[i] - arr[i - 1];
      const avgMs = sum / (arr.length - 1);
      const calcBpm = Math.max(40, Math.min(230, Math.round(60000 / avgMs)));
      setEditBpm(calcBpm);
    }
  };

  // Pedal Looper UI controls
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState<string>('');
  const [loopBpm, setLoopBpm] = useState<number>(96);
  const [loopBars, setLoopBars] = useState<number>(4); // 0 = Free
  const [loopClick, setLoopClick] = useState<boolean>(true);
  const [loopLatencyMs, setLoopLatencyMs] = useState<number>(() => {
    const saved = Number(localStorage.getItem('artguitar_latency_ms'));
    return Number.isFinite(saved) && saved >= 0 && saved <= 120 ? saved : 25;
  });
  const [loopTitle, setLoopTitle] = useState<string>('Meu Loop de Estúdio');
  const [savingLoop, setSavingLoop] = useState<boolean>(false);

  const loadCatalog = async (opts?: { q?: string; kind?: string; course?: string }) => {
    setLoading(true);
    const res = await apiClient.listBackingTracks({
      q: opts?.q ?? search,
      kind: opts?.kind ?? kindFilter,
      course_id: opts?.course ?? courseFilter,
      limit: 300,
    });
    if (res?.ok) setCatalog(res);
    setLoading(false);
  };

  useEffect(() => {
    const t = window.setTimeout(() => {
      loadCatalog();
    }, 120);
    return () => window.clearTimeout(t);
  }, [search, kindFilter, courseFilter]);

  useEffect(() => {
    navigator.mediaDevices
      ?.enumerateDevices?.()
      .then((list) => setDevices(list.filter((d) => d.kind === 'audioinput')))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!bt.track) return;
    setEditRoot(bt.track.root_pc !== null && bt.track.root_pc !== undefined ? String(bt.track.root_pc) : '');
    setEditScale(bt.track.scale_id || '');
    setEditBpm(bt.track.bpm || 0);
  }, [bt.track?.track_key, bt.track?.root_pc, bt.track?.scale_id, bt.track?.bpm]);

  useEffect(() => {
    localStorage.setItem('artguitar_latency_ms', String(loopLatencyMs));
  }, [loopLatencyMs]);

  // Hands-free Pedal keyboard shortcuts when Looper sub-tab is open!
  useEffect(() => {
    if (subMode !== 'looper') return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleTriggerPedal();
      } else if (e.key.toLowerCase() === 'z') {
        looper?.undoLastLayer();
      } else if (e.key.toLowerCase() === 's') {
        if (looperSnap.phase === 'idle' && looperSnap.layers.length > 0) looper?.play();
        else looper?.stop();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [subMode, looper, looperSnap.phase, looperSnap.layers.length, loopBpm, loopBars, deviceId, loopLatencyMs, loopClick]);

  const handleUploadFiles = async (files: FileList | File[]) => {
    const arr = Array.from(files);
    if (!arr.length) return;
    setUploading(true);
    let lastUploaded: BackingTrackItem | null = null;
    let okCount = 0;

    for (const file of arr) {
      try {
        const b64 = await readFileAsBase64(file);
        const stem = file.name.replace(/\.[^.]+$/, '');
        const res = await apiClient.uploadBackingTrack({
          title: stem,
          filename: file.name,
          audio_base64: b64,
          source: 'upload',
        });
        if (res?.ok && res.track) {
          okCount++;
          lastUploaded = res.track;
        } else {
          onNotify(res?.error || `Falha ao importar ${file.name}`);
        }
      } catch {
        onNotify(`Não foi possível ler ${file.name}`);
      }
    }

    setUploading(false);
    if (okCount > 0) {
      onNotify(`${okCount} backing track(s) importada(s) e salva(s) permanentemente!`);
      await loadCatalog();
      if (lastUploaded) bt.selectTrack(lastUploaded, false);
    }
  };

  const handleToggleFavorite = async (tr: BackingTrackItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const res = await apiClient.updateBackingTrackMeta({
      track_key: tr.track_key,
      favorite: !tr.favorite,
    });
    if (res?.ok) {
      await loadCatalog();
    }
  };

  const handleSaveTrackMeta = async () => {
    if (!bt.track) return;
    const res = await apiClient.updateBackingTrackMeta({
      track_key: bt.track.track_key,
      root_pc: editRoot === '' ? '' : Number(editRoot),
      scale_id: editScale,
      bpm: editBpm,
      loop_a: bt.loopA,
      loop_b: bt.loopB,
    });
    if (res?.ok) {
      onNotify('Tom, Escala e pontos A–B salvos para esta faixa!');
      await loadCatalog();
    }
  };

  const handleDeleteTrack = async (tr: BackingTrackItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!tr.can_delete) return;
    await apiClient.deleteBackingTrack(tr.id);
    onNotify(`Faixa removida: ${tr.title}`);
    await loadCatalog();
  };

  const handleTriggerPedal = async () => {
    if (!looper) return;
    // Pause backing track if starting a fresh loop recording so sound stays clean
    if (bt.playing && (looperSnap.phase === 'idle' || looperSnap.phase === 'playing')) {
      bt.togglePlay();
    }
    const res = await looper.triggerPedal({
      bpm: loopBpm,
      bars: loopBars,
      deviceId,
      latencyMs: loopLatencyMs,
      clickWhileRecording: loopClick,
    });
    if (!res.ok && res.error) onNotify(res.error);
  };

  const handleSaveLoopAsBackingTrack = async () => {
    if (!looper || !looperSnap.layers.length) return;
    const exp = looper.exportMixWavBase64();
    if (!exp) return;
    setSavingLoop(true);
    const keyName = spellPitchClass(currentRootPc, false);
    const finalTitle = loopTitle.trim() || `Loop ${keyName} ${loopBpm} BPM`;
    const res = await apiClient.uploadBackingTrack({
      title: finalTitle,
      filename: `${finalTitle}.wav`,
      audio_base64: exp.base64,
      source: 'looper',
      root_pc: currentRootPc,
      scale_id: currentScaleId,
      bpm: loopBpm,
    });
    setSavingLoop(false);
    if (res?.ok && res.track) {
      onNotify(`Loop salvo em .WAV nas suas Backing Tracks: ${res.track.title}!`);
      await loadCatalog();
      bt.selectTrack(res.track, false);
      setSubMode('tracks');
    } else {
      onNotify(res?.error || 'Não foi possível salvar o loop.');
    }
  };

  const waveBars = useMemo(() => {
    if (bt.track?.waveform && bt.track.waveform.length >= 16) return bt.track.waveform;
    return buildVisualWaveBars(bt.track?.track_key ?? 'empty', 76);
  }, [bt.track?.track_key, bt.track?.waveform]);

  const scaleNameFor = (id: string) => SCALE_LIST.find((s) => s.id === id)?.shortName || id;

  const progressRatio = bt.duration > 0 ? Math.min(1, Math.max(0, bt.currentTime / bt.duration)) : 0;
  const loopARatio = bt.duration > 0 && bt.loopA !== null ? Math.min(1, Math.max(0, bt.loopA / bt.duration)) : null;
  const loopBRatio = bt.duration > 0 && bt.loopB !== null ? Math.min(1, Math.max(0, bt.loopB / bt.duration)) : null;

  // Circular ring math for Looper Pedal SVG
  const ringR = 54;
  const ringCirc = 2 * Math.PI * ringR;
  const ringOffset = ringCirc * (1 - Math.min(1, Math.max(0, looperSnap.progress)));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Sub-mode Switcher: Backing Tracks Library vs 4-Layer Guitar Looper */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <div className="mode-tabs" style={{ marginBottom: 0 }}>
          <button
            className={`mode-tab ${subMode === 'tracks' ? 'active' : ''}`}
            onClick={() => setSubMode('tracks')}
          >
            <Music size={14} /> 1. Biblioteca de Backing Tracks ({catalog?.counts.total ?? 0})
          </button>
          <button
            className={`mode-tab ${subMode === 'looper' ? 'active' : ''}`}
            onClick={() => setSubMode('looper')}
          >
            <Disc3 size={14} /> 2. Pedal Looper de Guitarra ({looperSnap.layers.length}/4 camadas)
          </button>
        </div>

        <span className="pill pill-emerald" style={{ fontSize: 11 }}>
          Áudio persistente — continua tocando ao mudar para Escalas, Arpejos ou Acordes!
        </span>
      </div>

      {/* ================================================================= */}
      {/* SUB-MODE 1: BACKING TRACKS PLAYER + LOOP A-B + 907 TRACKS + UPLOAD */}
      {/* ================================================================= */}
      {subMode === 'tracks' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Active Track Studio Deck */}
          <div className="card">
            {bt.track ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 4 }}>
                      <span className="pill pill-accent">{bt.track.course_title}</span>
                      {bt.track.root_pc !== null && (
                        <span className="pill pill-emerald mono">
                          Tom: {spellPitchClass(mod12(bt.track.root_pc), false)} {bt.track.scale_id ? `• ${scaleNameFor(bt.track.scale_id)}` : ''}
                        </span>
                      )}
                      {bt.track.bpm > 0 && <span className="pill mono">{bt.track.bpm} BPM</span>}
                      {bt.loopEnabled && bt.loopA !== null && bt.loopB !== null && (
                        <span className="pill pill-blue mono">
                          Loop A–B: {formatAudioTime(bt.loopA)} → {formatAudioTime(bt.loopB)}
                        </span>
                      )}
                    </div>
                    <h3 style={{ margin: 0, fontSize: 17 }}>{bt.track.title}</h3>
                  </div>

                  {/* Apply detected/edited key & scale straight to the Fretboard above! */}
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <select
                      className="select mono"
                      style={{ fontSize: 11.5, padding: '5px 8px' }}
                      value={editRoot}
                      onChange={(e) => setEditRoot(e.target.value)}
                      aria-label="Tom da Backing Track"
                    >
                      <option value="">Tom: --</option>
                      {PT_NOTE_LABELS.map((l, i) => (
                        <option key={i} value={String(i)}>
                          {l.split(' ')[0]}
                        </option>
                      ))}
                    </select>
                    <select
                      className="select"
                      style={{ fontSize: 11.5, padding: '5px 8px', maxWidth: 160 }}
                      value={editScale}
                      onChange={(e) => setEditScale(e.target.value)}
                      aria-label="Escala da Backing Track"
                    >
                      {QUICK_SCALES.map((s) => (
                        <option key={s.id} value={s.id}>{s.label}</option>
                      ))}
                    </select>
                    <button
                      className="btn btn-sm btn-blue"
                      disabled={bt.analyzing}
                      onClick={async () => {
                        await bt.analyzeCurrentTrack(true);
                        await loadCatalog();
                      }}
                      title="Analisa o áudio real da música (100% offline) para detectar Tom, Escala/Modo, BPM e forma de onda!"
                    >
                      {bt.analyzing ? <Loader2 size={13} /> : <Sparkles size={13} />}{' '}
                      {bt.analyzing ? 'Analisando Áudio...' : 'Detectar Tom/Escala do Áudio'}
                    </button>
                    <button
                      className="btn btn-sm btn-emerald"
                      disabled={editRoot === ''}
                      onClick={() => {
                        if (editRoot !== '') {
                          onApplyKeyToFretboard(Number(editRoot) as PitchClass, editScale || undefined);
                        }
                      }}
                    >
                      <Compass size={13} /> Aplicar no Braço
                    </button>
                    <button
                      className="btn btn-sm mono"
                      onClick={handleTapTempo}
                      title="Clique no ritmo da música 3–4× para descobrir o BPM exato!"
                    >
                      Tap BPM {editBpm > 0 ? `(${editBpm})` : ''}
                    </button>
                    <button className="btn btn-sm" onClick={handleSaveTrackMeta} title="Salvar Tom, Escala, BPM e Loop A–B desta faixa">
                      <Save size={13} /> Salvar Tag
                    </button>
                  </div>
                </div>

                {/* Top Detected Audio Scale/Mode Suggestions (1-Click Switch across Tabs 1–5!) */}
                {bt.track.candidates && bt.track.candidates.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                    <span className="mono" style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--emerald)' }}>
                      ESCALAS DETECTADAS DO ÁUDIO:
                    </span>
                    {bt.track.candidates.map((cand, ci) => {
                      const activeCand = currentRootPc === mod12(cand.root_pc) && currentScaleId === cand.scale_id;
                      return (
                        <button
                          key={`${cand.root_pc}_${cand.scale_id}`}
                          type="button"
                          className={`btn btn-sm mono ${activeCand ? 'btn-emerald' : ''}`}
                          style={{ padding: '3px 9px', fontSize: 11 }}
                          onClick={() => {
                            setEditRoot(String(cand.root_pc));
                            setEditScale(cand.scale_id);
                            onApplyKeyToFretboard(mod12(cand.root_pc), cand.scale_id);
                          }}
                        >
                          {ci + 1}º {cand.label} ({cand.confidence}%)
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Interactive Waveform Scrubber with Loop A–B Region */}
                <div
                  className="dark-console"
                  style={{ position: 'relative', padding: '12px 10px', cursor: 'pointer', userSelect: 'none' }}
                  onClick={(e) => {
                    if (bt.duration <= 0) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                    bt.seek(ratio * bt.duration);
                  }}
                  title="Clique em qualquer ponto para pular na faixa"
                >
                  {/* Highlighted A-B Loop Region */}
                  {loopARatio !== null && loopBRatio !== null && loopBRatio > loopARatio && (
                    <div
                      style={{
                        position: 'absolute',
                        top: 4,
                        bottom: 4,
                        left: `${loopARatio * 100}%`,
                        width: `${(loopBRatio - loopARatio) * 100}%`,
                        background: bt.loopEnabled ? 'rgba(45, 212, 191, 0.22)' : 'rgba(45, 212, 191, 0.08)',
                        borderLeft: '2px solid var(--emerald)',
                        borderRight: '2px solid var(--emerald)',
                        pointerEvents: 'none',
                      }}
                    />
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 2, height: 46 }}>
                    {waveBars.map((h, i) => {
                      const ratio = i / waveBars.length;
                      const played = ratio <= progressRatio;
                      return (
                        <div
                          key={i}
                          style={{
                            flex: 1,
                            height: `${Math.round(h * 100)}%`,
                            borderRadius: 2,
                            background: played ? 'var(--accent)' : 'rgba(255,245,232,0.18)',
                          }}
                        />
                      );
                    })}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 11 }} className="mono">
                    <span style={{ color: 'var(--accent)', fontWeight: 700 }}>{formatAudioTime(bt.currentTime)}</span>
                    <span style={{ color: 'var(--text-muted)' }}>
                      {bt.loopA !== null ? `A: ${formatAudioTime(bt.loopA)}` : 'A: --'} •{' '}
                      {bt.loopB !== null ? `B: ${formatAudioTime(bt.loopB)}` : 'B: --'}
                    </span>
                    <span style={{ color: 'var(--text-muted)' }}>{formatAudioTime(bt.duration)}</span>
                  </div>
                </div>

                {/* Transport, Speed (Pitch Preserved), A–B Loop & Volume */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                    <button className={`btn btn-sm ${bt.playing ? 'btn-rose' : 'btn-primary'}`} onClick={bt.togglePlay}>
                      {bt.playing ? <Pause size={14} /> : <Play size={14} />} {bt.playing ? 'Pausar' : 'Tocar'}
                    </button>
                    <button className="btn btn-sm mono" onClick={() => bt.seek(Math.max(0, bt.currentTime - 5))}>
                      -5s
                    </button>
                    <button className="btn btn-sm mono" onClick={() => bt.seek(Math.min(bt.duration || 0, bt.currentTime + 5))}>
                      +5s
                    </button>

                    <div style={{ width: 1, height: 22, background: 'var(--border)', margin: '0 2px' }} />

                    {/* A-B Loop Controls */}
                    <button
                      className={`btn btn-sm mono ${bt.loopA !== null ? 'btn-blue' : ''}`}
                      onClick={() => bt.setLoopA(bt.currentTime)}
                      title="Marcar início do Loop (Ponto A)"
                    >
                      Marcar A
                    </button>
                    <button
                      className={`btn btn-sm mono ${bt.loopB !== null ? 'btn-blue' : ''}`}
                      onClick={() => {
                        if (bt.loopA === null) bt.setLoopA(0);
                        bt.setLoopB(Math.max((bt.loopA ?? 0) + 0.5, bt.currentTime));
                        bt.setLoopEnabled(true);
                      }}
                      title="Marcar fim do Loop (Ponto B) e ativar repetição"
                    >
                      Marcar B
                    </button>
                    <button
                      className={`btn btn-sm ${bt.loopEnabled ? 'btn-emerald' : ''}`}
                      disabled={bt.loopA === null || bt.loopB === null}
                      onClick={() => bt.setLoopEnabled(!bt.loopEnabled)}
                    >
                      <Repeat size={13} /> Loop A–B {bt.loopEnabled ? 'ON' : 'OFF'}
                    </button>
                    {(bt.loopA !== null || bt.loopB !== null) && (
                      <button className="btn btn-sm" onClick={bt.clearLoop} title="Limpar pontos A–B">
                        <RotateCcw size={12} />
                      </button>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Vel.:</span>
                      <select
                        className="select mono"
                        style={{ padding: '4px 7px', fontSize: 11.5 }}
                        value={bt.speed}
                        onChange={(e) => bt.setSpeed(Number(e.target.value))}
                        aria-label="Velocidade da Backing Track"
                      >
                        {SPEED_OPTIONS.map((sp) => (
                          <option key={sp} value={sp}>
                            {Math.round(sp * 100)}%
                          </option>
                        ))}
                      </select>
                    </div>

                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Volume2 size={14} style={{ color: 'var(--text-muted)' }} />
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={bt.volume}
                        onChange={(e) => bt.setVolume(Number(e.target.value))}
                        style={{ width: 84 }}
                        aria-label="Volume da Backing Track"
                      />
                    </div>
                  </div>
                </div>

                {/* Upgrade 3: Studio Practice 3-Band EQ (Guitar Cut / Bass & Drums Boost) */}
                <div
                  className="card-subtle"
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 10,
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 11px',
                  }}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
                    <span className="mono" style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--accent)', marginRight: 4 }}>
                      EQ DE ESTÚDIO:
                    </span>
                    {([
                      ['flat', 'Flat'],
                      ['guitar_cut', 'Cortar Guitarra Solo'],
                      ['bass_drums', 'Realçar Baixo & Bateria'],
                      ['bright', 'Brilho'],
                    ] as const).map(([pid, lbl]) => (
                      <button
                        key={pid}
                        className={`btn btn-sm ${bt.eqPreset === pid ? 'btn-blue' : ''}`}
                        style={{ padding: '3px 8px', fontSize: 11 }}
                        onClick={() => bt.setEqPreset(pid)}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                  <div className="mono" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', fontSize: 10.5 }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      Graves
                      <input type="range" min={-12} max={10} step={1} value={bt.eqLow} onChange={(e) => bt.setEqBands({ low: Number(e.target.value) })} style={{ width: 58 }} />
                      <span>{bt.eqLow >= 0 ? `+${bt.eqLow}` : bt.eqLow}dB</span>
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      Médios
                      <input type="range" min={-12} max={10} step={1} value={bt.eqMid} onChange={(e) => bt.setEqBands({ mid: Number(e.target.value) })} style={{ width: 58 }} />
                      <span>{bt.eqMid >= 0 ? `+${bt.eqMid}` : bt.eqMid}dB</span>
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      Agudos
                      <input type="range" min={-12} max={10} step={1} value={bt.eqHigh} onChange={(e) => bt.setEqBands({ high: Number(e.target.value) })} style={{ width: 58 }} />
                      <span>{bt.eqHigh >= 0 ? `+${bt.eqHigh}` : bt.eqHigh}dB</span>
                    </label>
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '14px 8px', color: 'var(--text-muted)', fontSize: 13 }}>
                Selecione qualquer uma das <strong>{catalog?.counts.total ?? 0}</strong> faixas abaixo ou importe uma nova backing track do seu PC para tocar junto com o braço acima!
              </div>
            )}
          </div>

          {/* Drag & Drop Upload + Search & Filters */}
          <div className="card">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                if (e.dataTransfer.files?.length) handleUploadFiles(e.dataTransfer.files);
              }}
              style={{
                border: `1.5px dashed ${dragOver ? 'var(--accent)' : 'var(--border-hover)'}`,
                background: dragOver ? 'color-mix(in srgb, var(--accent) 12%, var(--bg-subtle))' : 'var(--bg-subtle)',
                borderRadius: 12,
                padding: '12px 14px',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                marginBottom: 12,
              }}
            >
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>
                  Importar Novas Backing Tracks do PC (MP3, WAV, M4A, OGG, FLAC)
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                  Arraste seus arquivos aqui ou clique no botão — ficam salvos permanentemente na pasta do ArtGuitar!
                </div>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".mp3,.wav,.ogg,.flac,.m4a,.aac,audio/*"
                multiple
                style={{ display: 'none' }}
                onChange={(e) => {
                  if (e.target.files?.length) handleUploadFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <button
                className="btn btn-primary btn-sm"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={14} /> {uploading ? 'Importando...' : 'Importar Backing Track'}
              </button>
            </div>

            {/* Search + Category Pills + Course Filter */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 10 }}>
              <div style={{ position: 'relative', flex: '1 1 240px' }}>
                <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--text-muted)' }} />
                <input
                  className="input"
                  style={{ width: '100%', paddingLeft: 32 }}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por tom (Am, C Minor, E), estilo (Blues, Fusion, Jazz) ou curso..."
                />
              </div>

              <select
                className="select"
                style={{ maxWidth: 260 }}
                value={courseFilter}
                onChange={(e) => setCourseFilter(e.target.value)}
                aria-label="Filtrar por curso"
              >
                <option value="">Todos os Cursos ({catalog?.courses.length ?? 0})</option>
                {(catalog?.courses ?? []).map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.title} ({c.count})
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 12 }}>
              {([
                ['all', `Todas (${catalog?.counts.total ?? 0})`],
                ['favorites', `Favoritas (${catalog?.counts.favorites ?? 0})`],
                ['uploads', `Minhas Importadas & Loops (${catalog?.counts.uploads ?? 0})`],
                ['bt', `Backing Tracks (${catalog?.counts.bt ?? 0})`],
                ['drums', `Loops de Bateria (${catalog?.counts.drums ?? 0})`],
              ] as const).map(([k, lbl]) => (
                <button
                  key={k}
                  className={`btn btn-sm ${kindFilter === k ? 'btn-primary' : ''}`}
                  onClick={() => setKindFilter(k)}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {/* Track List */}
            <div style={{ maxHeight: 380, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5 }}>
              {loading && !catalog ? (
                <div className="card-subtle" style={{ textAlign: 'center', padding: 20, fontSize: 12.5, color: 'var(--text-muted)' }}>
                  Carregando sua biblioteca de backing tracks...
                </div>
              ) : (catalog?.tracks.length ?? 0) === 0 ? (
                <div className="card-subtle" style={{ textAlign: 'center', padding: 20, fontSize: 12.5, color: 'var(--text-muted)' }}>
                  Nenhuma faixa encontrada com esse filtro. Importe novas backing tracks acima ou limpe a busca.
                </div>
              ) : (
                catalog!.tracks.map((tr) => {
                  const isCurrent = bt.track?.track_key === tr.track_key;
                  const noteLbl = tr.root_pc !== null ? spellPitchClass(mod12(tr.root_pc), false) : '';
                  return (
                    <div
                      key={tr.track_key}
                      className="card-subtle"
                      onClick={() => bt.selectTrack(tr, true)}
                      style={{
                        padding: '8px 11px',
                        cursor: 'pointer',
                        display: 'flex',
                        flexWrap: 'wrap',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        borderColor: isCurrent ? 'var(--accent)' : undefined,
                        background: isCurrent ? 'color-mix(in srgb, var(--accent) 12%, var(--bg-subtle))' : undefined,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0, flex: '1 1 260px' }}>
                        <button
                          type="button"
                          className={`btn btn-sm ${isCurrent && bt.playing ? 'btn-primary' : ''}`}
                          style={{ padding: '5px 7px', flexShrink: 0 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isCurrent) bt.togglePlay();
                            else bt.selectTrack(tr, true);
                          }}
                          title={isCurrent && bt.playing ? 'Pausar' : 'Tocar faixa'}
                        >
                          {isCurrent && bt.playing ? <Pause size={13} /> : <Play size={13} />}
                        </button>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 12.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {tr.title}
                          </div>
                          <div style={{ fontSize: 10.5, color: 'var(--text-muted)', display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 1 }}>
                            <span>{tr.course_title}</span>
                            {tr.bpm > 0 && <span className="mono">• {tr.bpm} BPM</span>}
                            {tr.loop_a !== null && tr.loop_b !== null && <span className="mono" style={{ color: 'var(--emerald)' }}>• Loop A–B salvo</span>}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                        {noteLbl && (
                          <button
                            type="button"
                            className="pill pill-emerald mono"
                            style={{ cursor: 'pointer', fontSize: 10 }}
                            onClick={(e) => {
                              e.stopPropagation();
                              onApplyKeyToFretboard(mod12(tr.root_pc!), tr.scale_id || undefined);
                            }}
                            title="Aplicar este tom e escala no Braço Interativo"
                          >
                            {noteLbl} {tr.scale_id ? scaleNameFor(tr.scale_id) : ''} → Braço
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ padding: '4px 6px', color: tr.favorite ? '#f59e0b' : 'var(--text-muted)' }}
                          onClick={(e) => handleToggleFavorite(tr, e)}
                          title="Favoritar faixa"
                        >
                          <Star size={13} fill={tr.favorite ? '#f59e0b' : 'none'} />
                        </button>
                        {tr.can_delete && (
                          <button
                            type="button"
                            className="btn btn-sm btn-rose"
                            style={{ padding: '4px 6px' }}
                            onClick={(e) => handleDeleteTrack(tr, e)}
                            title="Excluir faixa importada"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-MODE 2: 4-LAYER GUITAR LOOPER PEDAL (WEBAUDIO HARDWARE SYNC)  */}
      {/* ================================================================= */}
      {subMode === 'looper' && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div>
              <span className="pill pill-accent">PEDAL LOOPER DE GUITARRA • WEBAUDIO LEVE (ATÉ 4 CAMADAS)</span>
              <h3 style={{ margin: '5px 0 0', fontSize: 16 }}>
                Grave sua Base, Faça Overdubs &amp; Improvise Vendo as Escalas no Braço
              </h3>
            </div>
            <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Atalhos: <strong>Espaço</strong> = Gravar/Overdub • <strong>S</strong> = Parar/Tocar • <strong>Z</strong> = Desfazer
            </span>
          </div>

          {/* Setup Bar */}
          <div className="card-subtle" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <select
              className="select"
              style={{ flex: '1 1 200px', minWidth: 180 }}
              value={deviceId}
              disabled={looperSnap.phase === 'recording' || looperSnap.phase === 'overdubbing'}
              onChange={(e) => setDeviceId(e.target.value)}
            >
              <option value="">Entrada Padrão (Interface USB / Mic)</option>
              {devices.map((d, i) => (
                <option key={d.deviceId || i} value={d.deviceId}>
                  {d.label || `Entrada ${i + 1}`}
                </option>
              ))}
            </select>

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <button className="btn btn-sm" disabled={looperSnap.layers.length > 0} onClick={() => setLoopBpm((v) => Math.max(40, v - 4))}>-4</button>
              <span className="mono" style={{ fontSize: 12.5, fontWeight: 800, minWidth: 64, textAlign: 'center' }}>{loopBpm} BPM</span>
              <button className="btn btn-sm" disabled={looperSnap.layers.length > 0} onClick={() => setLoopBpm((v) => Math.min(200, v + 4))}>+4</button>
            </div>

            <select
              className="select"
              value={loopBars}
              disabled={looperSnap.layers.length > 0}
              onChange={(e) => setLoopBars(Number(e.target.value))}
              aria-label="Tamanho do Loop"
            >
              <option value={2}>2 Compassos (Quantizado)</option>
              <option value={4}>4 Compassos (Quantizado)</option>
              <option value={8}>8 Compassos (Quantizado)</option>
              <option value={16}>16 Compassos (Quantizado)</option>
              <option value={0}>Duração Livre (Pressione Espaço p/ fechar)</option>
            </select>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, cursor: 'pointer' }}>
              <input type="checkbox" checked={loopClick} onChange={(e) => setLoopClick(e.target.checked)} />
              Clique durante gravação
            </label>

            <label className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5 }} title="Recorte automático da latência da placa USB">
              <SlidersHorizontal size={12} style={{ color: 'var(--accent)' }} />
              Latência:
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={loopLatencyMs}
                onChange={(e) => setLoopLatencyMs(Number(e.target.value))}
                style={{ width: 72 }}
              />
              <span style={{ color: 'var(--blue)', fontWeight: 700 }}>{loopLatencyMs}ms</span>
            </label>
          </div>

          {/* Center Pedal Console + Ring Progress */}
          <div
            className="dark-console"
            style={{
              display: 'grid',
              gridTemplateColumns: '150px minmax(0, 1fr)',
              gap: 18,
              alignItems: 'center',
              padding: 16,
            }}
          >
            {/* Circular Progress Ring SVG */}
            <div style={{ position: 'relative', width: 132, height: 132, margin: '0 auto' }}>
              <svg viewBox="0 0 132 132" style={{ width: 132, height: 132, transform: 'rotate(-90deg)' }}>
                <circle cx="66" cy="66" r={ringR} fill="none" stroke="rgba(255,245,232,0.12)" strokeWidth="9" />
                <circle
                  cx="66"
                  cy="66"
                  r={ringR}
                  fill="none"
                  stroke={
                    looperSnap.phase === 'recording'
                      ? '#fb7185'
                      : looperSnap.phase === 'overdubbing'
                      ? '#f59e0b'
                      : looperSnap.phase === 'playing'
                      ? '#2dd4bf'
                      : '#e07b42'
                  }
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                }}
              >
                <div className="mono" style={{ fontSize: 18, fontWeight: 800 }}>
                  {looperSnap.phase === 'countin'
                    ? `${looperSnap.countBeat}/4`
                    : looperSnap.loopDurationSec > 0
                    ? `${looperSnap.loopDurationSec.toFixed(1)}s`
                    : looperSnap.phase === 'recording'
                    ? `C.${looperSnap.currentBar}`
                    : 'PRONTO'}
                </div>
                <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  {looperSnap.phase === 'countin'
                    ? 'Contagem'
                    : looperSnap.phase === 'recording'
                    ? 'Gravando'
                    : looperSnap.phase === 'overdubbing'
                    ? 'Overdub'
                    : looperSnap.phase === 'playing'
                    ? 'Em Loop'
                    : 'Parado'}
                </div>
              </div>
            </div>

            {/* Pedal Controls + Beat LEDs + Signal Meter */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <button
                  className={`btn ${
                    looperSnap.phase === 'recording' || looperSnap.phase === 'overdubbing'
                      ? 'btn-rose'
                      : looperSnap.phase === 'playing'
                      ? 'btn-blue'
                      : 'btn-primary'
                  }`}
                  style={{ padding: '10px 18px', fontSize: 13.5 }}
                  onClick={handleTriggerPedal}
                >
                  <Mic size={16} />
                  {looperSnap.phase === 'idle' && looperSnap.layers.length === 0 && 'Gravar Base (Espaço)'}
                  {looperSnap.phase === 'idle' && looperSnap.layers.length > 0 && 'Tocar Loop (Espaço)'}
                  {looperSnap.phase === 'countin' && 'Cancelar Contagem'}
                  {looperSnap.phase === 'recording' && 'Fechar Loop Agora (Espaço)'}
                  {looperSnap.phase === 'playing' && `Gravar Overdub ${looperSnap.layers.length + 1}/4 (Espaço)`}
                  {looperSnap.phase === 'overdubbing' && 'Fechar Overdub (Espaço)'}
                </button>

                {looperSnap.phase !== 'idle' && (
                  <button className="btn btn-sm" onClick={() => looper?.stop()}>
                    <Square size={14} /> Parar (S)
                  </button>
                )}

                <button
                  className="btn btn-sm"
                  disabled={!looperSnap.layers.length}
                  onClick={() => looper?.undoLastLayer()}
                >
                  <Undo2 size={14} /> Desfazer (Z)
                </button>

                <button
                  className="btn btn-sm btn-rose"
                  disabled={!looperSnap.layers.length}
                  onClick={() => looper?.clearAll()}
                >
                  <Trash2 size={14} /> Limpar Tudo
                </button>
              </div>

              {/* Beat Pulse LEDs + Live Input RMS */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  {[1, 2, 3, 4].map((b) => {
                    const activeBeat = looperSnap.phase === 'countin' ? looperSnap.countBeat : looperSnap.currentBeat;
                    const lit = activeBeat === b;
                    return (
                      <span
                        key={b}
                        className="mono"
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: 6,
                          display: 'grid',
                          placeItems: 'center',
                          fontSize: 10.5,
                          fontWeight: 800,
                          background: lit ? (b === 1 ? 'var(--accent)' : 'var(--emerald)') : '#1d1a17',
                          color: lit ? '#0c0b0a' : 'var(--text-muted)',
                        }}
                      >
                        {b}
                      </span>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }} className="mono">
                  <span style={{ color: 'var(--text-muted)' }}>Sinal Guitarra:</span>
                  <div style={{ width: 140, height: 7, background: '#1d1a17', borderRadius: 99, overflow: 'hidden' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${Math.min(100, Math.round(looperSnap.liveRms * 700))}%`,
                        background: 'var(--emerald)',
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Layer Independent Mixer + Save Mix to Backing Tracks (.WAV) */}
          {looperSnap.layers.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {looperSnap.layers.map((layer) => (
                  <div
                    key={layer.id}
                    className="card-subtle"
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '140px minmax(100px, 1fr) auto',
                      gap: 10,
                      alignItems: 'center',
                      padding: '8px 12px',
                      opacity: layer.muted ? 0.5 : 1,
                    }}
                  >
                    <strong style={{ fontSize: 12.5 }}>{layer.name}</strong>

                    {/* Mini Waveform of recorded layer */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 1.5, height: 26 }}>
                      {layer.peaks.map((pk, idx) => (
                        <div
                          key={idx}
                          style={{
                            flex: 1,
                            height: `${Math.max(12, Math.round(pk * 100))}%`,
                            borderRadius: 1,
                            background: layer.solo ? 'var(--emerald)' : 'var(--accent)',
                          }}
                        />
                      ))}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <input
                        type="range"
                        min={0}
                        max={1.3}
                        step={0.05}
                        value={layer.volume}
                        onChange={(e) => looper?.setLayerVolume(layer.id, Number(e.target.value))}
                        style={{ width: 70 }}
                        aria-label={`Volume ${layer.name}`}
                      />
                      <button
                        className={`btn btn-sm mono ${layer.muted ? 'btn-rose' : ''}`}
                        style={{ padding: '3px 7px' }}
                        onClick={() => looper?.toggleMute(layer.id)}
                      >
                        M
                      </button>
                      <button
                        className={`btn btn-sm mono ${layer.solo ? 'btn-emerald' : ''}`}
                        style={{ padding: '3px 7px' }}
                        onClick={() => looper?.toggleSolo(layer.id)}
                      >
                        S
                      </button>
                      <button
                        className="btn btn-sm"
                        style={{ padding: '3px 6px' }}
                        onClick={() => looper?.removeLayer(layer.id)}
                        title="Remover camada"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Save Loop as permanent .WAV Backing Track */}
              <div className="card-subtle" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
                <input
                  className="input"
                  style={{ flex: '1 1 240px' }}
                  value={loopTitle}
                  onChange={(e) => setLoopTitle(e.target.value)}
                  placeholder="Nome do loop (ex.: Base Am Dórico 96 BPM)"
                />
                <button
                  className="btn btn-emerald btn-sm"
                  disabled={savingLoop}
                  onClick={handleSaveLoopAsBackingTrack}
                >
                  <Save size={14} /> {savingLoop ? 'Salvando .WAV...' : 'Salvar Loop nas Backing Tracks (.WAV)'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
