// ============================================================================
// ARTGUITAR v5 — Pillar 3: Acervo & Prática Workspace
// Clean 204px Left Sidebar organizing all secondary power tools without clutter:
//   - Meu Acervo (72 Local/GDrive Courses + Resizable Synner Split-View + 1-click Destrinchar)
//   - Banda, Stems & Looper
//   - Treino Plugado (Maestro 5ms & Timing Highway)
//   - Sessão & Repertório (Dashboard Hoje + Evolution Diary)
//   - Academia & Lick Lab (Courses + 52 Master Licks + DNA Mutator)
// ============================================================================

import React, { useState } from 'react';
import { FolderOpen, Disc3, Mic, Flame, GraduationCap, Dna } from 'lucide-react';
import type { MediaFileItem, ProgressEntry, StudioScorePayload } from '../../api/client';
import { mod12, type PitchClass, type StudyBeat } from '../../theory';
import { droneEngine, type DroneFlavor } from '../../audio/droneEngine';
import { useStudioStore, type LibrarySectionId } from '../../store/useStudioStore';
import type { EvaluateTargetPayload } from '../practice/PerformanceEvaluatorModal';
import { DashboardView } from '../dashboard/DashboardView';
import { LibraryView } from './LibraryView';
import { StudioBandWorkspace } from '../studioBand/StudioBandWorkspace';
import { PluggedWorkspace } from '../plugged/PluggedWorkspace';
import { AcademyView } from '../academy/AcademyView';
import { LickEngineeringView } from '../lickLab/LickEngineeringView';

export interface LibraryPracticeWorkspaceProps {
  progressMap: ReadonlyMap<string, ProgressEntry>;
  dashboardRefreshKey: number;
  totalCoursesCount?: number;
  onToggleComplete: (itemKey: string, itemType: string, completed: boolean, bestBpm?: number) => void;
  onExportGP8: (title: string, bpm: number, beats: StudyBeat[]) => void;
  onOpenLocalGP8: (mediaId?: number, fullPath?: string) => void;
  onLaunchEvaluator: (target: EvaluateTargetPayload) => void;
  onOpenDiagnostic: () => void;
  onRefreshStatus: () => void;
  onNotify: (msg: string) => void;
}

export const LibraryPracticeWorkspace: React.FC<LibraryPracticeWorkspaceProps> = ({
  progressMap,
  dashboardRefreshKey,
  totalCoursesCount,
  onToggleComplete,
  onExportGP8,
  onOpenLocalGP8,
  onLaunchEvaluator,
  onOpenDiagnostic,
  onRefreshStatus,
  onNotify,
}) => {
  const section = useStudioStore((s) => s.librarySection);
  const activeSpace = useStudioStore((s) => s.activeSpace);
  const setSection = useStudioStore((s) => s.setLibrarySection);
  const selectedCourseId = useStudioStore((s) => s.libraryCourseId);
  const openFretboard = useStudioStore((s) => s.openFretboard);
  const openTabStudio = useStudioStore((s) => s.openTabStudio);
  const openPlugged = useStudioStore((s) => s.openPlugged);
  const openMediaInDissector = useStudioStore((s) => s.openMediaInDissector);
  const setActiveSpace = useStudioStore((s) => s.setActiveSpace);
  const setDroneState = useStudioStore((s) => s.setDroneState);

  const effectiveSection: LibrarySectionId =
    activeSpace === 'today'
      ? 'repertoire'
      : activeSpace === 'studio_band'
      ? 'band'
      : activeSpace === 'plugged'
      ? 'plugged'
      : section;

  const chooseSection = (id: LibrarySectionId) => {
    setSection(id);
    if (activeSpace !== 'school') setActiveSpace('school');
  };

  const [academySubMode, setAcademySubMode] = useState<'courses' | 'licklab'>('courses');

  const handleOpenInDissector = (media: MediaFileItem) => {
    openMediaInDissector({
      mediaId: media.id,
      filename: media.display_name || media.clean_name || 'solo.gp',
      title: media.clean_name || media.display_name,
    });
    onNotify(`Abrindo "${media.clean_name || media.display_name}" no Destrinchador...`);
  };

  const handleSendToStudio = (sc: StudioScorePayload) => {
    openTabStudio(sc);
    setSection('band');
    onNotify(`Carregado no Estúdio: ${sc.title}`);
  };

  const navItems: { id: LibrarySectionId; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: 'courses', label: 'Meu Acervo', icon: <FolderOpen size={14} />, count: totalCoursesCount },
    { id: 'band', label: 'Banda & Stems', icon: <Disc3 size={14} /> },
    { id: 'plugged', label: 'Treino Plugado', icon: <Mic size={14} /> },
    { id: 'repertoire', label: 'Sessão & Repertório', icon: <Flame size={14} /> },
    { id: 'academy', label: 'Academia & Lick Lab', icon: <GraduationCap size={14} /> },
  ];

  return (
    <div className="ws-split-library">
      {/* Left 204px Sidebar */}
      <aside
        style={{
          borderRight: '1px solid var(--border-subtle)',
          background: 'rgba(13, 19, 29, 0.72)',
          padding: '10px 8px',
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
          overflowY: 'auto',
        }}
        aria-label="Seções de Acervo e Prática"
      >
        <div className="mono" style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--text-dim)', padding: '2px 8px 6px', letterSpacing: '0.06em' }}>
          ACERVO &amp; PRÁTICA
        </div>
        {navItems.map((it) => (
          <button
            key={it.id}
            type="button"
            className={`ws-sidebar-btn ${effectiveSection === it.id ? 'active' : ''}`}
            onClick={() => chooseSection(it.id)}
          >
            {it.icon}
            <span style={{ flex: 1, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {it.label}
            </span>
            {it.count !== undefined && (
              <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>{it.count}</span>
            )}
          </button>
        ))}
      </aside>

      {/* Right Main Area */}
      <div className="ws-pane-scroll" style={{ padding: '12px 16px' }}>
        {effectiveSection === 'courses' && (
          <LibraryView
            initialCourseId={selectedCourseId}
            onOpenTabInStudio={handleSendToStudio}
            onOpenLocalGP8={onOpenLocalGP8}
            onOpenInDissector={handleOpenInDissector}
            onOpenBackingStudio={() => chooseSection('band')}
            onNotify={onNotify}
            onRefreshStatus={onRefreshStatus}
          />
        )}

        {effectiveSection === 'band' && (
          <StudioBandWorkspace
            onExportGP8={onExportGP8}
            onOpenLocalGP8={onOpenLocalGP8}
            onNotify={onNotify}
          />
        )}

        {effectiveSection === 'plugged' && (
          <PluggedWorkspace
            refreshKey={dashboardRefreshKey}
            onLaunchEvaluator={onLaunchEvaluator}
            onSendToStudio={handleSendToStudio}
            onNotify={onNotify}
          />
        )}

        {effectiveSection === 'repertoire' && (
          <DashboardView
            refreshKey={dashboardRefreshKey}
            onNavigate={(tab) => setActiveSpace(tab)}
            onLaunchEvaluator={onLaunchEvaluator}
            onOpenFretboard={(rpc, scId, subTab, opts) => {
              openFretboard({ rootPc: rpc, scaleId: scId, subTab: subTab ?? 'scales' });
              if (opts?.enableDrone) {
                const cleanPc = mod12(rpc);
                const flav: DroneFlavor = opts.droneFlavor ?? 'minor';
                setDroneState({ on: true, root: cleanPc, flavor: flav });
                droneEngine.start(cleanPc, flav);
              }
            }}
            onOpenLibraryCourse={() => chooseSection('courses')}
            onOpenPractice={(ptab, tTarget) => openPlugged(ptab ?? 'reflex', tTarget)}
            onOpenDiagnostic={onOpenDiagnostic}
            onNotify={onNotify}
          />
        )}

        {effectiveSection === 'academy' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`btn btn-sm ${academySubMode === 'courses' ? 'btn-primary' : ''}`}
                onClick={() => setAcademySubMode('courses')}
              >
                <GraduationCap size={13} /> Cursos &amp; Teoria Academia
              </button>
              <button
                type="button"
                className={`btn btn-sm ${academySubMode === 'licklab' ? 'btn-primary' : ''}`}
                onClick={() => setAcademySubMode('licklab')}
              >
                <Dna size={13} /> Lick Lab &amp; 52 Mestres
              </button>
            </div>

            {academySubMode === 'courses' ? (
              <AcademyView
                progressMap={progressMap}
                onToggleComplete={onToggleComplete}
                onOpenInFretboard={(rpc: PitchClass, scId: string) =>
                  openFretboard({ rootPc: rpc, scaleId: scId, subTab: 'scales' })
                }
                onSendToStudio={handleSendToStudio}
                onExportGP8={onExportGP8}
                onLaunchEvaluator={onLaunchEvaluator}
                onOpenLickLab={() => setAcademySubMode('licklab')}
              />
            ) : (
              <LickEngineeringView
                onSendToStudio={handleSendToStudio}
                onExportGP8={onExportGP8}
                onLaunchEvaluator={onLaunchEvaluator}
                onNotify={onNotify}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};
