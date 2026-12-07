// ============================================================================
// ARTGUITAR OS — Sprint 1: Evolution Diary ("Dia 1 vs. Dia 30")
//   - Audio input device selector (Ampero II Stage) with raw studio constraints:
//     echoCancellation: false, noiseSuppression: false, autoGainControl: false
//   - MediaRecorder (WebM/Opus) -> saved locally in data/evolution_diary/
//   - Side-by-side "Antes (Dia 1) vs. Depois (Hoje)" comparative audio players
// ============================================================================

import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square, Trash2, Sparkles, Headphones } from 'lucide-react';
import { apiClient } from '../../api/client';

export interface DiaryTakeItem {
  id: number;
  stage_id: number | null;
  project_id: number | null;
  label: string;
  bpm: number;
  duration_sec: number;
  audio_filename: string;
  audio_url: string;
  notes: string;
  created_at: string;
}

export interface EvolutionDiaryPanelProps {
  stageId?: number | null;
  projectId?: number | null;
  defaultLabel?: string;
  compact?: boolean;
  onTakeSaved?: (takeId: number) => void;
  onNotify?: (msg: string) => void;
}

export const EvolutionDiaryPanel: React.FC<EvolutionDiaryPanelProps> = ({
  stageId = null,
  projectId = null,
  defaultLabel = 'Diário — Take de Evolução',
  compact = false,
  onTakeSaved,
  onNotify,
}) => {
  const [takes, setTakes] = useState<DiaryTakeItem[]>([]);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [label, setLabel] = useState<string>(defaultLabel);
  const [bpm, setBpm] = useState<number>(100);
  const [recording, setRecording] = useState<boolean>(false);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [saving, setSaving] = useState<boolean>(false);
  const [compareA, setCompareA] = useState<number | null>(null);
  const [compareB, setCompareB] = useState<number | null>(null);

  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startAtRef = useRef<number>(0);
  const tickRef = useRef<number | null>(null);

  const loadTakes = async () => {
    const res = await apiClient.listDiaryTakes({
      stage_id: stageId ?? undefined,
      project_id: projectId ?? undefined,
    });
    if (res?.ok) {
      const list = res.takes ?? [];
      setTakes(list);
      if (list.length >= 1 && compareA === null) setCompareA(list[0].id);
      if (list.length >= 2 && compareB === null) setCompareB(list[list.length - 1].id);
    }
  };

  useEffect(() => {
    loadTakes();
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then((list) => {
          const inputs = list.filter((d) => d.kind === 'audioinput');
          setDevices(inputs);
          const ampero = inputs.find((d) => d.label.toLowerCase().includes('ampero'));
          if (ampero) setSelectedDeviceId(ampero.deviceId);
        })
        .catch(() => {});
    }
  }, [stageId, projectId]);

  useEffect(() => {
    return () => {
      if (tickRef.current) window.clearInterval(tickRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const startRecording = async () => {
    try {
      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      };
      if (selectedDeviceId) {
        audioConstraints.deviceId = { exact: selectedDeviceId };
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
      streamRef.current = stream;
      chunksRef.current = [];

      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      const mr = new MediaRecorder(stream, { mimeType: mime });
      recRef.current = mr;

      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      mr.onstop = async () => {
        if (tickRef.current) window.clearInterval(tickRef.current);
        tickRef.current = null;
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        setRecording(false);

        const dur = Math.max(1, Math.round((Date.now() - startAtRef.current) / 1000));
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        if (blob.size < 100) return;

        setSaving(true);
        const reader = new FileReader();
        reader.onloadend = async () => {
          const dataUrl = String(reader.result || '');
          const res = await apiClient.saveDiaryTake({
            label: label.trim() || defaultLabel,
            audio_base64: dataUrl,
            ext: 'webm',
            stage_id: stageId,
            project_id: projectId,
            bpm,
            duration_sec: dur,
          });
          setSaving(false);
          if (res?.ok && res.take) {
            onNotify?.(`Gravação "${res.take.label}" salva no Diário de Evolução!`);
            await loadTakes();
            onTakeSaved?.(res.take.id);
          } else {
            onNotify?.(res?.error || 'Erro ao salvar áudio do diário.');
          }
        };
        reader.readAsDataURL(blob);
      };

      startAtRef.current = Date.now();
      setElapsedSec(0);
      setRecording(true);
      mr.start();
      tickRef.current = window.setInterval(() => {
        const s = Math.floor((Date.now() - startAtRef.current) / 1000);
        setElapsedSec(s);
        if (s >= 60 && recRef.current?.state === 'recording') {
          recRef.current.stop();
        }
      }, 250);
    } catch {
      onNotify?.('Não foi possível abrir a entrada de áudio selecionada.');
    }
  };

  const stopRecording = () => {
    if (recRef.current && recRef.current.state === 'recording') {
      recRef.current.stop();
    }
  };

  const takeA = takes.find((t) => t.id === compareA) ?? takes[0] ?? null;
  const takeB = takes.find((t) => t.id === compareB) ?? (takes.length > 1 ? takes[takes.length - 1] : null);

  return (
    <div className="card" style={{ borderColor: recording ? 'var(--rose)' : 'var(--border)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <div>
          <span className="pill pill-blue">
            <Headphones size={11} /> DIÁRIO DE EVOLUÇÃO EM ÁUDIO (&quot;DIA 1 VS. DIA 30&quot;)
          </span>
          {!compact && (
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
              Grave takes de 30–60s direto da sua interface de áudio (sem filtros de voz) e compare sua evolução real ao longo das semanas!
            </div>
          )}
        </div>
        <span className="pill mono">{takes.length} take(s) salvos</span>
      </div>

      {/* Studio Recorder Bar */}
      <div className="card-subtle" style={{ padding: '10px 12px', marginBottom: 12, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <select
          className="select"
          style={{ fontSize: 11.5, maxWidth: 230 }}
          value={selectedDeviceId}
          disabled={recording}
          onChange={(e) => setSelectedDeviceId(e.target.value)}
          aria-label="Selecionar entrada de áudio"
        >
          <option value="">Entrada Padrão (Raw / Sem Filtros)</option>
          {devices.map((d, idx) => (
            <option key={d.deviceId || idx} value={d.deviceId}>
              {d.label || `Entrada de Áudio ${idx + 1}`}
            </option>
          ))}
        </select>

        <input
          className="input"
          style={{ flex: '1 1 180px', fontSize: 12, padding: '5px 9px' }}
          value={label}
          disabled={recording}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Ex: Dia 1 — Solo Hold The Line (75%)"
        />

        <label className="mono" style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          BPM:
          <input
            type="number"
            min={40}
            max={240}
            value={bpm}
            disabled={recording}
            onChange={(e) => setBpm(Number(e.target.value) || 100)}
            style={{ width: 56 }}
          />
        </label>

        <button
          type="button"
          className={`btn btn-sm ${recording ? 'btn-rose' : 'btn-primary'}`}
          disabled={saving}
          onClick={recording ? stopRecording : startRecording}
        >
          {recording ? (
            <><Square size={12} /> Parar ({String(elapsedSec).padStart(2, '0')}s / 60s)</>
          ) : saving ? (
            'Salvando...'
          ) : (
            <><Mic size={13} /> Gravar Take (30–60s)</>
          )}
        </button>
      </div>

      {/* Side-by-Side Comparator ("Dia 1 vs. Hoje") */}
      {!compact && takes.length >= 2 && takeA && takeB && (
        <div className="grid-2" style={{ gap: 10, marginBottom: 12 }}>
          {[
            { tag: 'ANTES (DIA 1 / BASE)', take: takeA, val: takeA.id, setVal: setCompareA },
            { tag: 'DEPOIS (HOJE / EVOLUÇÃO)', take: takeB, val: takeB.id, setVal: setCompareB },
          ].map((slot) => (
            <div key={slot.tag} className="card-subtle" style={{ padding: '10px 12px', borderColor: 'var(--emerald)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                <span className="pill pill-emerald" style={{ fontSize: 9.5 }}>
                  <Sparkles size={10} /> {slot.tag}
                </span>
                <select
                  className="select"
                  style={{ fontSize: 11, maxWidth: 190 }}
                  value={slot.val}
                  onChange={(e) => slot.setVal(Number(e.target.value))}
                >
                  {takes.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label} ({t.bpm} BPM)
                    </option>
                  ))}
                </select>
              </div>
              <audio controls src={slot.take.audio_url} style={{ width: '100%', height: 34 }} />
              <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 4 }}>
                {slot.take.created_at.slice(0, 10)} • {slot.take.bpm} BPM • {Math.round(slot.take.duration_sec)}s
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Compact Recent Takes List */}
      {takes.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {takes.slice(-4).reverse().map((t) => (
            <div
              key={t.id}
              className="card-subtle"
              style={{ padding: '7px 10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}
            >
              <div style={{ minWidth: 160 }}>
                <div style={{ fontSize: 12, fontWeight: 700 }}>{t.label}</div>
                <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                  {t.created_at.slice(0, 10)} • {t.bpm} BPM • {Math.round(t.duration_sec)}s
                </div>
              </div>
              <audio controls src={t.audio_url} style={{ height: 30, flex: '1 1 200px', maxWidth: 320 }} />
              <button
                type="button"
                className="btn btn-sm"
                title="Remover take"
                onClick={async () => {
                  await apiClient.deleteDiaryTake(t.id);
                  loadTakes();
                }}
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
