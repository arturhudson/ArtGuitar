// ============================================================================
// ARTGUITAR OS — Sprint 1: Gym-Style Repertoire Projects ("Treino de Academia")
//   - Create song projects linked to any Backing Track or custom song
//   - Split into A-B Sections (Intro, Riff, Solo 1, Solo 2...)
//   - Progressive speed targets (60% -> 80% -> 100%) + Sets & Clean BPM logs
//   - 1-Click "Abrir Loop na Backing Track" passing trackKey + loopA + loopB + speed!
// ============================================================================

import React, { useEffect, useState } from 'react';
import { Plus, Play, Trash2, Dumbbell, Music2, CheckCircle2, Sparkles, Layers, Mic } from 'lucide-react';
import { apiClient, type BackingTrackItem } from '../../api/client';
import { useStudioStore } from '../../store/useStudioStore';
import {
  REPERTOIRE_TEMPLATES,
  type RepertoireTemplate,
} from '../../data/repertoireTemplates';

export { REPERTOIRE_TEMPLATES, type RepertoireTemplate };

export interface RepertoireLoopDeepLink {
  trackKey: string;
  loopA: number;
  loopB: number;
  speed: number;
  title: string;
}

interface RepertoireSection {
  id: number;
  project_id: number;
  name: string;
  loop_start_sec: number;
  loop_end_sec: number;
  target_pct: number;
  current_pct: number;
  best_clean_bpm: number;
  sets_completed: number;
}

interface RepertoireProject {
  id: number;
  title: string;
  artist: string;
  source_type: string;
  source_ref: string;
  target_bpm: number;
  current_clean_bpm: number;
  avg_pct: number;
  sections: RepertoireSection[];
}

export interface RepertoireProjectsPanelProps {
  onOpenBackingLoop?: (link: RepertoireLoopDeepLink) => void;
  onNotify?: (msg: string) => void;
}

function fmtSec(s: number): string {
  const sec = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

export const RepertoireProjectsPanel: React.FC<RepertoireProjectsPanelProps> = ({
  onOpenBackingLoop,
  onNotify,
}) => {
  const [projects, setProjects] = useState<RepertoireProject[]>([]);
  const [tracks, setTracks] = useState<BackingTrackItem[]>([]);
  const [creating, setCreating] = useState<boolean>(false);

  // New project form
  const [newTitle, setNewTitle] = useState<string>('');
  const [newArtist, setNewArtist] = useState<string>('');
  const [newTrackKey, setNewTrackKey] = useState<string>('');
  const [newTargetBpm, setNewTargetBpm] = useState<number>(120);

  // Quick set logger state per section: { [sectionId]: { bpm, pct, sets } }
  const [logDraft, setLogDraft] = useState<Record<number, { bpm: number; pct: number; sets: number }>>({});

  const loadAll = async () => {
    const [pRes, btRes] = await Promise.all([
      apiClient.listRepertoireProjects(),
      apiClient.listBackingTracks(),
    ]);
    if (pRes?.ok) setProjects(pRes.projects ?? []);
    if (btRes?.ok) setTracks(btRes.tracks ?? []);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreate = async () => {
    if (!newTitle.trim()) return;
    const res = await apiClient.createRepertoireProject({
      title: newTitle.trim(),
      artist: newArtist.trim(),
      source_type: newTrackKey ? 'backing_track' : 'custom',
      source_ref: newTrackKey,
      target_bpm: newTargetBpm,
    });
    if (res?.ok) {
      setNewTitle('');
      setNewArtist('');
      setNewTrackKey('');
      setCreating(false);
      onNotify?.(`Projeto "${newTitle.trim()}" criado com seções A–B!`);
      loadAll();
    }
  };

  const handleLogSet = async (proj: RepertoireProject, sec: RepertoireSection) => {
    const d = logDraft[sec.id] ?? {
      bpm: sec.best_clean_bpm || Math.round((proj.target_bpm * sec.current_pct) / 100),
      pct: Math.min(100, sec.current_pct + 5),
      sets: 3,
    };
    const res = await apiClient.logRepertoireSet(proj.id, {
      section_id: sec.id,
      bpm_clean: d.bpm,
      speed_pct: d.pct,
      sets_count: d.sets,
    });
    if (res?.ok) {
      onNotify?.(`Série salva: ${sec.name} em ${d.pct}% (${d.bpm} BPM limpo • ${d.sets}x)!`);
      loadAll();
    }
  };

  const handleCreateFromTemplate = async (tpl: RepertoireTemplate) => {
    const res = await apiClient.createRepertoireProject({
      title: tpl.songTitle,
      artist: tpl.artist,
      source_type: 'custom',
      source_ref: '',
      target_bpm: tpl.targetBpm,
      notes: `${tpl.style} • ${tpl.keyLabel} • ${tpl.copyrightNotePt}`,
    });
    if (res?.ok && res.project_id) {
      const totalDurationSec = 240;
      for (const sec of tpl.sections) {
        const startSec = Math.round((sec.startPct / 100) * totalDurationSec);
        const endSec = Math.max(startSec + 8, Math.round((sec.endPct / 100) * totalDurationSec));
        await apiClient.upsertRepertoireSection(res.project_id, {
          name: `${sec.name} [${sec.targetPctSequence.join('% → ')}%]`,
          loop_start_sec: startSec,
          loop_end_sec: endSec,
          target_pct: sec.targetPctSequence[2] ?? 100,
          current_pct: sec.targetPctSequence[0] ?? 60,
        });
      }
      onNotify?.(`Template "${tpl.artist} — ${tpl.songTitle}" criado com ${tpl.sections.length} seções Loop A–B (60% → 80% → 100%)!`);
      loadAll();
    } else {
      onNotify?.(`Template "${tpl.artist} — ${tpl.songTitle}" carregado localmente (modo offline).`);
    }
  };

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <div>
          <span className="pill pill-emerald">
            <Dumbbell size={11} /> PROJETOS DE REPERTÓRIO (DIÁRIO ESTILO &quot;TREINO DE ACADEMIA&quot;)
          </span>
          <h3 style={{ margin: '5px 0 0', fontSize: 16 }}>
            Divida Músicas em Seções A–B e Suba 60% → 80% → 100% com Séries Limpas
          </h3>
        </div>
        <button type="button" className="btn btn-sm btn-primary" onClick={() => setCreating((v) => !v)}>
          <Plus size={13} /> {creating ? 'Cancelar' : 'Novo Projeto de Música'}
        </button>
      </div>

      {creating && (
        <div className="card-subtle" style={{ padding: '12px', marginBottom: 12, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <select
            className="select"
            style={{ fontSize: 12, maxWidth: 260 }}
            value={newTrackKey}
            onChange={(e) => {
              const tk = e.target.value;
              setNewTrackKey(tk);
              const found = tracks.find((t) => t.track_key === tk);
              if (found) {
                setNewTitle(found.title);
                if (found.bpm) setNewTargetBpm(found.bpm);
              }
            }}
          >
            <option value="">Vincular Backing Track (opcional)...</option>
            {tracks.slice(0, 60).map((t) => (
              <option key={t.track_key} value={t.track_key}>
                {t.title} {t.bpm ? `(${t.bpm} BPM)` : ''}
              </option>
            ))}
          </select>

          <input
            className="input"
            style={{ flex: '1 1 180px', fontSize: 12, padding: '6px 9px' }}
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Nome da música (ex: Hold The Line, Fermi Paradox)"
          />
          <input
            className="input"
            style={{ width: 140, fontSize: 12, padding: '6px 9px' }}
            value={newArtist}
            onChange={(e) => setNewArtist(e.target.value)}
            placeholder="Banda / Artista"
          />
          <label className="mono" style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            Meta 100%:
            <input
              type="number"
              min={50}
              max={240}
              value={newTargetBpm}
              onChange={(e) => setNewTargetBpm(Number(e.target.value) || 120)}
              style={{ width: 56 }}
            /> BPM
          </label>
          <button type="button" className="btn btn-sm btn-emerald" onClick={handleCreate}>
            Criar Projeto
          </button>
        </div>
      )}

      {/* Quick Structured Mastery Templates (Angra — Nova Era, A7X — Save Me, EJ — Cliffs of Dover) */}
      <div className="oled-display" style={{ padding: '12px 14px', marginBottom: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <span className="pill pill-accent mono">
            <Sparkles size={11} /> TEMPLATES RÁPIDOS DE ALTA PERFORMANCE • LOOP A–B (60% → 80% → 100%)
          </span>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm btn-blue"
              onClick={() => useStudioStore.getState().openStudioBand({ subTab: 'backing' })}
            >
              <Layers size={12} /> Stems Demucs (6 Stems)
            </button>
            <button
              type="button"
              className="btn btn-sm btn-emerald"
              onClick={() => {
                useStudioStore.getState().setTodaySubTab('diary');
                useStudioStore.getState().setActiveSpace('today');
              }}
            >
              <Mic size={12} /> Diário de Áudio (Dia 1 vs. Dia 30)
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10 }}>
          {REPERTOIRE_TEMPLATES.map((tpl) => (
            <div key={tpl.id} className="card-subtle" style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                <div>
                  <div className="mono" style={{ fontSize: 10, fontWeight: 800, color: 'var(--accent)' }}>
                    {tpl.style}
                  </div>
                  <strong style={{ fontSize: 14 }}>
                    {tpl.artist} — {tpl.songTitle}
                  </strong>
                </div>
                <span className="pill pill-emerald mono" style={{ fontSize: 10 }}>
                  {tpl.targetBpm} BPM
                </span>
              </div>

              <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                {tpl.keyLabel} • Speed Trainer: 60% → 80% → 100%
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                {tpl.sections.map((sec) => (
                  <div key={sec.name} style={{ fontSize: 11, color: 'var(--text-main)' }}>
                    • <strong>{sec.name}</strong> ({sec.startPct}%–{sec.endPct}%):{' '}
                    <span style={{ color: 'var(--text-muted)' }}>{sec.focusTechnique}</span>
                  </div>
                ))}
              </div>

              <div style={{ fontSize: 10, color: 'var(--text-muted)', borderTop: '1px solid var(--border)', paddingTop: 5 }}>
                {tpl.copyrightNotePt}
              </div>

              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => handleCreateFromTemplate(tpl)}
              >
                <Plus size={12} /> Iniciar Projeto Estruturado ({tpl.sections.length} Seções)
              </button>
            </div>
          ))}
        </div>
      </div>

      {projects.length === 0 ? (
        <div className="card-subtle" style={{ padding: '12px', fontSize: 12.5, color: 'var(--text-muted)' }}>
          Nenhum projeto de repertório criado ainda. Clique em <strong>&quot;Novo Projeto de Música&quot;</strong> acima para vincular uma Backing Track (ex.: <em>Hold The Line</em> ou <em>Fermi Paradox</em>) e controlar suas séries A–B!
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {projects.map((p) => (
            <div key={p.id} className="card-subtle" style={{ padding: '12px', borderColor: 'var(--border-strong)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                <div>
                  <strong style={{ fontSize: 14 }}>
                    <Music2 size={14} style={{ verticalAlign: 'middle', marginRight: 5, color: 'var(--accent)' }} />
                    {p.title} {p.artist ? `— ${p.artist}` : ''}
                  </strong>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                    Meta 100%: <strong>{p.target_bpm} BPM</strong> • Melhor BPM Limpo: <strong style={{ color: 'var(--emerald)' }}>{p.current_clean_bpm} BPM</strong> • Progresso Médio: <strong>{p.avg_pct}%</strong>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  title="Excluir projeto"
                  onClick={async () => {
                    await apiClient.deleteRepertoireProject(p.id);
                    loadAll();
                  }}
                >
                  <Trash2 size={12} />
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 8 }}>
                {p.sections.map((sec) => {
                  const d = logDraft[sec.id] ?? {
                    bpm: sec.best_clean_bpm || Math.round((p.target_bpm * sec.current_pct) / 100),
                    pct: Math.min(100, sec.current_pct + 5),
                    sets: 3,
                  };
                  return (
                    <div key={sec.id} className="card" style={{ padding: '10px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <strong style={{ fontSize: 12.5 }}>{sec.name}</strong>
                        <span className="pill pill-emerald mono" style={{ fontSize: 10 }}>
                          {sec.current_pct}% / {sec.target_pct}%
                        </span>
                      </div>

                      {/* Speed Progress Bar */}
                      <div style={{ height: 6, borderRadius: 999, background: 'var(--bg-elevated)', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${Math.min(100, Math.round((sec.current_pct / Math.max(1, sec.target_pct)) * 100))}%`,
                            height: '100%',
                            background: sec.current_pct >= sec.target_pct ? 'var(--emerald)' : 'var(--accent)',
                          }}
                        />
                      </div>

                      <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                        Loop A–B: {fmtSec(sec.loop_start_sec)}–{fmtSec(sec.loop_end_sec)} • Limpo: <strong>{sec.best_clean_bpm} BPM</strong> • {sec.sets_completed} série(s)
                      </div>

                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                        <input
                          type="number"
                          className="mono"
                          style={{ width: 52, fontSize: 11 }}
                          value={d.pct}
                          onChange={(e) => setLogDraft((prev) => ({ ...prev, [sec.id]: { ...d, pct: Number(e.target.value) || 70 } }))}
                          title="Velocidade %"
                        />
                        <span style={{ fontSize: 10.5 }}>%</span>
                        <input
                          type="number"
                          className="mono"
                          style={{ width: 54, fontSize: 11 }}
                          value={d.bpm}
                          onChange={(e) => setLogDraft((prev) => ({ ...prev, [sec.id]: { ...d, bpm: Number(e.target.value) || 80 } }))}
                          title="BPM Limpo"
                        />
                        <span style={{ fontSize: 10.5 }}>BPM</span>
                        <button type="button" className="btn btn-sm btn-emerald" onClick={() => handleLogSet(p, sec)}>
                          <CheckCircle2 size={11} /> +Série
                        </button>
                      </div>

                      {p.source_ref && onOpenBackingLoop && (
                        <button
                          type="button"
                          className="btn btn-sm btn-blue"
                          onClick={() =>
                            onOpenBackingLoop({
                              trackKey: p.source_ref,
                              loopA: sec.loop_start_sec,
                              loopB: sec.loop_end_sec,
                              speed: Math.max(0.5, Math.min(1.25, sec.current_pct / 100)),
                              title: `${p.title} — ${sec.name}`,
                            })
                          }
                        >
                          <Play size={11} /> Abrir Loop ({sec.current_pct}%) na Backing Track
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
