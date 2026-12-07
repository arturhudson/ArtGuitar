// ============================================================================
// ARTGUITAR — Pillar 5: Split-View Classroom & Local/Google Drive Library
// Features:
//   1) True Natural Numeric Ordering of Modules & Lessons (1, 2, ... 10, 11)
//   2) Split-View Classroom: Watch Video + View Paired PDF / TAB / Backing Track
//      SIMULTANEOUSLY (Side-by-Side, Stacked, Video Only, Material Only)
//   3) Automatic Browser Compatibility for .ts / .wmv / .avi / .mkv videos
//      (Fast-Remux lossless ~1-2s + Transcode Cache + External Player Fallback)
//   4) 1-Click PDF -> Interactive TAB Converter (AlphaTab + Native .GP5)
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FolderOpen,
  RefreshCw,
  Video,
  FileText,
  Music,
  FileMusic,
  ArrowLeft,
  Download,
  Columns2,
  Rows2,
  Maximize2,
  ExternalLink,
  Sparkles,
  AlertTriangle,
  Loader2,
  FolderPlus,
  Trash2,
} from 'lucide-react';
import {
  apiClient,
  type ConvertedTabRecord,
  type CourseBatchConvertStatus,
  type LocalCourseSummary,
  type MediaFileItem,
  type StudioScorePayload,
} from '../../api/client';
import { PdfTabConverterModal } from '../tabStudio/PdfTabConverterModal';

type ClassroomLayout = 'side' | 'stack' | 'video' | 'doc';
const COMPAT_EXTS = new Set(['.ts', '.wmv', '.avi', '.mkv', '.mov', '.flv', '.m4v']);

interface LibraryViewProps {
  onOpenTabInStudio: (score: StudioScorePayload) => void;
  onOpenLocalGP8: (mediaId?: number, fullPath?: string) => void;
  onOpenInDissector?: (media: MediaFileItem) => void;
  onNotify: (msg: string) => void;
  onRefreshStatus: () => void;
  initialCourseId?: number | null;
  onOpenBackingStudio?: () => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  onOpenTabInStudio,
  onOpenLocalGP8,
  onOpenInDissector,
  onNotify,
  onRefreshStatus,
  initialCourseId = null,
  onOpenBackingStudio,
}) => {
  const [courses, setCourses] = useState<LocalCourseSummary[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [scanning, setScanning] = useState<boolean>(false);
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [search, setSearch] = useState<string>('');
  const [foldersOpen, setFoldersOpen] = useState<boolean>(false);
  const [syncFolders, setSyncFolders] = useState<
    { id: number; label: string; path: string; source_type: string; enabled: number; exists?: boolean }[]
  >([]);
  const [newFolderLabel, setNewFolderLabel] = useState<string>('');
  const [newFolderPath, setNewFolderPath] = useState<string>('');
  const [newFolderType, setNewFolderType] = useState<string>('gdrive');

  // Active Course Classroom (Split-View: Video + Companion PDF/GP/Image + Backing Track)
  const [activeCourse, setActiveCourse] = useState<{
    course: LocalCourseSummary;
    modules: { name: string; files: MediaFileItem[] }[];
  } | null>(null);
  const [activeVideo, setActiveVideo] = useState<MediaFileItem | null>(null);
  const [activeDoc, setActiveDoc] = useState<MediaFileItem | null>(null);
  const [activeLessonAudio, setActiveLessonAudio] = useState<MediaFileItem | null>(null);
  const [layout, setLayout] = useState<ClassroomLayout>('side');
  const [splitPct, setSplitPct] = useState<number>(50);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);

  const startSplitDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    const container = splitContainerRef.current;
    if (!container || typeof window === 'undefined') return;
    const onMove = (mv: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((mv.clientX - rect.left) / rect.width) * 100;
      setSplitPct(Math.max(28, Math.min(72, Math.round(pct))));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Video compatibility state (.ts / .wmv / .avi / .mkv auto-prepare)
  const [videoSrc, setVideoSrc] = useState<string>('');
  const [videoPrepStatus, setVideoPrepStatus] = useState<'idle' | 'preparing' | 'ready' | 'error'>('idle');
  const [videoPrepMsg, setVideoPrepMsg] = useState<string>('');
  const [videoPrepPct, setVideoPrepPct] = useState<number>(0);
  const [videoPlaybackErr, setVideoPlaybackErr] = useState<string>('');
  const [batchMode, setBatchMode] = useState<'inplace_replace' | 'inplace_keep' | 'cache'>('inplace_replace');
  const [batchStatus, setBatchStatus] = useState<CourseBatchConvertStatus | null>(null);

  // Inline Converted TAB preview inside Companion Pane
  const [docViewMode, setDocViewMode] = useState<'pdf' | 'tab'>('pdf');
  const [activeConvertedTab, setActiveConvertedTab] = useState<ConvertedTabRecord | null>(null);
  const [converterOpen, setConverterOpen] = useState<boolean>(false);
  const [converterTargetPdf, setConverterTargetPdf] = useState<MediaFileItem | null>(null);
  const inlineAlphaRef = useRef<HTMLDivElement | null>(null);

  // Video/Audio Speed & A-B loop
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lessonAudioRef = useRef<HTMLAudioElement | null>(null);
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);

  const loadLibrary = async () => {
    setLoading(true);
    const [cRes, fRes] = await Promise.all([
      apiClient.getCourses(),
      apiClient.listFolders(),
    ]);
    if (cRes?.courses) setCourses(cRes.courses);
    if (fRes?.folders) setSyncFolders(fRes.folders);
    setLoading(false);
  };

  const handleAddSyncFolder = async () => {
    const clean = newFolderPath.trim();
    if (!clean) {
      onNotify('Cole o caminho completo da pasta (ex.: G:\\Meu Drive\\Estudos Música).');
      return;
    }
    setScanning(true);
    const res = await apiClient.addFolder({
      label: newFolderLabel.trim() || undefined,
      path: clean,
      source_type: newFolderType,
      scan_now: true,
    });
    setScanning(false);
    if (res?.ok) {
      if (res.folders) setSyncFolders(res.folders);
      setNewFolderLabel('');
      setNewFolderPath('');
      onNotify(
        res.exists
          ? 'Pasta vinculada e sincronizada com sucesso!'
          : 'Pasta salva! (Aviso: caminho ainda offline/não encontrado — sincronize quando o Drive conectar.)'
      );
      await loadLibrary();
      onRefreshStatus();
    } else {
      onNotify(res?.error || 'Não foi possível adicionar a pasta.');
    }
  };

  const handleRemoveSyncFolder = async (id: number) => {
    const res = await apiClient.deleteFolder(id);
    if (res?.ok && res.folders) {
      setSyncFolders(res.folders);
      onNotify('Pasta removida da lista de sincronização.');
    }
  };

  useEffect(() => {
    loadLibrary();
  }, []);

  useEffect(() => {
    if (initialCourseId) {
      openCourse(initialCourseId);
    }
  }, [initialCourseId]);

  // Flat lookup map of all files in active course
  const allCourseFiles = useMemo(() => {
    const map = new Map<number, MediaFileItem>();
    const docs: MediaFileItem[] = [];
    let nonMp4Count = 0;
    if (activeCourse) {
      for (const m of activeCourse.modules) {
        for (const f of m.files) {
          map.set(f.id, f);
          if (f.media_type === 'pdf' || f.media_type === 'gp' || f.media_type === 'image') {
            docs.push(f);
          }
          if (f.media_type === 'video' && (f.needs_compat || COMPAT_EXTS.has((f.ext || '').toLowerCase()))) {
            nonMp4Count++;
          }
        }
      }
    }
    return { map, docs, nonMp4Count };
  }, [activeCourse]);

  // Poll batch course video conversion status when running
  useEffect(() => {
    if (!activeCourse || !batchStatus?.running) return;
    let cancelled = false;
    const t = window.setInterval(async () => {
      const st = await apiClient.getCourseVideoConvertStatus(activeCourse.course.id);
      if (cancelled || !st) return;
      setBatchStatus(st);
      if (!st.running) {
        window.clearInterval(t);
        onNotify(`Conversão concluída: ${st.converted}/${st.total} vídeos em MP4!`);
        openCourse(activeCourse.course.id);
      }
    }, 1500);
    return () => {
      cancelled = true;
      window.clearInterval(t);
    };
  }, [activeCourse?.course.id, batchStatus?.running]);

  // Prepare playable video URL automatically when activeVideo changes (handles .ts / .wmv / .avi / .mkv!)
  useEffect(() => {
    let cancelled = false;
    let pollTimer: number | null = null;

    if (!activeVideo) {
      setVideoSrc('');
      setVideoPrepStatus('idle');
      setVideoPlaybackErr('');
      return;
    }

    setVideoPlaybackErr('');
    setLoopA(null);
    setLoopB(null);

    const needsCompat = Boolean(activeVideo.needs_compat) || COMPAT_EXTS.has((activeVideo.ext || '').toLowerCase());
    if (!needsCompat) {
      setVideoSrc(`/api/media/${activeVideo.id}`);
      setVideoPrepStatus('ready');
      setVideoPrepMsg('');
      setVideoPrepPct(100);
      return;
    }

    const pollPrepare = async () => {
      if (cancelled) return;
      setVideoPrepStatus('preparing');
      const res = await apiClient.preparePlayableVideo(activeVideo.id);
      if (cancelled) return;
      if (!res) {
        setVideoPrepStatus('error');
        setVideoPrepMsg('Servidor Python offline — abra o vídeo pelo Player Externo.');
        return;
      }
      if (res.ready && res.url) {
        setVideoSrc(res.url);
        setVideoPrepStatus('ready');
        setVideoPrepPct(100);
        setVideoPrepMsg('');
      } else if (res.status === 'converting') {
        setVideoPrepStatus('preparing');
        setVideoPrepPct(res.progress ?? 15);
        setVideoPrepMsg(res.message || `Otimizando vídeo ${activeVideo.ext} para o navegador...`);
        pollTimer = window.setTimeout(pollPrepare, 1200);
      } else {
        setVideoPrepStatus('error');
        setVideoPrepMsg(res.error || `Formato ${activeVideo.ext} não suportado diretamente.`);
      }
    };

    setVideoSrc('');
    setVideoPrepPct(10);
    setVideoPrepMsg(`Otimizando vídeo ${activeVideo.ext} sem perda para o navegador...`);
    pollPrepare();

    return () => {
      cancelled = true;
      if (pollTimer) window.clearTimeout(pollTimer);
    };
  }, [activeVideo?.id]);

  // Load saved Converted TAB whenever activeDoc has a converted_tab_id
  useEffect(() => {
    setDocViewMode('pdf');
    setActiveConvertedTab(null);
    if (!activeDoc || activeDoc.media_type !== 'pdf' || !activeDoc.converted_tab_id) return;
    let cancelled = false;
    apiClient.getConvertedTab(activeDoc.converted_tab_id).then((res) => {
      if (!cancelled && res?.ok && res.tab) {
        setActiveConvertedTab(res.tab);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeDoc?.id, activeDoc?.converted_tab_id]);

  // Render inline AlphaTab SVG inside Companion Pane when user switches to 'tab' view
  useEffect(() => {
    if (docViewMode !== 'tab' || !activeConvertedTab?.alphatex || !inlineAlphaRef.current) return;
    const container = inlineAlphaRef.current;
    container.innerHTML = '';
    if (!window.alphaTab?.AlphaTabApi) {
      container.innerHTML =
        '<div style="padding:12px;font-size:12px;color:#334155;">AlphaTab offline — abra no Estúdio TAB ou no Guitar Pro 8.</div>';
      return;
    }
    let api: InstanceType<NonNullable<typeof window.alphaTab>['AlphaTabApi']> | null = null;
    try {
      api = new window.alphaTab.AlphaTabApi(container, {
        core: { engine: 'svg', logLevel: 0 },
        display: { staveProfile: window.alphaTab.StaveProfile.Default, scale: 0.85 },
        player: { enablePlayer: false },
      });
      api.tex(activeConvertedTab.alphatex);
    } catch {
      container.innerHTML = '<div style="padding:12px;font-size:12px;color:#b91c1c;">Erro ao renderizar AlphaTex.</div>';
    }
    return () => {
      try {
        api?.destroy();
      } catch {}
    };
  }, [docViewMode, activeConvertedTab?.alphatex]);

  const handleScan = async () => {
    setScanning(true);
    onNotify('Sincronizando pastas locais e Google Drive...');
    const res = await apiClient.triggerScan();
    setScanning(false);
    if (res?.ok) {
      onNotify('Acervo sincronizado com sucesso!');
      await loadLibrary();
      onRefreshStatus();
    } else {
      onNotify('Servidor Python offline — inicie o app pelo ArtGuitar.vbs.');
    }
  };

  const handleImportLegacyProgress = async () => {
    const res = await apiClient.importOldProgress();
    if (res?.ok) {
      onNotify(`Importados ${res.imported ?? 0} registros de progresso do app anterior!`);
      onRefreshStatus();
    } else {
      onNotify(res?.error || 'Nenhum banco anterior encontrado para importar.');
    }
  };

  const selectLessonItem = (
    f: MediaFileItem,
    courseFileMap: Map<number, MediaFileItem>
  ) => {
    if (f.media_type === 'video') {
      setActiveVideo(f);
      // Auto-pair best companion PDF / GP / Image
      const pairedDocId =
        f.companion_pdf_ids?.[0] ??
        f.companion_gp_ids?.[0] ??
        f.companion_image_ids?.[0] ??
        null;
      const pairedDoc = pairedDocId ? courseFileMap.get(pairedDocId) ?? null : null;
      if (pairedDoc) {
        setActiveDoc(pairedDoc);
        if (layout === 'doc') setLayout('side');
      } else {
        setActiveDoc(null);
      }
      const pairedAudId = f.companion_audio_ids?.[0] ?? null;
      setActiveLessonAudio(pairedAudId ? courseFileMap.get(pairedAudId) ?? null : null);
    } else if (f.media_type === 'pdf' || f.media_type === 'gp' || f.media_type === 'image') {
      // Keep active video playing! Open PDF/GP alongside it in Split-View!
      setActiveDoc(f);
      if (activeVideo && layout === 'video') {
        setLayout('side');
      } else if (!activeVideo) {
        setLayout('doc');
      }
    } else if (f.media_type === 'audio') {
      setActiveLessonAudio(f);
    }
  };

  const openCourse = async (courseId: number) => {
    const res = await apiClient.getCourseDetail(courseId);
    if (!res?.ok) {
      onNotify('Erro ao abrir curso.');
      return;
    }
    const nextCourse = { course: res.course, modules: res.modules };
    setActiveCourse(nextCourse);

    const fmap = new Map<number, MediaFileItem>();
    let firstVideo: MediaFileItem | null = null;
    let firstDoc: MediaFileItem | null = null;
    for (const m of res.modules) {
      for (const f of m.files) {
        fmap.set(f.id, f);
        if (!firstVideo && f.media_type === 'video') firstVideo = f;
        if (!firstDoc && (f.media_type === 'pdf' || f.media_type === 'gp' || f.media_type === 'image')) {
          firstDoc = f;
        }
      }
    }

    if (firstVideo) {
      setActiveVideo(firstVideo);
      const pairedDocId =
        firstVideo.companion_pdf_ids?.[0] ??
        firstVideo.companion_gp_ids?.[0] ??
        firstVideo.companion_image_ids?.[0] ??
        null;
      const pairedDoc = pairedDocId ? fmap.get(pairedDocId) ?? null : firstDoc;
      setActiveDoc(pairedDoc);
      const pairedAudId = firstVideo.companion_audio_ids?.[0] ?? null;
      setActiveLessonAudio(pairedAudId ? fmap.get(pairedAudId) ?? null : null);
      setLayout(pairedDoc ? 'side' : 'video');
    } else {
      setActiveVideo(null);
      setActiveDoc(firstDoc);
      setActiveLessonAudio(null);
      setLayout('doc');
    }
  };

  const handleOpenExternal = async (mediaId: number) => {
    const res = await apiClient.openExternalMedia({ media_id: mediaId });
    if (res?.ok) onNotify('Abrindo arquivo no player padrão do Windows...');
    else onNotify(res?.error || 'Não foi possível abrir externamente.');
  };

  const handleConvertedTabSaved = (tabRec: ConvertedTabRecord) => {
    setActiveConvertedTab(tabRec);
    setDocViewMode('tab');
    if (activeCourse && tabRec.source_media_id) {
      setActiveCourse((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          modules: prev.modules.map((m) => ({
            ...m,
            files: m.files.map((f) =>
              f.id === tabRec.source_media_id ? { ...f, converted_tab_id: tabRec.id } : f
            ),
          })),
        };
      });
      if (activeDoc && activeDoc.id === tabRec.source_media_id) {
        setActiveDoc({ ...activeDoc, converted_tab_id: tabRec.id });
      }
    }
    onRefreshStatus();
  };

  const openConvertedInStudio = (tabRec: ConvertedTabRecord) => {
    onOpenTabInStudio({
      title: tabRec.title,
      bpm: tabRec.bpm || 100,
      rootPc: 0,
      alphaTex: tabRec.alphatex,
      convertedTabId: tabRec.id,
      gpLocalPath: tabRec.gp5_path || undefined,
    });
  };

  const handleMediaTimeUpdate = (el: HTMLMediaElement | null) => {
    if (!el || loopA === null || loopB === null) return;
    if (el.currentTime >= loopB) {
      el.currentTime = loopA;
    }
  };

  const filteredCourses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return courses.filter((c) => {
      const okSource =
        sourceFilter === 'all' ||
        (sourceFilter === 'local' && c.source_type === 'local') ||
        (sourceFilter === 'drive' && (c.source_type === 'gdrive' || c.source_type === 'drive_plus')) ||
        (sourceFilter === 'converted' && c.source_type === 'converted');
      const okQ = !q || c.title.toLowerCase().includes(q) || c.instructor.toLowerCase().includes(q);
      return okSource && okQ;
    });
  }, [courses, sourceFilter, search]);

  // Inside a selected local course — SPLIT-VIEW CLASSROOM!
  if (activeCourse) {
    const showVideoPane = Boolean(activeVideo) && layout !== 'doc';
    const showDocPane = (Boolean(activeDoc) || allCourseFiles.docs.length > 0) && layout !== 'video';
    const isSideBySide = showVideoPane && showDocPane && layout === 'side';

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* Classroom Top Bar */}
        <div
          className="card"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            padding: '10px 14px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <button className="btn btn-sm" onClick={() => setActiveCourse(null)}>
              <ArrowLeft size={14} /> Voltar
            </button>
            <div style={{ minWidth: 0 }}>
              <h2 style={{ margin: 0, fontSize: 16, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {activeCourse.course.title}
              </h2>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                {activeCourse.course.instructor || 'Acervo Pessoal'} • {activeCourse.modules.length} módulos em ordem natural
              </div>
            </div>
          </div>

          {/* Layout Switcher */}
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginRight: 2 }}>Tela:</span>
            <button
              className={`btn btn-sm ${layout === 'side' ? 'btn-primary' : ''}`}
              onClick={() => setLayout('side')}
              title="Assistir vídeo e ver PDF/TAB lado a lado"
            >
              <Columns2 size={13} /> Vídeo + PDF
            </button>
            <button
              className={`btn btn-sm ${layout === 'stack' ? 'btn-primary' : ''}`}
              onClick={() => setLayout('stack')}
              title="Vídeo em cima, PDF/TAB embaixo"
            >
              <Rows2 size={13} /> Empilhado
            </button>
            {activeVideo && (
              <button
                className={`btn btn-sm ${layout === 'video' ? 'btn-primary' : ''}`}
                onClick={() => setLayout('video')}
              >
                <Maximize2 size={13} /> Só Vídeo
              </button>
            )}
            {activeDoc && (
              <button
                className={`btn btn-sm ${layout === 'doc' ? 'btn-primary' : ''}`}
                onClick={() => setLayout('doc')}
              >
                <FileText size={13} /> Só PDF/TAB
              </button>
            )}
          </div>
        </div>

        {/* Optional Course-Wide Non-MP4 Video Batch Converter Bar */}
        {(allCourseFiles.nonMp4Count > 0 || batchStatus?.running) && (
          <div
            className="card"
            style={{
              padding: '10px 14px',
              borderColor: 'var(--accent)',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <div style={{ fontSize: 12.5 }}>
              {batchStatus?.running ? (
                <span>
                  <strong style={{ color: 'var(--accent)' }}>
                    Convertendo vídeos do curso ({batchStatus.done}/{batchStatus.total})...
                  </strong>{' '}
                  <span style={{ color: 'var(--text-muted)' }}>{batchStatus.current_name}</span>
                </span>
              ) : (
                <span>
                  <strong style={{ color: 'var(--accent)' }}>
                    {allCourseFiles.nonMp4Count} vídeo(s) não-MP4 (.ts/.wmv/.avi) neste curso.
                  </strong>{' '}
                  <span style={{ color: 'var(--text-muted)' }}>
                    Converta todos de uma vez para MP4 nativo sem duplicar arquivos!
                  </span>
                </span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <select
                className="select"
                value={batchMode}
                disabled={Boolean(batchStatus?.running)}
                onChange={(e) => setBatchMode(e.target.value as 'inplace_replace' | 'inplace_keep' | 'cache')}
              >
                <option value="inplace_replace">MP4 na pasta (substitui .ts após validar)</option>
                <option value="inplace_keep">MP4 na pasta (mantém original)</option>
                <option value="cache">Somente cache interno</option>
              </select>
              <button
                className="btn btn-sm btn-primary"
                disabled={Boolean(batchStatus?.running)}
                onClick={async () => {
                  const st = await apiClient.startCourseVideoConvert(activeCourse.course.id, batchMode);
                  if (st?.ok) {
                    setBatchStatus(st);
                    onNotify(`Conversão em lote iniciada (${st.total} vídeos)!`);
                  } else {
                    onNotify('Não foi possível iniciar a conversão em lote.');
                  }
                }}
              >
                {batchStatus?.running ? 'Convertendo...' : `Converter Todos (${allCourseFiles.nonMp4Count})`}
              </button>
            </div>
          </div>
        )}

        {/* Main Classroom Grid: Left Ordered Sidebar + Right Split-View Stage */}
        <div style={{ display: 'grid', gridTemplateColumns: '295px minmax(0, 1fr)', gap: 12, alignItems: 'start' }}>
          {/* LEFT: Naturally Ordered Modules & Lessons with Inline Companion Badges */}
          <div className="card" style={{ padding: 10, maxHeight: '78vh', overflowY: 'auto' }}>
            {activeCourse.modules.map((m) => (
              <div key={m.name} style={{ marginBottom: 10 }}>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    color: 'var(--accent)',
                    padding: '4px 6px',
                    borderBottom: '1px solid var(--border)',
                    marginBottom: 4,
                  }}
                >
                  {m.name} ({m.files.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  {m.files.map((f) => {
                    const isCur = activeVideo?.id === f.id || activeDoc?.id === f.id;
                    const label = f.clean_name || f.display_name;
                    const hasPdf = (f.companion_pdf_ids?.length ?? 0) > 0;
                    const hasGp = (f.companion_gp_ids?.length ?? 0) > 0;
                    const hasBt = (f.companion_audio_ids?.length ?? 0) > 0;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => selectLessonItem(f, allCourseFiles.map)}
                        title={f.filename}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 6,
                          padding: '7px 8px',
                          borderRadius: 8,
                          border: `1px solid ${isCur ? 'var(--border-strong)' : 'transparent'}`,
                          background: isCur ? 'rgba(245,158,11,0.14)' : 'transparent',
                          color: isCur ? 'var(--text-main)' : 'var(--text-muted)',
                          cursor: 'pointer',
                          textAlign: 'left',
                          fontSize: 11.8,
                        }}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                          {f.media_type === 'video' ? (
                            <Video size={13} style={{ flexShrink: 0, color: 'var(--accent)' }} />
                          ) : f.media_type === 'pdf' ? (
                            <FileText size={13} style={{ flexShrink: 0, color: 'var(--blue)' }} />
                          ) : f.media_type === 'gp' ? (
                            <FileMusic size={13} style={{ flexShrink: 0, color: 'var(--emerald)' }} />
                          ) : (
                            <Music size={13} style={{ flexShrink: 0, color: 'var(--purple)' }} />
                          )}
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {label}
                          </span>
                        </span>

                        <span style={{ display: 'inline-flex', gap: 3, flexShrink: 0 }}>
                          {f.media_type === 'video' && hasPdf && (
                            <span style={{ fontSize: 9.5, padding: '1px 4px', borderRadius: 4, background: 'rgba(56,189,248,0.18)', color: 'var(--blue)', fontWeight: 800 }}>
                              PDF
                            </span>
                          )}
                          {f.media_type === 'video' && hasGp && (
                            <span style={{ fontSize: 9.5, padding: '1px 4px', borderRadius: 4, background: 'rgba(16,185,129,0.18)', color: 'var(--emerald)', fontWeight: 800 }}>
                              GP
                            </span>
                          )}
                          {f.media_type === 'video' && hasBt && (
                            <span style={{ fontSize: 9.5, padding: '1px 4px', borderRadius: 4, background: 'rgba(168,85,247,0.18)', color: 'var(--purple)', fontWeight: 800 }}>
                              BT
                            </span>
                          )}
                          {f.media_type === 'pdf' && f.converted_tab_id && (
                            <span style={{ fontSize: 9.5, padding: '1px 4px', borderRadius: 4, background: 'rgba(16,185,129,0.2)', color: 'var(--emerald)', fontWeight: 800 }}>
                              TAB
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* RIGHT: Split-View Stage (Resizable Video + Companion PDF/TAB Simultaneously!) */}
          <div
            ref={splitContainerRef}
            style={{
              display: 'grid',
              gridTemplateColumns: isSideBySide
                ? `minmax(240px, ${splitPct}fr) 10px minmax(240px, ${100 - splitPct}fr)`
                : 'minmax(0, 1fr)',
              gap: isSideBySide ? 0 : 12,
              alignItems: 'start',
            }}
          >
            {/* VIDEO PANE */}
            {showVideoPane && activeVideo && (
              <div className="card" style={{ padding: 14 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                      <span className="pill pill-accent">AULA EM VÍDEO</span>
                      <span className="pill mono">{activeVideo.ext.toUpperCase()}</span>
                      {activeVideo.needs_compat && videoPrepStatus === 'ready' && (
                        <span className="pill pill-emerald">MP4 Otimizado</span>
                      )}
                    </div>
                    <h3 style={{ margin: '5px 0 0', fontSize: 15 }}>
                      {activeVideo.clean_name || activeVideo.display_name}
                    </h3>
                  </div>
                  <button
                    className="btn btn-sm"
                    onClick={() => handleOpenExternal(activeVideo.id)}
                    title="Abrir vídeo no Player do Windows / VLC"
                  >
                    <ExternalLink size={13} /> Player Externo
                  </button>
                </div>

                {/* Auto-compatibility progress banner (.ts / .wmv / .avi / .mkv) */}
                {videoPrepStatus === 'preparing' && (
                  <div
                    className="dark-console"
                    style={{
                      minHeight: 260,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 10,
                      textAlign: 'center',
                    }}
                  >
                    <Loader2 size={28} style={{ color: 'var(--accent)' }} />
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: '#f8fafc' }}>{videoPrepMsg}</div>
                    <div style={{ width: 220, height: 7, background: '#1e293b', borderRadius: 99, overflow: 'hidden' }}>
                      <div
                        style={{
                          height: '100%',
                          width: `${Math.max(10, videoPrepPct)}%`,
                          background: 'var(--accent)',
                          transition: 'width 0.3s linear',
                        }}
                      />
                    </div>
                    <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
                      Vídeos .ts ficam prontos em ~1–2 segundos e ficam em cache para abrir instantaneamente depois!
                    </div>
                  </div>
                )}

                {videoPrepStatus === 'error' && (
                  <div
                    className="dark-console"
                    style={{
                      minHeight: 220,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 10,
                      textAlign: 'center',
                    }}
                  >
                    <AlertTriangle size={26} style={{ color: '#f59e0b' }} />
                    <div style={{ fontSize: 13, color: '#fda4af', maxWidth: 420 }}>{videoPrepMsg}</div>
                    <button className="btn btn-primary btn-sm" onClick={() => handleOpenExternal(activeVideo.id)}>
                      <ExternalLink size={14} /> Abrir no Player do Windows / VLC
                    </button>
                  </div>
                )}

                {videoPrepStatus === 'ready' && videoSrc && (
                  <>
                    <video
                      key={videoSrc}
                      ref={videoRef}
                      controls
                      preload="metadata"
                      style={{ width: '100%', maxHeight: isSideBySide ? 430 : 520, borderRadius: 10, background: '#000' }}
                      src={videoSrc}
                      onTimeUpdate={() => handleMediaTimeUpdate(videoRef.current)}
                      onError={() =>
                        setVideoPlaybackErr(
                          'O navegador não conseguiu decodificar o codec deste vídeo. Clique em "Player Externo" para assistir no VLC/Windows.'
                        )
                      }
                    />
                    {videoPlaybackErr && (
                      <div style={{ marginTop: 8, fontSize: 12, color: '#fda4af', display: 'flex', alignItems: 'center', gap: 8 }}>
                        <AlertTriangle size={14} /> {videoPlaybackErr}
                      </div>
                    )}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 10, alignItems: 'center' }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>Vel.:</span>
                      {[0.5, 0.75, 0.85, 1.0, 1.25].map((r) => (
                        <button
                          key={r}
                          className="btn btn-sm mono"
                          onClick={() => {
                            if (videoRef.current) videoRef.current.playbackRate = r;
                          }}
                        >
                          {Math.round(r * 100)}%
                        </button>
                      ))}
                      <button
                        className="btn btn-sm btn-blue"
                        onClick={() => setLoopA(videoRef.current?.currentTime ?? 0)}
                      >
                        A {loopA !== null ? `(${loopA.toFixed(1)}s)` : ''}
                      </button>
                      <button
                        className="btn btn-sm btn-blue"
                        onClick={() => setLoopB(videoRef.current?.currentTime ?? 0)}
                      >
                        B {loopB !== null ? `(${loopB.toFixed(1)}s)` : ''}
                      </button>
                      {(loopA !== null || loopB !== null) && (
                        <button className="btn btn-sm btn-rose" onClick={() => { setLoopA(null); setLoopB(null); }}>
                          Limpar
                        </button>
                      )}
                    </div>
                  </>
                )}

                {/* Paired Backing Track bar right under the video! */}
                {activeLessonAudio && (
                  <div className="card-subtle" style={{ marginTop: 12, padding: '8px 10px' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                      <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--purple)' }}>
                        🎵 Backing Track da Aula: {activeLessonAudio.clean_name || activeLessonAudio.display_name}
                      </span>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {[0.75, 0.85, 1.0].map((s) => (
                          <button
                            key={s}
                            className="btn btn-sm mono"
                            style={{ padding: '2px 6px', fontSize: 10.5 }}
                            onClick={() => {
                              if (lessonAudioRef.current) lessonAudioRef.current.playbackRate = s;
                            }}
                          >
                            {Math.round(s * 100)}%
                          </button>
                        ))}
                      </div>
                    </div>
                    <audio
                      key={activeLessonAudio.id}
                      ref={lessonAudioRef}
                      controls
                      style={{ width: '100%', height: 32 }}
                      src={`/api/media/${activeLessonAudio.id}`}
                    />
                  </div>
                )}
              </div>
            )}

            {isSideBySide && showVideoPane && showDocPane && (
              <div
                className="ws-resizer"
                onMouseDown={startSplitDrag}
                title="Arraste para redimensionar Vídeo × Material"
                style={{ alignSelf: 'stretch', minHeight: 360 }}
              >
                |||
              </div>
            )}

            {/* COMPANION MATERIAL PANE (PDF / CONVERTED TAB / GP / IMAGE) */}
            {showDocPane && (
              <div className="card" style={{ padding: 14 }}>
                {/* Companion Picker Dropdown (switch PDFs without pausing video!) */}
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: '1 1 200px', minWidth: 0 }}>
                    <span className="pill pill-blue">{activeDoc ? activeDoc.media_type.toUpperCase() : 'MATERIAL'}</span>
                    <select
                      className="select"
                      style={{ flex: 1, minWidth: 150 }}
                      value={activeDoc?.id ?? ''}
                      onChange={(e) => {
                        const id = Number(e.target.value);
                        setActiveDoc(allCourseFiles.map.get(id) ?? null);
                      }}
                    >
                      <option value="">Selecionar PDF / TAB do curso...</option>
                      {allCourseFiles.docs.map((d) => (
                        <option key={d.id} value={d.id}>
                          [{d.module_name}] {d.clean_name || d.display_name} {d.converted_tab_id ? '★ TAB' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* PDF Actions: Convert PDF -> Interactive TAB! */}
                  {activeDoc?.media_type === 'pdf' && (
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      {activeConvertedTab && (
                        <button
                          className={`btn btn-sm ${docViewMode === 'tab' ? 'btn-emerald' : ''}`}
                          onClick={() => setDocViewMode((m) => (m === 'pdf' ? 'tab' : 'pdf'))}
                        >
                          {docViewMode === 'tab' ? 'Ver PDF Original' : 'Ver TAB Interativa'}
                        </button>
                      )}
                      <button
                        className="btn btn-sm btn-primary"
                        onClick={() => {
                          setConverterTargetPdf(activeDoc);
                          setConverterOpen(true);
                        }}
                        title="Converter esta tablatura em PDF para TAB Interativa + .GP5 com bends, tremolo e alavanca"
                      >
                        <Sparkles size={13} /> {activeConvertedTab ? 'Re-converter / Editar' : 'Converter PDF → TAB'}
                      </button>
                    </div>
                  )}

                  {(activeDoc?.media_type === 'gp' || (activeDoc && /\.(gp|gp3|gp4|gp5|gpx|xml|musicxml|mxl|mid|midi)$/i.test(activeDoc.ext || activeDoc.display_name))) && (
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      {onOpenInDissector && (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => onOpenInDissector(activeDoc)}
                          title="Abrir este arquivo direto no Destrinchador Harmônico com Raio-X nota a nota"
                        >
                          <Sparkles size={13} /> Destrinchar no Estúdio
                        </button>
                      )}
                      <button
                        className="btn btn-sm btn-emerald"
                        onClick={() =>
                          onOpenTabInStudio({
                            title: activeDoc.clean_name || activeDoc.display_name,
                            bpm: 100,
                            rootPc: 0,
                            gpUrl: `/api/media/${activeDoc.id}`,
                            gpMediaId: activeDoc.id,
                            gpLocalPath: activeDoc.full_path,
                          })
                        }
                      >
                        AlphaTab
                      </button>
                      <button className="btn btn-sm btn-blue" onClick={() => onOpenLocalGP8(activeDoc.id, activeDoc.full_path)}>
                        GP8
                      </button>
                    </div>
                  )}
                </div>

                {!activeDoc ? (
                  <div className="card-subtle" style={{ textAlign: 'center', padding: 32, color: 'var(--text-muted)', fontSize: 12.5 }}>
                    Esta aula não possui PDF vinculado automaticamente. Escolha qualquer apostila ou tab no seletor acima para estudar junto com o vídeo!
                  </div>
                ) : activeDoc.media_type === 'pdf' ? (
                  docViewMode === 'tab' && activeConvertedTab ? (
                    <div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--emerald)' }}>
                          TAB Interativa ({activeConvertedTab.bpm} BPM • {activeConvertedTab.tuning})
                        </span>
                        <div style={{ display: 'flex', gap: 5 }}>
                          <button className="btn btn-sm btn-primary" onClick={() => openConvertedInStudio(activeConvertedTab)}>
                            Abrir no Estúdio (Ouvir + Braço)
                          </button>
                          {activeConvertedTab.gp5_path && (
                            <button className="btn btn-sm btn-blue" onClick={() => onOpenLocalGP8(undefined, activeConvertedTab.gp5_path)}>
                              Abrir no GP8 (.gp5)
                            </button>
                          )}
                        </div>
                      </div>
                      <div
                        style={{
                          background: '#ffffff',
                          color: '#0f172a',
                          borderRadius: 10,
                          padding: 10,
                          maxHeight: isSideBySide ? 560 : 620,
                          overflowY: 'auto',
                        }}
                      >
                        <div ref={inlineAlphaRef} />
                      </div>
                    </div>
                  ) : (
                    <iframe
                      key={activeDoc.id}
                      title={activeDoc.display_name}
                      src={`/api/media/${activeDoc.id}#view=FitH`}
                      style={{
                        width: '100%',
                        height: isSideBySide ? 580 : 640,
                        border: '1px solid var(--border)',
                        borderRadius: 10,
                        background: '#fff',
                      }}
                    />
                  )
                ) : activeDoc.media_type === 'image' ? (
                  <img
                    alt={activeDoc.display_name}
                    src={`/api/media/${activeDoc.id}`}
                    style={{ maxWidth: '100%', borderRadius: 10 }}
                  />
                ) : (
                  <div className="card-subtle" style={{ textAlign: 'center', padding: 24, fontSize: 12.5 }}>
                    Arquivo Guitar Pro pronto: clique em <strong>AlphaTab</strong> ou <strong>GP8</strong> acima.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* PDF-to-TAB Converter Modal */}
        <PdfTabConverterModal
          open={converterOpen}
          onClose={() => setConverterOpen(false)}
          sourceMedia={converterTargetPdf}
          onConverted={handleConvertedTabSaved}
          onOpenInStudio={openConvertedInStudio}
          onOpenGP8={(p) => onOpenLocalGP8(undefined, p)}
          onNotify={onNotify}
        />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="pill pill-accent">
            <FolderOpen size={12} /> MEU ACERVO LOCAL &amp; DRIVE ({courses.length} CURSOS)
          </span>
          {onOpenBackingStudio && (
            <button type="button" className="btn btn-sm btn-blue" onClick={onOpenBackingStudio}>
              <Music size={13} /> Ir p/ Backing Tracks &amp; Stems →
            </button>
          )}
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            className={`btn btn-sm ${foldersOpen ? 'btn-blue' : ''}`}
            onClick={() => setFoldersOpen((v) => !v)}
            title="Ver e adicionar pastas do PC ou Google Drive"
          >
            <FolderPlus size={14} /> Pastas &amp; Drive ({syncFolders.length})
          </button>
          <button className="btn btn-sm" onClick={handleImportLegacyProgress} title="Importar aulas concluídas e prática do app anterior">
            <Download size={14} /> Importar Progresso Antigo
          </button>
          <button className="btn btn-sm btn-primary" onClick={handleScan} disabled={scanning}>
            <RefreshCw size={14} /> {scanning ? 'Sincronizando...' : 'Sincronizar Pastas'}
          </button>
        </div>
      </div>

      {/* Collapsible Drive / Local Sync Folder Manager */}
      {foldersOpen && (
        <div className="card" style={{ borderColor: 'var(--border-strong)', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
            <div>
              <span className="pill pill-blue">PASTAS VINCULADAS (AUTO-SYNC AO INICIAR + BOTÃO MANUAL)</span>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                Sempre que acrescentar um curso novo no Drive ou PC, o app sincroniza ao abrir ou na hora clicando em <strong>Sincronizar Pastas</strong>.
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {syncFolders.map((fld) => (
              <div
                key={fld.id}
                className="card-subtle"
                style={{ padding: '7px 10px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
              >
                <div style={{ minWidth: 0, flex: '1 1 280px' }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span>{fld.label}</span>
                    <span className={`pill ${fld.exists ? 'pill-emerald' : ''}`} style={{ fontSize: 9.5, padding: '1px 6px' }}>
                      {fld.exists ? 'Online' : 'Offline'}
                    </span>
                  </div>
                  <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {fld.path}
                  </div>
                </div>
                <button className="btn btn-sm btn-rose" style={{ padding: '4px 6px' }} onClick={() => handleRemoveSyncFolder(fld.id)} title="Desvincular pasta">
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', paddingTop: 6, borderTop: '1px solid var(--border)' }}>
            <input
              className="input"
              style={{ flex: '1 1 160px' }}
              value={newFolderLabel}
              onChange={(e) => setNewFolderLabel(e.target.value)}
              placeholder="Nome (ex.: Cursos Novos Drive)"
            />
            <input
              className="input mono"
              style={{ flex: '2 1 280px' }}
              value={newFolderPath}
              onChange={(e) => setNewFolderPath(e.target.value)}
              placeholder="Caminho da pasta (ex.: G:\Meu Drive\Estudos Música)"
            />
            <select className="select" value={newFolderType} onChange={(e) => setNewFolderType(e.target.value)}>
              <option value="gdrive">Google Drive</option>
              <option value="local">Pasta Local PC</option>
              <option value="converted">Tabs / Apostilas</option>
            </select>
            <button className="btn btn-sm btn-emerald" disabled={scanning} onClick={handleAddSyncFolder}>
              <FolderPlus size={13} /> Adicionar &amp; Sincronizar
            </button>
          </div>
        </div>
      )}

      {/* Filter bar */}
      <div className="card" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <input
          className="input"
          style={{ flex: 1, minWidth: 220 }}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar curso ou professor (Leandro Esteves, Kiko, Paul Gilbert, Edu Ardanuy...)"
        />
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          {([
            ['all', 'Todos'],
            ['local', 'Desktop Local'],
            ['drive', 'Google Drive'],
            ['converted', 'Tabs & Apostilas'],
          ] as const).map(([f, lbl]) => (
            <button
              key={f}
              className={`btn btn-sm ${sourceFilter === f ? 'btn-primary' : ''}`}
              onClick={() => setSourceFilter(f)}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* Courses grid */}
      {loading ? (
        <div className="card" style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 30 }}>
          Carregando acervo...
        </div>
      ) : filteredCourses.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 30 }}>
          <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>Nenhum curso indexado ainda.</div>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 12 }}>
            Clique em <strong>Sincronizar Pastas</strong> acima para indexar sua pasta <code>Estudo Guitarra</code> e o Google Drive.
          </div>
          <button className="btn btn-primary btn-sm" onClick={handleScan}>
            <RefreshCw size={14} /> Sincronizar Agora
          </button>
        </div>
      ) : (
        <div className="grid-auto">
          {filteredCourses.map((c) => (
            <div
              key={c.id}
              className="card"
              style={{ cursor: 'pointer', padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}
              onClick={() => openCourse(c.id)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span className="pill pill-accent">{c.source_type === 'drive_plus' ? 'Drive Plus' : c.source_type === 'gdrive' ? 'Drive' : c.source_type === 'converted' ? 'Apostilas' : 'Local'}</span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{c.category}</span>
              </div>
              <div style={{ fontSize: 14, fontWeight: 800, lineHeight: 1.25 }}>{c.title}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{c.instructor || 'Acervo Pessoal'}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 'auto' }}>
                {c.video_count > 0 && <span className="pill">{c.video_count} vídeos</span>}
                {c.gp_count > 0 && <span className="pill pill-blue">{c.gp_count} GP</span>}
                {c.pdf_count > 0 && <span className="pill pill-purple">{c.pdf_count} PDFs</span>}
                {c.audio_count > 0 && <span className="pill pill-emerald">{c.audio_count} áudios</span>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
