// ============================================================================
// GUITAR ATELIER PRO — Pillar 2: Unified Academy (Synner.com + TrueFire + Theory + Licks)
// Clean 3-tab structure with ZERO competing curricula, connected directly to the
// unified SVG Interactive Fretboard, Karplus-Strong Audio Engine & Guitar Pro 8!
// ============================================================================

import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Circle,
  Play,
  Square,
  FileMusic,
  ChevronDown,
  ChevronRight,
  Compass,
  Zap,
  GraduationCap,
  Repeat,
  Mic,
} from 'lucide-react';
import {
  SYNNER_COURSES,
  THEORY_CHAPTERS,
  type SynnerCourse,
  type SynnerLesson,
} from '../../data/academyData';
import {
  TUNINGS,
  getFretMidi,
  mod12,
  spellPitchClass,
  type PitchClass,
  type StudyBeat,
} from '../../theory';
import { InteractiveFretboard, type FretboardDot } from '../../components/Fretboard/InteractiveFretboard';
import { TabStrip } from '../../components/Tab/TabStrip';
import { audioEngine } from '../../audio/karplusEngine';
import type { ProgressEntry, StudioScorePayload } from '../../api/client';
import type { EvaluateTargetPayload } from '../practice/PerformanceEvaluatorModal';
import { ENRICHED_LESSONS } from '../../data/enrichedLessons';
import { LessonVisualLab } from './LessonVisualLab';
import { ConservatoryTheoryView } from './ConservatoryTheoryView';
import { RichInlineText } from '../../components/RichInlineText';

type AcademySubTab = 'courses' | 'theory';

interface AcademyViewProps {
  progressMap: ReadonlyMap<string, ProgressEntry>;
  onToggleComplete: (itemKey: string, itemType: string, completed: boolean, bestBpm?: number) => void;
  onOpenInFretboard: (rootPc: PitchClass, scaleId: string) => void;
  onSendToStudio: (score: StudioScorePayload) => void;
  onExportGP8: (title: string, bpm: number, beats: StudyBeat[]) => void;
  onLaunchEvaluator?: (target: EvaluateTargetPayload) => void;
  onOpenLickLab?: () => void;
}

export const AcademyView: React.FC<AcademyViewProps> = ({
  progressMap,
  onToggleComplete,
  onOpenInFretboard,
  onSendToStudio,
  onExportGP8,
  onLaunchEvaluator,
  onOpenLickLab,
}) => {
  const [subTab, setSubTab] = useState<AcademySubTab>('courses');

  // Synner Classroom state
  const [selectedCourseId, setSelectedCourseId] = useState<string>(SYNNER_COURSES[0]?.id ?? 'syn_beginner');
  const [selectedLessonId, setSelectedLessonId] = useState<string>(
    SYNNER_COURSES[0]?.units[0]?.lessons[0]?.id ?? 'b1_1'
  );
  const [openUnitIds, setOpenUnitIds] = useState<Record<string, boolean>>({ beg_u1: true });
  const [lessonBpm, setLessonBpm] = useState<number>(80);
  const [lessonLoop, setLessonLoop] = useState<boolean>(false);
  const [playingLesson, setPlayingLesson] = useState<boolean>(false);
  const [activeBeatIdx, setActiveBeatIdx] = useState<number>(-1);
  // Mini-Quiz interactive answers per lesson: { [lessonId_qIdx]: chosenOptionIdx }
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});

  // Theory chapter state
  const [activeTheoryIdx, setActiveTheoryIdx] = useState<number>(0);

  const activeCourse: SynnerCourse = useMemo(
    () => SYNNER_COURSES.find((c) => c.id === selectedCourseId) ?? SYNNER_COURSES[0],
    [selectedCourseId]
  );

  const flatCourseLessons = useMemo(() => {
    const out: { unitId: string; unitTitle: string; lesson: SynnerLesson }[] = [];
    for (const u of activeCourse.units) {
      for (const l of u.lessons) out.push({ unitId: u.id, unitTitle: u.title, lesson: l });
    }
    return out;
  }, [activeCourse]);

  const activeEntry = useMemo(
    () => flatCourseLessons.find((x) => x.lesson.id === selectedLessonId) ?? flatCourseLessons[0],
    [flatCourseLessons, selectedLessonId]
  );

  const activeLesson = activeEntry?.lesson;

  const selectCourse = (c: SynnerCourse) => {
    audioEngine.stopSequence();
    setPlayingLesson(false);
    setActiveBeatIdx(-1);
    setSelectedCourseId(c.id);
    const firstUnit = c.units[0];
    const firstLesson = firstUnit?.lessons[0];
    if (firstUnit) setOpenUnitIds((prev) => ({ ...prev, [firstUnit.id]: true }));
    if (firstLesson) {
      setSelectedLessonId(firstLesson.id);
      setLessonBpm(firstLesson.bpm[0] ?? 80);
    }
  };

  const selectLesson = (l: SynnerLesson, unitId: string) => {
    audioEngine.stopSequence();
    setPlayingLesson(false);
    setActiveBeatIdx(-1);
    setSelectedLessonId(l.id);
    setLessonBpm(l.bpm[0] ?? 80);
    setOpenUnitIds((prev) => ({ ...prev, [unitId]: true }));
  };

  const courseStats = (c: SynnerCourse) => {
    let total = 0;
    let done = 0;
    for (const u of c.units) {
      for (const l of u.lessons) {
        total++;
        if (progressMap.get(`synner_lesson:${l.id}`)?.completed) done++;
      }
    }
    return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
  };

  // Fretboard dots for active lesson exercise!
  const lessonDots = useMemo<FretboardDot[]>(() => {
    if (!activeLesson) return [];
    const seen = new Set<string>();
    const out: FretboardDot[] = [];
    for (const b of activeLesson.beats) {
      for (const n of b.notes || []) {
        const s = Math.max(0, Math.min(5, n.s - 1));
        const f = Math.max(0, Math.min(24, n.f));
        const k = `${s}_${f}`;
        if (seen.has(k)) continue;
        seen.add(k);
        const midi = getFretMidi(TUNINGS.standard, s, f);
        out.push({
          s,
          f,
          label: spellPitchClass(mod12(midi), false),
          role: mod12(midi) === mod12(activeLesson.root) ? 'root' : 'fifth',
        });
      }
    }
    return out;
  }, [activeLesson]);

  const activeLessonKeys = useMemo<Set<string>>(() => {
    if (!activeLesson || activeBeatIdx < 0) return new Set();
    const b = activeLesson.beats[activeBeatIdx];
    return new Set((b?.notes || []).map((n) => `${n.s - 1}_${n.f}`));
  }, [activeLesson, activeBeatIdx]);

  const togglePlayLesson = () => {
    if (!activeLesson) return;
    if (playingLesson) {
      audioEngine.stopSequence();
      setPlayingLesson(false);
      setActiveBeatIdx(-1);
      return;
    }
    setPlayingLesson(true);
    const run = () => {
      audioEngine.playBeats(
        activeLesson.beats,
        lessonBpm,
        0,
        TUNINGS.standard.midi,
        (idx) => setActiveBeatIdx(idx),
        () => {
          if (lessonLoop) run();
          else {
            setPlayingLesson(false);
            setActiveBeatIdx(-1);
          }
        }
      );
    };
    run();
  };

  const totalSynLessons = SYNNER_COURSES.reduce((acc, c) => acc + courseStats(c).total, 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Clean 2 Sub-Tabs + Direct Link to Lick Lab */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div className="mode-tabs" style={{ marginBottom: 0 }}>
          <button className={`mode-tab ${subTab === 'courses' ? 'active' : ''}`} onClick={() => setSubTab('courses')}>
            <GraduationCap size={15} /> 1. Cursos Oficiais Academia ArtGuitar ({totalSynLessons} Aulas)
          </button>
          <button className={`mode-tab ${subTab === 'theory' ? 'active' : ''}`} onClick={() => setSubTab('theory')}>
            <BookOpen size={15} /> 2. Teoria Aplicada Interativa ({THEORY_CHAPTERS.length} Capítulos)
          </button>
        </div>
        {onOpenLickLab && (
          <button type="button" className="btn btn-sm btn-blue" onClick={onOpenLickLab}>
            <Zap size={13} /> Abrir Lick Lab &amp; Enclosures →
          </button>
        )}
      </div>

      {/* ================================================================= */}
      {/* SUB-TAB 1: SYNNER + TRUEFIRE STRUCTURED ACADEMY                   */}
      {/* ================================================================= */}
      {subTab === 'courses' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Horizontal Course Selector Strip */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
            {SYNNER_COURSES.map((c) => {
              const st = courseStats(c);
              const isSel = c.id === activeCourse.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => selectCourse(c)}
                  className="card"
                  style={{
                    textAlign: 'left',
                    cursor: 'pointer',
                    padding: '12px 14px',
                    borderColor: isSel ? c.color : 'var(--border)',
                    boxShadow: isSel ? `0 0 0 1px ${c.color}` : undefined,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                    <span className="pill" style={{ color: c.color, borderColor: `${c.color}55` }}>
                      {c.level}
                    </span>
                    <span className="mono" style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-muted)' }}>
                      {st.done}/{st.total} ({st.pct}%)
                    </span>
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--text-main)', lineHeight: 1.25 }}>
                    {c.title}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                    {c.units.length} Unidades • {st.total} Aulas
                  </div>
                  <div style={{ height: 4, background: 'var(--bg-subtle)', borderRadius: 99, marginTop: 8, overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${st.pct}%`, background: c.color }} />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Synner Split-Screen Classroom */}
          {activeLesson && (
            <div style={{ display: 'grid', gridTemplateColumns: '320px minmax(0, 1fr)', gap: 14, alignItems: 'start' }}>
              {/* Left Sidebar: Units & Lessons Accordion */}
              <div className="card" style={{ padding: 12, maxHeight: '78vh', overflowY: 'auto' }}>
                <div style={{ padding: '4px 6px 10px', borderBottom: '1px solid var(--border)', marginBottom: 8 }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: activeCourse.color }}>{activeCourse.badge}</div>
                  <div style={{ fontSize: 14, fontWeight: 800, marginTop: 2 }}>{activeCourse.level}</div>
                </div>
                {activeCourse.units.map((u) => {
                  const isOpen = openUnitIds[u.id] ?? u.lessons.some((l) => l.id === activeLesson.id);
                  const uDone = u.lessons.filter((l) => progressMap.get(`synner_lesson:${l.id}`)?.completed).length;
                  return (
                    <div key={u.id} style={{ marginBottom: 6 }}>
                      <button
                        type="button"
                        onClick={() => setOpenUnitIds((prev) => ({ ...prev, [u.id]: !isOpen }))}
                        style={{
                          width: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 6,
                          padding: '8px 9px',
                          background: 'var(--bg-subtle)',
                          border: '1px solid var(--border)',
                          borderRadius: 9,
                          color: 'var(--text-main)',
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, minWidth: 0 }}>
                          {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.title}</span>
                        </span>
                        <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)', flexShrink: 0 }}>
                          {uDone}/{u.lessons.length}
                        </span>
                      </button>

                      {isOpen && (
                        <div style={{ paddingLeft: 8, marginTop: 4, display: 'flex', flexDirection: 'column', gap: 3 }}>
                          {u.lessons.map((l) => {
                            const done = Boolean(progressMap.get(`synner_lesson:${l.id}`)?.completed);
                            const isCur = l.id === activeLesson.id;
                            return (
                              <button
                                key={l.id}
                                type="button"
                                onClick={() => selectLesson(l, u.id)}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 7,
                                  padding: '7px 9px',
                                  borderRadius: 8,
                                  border: `1px solid ${isCur ? 'var(--border-strong)' : 'transparent'}`,
                                  background: isCur ? 'color-mix(in srgb, var(--accent) 16%, transparent)' : 'transparent',
                                  color: isCur ? 'var(--text-main)' : 'var(--text-muted)',
                                  cursor: 'pointer',
                                  textAlign: 'left',
                                  fontSize: 12,
                                  fontWeight: isCur ? 700 : 500,
                                }}
                              >
                                {done ? (
                                  <CheckCircle2 size={14} color="#10b981" style={{ flexShrink: 0 }} />
                                ) : (
                                  <Circle size={14} style={{ flexShrink: 0, opacity: 0.5 }} />
                                )}
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {l.num}. {l.title}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Right Main Classroom: Theory + Unified Fretboard + Playable Exercise */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
                <div className="card">
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 12 }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                        <span className="pill pill-accent">AULA {activeLesson.num}</span>
                        <span className="pill">{activeEntry.unitTitle}</span>
                        <span className="pill mono">{activeLesson.dur}</span>
                        <span className="pill mono">Metas: {activeLesson.bpm.join(' / ')} BPM</span>
                      </div>
                      <h2 style={{ margin: '0 0 6px', fontSize: 20 }}>{activeLesson.title}</h2>
                      <p style={{ margin: 0, fontSize: 13, color: 'var(--blue)', fontWeight: 600 }}>
                        Objetivo: {activeLesson.goal}
                      </p>
                    </div>

                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {(() => {
                        const itemKey = `synner_lesson:${activeLesson.id}`;
                        const done = Boolean(progressMap.get(itemKey)?.completed);
                        return (
                          <button
                            className={`btn btn-sm ${done ? 'btn-emerald' : 'btn-primary'}`}
                            onClick={() => onToggleComplete(itemKey, 'synner_lesson', !done, lessonBpm)}
                          >
                            <CheckCircle2 size={14} /> {done ? 'Aula Concluída' : 'Marcar Concluída'}
                          </button>
                        );
                      })()}
                      <button
                        className="btn btn-sm btn-blue"
                        onClick={() => onOpenInFretboard(mod12(activeLesson.root), activeLesson.scale || 'major')}
                      >
                        <Compass size={14} /> Abrir Escala no Braço
                      </button>
                    </div>
                  </div>

                  {/* Deep Enriched Content (Conservatory Gold-Standard) OR Rich-Text Fallback */}
                  {(() => {
                    const enriched = ENRICHED_LESSONS[activeLesson.id];
                    if (!enriched) {
                      return (
                        <div className="card-subtle" style={{ fontSize: 13.5, lineHeight: 1.65, marginBottom: 12 }}>
                          <RichInlineText text={activeLesson.theory} />
                        </div>
                      );
                    }
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 12 }}>
                        {/* Multi-Section Deep Treatise */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {enriched.sections.map((sec, si) => (
                            <div key={si} className="card-subtle" style={{ padding: '11px 13px' }}>
                              <div style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--accent)', marginBottom: 4 }}>
                                {sec.heading}
                              </div>
                              <div style={{ fontSize: 13, lineHeight: 1.65, color: 'var(--text-muted)' }}>
                                <RichInlineText text={sec.body} />
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Application across 4 Real Musical Styles */}
                        <div>
                          <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--emerald)', marginBottom: 6 }}>
                            APLICAÇÃO REAL NOS 4 ESTILOS (ROCK/METAL • BLUES • JAZZ • COUNTRY):
                          </div>
                          <div className="grid-2" style={{ gap: 8 }}>
                            {enriched.styleApplications.map((sa) => (
                              <div key={sa.style} className="card-subtle" style={{ padding: '9px 11px' }}>
                                <div style={{ fontSize: 11.5, fontWeight: 800, color: sa.style === 'Rock & Metal' ? 'var(--accent)' : 'var(--emerald)', marginBottom: 3 }}>
                                  {sa.style}
                                </div>
                                <div style={{ fontSize: 12, lineHeight: 1.5, color: 'var(--text-muted)' }}>
                                  <RichInlineText text={sa.text} />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Common Mistakes & Exact Fixes */}
                        <div className="card-subtle" style={{ padding: '10px 12px', borderColor: 'color-mix(in srgb, var(--rose) 38%, var(--border))' }}>
                          <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--rose)', marginBottom: 6 }}>
                            ERROS COMUNS (INICIANTES &amp; INTERMEDIÁRIOS) E COMO CORRIGIR:
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {enriched.commonMistakes.map((cm, ci) => (
                              <div key={ci} style={{ fontSize: 12, lineHeight: 1.5 }}>
                                <span style={{ color: 'var(--rose)', fontWeight: 700 }}>✗ {cm.mistake}:</span>{' '}
                                <span style={{ color: 'var(--text-muted)' }}><RichInlineText text={cm.fix} /></span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Practical Checklist */}
                  <div style={{ marginBottom: 4 }}>
                    <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--accent)', marginBottom: 6 }}>
                      CHECKLIST TÉCNICO DA AULA:
                    </div>
                    <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.6 }}>
                      {activeLesson.tips.map((tip, i) => (
                        <li key={i}><RichInlineText text={tip} /></li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Interactive Visual & WebAudio Laboratory for this Lesson */}
                <LessonVisualLab lessonId={activeLesson.id} />

                {/* Interactive Mini-Quiz (3–4 Questions) to Validate Mastery Before Advancing */}
                {ENRICHED_LESSONS[activeLesson.id]?.quiz && (() => {
                  const quiz = ENRICHED_LESSONS[activeLesson.id].quiz;
                  const answeredCount = quiz.filter((_, qi) => quizAnswers[`${activeLesson.id}_${qi}`] !== undefined).length;
                  const correctCount = quiz.filter((q, qi) => quizAnswers[`${activeLesson.id}_${qi}`] === q.correctIndex).length;
                  return (
                    <div className="card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                        <div>
                          <span className="pill pill-blue">MINI-QUIZ DE FIXAÇÃO ({quiz.length} PERGUNTAS)</span>
                          <h3 style={{ margin: '5px 0 0', fontSize: 15.5 }}>Valide seu Entendimento Antes de Avançar</h3>
                        </div>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <span className={`pill mono ${correctCount === quiz.length ? 'pill-emerald' : 'pill-accent'}`}>
                            Acertos: {correctCount}/{quiz.length}
                          </span>
                          {answeredCount > 0 && (
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => {
                                setQuizAnswers((prev) => {
                                  const next = { ...prev };
                                  quiz.forEach((_, qi) => delete next[`${activeLesson.id}_${qi}`]);
                                  return next;
                                });
                              }}
                            >
                              Refazer Quiz
                            </button>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {quiz.map((q, qi) => {
                          const key = `${activeLesson.id}_${qi}`;
                          const chosen = quizAnswers[key];
                          const answered = chosen !== undefined;
                          const isRight = chosen === q.correctIndex;
                          return (
                            <div key={qi} className="card-subtle" style={{ padding: '10px 12px' }}>
                              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>
                                {qi + 1}. <RichInlineText text={q.question} />
                              </div>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                                {q.options.map((opt, oi) => {
                                  const picked = chosen === oi;
                                  const correctOpt = oi === q.correctIndex;
                                  let borderColor = 'var(--border)';
                                  let bg: string | undefined = undefined;
                                  if (answered && correctOpt) {
                                    borderColor = 'var(--emerald)';
                                    bg = 'rgba(16, 185, 129, 0.16)';
                                  } else if (answered && picked && !correctOpt) {
                                    borderColor = 'var(--rose)';
                                    bg = 'rgba(244, 63, 94, 0.16)';
                                  }
                                  return (
                                    <button
                                      key={oi}
                                      type="button"
                                      className="btn btn-sm"
                                      style={{
                                        justifyContent: 'flex-start',
                                        textAlign: 'left',
                                        borderColor,
                                        background: bg,
                                        whiteSpace: 'normal',
                                        lineHeight: 1.4,
                                      }}
                                      onClick={() => setQuizAnswers((prev) => ({ ...prev, [key]: oi }))}
                                    >
                                      <RichInlineText text={opt} />
                                    </button>
                                  );
                                })}
                              </div>
                              {answered && (
                                <div style={{ fontSize: 12, marginTop: 7, color: isRight ? 'var(--emerald)' : 'var(--rose)', fontWeight: 600 }}>
                                  {isRight ? '✓ Correto! ' : '✗ Atenção: '}
                                  <RichInlineText text={q.explanation} />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Exercise Player + Unified Synced Fretboard */}
                <div className="card">
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                    <div>
                      <span className="pill pill-emerald">EXERCÍCIO PRÁTICO SINCRONIZADO</span>
                      <h3 style={{ margin: '5px 0 0', fontSize: 15.5 }}>{activeLesson.exerciseTitle}</h3>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                      <button className={`btn btn-sm ${playingLesson ? 'btn-rose' : 'btn-primary'}`} onClick={togglePlayLesson}>
                        {playingLesson ? <Square size={13} /> : <Play size={13} />} {playingLesson ? 'Parar' : 'Tocar'}
                      </button>
                      <button className={`btn btn-sm ${lessonLoop ? 'btn-emerald' : ''}`} onClick={() => setLessonLoop((v) => !v)}>
                        <Repeat size={13} /> Loop
                      </button>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {activeLesson.bpm.map((b) => (
                          <button
                            key={b}
                            className={`btn btn-sm mono ${lessonBpm === b ? 'btn-blue' : ''}`}
                            onClick={() => setLessonBpm(b)}
                          >
                            {b}
                          </button>
                        ))}
                      </div>
                      {onLaunchEvaluator && (
                        <button
                          className="btn btn-sm btn-emerald"
                          onClick={() => {
                            audioEngine.stopSequence();
                            setPlayingLesson(false);
                            onLaunchEvaluator({
                              itemKey: `synner_lesson:${activeLesson.id}`,
                              title: `${activeLesson.num}. ${activeLesson.exerciseTitle}`,
                              category: 'lesson',
                              bpm: lessonBpm,
                              beats: activeLesson.beats,
                            });
                          }}
                        >
                          <Mic size={13} /> Avaliar Take (ms)
                        </button>
                      )}
                      <button
                        className="btn btn-sm btn-blue"
                        onClick={() =>
                          onSendToStudio({
                            title: activeLesson.exerciseTitle,
                            bpm: lessonBpm,
                            rootPc: mod12(activeLesson.root),
                            beats: activeLesson.beats,
                          })
                        }
                      >
                        <FileMusic size={13} /> Estúdio TAB
                      </button>
                      <button
                        className="btn btn-sm"
                        onClick={() => onExportGP8(activeLesson.exerciseTitle, lessonBpm, activeLesson.beats)}
                      >
                        GP8
                      </button>
                    </div>
                  </div>

                  <InteractiveFretboard
                    tuning={TUNINGS.standard}
                    dots={lessonDots}
                    maxFret={17}
                    activeKeys={activeLessonKeys}
                    compact
                  />

                  <TabStrip beats={activeLesson.beats} delta={0} activeIdx={activeBeatIdx} maxBeats={24} style={{ marginTop: 10 }} />

                  {/* Previous / Next Navigation */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12 }}>
                    {(() => {
                      const curIdx = flatCourseLessons.findIndex((x) => x.lesson.id === activeLesson.id);
                      const prev = curIdx > 0 ? flatCourseLessons[curIdx - 1] : null;
                      const next = curIdx >= 0 && curIdx + 1 < flatCourseLessons.length ? flatCourseLessons[curIdx + 1] : null;
                      return (
                        <>
                          <button
                            className="btn btn-sm"
                            disabled={!prev}
                            onClick={() => prev && selectLesson(prev.lesson, prev.unitId)}
                          >
                            ← Aula Anterior
                          </button>
                          <button
                            className="btn btn-sm btn-primary"
                            disabled={!next}
                            onClick={() => next && selectLesson(next.lesson, next.unitId)}
                          >
                            Próxima Aula →
                          </button>
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 2: LIVE 12-KEY CONSERVATORY THEORY + 12 CLASSIC CHAPTERS  */}
      {/* ================================================================= */}
      {subTab === 'theory' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <ConservatoryTheoryView embedded onOpenInFretboard={onOpenInFretboard} />

          <div style={{ display: 'grid', gridTemplateColumns: '290px minmax(0, 1fr)', gap: 14, alignItems: 'start' }}>
          <div className="card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 5 }}>
            {THEORY_CHAPTERS.map((ch, idx) => (
              <button
                key={ch.num}
                type="button"
                onClick={() => setActiveTheoryIdx(idx)}
                style={{
                  textAlign: 'left',
                  padding: '9px 10px',
                  borderRadius: 9,
                  border: `1px solid ${idx === activeTheoryIdx ? 'var(--border-strong)' : 'transparent'}`,
                  background: idx === activeTheoryIdx ? 'color-mix(in srgb, var(--accent) 16%, transparent)' : 'transparent',
                  color: idx === activeTheoryIdx ? 'var(--text-main)' : 'var(--text-muted)',
                  cursor: 'pointer',
                }}
              >
                <div className="mono" style={{ fontSize: 10, fontWeight: 800, color: 'var(--accent)' }}>
                  CAP. {ch.num} • {ch.tag}
                </div>
                <div style={{ fontSize: 12.5, fontWeight: 700, marginTop: 2 }}>{ch.title}</div>
              </button>
            ))}
          </div>

          {(() => {
            const ch = THEORY_CHAPTERS[activeTheoryIdx];
            return (
              <div className="card">
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 14 }}>
                  <div>
                    <span className="pill pill-accent">
                      CAPÍTULO {ch.num} • {ch.tag}
                    </span>
                    <h2 style={{ margin: '6px 0 4px', fontSize: 20 }}>{ch.title}</h2>
                    <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
                      <RichInlineText text={ch.summary} />
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => audioEngine.playChord(ch.demoNotes, ch.demoArp ?? true)}
                    >
                      <Play size={13} /> {ch.demoLabel}
                    </button>
                    {ch.fretboardLink && (
                      <button
                        className="btn btn-blue btn-sm"
                        onClick={() => onOpenInFretboard(ch.fretboardLink!.rootPc, ch.fretboardLink!.scaleId)}
                      >
                        <Compass size={13} /> {ch.fretboardLink.label}
                      </button>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {ch.sections.map((sec, i) => (
                    <div key={i} className="card-subtle">
                      <h3 style={{ margin: '0 0 6px', fontSize: 14.5, color: 'var(--accent)' }}>
                        <RichInlineText text={sec.heading} />
                      </h3>
                      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.65 }}>
                        <RichInlineText text={sec.body} />
                      </p>
                      {sec.code && (
                        <div className="dark-console mono" style={{ marginTop: 8, fontSize: 12 }}>
                          {sec.code}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
          </div>
        </div>
      )}
    </div>
  );
};
