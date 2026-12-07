// ============================================================================
// ARTGUITAR v4.0 — "Neural Obsidian X" Hardware Application Shell
//   - Single-Line 54px Top Studio Header + OLED Active Key/Scale Display
//   - 5 Clean Workspaces:
//       1. Hoje            (Cockpit: Sessão do Dia | Provas | Diário)
//       2. Braço & Teoria  (Escalas/CAGED | Arpejos/Ciclos/Tapping | Harmonia | Teoria Viva)
//       3. Estúdio & Banda (Backing Tracks & Stems | Bateria | Looper | Repertório | TAB/GP8)
//       4. Treino Plugado  (Maestro | Modo Solo | Reflexo & Ouvido | Bends | Afinador OLED)
//       5. Escola & Acervo (Academia ArtGuitar | Lick Lab & Enclosures | Meu Acervo)
//   - Persistent Global Audio Host (audio NEVER cuts when switching spaces!)
//   - Lazy-Loaded Workspaces & Modals + Compact Settings & SQLite Backup Popover
// ============================================================================

import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Microscope,
  Compass,
  FolderOpen,
  BookOpen,
  Search,
  X,
  Radio,
  Volume2,
  Settings,
  DatabaseBackup,
} from 'lucide-react';
import { PREVIEW_VOICES, audioEngine, type PreviewVoiceId } from './audio/karplusEngine';
import { droneEngine, type DroneFlavor } from './audio/droneEngine';
import {
  PT_NOTE_LABELS,
  SCALE_LIST,
  answerOfflineTheoryQuestion,
  getScale,
  mod12,
  spellPitchClass,
  type PitchClass,
  type StudyBeat,
} from './theory';
import {
  apiClient,
  type AppStatusResponse,
  type FretboardWoodId,
  type ProgressEntry,
  type StudentProfile,
  type ThemeId,
} from './api/client';
import { useStudioStore, type MainTabId } from './store/useStudioStore';
import { PersistentAudioHost } from './context/PersistentAudioHost';
import { TopGuitarInputBar } from './components/TopGuitarInputBar';
import { SoloDeconstructorView } from './components/SoloDeconstructor/SoloDeconstructorView';
import type { MasterLick, SynnerCourse } from './data/academyData';

const FretboardWorkspace = lazy(() =>
  import('./features/fretboard/FretboardWorkspace').then((m) => ({ default: m.FretboardWorkspace }))
);
const LibraryPracticeWorkspace = lazy(() =>
  import('./features/library/LibraryPracticeWorkspace').then((m) => ({
    default: m.LibraryPracticeWorkspace,
  }))
);
const ConservatoryTheoryView = lazy(() =>
  import('./features/academy/ConservatoryTheoryView').then((m) => ({
    default: m.ConservatoryTheoryView,
  }))
);
const OnboardingDiagnosticModal = lazy(() =>
  import('./features/dashboard/OnboardingDiagnosticModal').then((m) => ({ default: m.OnboardingDiagnosticModal }))
);
const PerformanceEvaluatorModal = lazy(() =>
  import('./features/practice/PerformanceEvaluatorModal').then((m) => ({ default: m.PerformanceEvaluatorModal }))
);

const StageLoadingFallback: React.FC = () => (
  <div className="card oled-display" style={{ margin: 20, padding: 28, textAlign: 'center', fontSize: 12.5, color: 'var(--accent)' }}>
    Carregando módulo de estúdio...
  </div>
);

export const App: React.FC = () => {
  const activeSpace = useStudioStore((s) => s.activeSpace);
  const setActiveSpace = useStudioStore((s) => s.setActiveSpace);
  const rootPc = useStudioStore((s) => s.rootPc);
  const scaleId = useStudioStore((s) => s.scaleId);
  const theme = useStudioStore((s) => s.theme);
  const setTheme = useStudioStore((s) => s.setTheme);
  const wood = useStudioStore((s) => s.wood);
  const setWood = useStudioStore((s) => s.setWood);
  const voiceId = useStudioStore((s) => s.voiceId);
  const setVoiceId = useStudioStore((s) => s.setVoiceId);
  const droneOn = useStudioStore((s) => s.droneOn);
  const droneRoot = useStudioStore((s) => s.droneRoot);
  const droneFlavor = useStudioStore((s) => s.droneFlavor);
  const setDroneState = useStudioStore((s) => s.setDroneState);

  const navNonce = useStudioStore((s) => s.navNonce);
  const cycleMovement = useStudioStore((s) => s.cycleMovement);
  const cycleQuality = useStudioStore((s) => s.cycleQuality);
  const cycleStep = useStudioStore((s) => s.cycleStep);
  const evalTarget = useStudioStore((s) => s.evalTarget);
  const setEvalTarget = useStudioStore((s) => s.setEvalTarget);

  const openFretboard = useStudioStore((s) => s.openFretboard);
  const openTabStudio = useStudioStore((s) => s.openTabStudio);
  const setLibrarySection = useStudioStore((s) => s.setLibrarySection);

  const [status, setStatus] = useState<AppStatusResponse | null>(null);
  const [progressList, setProgressList] = useState<ProgressEntry[]>([]);
  const [dashboardRefreshKey, setDashboardRefreshKey] = useState<number>(0);
  const [toastMsg, setToastMsg] = useState<string>('');
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null);
  const [diagnosticOpen, setDiagnosticOpen] = useState<boolean>(false);

  // Settings popover + Global Ctrl+K Search + Lazy Academy Search Data
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [backingUp, setBackingUp] = useState<boolean>(false);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [lazyAcademy, setLazyAcademy] = useState<{ courses: SynnerCourse[]; licks: MasterLick[] } | null>(null);

  const notify = (msg: string) => setToastMsg(msg);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(''), 3400);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  useEffect(() => {
    document.body.setAttribute('data-theme', theme);
    localStorage.setItem('artguitar_theme', theme);
  }, [theme]);

  useEffect(() => {
    document.body.setAttribute('data-wood', wood);
    localStorage.setItem('artguitar_wood', wood);
  }, [wood]);

  useEffect(() => {
    return () => droneEngine.stop();
  }, []);

  useEffect(() => {
    if (!searchOpen || lazyAcademy) return;
    import('./data/academyData').then((m) => {
      setLazyAcademy({ courses: m.SYNNER_COURSES, licks: m.MASTERS_LICKS });
    });
  }, [searchOpen, lazyAcademy]);

  const toggleDrone = () => {
    if (droneOn) {
      droneEngine.stop();
      setDroneState({ on: false });
    } else {
      droneEngine.start(droneRoot, droneFlavor);
      setDroneState({ on: true });
      notify(`Drone Harmônico ligado em ${PT_NOTE_LABELS[droneRoot]} (${droneFlavor})`);
    }
  };

  const refreshBackendData = async () => {
    const [st, pr, profRes] = await Promise.all([
      apiClient.getStatus(),
      apiClient.getProgress(),
      apiClient.getAcademyProfile(),
    ]);
    if (st?.ok) setStatus(st);
    if (pr?.ok) {
      setProgressList(pr.progress);
    } else {
      try {
        const raw = localStorage.getItem('gap_local_progress');
        if (raw) setProgressList(JSON.parse(raw));
      } catch {}
    }
    if (profRes?.ok && profRes.profile) {
      setStudentProfile(profRes.profile);
      if (!profRes.profile.onboarding_completed) {
        setDiagnosticOpen(true);
      }
    }
    setDashboardRefreshKey((k) => k + 1);
  };

  useEffect(() => {
    refreshBackendData();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const progressMap = useMemo(() => {
    const m = new Map<string, ProgressEntry>();
    for (const p of progressList) m.set(p.item_key, p);
    return m;
  }, [progressList]);

  const handleToggleComplete = async (
    itemKey: string,
    itemType: string,
    completed: boolean,
    bestBpm = 0
  ) => {
    const optimistic: ProgressEntry = {
      item_key: itemKey,
      item_type: itemType,
      completed: completed ? 1 : 0,
      best_bpm: bestBpm,
      notes: '',
      updated_at: new Date().toISOString(),
    };
    setProgressList((prev) => {
      const next = [...prev.filter((p) => p.item_key !== itemKey), optimistic];
      localStorage.setItem('gap_local_progress', JSON.stringify(next));
      return next;
    });
    await apiClient.saveProgress({ item_key: itemKey, item_type: itemType, completed, best_bpm: bestBpm });
    setDashboardRefreshKey((k) => k + 1);
    notify(completed ? 'Aula marcada como concluída!' : 'Conclusão desmarcada.');
  };

  const handleVoiceChange = (id: PreviewVoiceId) => {
    audioEngine.setVoice(id);
    setVoiceId(id);
  };

  const handleExportGP8 = async (title: string, bpm: number, beats: StudyBeat[]) => {
    const res = await apiClient.exportAndOpenGP8({ title, bpm, beats, launch: true });
    if (res?.ok) notify('Exportado em MusicXML e aberto no Guitar Pro 8!');
    else notify(res?.error || 'Servidor local ou Guitar Pro 8 indisponível.');
  };

  const handleOpenLocalGP8 = async (mediaId?: number, fullPath?: string) => {
    const res = await apiClient.openLocalGP8({ media_id: mediaId, path: fullPath });
    if (res?.ok) notify('Abrindo arquivo no Guitar Pro 8!');
    else notify(res?.error || 'Não foi possível abrir no Guitar Pro 8.');
  };

  const handleBackupProgress = async () => {
    setBackingUp(true);
    const res = await apiClient.backupDatabase();
    setBackingUp(false);
    if (res?.ok) {
      notify(`Backup salvo: ${res.filename} (${res.size_kb} KB • ${res.total_backups} snapshots)`);
    } else {
      notify(res?.error || 'Não foi possível criar backup.');
    }
  };

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return null;
    const scales = SCALE_LIST.filter(
      (s) => s.name.toLowerCase().includes(q) || s.mood.toLowerCase().includes(q)
    ).slice(0, 6);
    const licks = (lazyAcademy?.licks ?? [])
      .filter((l) => l.title.toLowerCase().includes(q) || l.artist.toLowerCase().includes(q) || l.cat.toLowerCase().includes(q))
      .slice(0, 6);
    const lessons: { courseLevel: string; title: string; root: number; scale: string; beats: StudyBeat[]; bpm: number }[] = [];
    for (const c of lazyAcademy?.courses ?? []) {
      for (const u of c.units) {
        for (const l of u.lessons) {
          if (lessons.length < 6 && (l.title.toLowerCase().includes(q) || l.goal.toLowerCase().includes(q))) {
            lessons.push({
              courseLevel: c.level,
              title: l.title,
              root: l.root,
              scale: l.scale,
              beats: l.beats,
              bpm: l.bpm[0] ?? 90,
            });
          }
        }
      }
    }
    return { scales, licks, lessons };
  }, [searchQuery, lazyAcademy]);

  const pillarItems: { id: 'dissector' | 'fretboard' | 'school' | 'theory'; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: 'dissector', label: 'Estúdio & Solos', icon: <Microscope size={14} /> },
    { id: 'fretboard', label: 'Braço & Escalas', icon: <Compass size={14} /> },
    { id: 'school', label: 'Acervo & Prática', icon: <FolderOpen size={14} />, count: status?.counts.courses || undefined },
    { id: 'theory', label: 'Teoria Viva', icon: <BookOpen size={14} /> },
  ];

  const isPillar3 = activeSpace === 'school' || activeSpace === 'today' || activeSpace === 'studio_band' || activeSpace === 'plugged';

  const activeScaleShort = useMemo(() => getScale(scaleId).shortName, [scaleId]);
  const activeKeyName = useMemo(() => spellPitchClass(mod12(rootPc), false), [rootPc]);

  return (
    <PersistentAudioHost onNotify={notify}>
      <div className="atelier-shell">
        {/* ================================================================= */}
        {/* SINGLE-LINE 48PX CALM WORKSTATION TOPBAR (3 PILLARS + GUITAR DSP) */}
        {/* ================================================================= */}
        <div className="ws-topbar-wrap">
          <header className="ws-topbar">
            <div className="dock-brand" onClick={() => setActiveSpace('dissector')}>
              <div className="dock-emblem">
                <img src="/artguitar-logo.png?v=24" alt="ArtGuitar" className="dock-emblem-img" />
              </div>
              <div>
                <div className="dock-wordmark">
                  ART<span>GUITAR</span>
                </div>
                <div className="dock-ver">Workstation v5</div>
              </div>
            </div>

            <nav className="dock-nav-pills" aria-label="Navegação principal ArtGuitar">
              {pillarItems.map((item) => {
                const isActive = item.id === 'school' ? isPillar3 : activeSpace === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`dock-pill-btn ${isActive ? 'active' : ''}`}
                    onClick={() => {
                      if (item.id === 'school') setLibrarySection('courses');
                      setActiveSpace(item.id as MainTabId);
                    }}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                    {item.count !== undefined && <span className="dock-pill-count mono">{item.count}</span>}
                  </button>
                );
              })}
            </nav>

            <div className="dock-tools">
              <TopGuitarInputBar />

              <button
                type="button"
                className="oled-chip-btn mono"
                onClick={() => openFretboard({ rootPc, scaleId, subTab: 'scales' })}
                title="Contexto musical ativo — clique para abrir no Braço"
              >
                <span className="led-dot accent" />
                <span>{activeKeyName}</span>
                <span style={{ color: 'var(--text-muted)' }}>•</span>
                <span style={{ color: 'var(--accent)' }}>{activeScaleShort}</span>
              </button>

              <button
                type="button"
                className={`btn btn-sm ${droneOn ? 'btn-emerald' : ''}`}
                onClick={toggleDrone}
                title="Drone Harmônico de Estúdio (configurar Tom em Preferências)"
              >
                <Radio size={12} /> Drone
              </button>

              <button
                type="button"
                className={`btn btn-sm ${settingsOpen ? 'btn-primary' : ''}`}
                onClick={() => setSettingsOpen((v) => !v)}
                aria-label="Preferências do Estúdio"
                title="Tema, Drone, Madeira, Timbre & Backup SQLite"
              >
                <Settings size={14} />
              </button>
            </div>

            {/* Settings Popover */}
            {settingsOpen && (
              <div className="ws-popover" style={{ top: 50, right: 0, width: 290 }} onClick={(e) => e.stopPropagation()}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="pill pill-accent">PREFERÊNCIAS &amp; ESTÚDIO</span>
                  <button type="button" className="btn btn-sm" style={{ padding: '2px 6px' }} onClick={() => setSettingsOpen(false)}>
                    <X size={13} />
                  </button>
                </div>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 700 }}>Tema Visual</span>
                  <select className="select" value={theme} onChange={(e) => setTheme(e.target.value as ThemeId)} aria-label="Tema Visual">
                    <option value="obsidian">Deep Slate (Padrão)</option>
                    <option value="fortin">Fortin Steel (Amber)</option>
                    <option value="studio_light">Studio Light (Claro)</option>
                  </select>
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 700 }}>Madeira da Escala</span>
                  <select className="select" value={wood} onChange={(e) => setWood(e.target.value as FretboardWoodId)} aria-label="Madeira do Braço">
                    <option value="ebony">Ébano</option>
                    <option value="rosewood">Rosewood</option>
                    <option value="maple">Maple</option>
                  </select>
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 700 }}>Timbre de Prévia</span>
                  <select className="select" value={voiceId} onChange={(e) => handleVoiceChange(e.target.value as PreviewVoiceId)} aria-label="Áudio de prévia">
                    {PREVIEW_VOICES.map((v) => (
                      <option key={v.id} value={v.id}>{v.name}</option>
                    ))}
                  </select>
                </label>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11 }}>
                    <span style={{ color: 'var(--text-muted)', fontWeight: 700 }}>Drone: Nota</span>
                    <select
                      className="select mono"
                      value={droneRoot}
                      onChange={(e) => {
                        const nextRoot = Number(e.target.value) as PitchClass;
                        setDroneState({ root: nextRoot });
                        droneEngine.setParams(nextRoot, droneFlavor);
                      }}
                      aria-label="Tom do Drone"
                    >
                      {PT_NOTE_LABELS.map((lbl, i) => (
                        <option key={i} value={i}>{lbl.split(' ')[0]}</option>
                      ))}
                    </select>
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11 }}>
                    <span style={{ color: 'var(--text-muted)', fontWeight: 700 }}>Drone: Tipo</span>
                    <select
                      className="select"
                      value={droneFlavor}
                      onChange={(e) => {
                        const nf = e.target.value as DroneFlavor;
                        setDroneState({ flavor: nf });
                        droneEngine.setParams(droneRoot, nf);
                      }}
                      aria-label="Tipo do Drone"
                    >
                      <option value="power">5ª</option>
                      <option value="major">Maj</option>
                      <option value="minor">Min</option>
                      <option value="sus2">Sus2</option>
                    </select>
                  </label>
                </div>

                <div style={{ paddingTop: 6, borderTop: '1px solid var(--border-subtle)' }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-emerald"
                    style={{ width: '100%' }}
                    disabled={backingUp}
                    onClick={handleBackupProgress}
                  >
                    <DatabaseBackup size={13} /> {backingUp ? 'Salvando Backup...' : 'Fazer Backup do Progresso (SQLite)'}
                  </button>
                </div>
              </div>
            )}
          </header>
        </div>

        {/* ================================================================= */}
        {/* MAIN LOCKED 100VH WORKSTATION STAGE (3 CALM PILLARS)               */}
        {/* ================================================================= */}
        <main className="ws-stage">
          <Suspense fallback={<StageLoadingFallback />}>
            {activeSpace === 'dissector' && (
              <SoloDeconstructorView
                onSendToStudio={(sc) => {
                  openTabStudio(sc);
                  notify(`Carregado no Estúdio: ${sc.title}`);
                }}
                onExportGP8={handleExportGP8}
                onLaunchEvaluator={(target) => setEvalTarget(target)}
                onNotify={notify}
              />
            )}

            {activeSpace === 'fretboard' && (
              <FretboardWorkspace
                initialRootPc={rootPc}
                initialScaleId={scaleId}
                initialCycleMovement={cycleMovement}
                initialCycleQuality={cycleQuality}
                initialCycleStep={cycleStep}
                initialNavNonce={navNonce}
                onSendToStudio={(sc) => {
                  openTabStudio(sc);
                  notify(`Carregado no Estúdio: ${sc.title}`);
                }}
                onLaunchEvaluator={(target) => setEvalTarget(target)}
                onNotify={notify}
              />
            )}

            {isPillar3 && (
              <LibraryPracticeWorkspace
                progressMap={progressMap}
                dashboardRefreshKey={dashboardRefreshKey}
                totalCoursesCount={status?.counts.courses}
                onToggleComplete={handleToggleComplete}
                onExportGP8={handleExportGP8}
                onOpenLocalGP8={handleOpenLocalGP8}
                onLaunchEvaluator={(target) => setEvalTarget(target)}
                onOpenDiagnostic={() => setDiagnosticOpen(true)}
                onRefreshStatus={refreshBackendData}
                onNotify={notify}
              />
            )}

            {activeSpace === 'theory' && (
              <ConservatoryTheoryView
                onOpenInFretboard={(rpc, scId) => {
                  openFretboard({ rootPc: rpc, scaleId: scId, subTab: 'scales' });
                }}
                onLaunchEvaluator={(target) => setEvalTarget(target)}
                onSendToStudio={(sc) => {
                  openTabStudio(sc);
                  notify(`Carregado no Estúdio: ${sc.title}`);
                }}
                onNotify={notify}
              />
            )}
          </Suspense>
        </main>

        {/* LAZY MODALS */}
        <Suspense fallback={null}>
          {diagnosticOpen && (
            <OnboardingDiagnosticModal
              open={diagnosticOpen}
              initialProfile={studentProfile}
              canClose={Boolean(studentProfile?.onboarding_completed)}
              onClose={() => setDiagnosticOpen(false)}
              onSaved={(prof) => {
                setStudentProfile(prof);
                setDiagnosticOpen(false);
                setDashboardRefreshKey((k) => k + 1);
                notify(`Diagnóstico salvo! Etapa ${prof.current_stage_id}: ${prof.current_stage_title}.`);
              }}
            />
          )}

          {evalTarget && (
            <PerformanceEvaluatorModal
              target={evalTarget}
              onClose={() => setEvalTarget(null)}
              onTakeSaved={() => {
                setDashboardRefreshKey((k) => k + 1);
                notify('Take avaliado e salvo no Radar de Maestria!');
              }}
              onNotify={notify}
            />
          )}
        </Suspense>

        {/* GLOBAL CTRL+K SEARCH + OFFLINE THEORY ASSISTANT */}
        {searchOpen && (
          <div className="modal-backdrop" onClick={() => setSearchOpen(false)}>
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12 }}>
                <input
                  autoFocus
                  className="input"
                  style={{ flex: 1, fontSize: 14, padding: '10px 12px' }}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Pergunte à Teoria (ex: 'ciclo em b3rds sobre Am7', 'campo harmônico de F# menor') ou busque aulas/licks..."
                />
                <button className="btn btn-sm" onClick={() => setSearchOpen(false)}>
                  <X size={15} />
                </button>
              </div>

              {(() => {
                const qa = answerOfflineTheoryQuestion(searchQuery);
                if (!qa) return null;
                return (
                  <div
                    className="card-subtle"
                    style={{
                      padding: '12px 14px',
                      marginBottom: 12,
                      borderColor: 'var(--accent)',
                      background: 'color-mix(in srgb, var(--accent) 10%, var(--bg-subtle))',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                      <span className="pill pill-accent">PERGUNTE À TEORIA (100% OFFLINE)</span>
                      {qa.playMidis && qa.playMidis.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-sm btn-emerald"
                          onClick={() => audioEngine.playChord(qa.playMidis!, false)}
                        >
                          <Volume2 size={12} /> {qa.playLabel ?? 'Ouvir Agora'}
                        </button>
                      )}
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 4 }}>{qa.title}</div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.5, marginBottom: 8 }}>{qa.summary}</div>
                    {qa.bullets.length > 0 && (
                      <ul style={{ margin: '0 0 10px', paddingLeft: 18, fontSize: 12, lineHeight: 1.55 }}>
                        {qa.bullets.map((b, bi) => (
                          <li key={bi}>{b}</li>
                        ))}
                      </ul>
                    )}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {qa.actions.map((act, ai) => {
                        const mappedSub =
                          act.subTab === 'arpeggios'
                            ? 'arpeggios'
                            : act.subTab === 'chords' || act.subTab === 'modal'
                            ? 'harmony'
                            : 'scales';
                        const mappedHarm = act.subTab === 'modal' ? 'modal' : 'chords';
                        return (
                          <button
                            key={ai}
                            type="button"
                            className={`btn btn-sm ${ai === 0 ? 'btn-primary' : 'btn-blue'}`}
                            onClick={() => {
                              openFretboard({
                                rootPc: act.rootPc,
                                scaleId: act.scaleId,
                                subTab: mappedSub,
                                harmonyMode: mappedHarm,
                                arpSubMode: act.cycleMovement ? 'cycles' : undefined,
                                cycleMovement: act.cycleMovement,
                                cycleQuality: act.cycleQuality,
                                cycleStep: act.cycleStep,
                              });
                              setSearchOpen(false);
                            }}
                          >
                            {act.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {!searchResults ? (
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: 10 }}>
                  <strong>Dica:</strong> Pergunte em português (ex.: <em>"campo harmônico de F# menor"</em>, <em>"ciclo em b3rds sobre Am7"</em>, <em>"qual escala tocar sobre G7"</em>, <em>"empréstimo modal em E"</em>) ou busque escalas, aulas e licks!
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {searchResults.scales.length > 0 && (
                    <div>
                      <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--accent)', marginBottom: 4 }}>ESCALAS &amp; MODOS</div>
                      {searchResults.scales.map((s) => (
                        <div
                          key={s.id}
                          className="card-subtle"
                          style={{ marginBottom: 4, padding: '8px 10px', cursor: 'pointer' }}
                          onClick={() => {
                            openFretboard({ rootPc: 0, scaleId: s.id, subTab: 'scales' });
                            setSearchOpen(false);
                          }}
                        >
                          <strong style={{ fontSize: 13 }}>{s.name}</strong>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{s.mood}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {searchResults.lessons.length > 0 && (
                    <div>
                      <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--emerald)', marginBottom: 4 }}>AULAS ACADEMIA ARTGUITAR</div>
                      {searchResults.lessons.map((l, i) => (
                        <div
                          key={i}
                          className="card-subtle"
                          style={{ marginBottom: 4, padding: '8px 10px', cursor: 'pointer' }}
                          onClick={() => {
                            openTabStudio({ title: l.title, bpm: l.bpm, rootPc: l.root, beats: l.beats });
                            setSearchOpen(false);
                          }}
                        >
                          <strong style={{ fontSize: 13 }}>{l.title}</strong>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{l.courseLevel}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {searchResults.licks.length > 0 && (
                    <div>
                      <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--blue)', marginBottom: 4 }}>LICKS DOS MESTRES (LICK LAB)</div>
                      {searchResults.licks.map((l) => (
                        <div
                          key={l.id}
                          className="card-subtle"
                          style={{ marginBottom: 4, padding: '8px 10px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                          onClick={() => {
                            openTabStudio({ title: `${l.artist} — ${l.title}`, bpm: l.bpm, rootPc: l.baseRoot, beats: l.beats });
                            setSearchOpen(false);
                          }}
                        >
                          <strong style={{ fontSize: 13 }}>{l.artist} — {l.title}</strong>
                          <span className="pill">{l.cat}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        <button
          type="button"
          className="ws-ask-fab"
          onClick={() => setSearchOpen(true)}
          title="Pergunte à Teoria & Busca Global (Ctrl+K)"
        >
          <Search size={13} /> Perguntar <span className="mono" style={{ opacity: 0.75 }}>Ctrl+K</span>
        </button>

        {toastMsg && <div className="toast-banner">{toastMsg}</div>}
      </div>
    </PersistentAudioHost>
  );
};
