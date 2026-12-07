// ============================================================================
// ARTGUITAR v4.0 — Space 5: Escola & Acervo
// Unified Learning Hub:
//   1. Academia ArtGuitar (Courses + Applied Theory)
//   2. Lick Lab & Enclosures (Single Authoritative Home for 52 Licks + Mutator)
//   3. Meu Acervo (72 Local/Drive Courses Split-View Video + PDF + GP)
// ============================================================================

import React from 'react';
import { GraduationCap, Dna, FolderOpen } from 'lucide-react';
import type { ProgressEntry, StudioScorePayload } from '../../api/client';
import type { PitchClass, StudyBeat } from '../../theory';
import { useStudioStore } from '../../store/useStudioStore';
import { AcademyView } from '../academy/AcademyView';
import { LickEngineeringView } from '../lickLab/LickEngineeringView';
import { LibraryView } from '../library/LibraryView';

export interface SchoolWorkspaceProps {
  progressMap: ReadonlyMap<string, ProgressEntry>;
  onToggleComplete: (itemKey: string, itemType: string, completed: boolean, bestBpm?: number) => void;
  onExportGP8: (title: string, bpm: number, beats: StudyBeat[]) => void;
  onOpenLocalGP8: (mediaId?: number, fullPath?: string) => void;
  onRefreshStatus: () => void;
  onNotify: (msg: string) => void;
  totalCoursesCount?: number;
}

export const SchoolWorkspace: React.FC<SchoolWorkspaceProps> = ({
  progressMap,
  onToggleComplete,
  onExportGP8,
  onOpenLocalGP8,
  onRefreshStatus,
  onNotify,
  totalCoursesCount,
}) => {
  const schoolSubTab = useStudioStore((s) => s.schoolSubTab);
  const setSchoolSubTab = useStudioStore((s) => s.setSchoolSubTab);
  const libraryCourseId = useStudioStore((s) => s.libraryCourseId);
  const openFretboard = useStudioStore((s) => s.openFretboard);
  const openTabStudio = useStudioStore((s) => s.openTabStudio);
  const openStudioBand = useStudioStore((s) => s.openStudioBand);
  const setEvalTarget = useStudioStore((s) => s.setEvalTarget);

  const handleSendToStudio = (score: StudioScorePayload) => {
    openTabStudio(score);
    onNotify(`Carregado no Estúdio TAB: ${score.title}`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="mode-tabs">
        <button
          type="button"
          className={`mode-tab ${schoolSubTab === 'academy' ? 'active' : ''}`}
          onClick={() => setSchoolSubTab('academy')}
        >
          <GraduationCap size={14} /> 1. Academia &amp; Teoria Aplicada
        </button>
        <button
          type="button"
          className={`mode-tab ${schoolSubTab === 'licklab' ? 'active' : ''}`}
          onClick={() => setSchoolSubTab('licklab')}
        >
          <Dna size={14} /> 2. Lick Lab &amp; Enclosures
        </button>
        <button
          type="button"
          className={`mode-tab ${schoolSubTab === 'library' ? 'active' : ''}`}
          onClick={() => setSchoolSubTab('library')}
        >
          <FolderOpen size={14} /> 3. Meu Acervo ({totalCoursesCount ?? 72} Cursos)
        </button>
      </div>

      {schoolSubTab === 'academy' && (
        <AcademyView
          progressMap={progressMap}
          onToggleComplete={onToggleComplete}
          onOpenInFretboard={(rpc: PitchClass, scId: string) =>
            openFretboard({ rootPc: rpc, scaleId: scId, subTab: 'scales' })
          }
          onSendToStudio={handleSendToStudio}
          onExportGP8={onExportGP8}
          onLaunchEvaluator={(t) => setEvalTarget(t)}
          onOpenLickLab={() => setSchoolSubTab('licklab')}
        />
      )}

      {schoolSubTab === 'licklab' && (
        <LickEngineeringView
          onSendToStudio={handleSendToStudio}
          onExportGP8={onExportGP8}
          onLaunchEvaluator={(t) => setEvalTarget(t)}
          onNotify={onNotify}
        />
      )}

      {schoolSubTab === 'library' && (
        <LibraryView
          onOpenTabInStudio={handleSendToStudio}
          onOpenLocalGP8={onOpenLocalGP8}
          onNotify={onNotify}
          onRefreshStatus={onRefreshStatus}
          initialCourseId={libraryCourseId}
          onOpenBackingStudio={() => openStudioBand({ subTab: 'backing' })}
        />
      )}
    </div>
  );
};
