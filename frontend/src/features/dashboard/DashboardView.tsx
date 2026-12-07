// ============================================================================
// ARTGUITAR v4.0 — Space 1: Hoje (Single-Screen Conservatory Cockpit)
//   - 3 Clean Sub-Tabs:
//       1. Sessão do Dia (4 Interleaved Blocks + 6-Pillar Radar + Compact Daily
//          Challenge + Maestro Coach + Take Sparkline + 10-Stage Archive Links)
//       2. Provas de Faixa (3-Gate Certification Exam Matrix)
//       3. Diário de Evolução (Dia 1 vs. Dia 30 Takes)
//   - Zero static JSON bloat in initial chunk (academyData loaded lazily!)
// ============================================================================

import React, { useEffect, useState } from 'react';
import {
  Compass,
  Dna,
  GraduationCap,
  FileMusic,
  FolderOpen,
  Flame,
  Clock,
  Activity,
  Sparkles,
  Bookmark,
  ArrowRight,
  Mic,
  TrendingUp,
  CheckCircle2,
  Circle,
  Sliders,
  Repeat,
  Play,
  BookOpen,
  Headphones,
  Music2,
  ChevronDown,
  ChevronUp,
  Award,
  Video,
} from 'lucide-react';
import {
  apiClient,
  type ConservatoryPillarId,
  type ConservatoryRadar,
  type ConservatoryStage,
  type DashboardTelemetry,
  type GuidedSession,
  type GuidedSessionBlock,
  type MainTabId,
} from '../../api/client';
import { CALIBRATION_EXERCISES } from '../../audio/performanceEvaluator';
import {
  EXERCISE_PATTERNS,
  generateStageMechanicEtude,
  mod12,
  type ChordQualityId,
  type ExercisePatternId,
  type PitchClass,
} from '../../theory';
import type { DroneFlavor } from '../../audio/droneEngine';
import type { EvaluateTargetPayload } from '../practice/PerformanceEvaluatorModal';
import type { DrillMode, GuitarTrainerTarget } from '../practice/GuitarTrainerPanel';
import { useStudioStore, type TodaySubTab } from '../../store/useStudioStore';
import { DailyChallengeCard } from './DailyChallengeCard';
import { StageExamModal } from './StageExamModal';
import { EvolutionDiaryPanel } from './EvolutionDiaryPanel';

const TOTAL_ACADEMY_LESSONS = 154;

interface DashboardViewProps {
  onNavigate: (tab: MainTabId) => void;
  onLaunchEvaluator: (target: EvaluateTargetPayload) => void;
  onOpenFretboard: (
    rootPc: number,
    scaleId: string,
    subTab?: 'scales' | 'arpeggios' | 'harmony' | 'theory',
    opts?: {
      trackKey?: string | null;
      loopA?: number | null;
      loopB?: number | null;
      speed?: number | null;
      enableDrone?: boolean;
      droneFlavor?: DroneFlavor;
    }
  ) => void;
  onOpenLibraryCourse?: (courseId: number) => void;
  onOpenPractice?: (tab?: 'arena' | 'metrics' | 'maestro' | 'solo' | 'reflex' | 'bends' | 'tuner', trainerTarget?: GuitarTrainerTarget) => void;
  onOpenDiagnostic?: () => void;
  onNotify?: (msg: string) => void;
  refreshKey?: number;
}

const CONSERVATORY_AXES: { key: ConservatoryPillarId; label: string }[] = [
  { key: 'fretboard', label: 'Braço & CAGED' },
  { key: 'triads', label: 'Tríades & Acordes' },
  { key: 'rhythm', label: 'Ritmo & Groove' },
  { key: 'technique', label: 'Técnica & Biom.' },
  { key: 'theory', label: 'Teoria & Harmonia' },
  { key: 'ear', label: 'Ouvido & Impr.' },
];

const DEFAULT_CONSERVATORY_RADAR: ConservatoryRadar = {
  fretboard: 45,
  triads: 45,
  rhythm: 45,
  technique: 45,
  theory: 45,
  ear: 45,
};

const MasteryRadarSvg: React.FC<{ radar: ConservatoryRadar }> = ({ radar }) => {
  const cx = 148;
  const cy = 130;
  const maxR = 82;

  const pointFor = (idx: number, ratio: number) => {
    const angle = -Math.PI / 2 + (idx * Math.PI * 2) / 6;
    return [cx + Math.cos(angle) * maxR * ratio, cy + Math.sin(angle) * maxR * ratio] as const;
  };

  const polyPoints = CONSERVATORY_AXES.map((ax, i) => {
    const val = Math.max(8, Math.min(100, radar[ax.key] || 15)) / 100;
    const [x, y] = pointFor(i, val);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');

  return (
    <svg viewBox="0 0 296 260" style={{ width: '100%', maxWidth: 290, height: 'auto', display: 'block', margin: '0 auto' }}>
      {[0.25, 0.5, 0.75, 1].map((ring) => {
        const pts = CONSERVATORY_AXES.map((_, i) => {
          const [x, y] = pointFor(i, ring);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        }).join(' ');
        return (
          <polygon
            key={ring}
            points={pts}
            fill="none"
            stroke="var(--border-hover)"
            strokeWidth={ring === 1 ? 1.2 : 0.8}
          />
        );
      })}

      {CONSERVATORY_AXES.map((ax, i) => {
        const [ex, ey] = pointFor(i, 1);
        const [lx, ly] = pointFor(i, 1.26);
        const val = radar[ax.key] || 0;
        return (
          <g key={ax.key}>
            <line x1={cx} y1={cy} x2={ex} y2={ey} stroke="var(--border)" strokeWidth={1} />
            <text
              x={lx}
              y={ly}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize="9.2"
              fontWeight="700"
              fill="var(--text-muted)"
            >
              {ax.label}
            </text>
            <text
              x={lx}
              y={ly + 11}
              textAnchor="middle"
              fontSize="9.5"
              fontWeight="800"
              fill="var(--accent)"
              fontFamily="JetBrains Mono, monospace"
            >
              {val}%
            </text>
          </g>
        );
      })}

      <polygon
        points={polyPoints}
        fill="color-mix(in srgb, var(--accent) 24%, transparent)"
        stroke="var(--accent)"
        strokeWidth={2.2}
      />

      {CONSERVATORY_AXES.map((ax, i) => {
        const val = Math.max(8, Math.min(100, radar[ax.key] || 15)) / 100;
        const [x, y] = pointFor(i, val);
        return <circle key={ax.key} cx={x} cy={y} r={3.6} fill="var(--emerald)" stroke="var(--bg-card)" strokeWidth={1.5} />;
      })}
    </svg>
  );
};

async function findLessonTargetByIdLazy(lessonId?: string, fallbackBpm = 80): Promise<EvaluateTargetPayload> {
  if (lessonId) {
    try {
      const { SYNNER_COURSES } = await import('../../data/academyData');
      for (const c of SYNNER_COURSES) {
        for (const u of c.units) {
          const found = u.lessons.find((l) => l.id === lessonId);
          if (found && found.beats?.length) {
            const lessonBpm = Array.isArray(found.bpm) ? found.bpm[0] : Number(found.bpm || fallbackBpm);
            return {
              itemKey: `synner_lesson:${found.id}`,
              title: found.title,
              category: 'lesson',
              bpm: lessonBpm || fallbackBpm,
              beats: found.beats,
            };
          }
        }
      }
    } catch {}
  }
  const cal = CALIBRATION_EXERCISES[1] ?? CALIBRATION_EXERCISES[0];
  return {
    itemKey: `cal:${cal.id}`,
    title: cal.title,
    category: 'custom',
    bpm: fallbackBpm || cal.bpm,
    beats: cal.beats,
  };
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onLaunchEvaluator,
  onOpenFretboard,
  onOpenLibraryCourse,
  onOpenPractice,
  onOpenDiagnostic,
  onNotify,
  refreshKey = 0,
}) => {
  const todaySubTab = useStudioStore((s) => s.todaySubTab);
  const setTodaySubTab = useStudioStore((s) => s.setTodaySubTab);
  const openStudioBand = useStudioStore((s) => s.openStudioBand);
  const openLickLab = useStudioStore((s) => s.openLickLab);

  const [data, setData] = useState<DashboardTelemetry | null>(null);
  const [stages, setStages] = useState<ConservatoryStage[]>([]);
  const [busyBlockId, setBusyBlockId] = useState<string>('');
  const [selectedPattern, setSelectedPattern] = useState<ExercisePatternId | 'auto'>('auto');
  const [challengeOpen, setChallengeOpen] = useState<boolean>(false);
  const [examModalOpen, setExamModalOpen] = useState<boolean>(false);
  const [examStageOverride, setExamStageOverride] = useState<ConservatoryStage | null>(null);

  const loadAll = async () => {
    const [dashRes, curRes] = await Promise.all([
      apiClient.getDashboard(),
      apiClient.getAcademyCurriculum(),
    ]);
    if (dashRes?.ok) setData(dashRes);
    if (curRes?.ok && curRes.stages) setStages(curRes.stages);
  };

  useEffect(() => {
    loadAll();
  }, [refreshKey]);

  const radar: ConservatoryRadar = data?.conservatory_radar ?? DEFAULT_CONSERVATORY_RADAR;
  const session: GuidedSession | null = data?.today_session ?? null;
  const profile = data?.profile ?? null;

  const kpis = data?.kpis ?? {
    completed_lessons: 0,
    total_takes: 0,
    avg_score: 0,
    avg_offset_ms: 0,
    tendency: 'tight' as const,
    peak_bpm: 0,
    week_minutes: 0,
    streak_days: 0,
    user_licks_count: 0,
    saved_progressions: 0,
    converted_tabs: 0,
  };

  const defaultCal = CALIBRATION_EXERCISES[1];
  const activeStage = stages.find((s) => s.status === 'active') ?? stages[0] ?? null;

  const handleToggleBlock = async (blk: GuidedSessionBlock) => {
    if (!session) return;
    setBusyBlockId(blk.id);
    const res = await apiClient.completeAcademyBlock({
      session_number: session.session_number,
      block_id: blk.id,
      completed: !blk.completed,
    });
    setBusyBlockId('');
    if (res?.ok) {
      if (res.advanced) {
        onNotify?.(
          `Sessão #${res.completed_session_number} concluída! Avançou para Sessão #${res.session?.session_number} (${res.session?.root_label}).`
        );
      }
      await loadAll();
    }
  };

  const handleLaunchBlock = async (blk: GuidedSessionBlock, patternOverride?: ExercisePatternId) => {
    const p = blk.action_payload || {};
    if (blk.action_type === 'open_maestro') {
      const targetBpm = typeof p.target_bpm === 'number' ? p.target_bpm : 100;
      const rpc = mod12(typeof p.root_pc === 'number' ? p.root_pc : session?.root_pc ?? 9);
      const stageId = typeof p.stage_id === 'number' ? p.stage_id : session?.stage_id ?? 1;
      const scaleId = typeof p.scale_id === 'string' ? p.scale_id : activeStage?.scale_id ?? 'minor';
      const sessNum = typeof p.session_number === 'number' ? p.session_number : session?.session_number ?? 1;
      const effPattern = patternOverride ?? (selectedPattern !== 'auto' ? selectedPattern : undefined);

      if (!effPattern && p.srs_active && typeof p.item_key === 'string' && p.item_key.startsWith('synner_lesson:')) {
        const srsLesson = await findLessonTargetByIdLazy(p.item_key.replace('synner_lesson:', ''), targetBpm);
        onLaunchEvaluator(srsLesson);
        return;
      }

      const etude = generateStageMechanicEtude({
        stageId,
        rootPc: rpc,
        scaleId,
        targetBpm,
        sessionNumber: sessNum,
        patternOverride: effPattern,
      });
      onLaunchEvaluator({
        itemKey: etude.itemKey,
        title: etude.title,
        category: 'custom',
        bpm: etude.bpm,
        beats: etude.beats,
      });
      return;
    }
    if (blk.action_type === 'open_fretboard') {
      const rpc = typeof p.root_pc === 'number' ? p.root_pc : session?.root_pc ?? 0;
      const scId = typeof p.scale_id === 'string' ? p.scale_id : 'major';
      const rawSub = typeof p.sub_tab === 'string' ? p.sub_tab : 'scales';
      const subTab = rawSub === 'arpeggios' ? 'arpeggios' : rawSub === 'chords' || rawSub === 'modal' || rawSub === 'circle' ? 'harmony' : 'scales';
      const droneFlavor = (typeof p.drone_flavor === 'string' ? p.drone_flavor : 'minor') as DroneFlavor;
      const enableDrone = p.enable_drone !== false;
      onOpenFretboard(rpc, scId, subTab, { enableDrone, droneFlavor });
      return;
    }
    if (blk.action_type === 'open_practice') {
      const trainerMode = (typeof p.trainer_mode === 'string' ? p.trainer_mode : 'arpeggio_play') as DrillMode;
      const rpc = mod12(typeof p.root_pc === 'number' ? p.root_pc : session?.root_pc ?? 9) as PitchClass;
      const scId = typeof p.scale_id === 'string' ? p.scale_id : activeStage?.scale_id ?? 'minor';
      const arpQualities = Array.isArray(p.arp_qualities)
        ? (p.arp_qualities.filter((x): x is ChordQualityId => typeof x === 'string') as ChordQualityId[])
        : undefined;
      const difficulty =
        p.difficulty === 'advanced' || p.difficulty === 'intermediate' || p.difficulty === 'foundation'
          ? p.difficulty
          : 'intermediate';
      const target: GuitarTrainerTarget = {
        trainerMode,
        rootPc: rpc,
        scaleId: scId,
        arpQualities,
        difficulty,
      };
      if (onOpenPractice) onOpenPractice('reflex', target);
      else onNavigate('plugged');
      return;
    }
    if (blk.action_type === 'open_backing_track') {
      const trackKey = typeof p.track_key === 'string' ? p.track_key : null;
      openStudioBand({ subTab: 'backing', trackKey });
    }
  };

  const blockIcon = (type: GuidedSessionBlock['action_type']) => {
    if (type === 'open_maestro') return <Mic size={14} />;
    if (type === 'open_fretboard') return <Compass size={14} />;
    if (type === 'open_practice') return <Headphones size={14} />;
    return <Music2 size={14} />;
  };

  const doneCount = session ? session.blocks.filter((b) => b.completed).length : 0;

  const coachSummary = (() => {
    if (session?.srs_review?.active) {
      return {
        title: `Revisão Espaçada (SRS): ${session.srs_review.title}`,
        body: session.srs_review.reason,
        ctaLabel: 'Revisar no Maestro',
        action: () => {
          const blk1 = session.blocks[0];
          if (blk1) handleLaunchBlock(blk1);
        },
      };
    }
    if (kpis.total_takes === 0) {
      return {
        title: 'Calibre e grave seu primeiro Take no Maestro!',
        body: 'Conecte a guitarra para medir sua latência em 5s e gravar seu primeiro estudo cronometrado.',
        ctaLabel: 'Abrir Maestro (ms)',
        action: () =>
          onLaunchEvaluator({
            itemKey: `cal:${defaultCal.id}`,
            title: defaultCal.title,
            category: 'custom',
            bpm: defaultCal.bpm,
            beats: defaultCal.beats,
          }),
      };
    }
    if (kpis.tendency === 'rush') {
      return {
        title: `Adiantando ${Math.abs(kpis.avg_offset_ms)}ms em média`,
        body: `Nos últimos ${kpis.total_takes} takes (média ${kpis.avg_score}%), há ataque antes do clique. Use o Bloco 1 em 80% do BPM esperando o pulso assentar.`,
        ctaLabel: 'Treinar Timing no Lick Lab',
        action: () => openLickLab(),
      };
    }
    if (kpis.tendency === 'drag') {
      return {
        title: `Atrasando +${Math.abs(kpis.avg_offset_ms)}ms em média`,
        body: `Nos últimos ${kpis.total_takes} takes (média ${kpis.avg_score}%), há leve atraso nas trocas de corda. Isole o compasso fraco em 75% do BPM.`,
        ctaLabel: 'Treinar no Maestro',
        action: () => {
          const blk1 = session?.blocks[0];
          if (blk1) handleLaunchBlock(blk1);
          else openLickLab();
        },
      };
    }
    return {
      title: `Timing cravado (${kpis.avg_offset_ms >= 0 ? '+' : ''}${kpis.avg_offset_ms}ms) • Média ${kpis.avg_score}%`,
      body: 'Pulso firme! Conclua os 4 blocos de hoje para girar o Círculo de Quintas e avançar na trilha.',
      ctaLabel: 'Abrir Braço no Tom de Hoje',
      action: () => onOpenFretboard(session?.root_pc ?? 0, activeStage?.scale_id ?? 'dorian', 'scales'),
    };
  })();

  const recentTakes = data?.recent_takes ?? [];
  const sparklinePts = recentTakes
    .slice(0, 10)
    .reverse()
    .map((t, i, arr) => {
      const x = arr.length === 1 ? 140 : 16 + (i / (arr.length - 1)) * 248;
      const y = 76 - (Math.max(0, Math.min(100, t.overall_score)) / 100) * 60;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const subTabs: { id: TodaySubTab; label: string; icon: React.ReactNode }[] = [
    { id: 'session', label: '1. Sessão do Dia (4 Blocos)', icon: <Flame size={14} /> },
    { id: 'exam', label: `2. Provas de Faixa (${activeStage?.code ?? 'S01'})`, icon: <Award size={14} /> },
    { id: 'diary', label: '3. Diário de Evolução (Dia 1 vs 30)', icon: <Video size={14} /> },
  ];

  const modalStage = examStageOverride ?? activeStage;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* CLEAN 3 SUB-TABS + COMPACT DAILY CHALLENGE TOGGLE */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div className="mode-tabs" style={{ marginBottom: 0 }}>
          {subTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`mode-tab ${todaySubTab === t.id ? 'active' : ''}`}
              onClick={() => setTodaySubTab(t.id)}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className={`btn btn-sm ${challengeOpen ? 'btn-primary' : ''}`}
          onClick={() => setChallengeOpen((v) => !v)}
        >
          <Sparkles size={13} /> Desafio Diário (5 Perguntas) {challengeOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      </div>

      {/* Collapsible 5-Question Daily Challenge */}
      {challengeOpen && <DailyChallengeCard onNotify={onNotify} />}

      {/* SUB-TAB 1: COCKPIT DE 1 TELA */}
      {todaySubTab === 'session' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="bento-hero-grid">
            {/* Left: TREINO GUIADO DE HOJE */}
            <div className="card hero-atelier-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span className="pill pill-accent">
                      TREINO GUIADO DE HOJE • SESSÃO #{session?.session_number ?? 1}
                    </span>
                    <span className="pill pill-emerald">
                      {session ? `Tom: ${session.root_label} (${session.cof_position}/12 Círculo)` : 'Rotação 12 Tons'}
                    </span>
                    <span className="pill mono">{session?.daily_minutes ?? 40} min</span>
                  </div>
                  {onOpenDiagnostic && (
                    <button className="btn btn-sm" onClick={onOpenDiagnostic} title="Refazer Questionário de Diagnóstico dos 6 Pilares">
                      <Sliders size={12} /> Refazer Diagnóstico
                    </button>
                  )}
                </div>

                <h2 style={{ margin: '0 0 3px', fontSize: 20, lineHeight: 1.15 }}>
                  {session ? `${session.stage_code} — ${session.stage_title}` : 'Escola de Maestria ArtGuitar'}
                </h2>
                <p style={{ margin: 0, fontSize: 12.2, color: 'var(--text-muted)', lineHeight: 1.45 }}>
                  {session?.stage_subtitle ?? 'Configure seu diagnóstico inicial para gerar sua trilha evolutiva em 4 blocos.'}
                </p>
              </div>

              {session?.srs_review?.active && (
                <div
                  className="card-subtle"
                  style={{
                    padding: '7px 11px',
                    borderColor: 'var(--accent)',
                    background: 'color-mix(in srgb, var(--accent) 10%, var(--bg-subtle))',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 11.8,
                  }}
                >
                  <Repeat size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                  <div>
                    <strong style={{ color: 'var(--accent)' }}>SRS no Bloco 1:</strong> {session.srs_review.reason}
                  </div>
                </div>
              )}

              {session && (
                <div className="grid-2" style={{ gap: 9 }}>
                  {session.blocks.map((blk) => (
                    <div
                      key={blk.id}
                      className="card-subtle"
                      style={{
                        padding: '10px 11px',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 7,
                        borderColor: blk.completed
                          ? 'var(--emerald)'
                          : blk.is_srs
                          ? 'var(--accent)'
                          : 'var(--border)',
                        opacity: blk.completed ? 0.84 : 1,
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                          <span className="mono" style={{ fontSize: 10, fontWeight: 800, color: blk.is_srs ? 'var(--accent)' : 'var(--emerald)' }}>
                            BLOCO {blk.order} • {blk.category.toUpperCase()}
                          </span>
                          <span className="pill mono" style={{ fontSize: 9.5, padding: '1px 5px' }}>
                            {blk.minutes} min
                          </span>
                        </div>
                        <div style={{ fontSize: 13, fontWeight: 800, textDecoration: blk.completed ? 'line-through' : 'none' }}>
                          {blk.title}
                        </div>
                        <div style={{ fontSize: 11.2, color: 'var(--text-muted)', marginTop: 2, lineHeight: 1.38 }}>
                          {blk.description}
                        </div>
                        {blk.action_type === 'open_maestro' && (
                          <div style={{ marginTop: 5 }}>
                            <select
                              className="select mono"
                              style={{ fontSize: 10.5, padding: '2px 6px', maxWidth: '100%' }}
                              value={selectedPattern}
                              onChange={(e) => setSelectedPattern(e.target.value as ExercisePatternId | 'auto')}
                            >
                              <option value="auto">Padrão: Auto da Etapa (Conservatório)</option>
                              {EXERCISE_PATTERNS.map((pat) => (
                                <option key={pat.id} value={pat.id}>{pat.label}</option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 5 }}>
                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                          <button className="btn btn-sm btn-primary" onClick={() => handleLaunchBlock(blk)}>
                            {blockIcon(blk.action_type)} {blk.action_label}
                          </button>
                          {blk.archive_ref?.course_id && onOpenLibraryCourse && (
                            <button
                              className="btn btn-sm"
                              onClick={() => onOpenLibraryCourse(blk.archive_ref!.course_id!)}
                              title={`Abrir curso real: ${blk.archive_ref.course_title}`}
                            >
                              <BookOpen size={12} /> Acervo
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          className={`btn btn-sm ${blk.completed ? 'btn-emerald' : ''}`}
                          disabled={busyBlockId === blk.id}
                          onClick={() => handleToggleBlock(blk)}
                        >
                          {blk.completed ? <CheckCircle2 size={12} /> : <Circle size={12} />}
                          {blk.completed ? 'Feito' : 'Concluir'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingTop: 6, borderTop: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 11.8 }} className="mono">
                  <span><strong>{doneCount}/4</strong> blocos hoje</span>
                  <span>Etapa: <strong>{session?.stage_sessions_done ?? 0}/{session?.stage_sessions_required ?? 4}</strong></span>
                  <span><Clock size={12} style={{ verticalAlign: -2 }} /> {kpis.week_minutes}m sem.</span>
                  <span><Flame size={12} style={{ verticalAlign: -2, color: 'var(--accent)' }} /> {kpis.streak_days}d seq.</span>
                </div>
                <button
                  type="button"
                  className={`btn btn-sm ${session?.exam_ready ? 'btn-emerald' : 'btn-blue'}`}
                  onClick={() => {
                    setExamStageOverride(null);
                    setExamModalOpen(true);
                  }}
                >
                  <Sparkles size={12} /> {session?.exam_ready ? `Fazer Prova ${activeStage?.code ?? 'S01'} (Liberada!)` : `Prova ${activeStage?.code ?? 'S01'}`}
                </button>
              </div>
            </div>

            {/* Right: RADAR DOS 6 PILARES */}
            <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span className="pill pill-blue">RADAR DOS 6 PILARES</span>
                  <h3 style={{ margin: '4px 0 0', fontSize: 15 }}>Perfil Conservatório</h3>
                </div>
                <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {profile?.primary_style === 'rock_metal' ? 'Rock & Metal' : profile?.primary_style || 'Rock & Metal'}
                </span>
              </div>
              <MasteryRadarSvg radar={radar} />
              <div className="grid-3" style={{ gap: 6 }}>
                <div className="kpi-tile" style={{ padding: '7px 8px' }}>
                  <span className="kpi-lbl"><Activity size={11} /> Takes</span>
                  <strong className="display-num" style={{ fontSize: 15, color: 'var(--emerald)' }}>
                    {kpis.total_takes ? `${kpis.avg_score}%` : '--'}
                  </strong>
                </div>
                <div className="kpi-tile" style={{ padding: '7px 8px' }}>
                  <span className="kpi-lbl"><Flame size={11} /> Pico</span>
                  <strong className="display-num" style={{ fontSize: 15, color: 'var(--accent)' }}>
                    {kpis.peak_bpm || '--'}
                  </strong>
                </div>
                <div className="kpi-tile" style={{ padding: '7px 8px' }}>
                  <span className="kpi-lbl"><GraduationCap size={11} /> Aulas</span>
                  <strong className="display-num" style={{ fontSize: 15 }}>
                    {kpis.completed_lessons}<small>/{TOTAL_ACADEMY_LESSONS}</small>
                  </strong>
                </div>
              </div>
            </div>
          </div>

          {/* SECOND ROW: MAESTRO COACH + SPARKLINE + SHORTCUTS */}
          <div className="grid-3">
            <div className="card" style={{ borderColor: 'var(--border-strong)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                  <Sparkles size={14} style={{ color: 'var(--accent)' }} />
                  <span className="pill pill-accent">MAESTRO ARTGUITAR (COACH OFFLINE)</span>
                </div>
                <h3 style={{ margin: '0 0 5px', fontSize: 15.5 }}>{coachSummary.title}</h3>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>{coachSummary.body}</p>
              </div>
              <button className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-start' }} onClick={coachSummary.action}>
                {coachSummary.ctaLabel} <ArrowRight size={13} />
              </button>
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="pill pill-emerald"><TrendingUp size={11} /> EVOLUÇÃO DOS TAKES</span>
                <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {kpis.total_takes ? `${kpis.avg_offset_ms >= 0 ? '+' : ''}${kpis.avg_offset_ms}ms méd.` : 'Sem takes'}
                </span>
              </div>
              {recentTakes.length > 0 ? (
                <>
                  <svg viewBox="0 0 280 86" style={{ width: '100%', height: 68, display: 'block', background: 'var(--console-bg)', borderRadius: 7 }}>
                    <line x1="12" y1="22" x2="268" y2="22" stroke="rgba(16,229,168,0.18)" strokeDasharray="3 3" />
                    <polyline fill="none" stroke="var(--emerald)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" points={sparklinePts} />
                  </svg>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 120, overflowY: 'auto' }}>
                    {recentTakes.slice(0, 3).map((t) => (
                      <div key={t.id} className="card-subtle" style={{ padding: '6px 9px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 11.8, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</div>
                          <div className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                            {t.bpm} BPM • Pitch {t.pitch_score}% • {t.avg_offset_ms >= 0 ? '+' : ''}{t.avg_offset_ms}ms
                          </div>
                        </div>
                        <span className={`pill mono ${t.overall_score >= 84 ? 'pill-emerald' : 'pill-accent'}`}>
                          {t.overall_score}% ({t.grade})
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="card-subtle" style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', padding: 20 }}>
                  Seus takes avaliados aparecerão aqui com curva de Pitch e Timing (ms).
                </div>
              )}
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="pill"><Bookmark size={11} /> ATALHOS &amp; ACERVO ({activeStage?.code ?? 'S01'})</span>
              </div>
              {activeStage && activeStage.assets.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {activeStage.assets.slice(0, 3).map((a) => (
                    <button
                      key={a.id}
                      className="btn btn-sm"
                      onClick={() => a.course_id && onOpenLibraryCourse?.(a.course_id)}
                    >
                      <Play size={11} /> {a.course_title}
                    </button>
                  ))}
                </div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 'auto' }}>
                <button className="btn btn-sm" style={{ justifyContent: 'space-between' }} onClick={() => openLickLab()}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Dna size={13} /> Lick Lab &amp; Enclosures</span>
                  <ArrowRight size={12} />
                </button>
                <button className="btn btn-sm" style={{ justifyContent: 'space-between' }} onClick={() => openStudioBand({ subTab: 'repertoire' })}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><FileMusic size={13} /> Projetos de Repertório &amp; Stems</span>
                  <ArrowRight size={12} />
                </button>
                <button className="btn btn-sm" style={{ justifyContent: 'space-between' }} onClick={() => onNavigate('school')}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><FolderOpen size={13} /> Meu Acervo ({stages.reduce((a, s) => a + s.assets.length, 0)} cursos vinculados)</span>
                  <ArrowRight size={12} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: PROVAS DE FAIXA (10 ETAPAS DO CONSERVATÓRIO) */}
      {todaySubTab === 'exam' && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
            <div>
              <span className="pill pill-accent">EXAMES DE GRADUAÇÃO — 3 PORTÕES POR ETAPA</span>
              <h3 style={{ margin: '5px 0 2px', fontSize: 17 }}>
                Trilha Completa do Conservatório (Etapa Ativa: {activeStage?.code} — {activeStage?.title})
              </h3>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => {
                setExamStageOverride(null);
                setExamModalOpen(true);
              }}
            >
              <Award size={13} /> Abrir Prova da Etapa Atual ({activeStage?.code ?? 'S01'})
            </button>
          </div>

          <div className="grid-auto">
            {stages.map((st) => {
              const isAct = st.status === 'active';
              const isDone = st.status === 'completed';
              return (
                <div
                  key={st.stage_id}
                  className="card-subtle"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 8,
                    borderColor: isAct ? 'var(--accent)' : isDone ? 'var(--emerald)' : 'var(--border)',
                  }}
                >
                  <div>
                    <div className="mono" style={{ fontSize: 10.5, fontWeight: 800, color: isAct ? 'var(--accent)' : isDone ? 'var(--emerald)' : 'var(--text-muted)' }}>
                      {st.code} {isAct ? '• ATIVA' : isDone ? '• CONCLUÍDA' : ''}
                    </div>
                    <div style={{ fontSize: 13.5, fontWeight: 800, marginTop: 2 }}>{st.title}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3 }}>{st.subtitle}</div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                      {st.assets.length} curso(s) acervo
                    </span>
                    <button
                      type="button"
                      className={`btn btn-sm ${isAct ? 'btn-primary' : ''}`}
                      onClick={() => {
                        setExamStageOverride(st);
                        setExamModalOpen(true);
                      }}
                    >
                      Fazer Prova {st.code}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: DIÁRIO DE EVOLUÇÃO */}
      {todaySubTab === 'diary' && <EvolutionDiaryPanel onNotify={onNotify} />}

      <StageExamModal
        open={examModalOpen}
        stageId={modalStage?.stage_id ?? profile?.current_stage_id ?? 1}
        stageCode={modalStage?.code ?? 'S01'}
        stageTitle={modalStage?.title ?? 'Etapa Atual'}
        scaleId={modalStage?.scale_id ?? 'dorian'}
        onClose={() => setExamModalOpen(false)}
        onLaunchMaestro={(target) => onLaunchEvaluator(target)}
        onPromoted={() => {
          onNotify?.('Parabéns! Você foi promovido para a próxima Etapa da Trilha!');
          loadAll();
        }}
        onNotify={(m) => onNotify?.(m)}
      />
    </div>
  );
};
