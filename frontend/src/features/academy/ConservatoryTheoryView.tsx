// ============================================================================
// ARTGUITAR v5 — 4th Topbar Pillar: "Teoria Viva & Treino Sobe e Desce"
// Complete Conservatory Curriculum (12 Live-Transposing Modules in 12 Keys):
//   - Left 236px Sidebar with Progress Bar (X/12 Modules Mastered)
//   - Section 1: ScaleDrillStudioCard ("Sobe & Desce" in 12 patterns × 5 geometries)
//   - Section 2: Conservatory Treatise + Polyrhythm Lab
//   - Section 3: Clickable Harmonic Field + II–V–I Guide-Tones + A vs. B Lab
//   - Section 4: 4-Style Applications + Applied Etude + 12-Key Dynamic Quiz
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Volume2,
  Compass,
  CheckCircle2,
  Sparkles,
  RotateCcw,
  Award,
  FileMusic,
  Check,
  ArrowRight,
  Mic,
  BookOpen,
  Sliders,
} from 'lucide-react';
import {
  SHARP_NAMES,
  TUNINGS,
  buildFretboardShape,
  getFretMidi,
  getScale,
  mod12,
  spellPitchClass,
  type PitchClass,
} from '../../theory';
import {
  InteractiveFretboard,
  type FretboardDot,
} from '../../components/Fretboard/InteractiveFretboard';
import { TabStrip } from '../../components/Tab/TabStrip';
import { audioEngine } from '../../audio/karplusEngine';
import {
  LIVE_THEORY_MODULE_LIST,
  buildLiveTheoryModule,
  type LiveTheoryModuleId,
} from '../../data/liveTheoryModules';
import { apiClient, type StudioScorePayload } from '../../api/client';
import { useStudioStore } from '../../store/useStudioStore';
import { PolyrhythmLabCard } from './PolyrhythmLabCard';
import { ScaleDrillStudioCard } from './ScaleDrillStudioCard';
import type { EvaluateTargetPayload } from '../practice/PerformanceEvaluatorModal';
import { RichInlineText } from '../../components/RichInlineText';

export interface ConservatoryTheoryViewProps {
  onOpenInFretboard: (rootPc: PitchClass, scaleId: string) => void;
  onLaunchEvaluator?: (target: EvaluateTargetPayload) => void;
  onSendToStudio?: (score: StudioScorePayload) => void;
  onNotify?: (msg: string) => void;
  embedded?: boolean;
}

type TheoryViewFilter = 'all' | 'drills' | 'theory' | 'practice';

export const ConservatoryTheoryView: React.FC<ConservatoryTheoryViewProps> = ({
  onOpenInFretboard,
  onLaunchEvaluator,
  onSendToStudio,
  onNotify,
  embedded = false,
}) => {
  const storeRootPc = useStudioStore((s) => s.rootPc);
  const setStoreRootPc = useStudioStore((s) => s.setRootPc);
  const storeModuleId = useStudioStore((s) => s.activeTheoryModuleId);
  const setStoreModuleId = useStudioStore((s) => s.setActiveTheoryModuleId);

  const [moduleId, setModuleId] = useState<LiveTheoryModuleId>(
    storeModuleId || 'foundations_intervals'
  );
  const [rootPc, setRootPcState] = useState<PitchClass>(storeRootPc ?? 9);
  const [viewFilter, setViewFilter] = useState<TheoryViewFilter>('all');
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [masteredIds, setMasteredIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem('gap_theory_mastered');
      return raw ? new Set<string>(JSON.parse(raw)) : new Set<string>();
    } catch {
      return new Set<string>();
    }
  });
  const [activeEtudeIdx, setActiveEtudeIdx] = useState<number>(-1);
  const timersRef = useRef<number[]>([]);

  const clearPlaybackTimers = () => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
    setActiveEtudeIdx(-1);
  };

  useEffect(() => {
    setRootPcState(storeRootPc);
  }, [storeRootPc]);

  useEffect(() => {
    if (storeModuleId) setModuleId(storeModuleId);
  }, [storeModuleId]);

  useEffect(() => {
    apiClient.getProgress().then((res) => {
      if (res?.ok && Array.isArray(res.progress)) {
        const done = new Set<string>();
        for (const p of res.progress) {
          if (p.completed && p.item_key.startsWith('theory_mod:')) {
            done.add(p.item_key.replace('theory_mod:', ''));
          }
        }
        if (done.size > 0) {
          setMasteredIds((prev) => new Set([...prev, ...done]));
        }
      }
    });
    return () => clearPlaybackTimers();
  }, []);

  const handleSelectKey = (pc: PitchClass) => {
    setRootPcState(pc);
    setStoreRootPc(pc);
  };

  const handleSelectModule = (id: LiveTheoryModuleId) => {
    clearPlaybackTimers();
    setModuleId(id);
    setStoreModuleId(id);
  };

  const toggleModuleMastered = async (id: LiveTheoryModuleId, nextDone: boolean) => {
    setMasteredIds((prev) => {
      const next = new Set(prev);
      if (nextDone) next.add(id);
      else next.delete(id);
      try {
        localStorage.setItem('gap_theory_mastered', JSON.stringify(Array.from(next)));
      } catch {}
      return next;
    });
    await apiClient.saveProgress({
      item_key: `theory_mod:${id}`,
      item_type: 'theory_module',
      completed: nextDone,
    });
    if (nextDone) {
      onNotify?.(`Módulo "${LIVE_THEORY_MODULE_LIST.find((m) => m.id === id)?.shortLabel}" marcado como dominado!`);
    }
  };

  const mod = useMemo(() => buildLiveTheoryModule(moduleId, rootPc), [moduleId, rootPc]);

  const fretboardDots = useMemo<FretboardDot[]>(() => {
    const sc = getScale(mod.scaleIdForFretboard);
    const shape = buildFretboardShape({
      rootPc,
      degrees: sc.degrees,
      tuning: TUNINGS.standard,
      system: 'full',
      positionIndex: 0,
    });
    return shape.notes.slice(0, 60).map((n) => ({
      s: n.s,
      f: n.f,
      label: spellPitchClass(mod12(n.midi), false),
      role: n.degree.semi === 0 ? 'root' : n.degree.semi === 11 || n.degree.semi === 1 || n.degree.semi === 6 ? 'characteristic' : 'scale',
    }));
  }, [mod.scaleIdForFretboard, rootPc]);

  const playSequence = (midis: number[]) => {
    clearPlaybackTimers();
    midis.forEach((m, idx) => {
      timersRef.current.push(
        window.setTimeout(() => audioEngine.playNote(m, 0.42, 0.26, ''), idx * 210)
      );
    });
  };

  const playGuideToneProgression = () => {
    if (!mod.guideToneChain?.length) return;
    clearPlaybackTimers();
    mod.guideToneChain.forEach((step, idx) => {
      timersRef.current.push(
        window.setTimeout(() => audioEngine.playChord(step.midis, false), idx * 950)
      );
    });
  };

  const playAppliedEtude = () => {
    clearPlaybackTimers();
    const qMs = 60000 / Math.max(40, mod.etudeBpm);
    const durMs = (d: string) => (d === '1' ? qMs * 4 : d === '2' ? qMs * 2 : d === '4' ? qMs : d === '16' ? qMs * 0.25 : qMs * 0.5);
    let acc = 0;
    mod.etudeBeats.forEach((b, idx) => {
      const len = durMs(b.dur || '8');
      const prim = b.notes[0];
      if (prim) {
        const midi = getFretMidi(TUNINGS.standard, prim.s - 1, prim.f);
        timersRef.current.push(
          window.setTimeout(() => {
            setActiveEtudeIdx(idx);
            audioEngine.playNote(midi, Math.max(0.2, (len / 1000) * 0.9), 0.34, '');
          }, acc)
        );
      }
      acc += len;
    });
    timersRef.current.push(window.setTimeout(() => setActiveEtudeIdx(-1), acc + 120));
  };

  const handlePickAnswer = (qi: number, oi: number) => {
    const key = `${moduleId}_${rootPc}_${qi}`;
    if (answers[key] !== undefined) return;
    const next = { ...answers, [key]: oi };
    setAnswers(next);

    const allCorrect = mod.quiz.every((q, idx) => {
      const k = `${moduleId}_${rootPc}_${idx}`;
      return next[k] === q.correctIndex;
    });
    if (allCorrect && !masteredIds.has(moduleId)) {
      toggleModuleMastered(moduleId, true);
    }
  };

  const masteredCount = LIVE_THEORY_MODULE_LIST.filter((m) => masteredIds.has(m.id)).length;
  const isCurrentMastered = masteredIds.has(moduleId);
  const progressPct = Math.round((masteredCount / LIVE_THEORY_MODULE_LIST.length) * 100);

  const showDrills = viewFilter === 'all' || viewFilter === 'drills';
  const showTheory = viewFilter === 'all' || viewFilter === 'theory';
  const showPractice = viewFilter === 'all' || viewFilter === 'practice';

  const mainStage = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Top Sticky Module Header + 12-Key Live Transposer + View Filter */}
      <div className="card" style={{ borderColor: 'var(--accent)', padding: '12px 15px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
          <span className="pill pill-emerald mono">
            <Award size={12} /> CONSERVATÓRIO TEORIA VIVA: {masteredCount}/{LIVE_THEORY_MODULE_LIST.length} MÓDULOS DOMINADOS
          </span>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${isCurrentMastered ? 'btn-emerald' : ''}`}
              onClick={() => toggleModuleMastered(moduleId, !isCurrentMastered)}
            >
              <Check size={13} /> {isCurrentMastered ? 'Módulo Dominado' : 'Marcar como Dominado'}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-blue"
              onClick={() => onOpenInFretboard(rootPc, mod.scaleIdForFretboard)}
            >
              <Compass size={13} /> Abrir {SHARP_NAMES[rootPc]} no Braço
            </button>
          </div>
        </div>

        {/* Inline Module Chips only in embedded mode (standalone uses clean Left Sidebar) */}
        {embedded && (
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 10 }}>
            {LIVE_THEORY_MODULE_LIST.map((m) => {
              const active = moduleId === m.id;
              const done = masteredIds.has(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  className={`btn btn-sm ${active ? 'btn-primary' : ''}`}
                  onClick={() => handleSelectModule(m.id)}
                >
                  {done && <Check size={12} style={{ color: active ? '#0b0d10' : 'var(--emerald)' }} />}
                  {m.shortLabel}
                </button>
              );
            })}
          </div>
        )}

        {/* 12-Key Live Transposer Bar */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center', marginBottom: 10 }}>
          <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--emerald)', marginRight: 4 }}>
            <Sparkles size={11} style={{ verticalAlign: 'middle' }} /> TRANSPOR AULA AO VIVO (12 TONS):
          </span>
          {SHARP_NAMES.map((nm, pc) => (
            <button
              key={pc}
              type="button"
              className={`btn btn-sm mono ${rootPc === pc ? 'btn-emerald' : ''}`}
              style={{ padding: '3px 8px' }}
              onClick={() => handleSelectKey(pc as PitchClass)}
            >
              {nm}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <span className="pill pill-accent">{mod.badge}</span>
            <h2 style={{ margin: '6px 0 3px', fontSize: 19 }}>{mod.title}</h2>
            <div className="mono" style={{ fontSize: 12, color: 'var(--emerald)' }}>{mod.subtitle}</div>
          </div>

          <div style={{ display: 'inline-flex', gap: 4, flexWrap: 'wrap', background: 'var(--bg-subtle)', padding: 3, borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
            {(
              [
                ['all', 'Tudo (Completo)'],
                ['drills', 'Treino Sobe & Desce'],
                ['theory', 'Teoria & Harmonia'],
                ['practice', 'Estudo & Quiz'],
              ] as const
            ).map(([fid, flbl]) => (
              <button
                key={fid}
                type="button"
                className={`btn btn-sm ${viewFilter === fid ? 'btn-primary' : ''}`}
                style={{ border: 'none', padding: '4px 9px' }}
                onClick={() => setViewFilter(fid)}
              >
                {flbl}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* SECTION 1: DEDICATED "SOBE & DESCE" SCALE DRILL STUDIO */}
      {showDrills && (
        <ScaleDrillStudioCard
          rootPc={rootPc}
          moduleTitle={mod.title}
          moduleScales={mod.moduleScales}
          defaultScaleId={mod.scaleIdForFretboard}
          onLaunchEvaluator={onLaunchEvaluator}
          onSendToStudio={onSendToStudio}
          onOpenInFretboard={onOpenInFretboard}
          onNotify={onNotify}
        />
      )}

      {/* SECTION 2: DEEP CONSERVATORY TREATISE + POLYRHYTHM LAB */}
      {showTheory && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10 }}>
            {mod.sections.map((sec, idx) => (
              <div key={idx} className="card">
                <div style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--accent)', marginBottom: 6 }}>{sec.heading}</div>
                <div style={{ fontSize: 12.5, lineHeight: 1.65, color: 'var(--text-muted)', whiteSpace: 'pre-line' }}>
                  <RichInlineText text={sec.body} />
                </div>
              </div>
            ))}
          </div>

          {mod.hasPolyrhythmLab && <PolyrhythmLabCard />}

          {/* CLICKABLE HARMONIC FIELD + GUIDE TONES + A vs. B AUDIO LAB */}
          <div className="card">
            <span className="pill pill-blue" style={{ marginBottom: 8 }}>CAMPO HARMÔNICO • {mod.harmonicFieldTitle}</span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 7, marginTop: 8, marginBottom: 14 }}>
              {mod.harmonicField.map((ch, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="card-subtle"
                  onClick={() => audioEngine.playChord(ch.midis, false)}
                  style={{ textAlign: 'left', cursor: 'pointer', padding: '9px 10px' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="mono" style={{ fontSize: 10, color: 'var(--accent)', fontWeight: 800 }}>{ch.roman}</span>
                    <Volume2 size={12} style={{ color: 'var(--emerald)' }} />
                  </div>
                  <div className="mono" style={{ fontSize: 15, fontWeight: 900, marginTop: 2 }}>{ch.symbol}</div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>{ch.role}</div>
                </button>
              ))}
            </div>

            {mod.guideToneChain && (
              <div className="oled-display" style={{ padding: '12px 14px', marginBottom: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                  <span className="mono" style={{ fontSize: 11, fontWeight: 800, color: 'var(--emerald)' }}>
                    CADEIA DE NOTAS-GUIA (3ª ↔ 7ª) EM {SHARP_NAMES[rootPc]}
                  </span>
                  <button type="button" className="btn btn-sm btn-emerald" onClick={playGuideToneProgression}>
                    <Volume2 size={12} /> Ouvir Cadência II–V–I Completa
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 8 }}>
                  {mod.guideToneChain.map((step, si) => (
                    <div key={si} className="card-subtle" style={{ padding: '9px 11px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong className="mono" style={{ fontSize: 14, color: 'var(--accent)' }}>{step.chordSymbol}</strong>
                        <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>{step.roman}</span>
                      </div>
                      <div className="mono" style={{ fontSize: 12, marginTop: 4 }}>
                        3ª: <strong style={{ color: 'var(--blue)' }}>{step.thirdName}</strong> • 7ª: <strong style={{ color: 'var(--emerald)' }}>{step.seventhName}</strong>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                        <ArrowRight size={11} style={{ verticalAlign: 'middle' }} /> {step.resolutionHint}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {mod.comparisons.map((cmp, idx) => (
                <div key={idx} className="card-subtle" style={{ padding: '11px 13px' }}>
                  <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 6 }}>
                    <span className="pill pill-accent mono" style={{ fontSize: 10, marginRight: 6 }}>A VS B</span>
                    {cmp.title}
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                    <button type="button" className="btn btn-sm btn-blue" onClick={() => playSequence(cmp.midisA)}>
                      <Volume2 size={12} /> {cmp.labelA}
                    </button>
                    <button type="button" className="btn btn-sm btn-emerald" onClick={() => playSequence(cmp.midisB)}>
                      <Volume2 size={12} /> {cmp.labelB}
                    </button>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    <RichInlineText text={cmp.takeaway} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* SECTION 3: 4-STYLE APPLICATION + APPLIED ETUDE + DYNAMIC QUIZ */}
      {showPractice && (
        <>
          <div className="card">
            <span className="pill pill-emerald" style={{ marginBottom: 8 }}>
              APLICAÇÃO REAL NOS 4 ESTILOS + MAPA NO BRAÇO ({SHARP_NAMES[rootPc]})
            </span>
            <div className="grid-2" style={{ gap: 8, marginTop: 8, marginBottom: 12 }}>
              {mod.styleApplications.map((st) => (
                <div key={st.style} className="card-subtle" style={{ padding: '9px 11px' }}>
                  <strong style={{ fontSize: 12, color: 'var(--accent)' }}>{st.style}:</strong>{' '}
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    <RichInlineText text={st.text} />
                  </span>
                </div>
              ))}
            </div>

            {!showDrills && (
              <InteractiveFretboard tuning={TUNINGS.standard} dots={fretboardDots} maxFret={15} compact />
            )}

            <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <span className="pill pill-accent mono">ESTUDO APLICADO EM {SHARP_NAMES[rootPc]} • {mod.etudeBpm} BPM</span>
                  <div style={{ fontSize: 14, fontWeight: 800, marginTop: 4 }}>{mod.etudeTitle}</div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-sm btn-blue" onClick={playAppliedEtude}>
                    <Volume2 size={13} /> Ouvir Estudo
                  </button>
                  {onLaunchEvaluator && (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() =>
                        onLaunchEvaluator({
                          itemKey: `theory:${mod.id}:pc${rootPc}`,
                          title: mod.etudeTitle,
                          category: 'custom',
                          bpm: mod.etudeBpm,
                          beats: mod.etudeBeats,
                          techniqueFamily: mod.etudeTechniqueFamily,
                        })
                      }
                    >
                      <Mic size={13} /> Avaliar no Maestro 5ms
                    </button>
                  )}
                  {onSendToStudio && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() =>
                        onSendToStudio({
                          title: mod.etudeTitle,
                          bpm: mod.etudeBpm,
                          rootPc,
                          beats: mod.etudeBeats,
                        })
                      }
                    >
                      <FileMusic size={13} /> Estúdio TAB
                    </button>
                  )}
                </div>
              </div>
              <TabStrip beats={mod.etudeBeats} activeIdx={activeEtudeIdx} maxBeats={24} />
            </div>
          </div>

          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span className="pill pill-accent">QUIZ DINÂMICO EM {SHARP_NAMES[rootPc]} (3 PERGUNTAS)</span>
              <button type="button" className="btn btn-sm" onClick={() => setAnswers({})}>
                <RotateCcw size={12} /> Refazer
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {mod.quiz.map((q, qi) => {
                const key = `${moduleId}_${rootPc}_${qi}`;
                const chosen = answers[key];
                return (
                  <div key={key} className="card-subtle" style={{ padding: '10px 12px' }}>
                    <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>{qi + 1}. <RichInlineText text={q.question} /></div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 6 }}>
                      {q.options.map((opt, oi) => {
                        const isPicked = chosen === oi;
                        const isRight = oi === q.correctIndex;
                        return (
                          <button
                            key={oi}
                            type="button"
                            className="card-subtle"
                            onClick={() => handlePickAnswer(qi, oi)}
                            style={{
                              textAlign: 'left',
                              cursor: chosen === undefined ? 'pointer' : 'default',
                              padding: '8px 10px',
                              fontSize: 12,
                              borderColor: chosen !== undefined ? (isRight ? 'var(--emerald)' : isPicked ? 'var(--rose)' : 'var(--border)') : 'var(--border)',
                              borderWidth: chosen !== undefined && (isRight || isPicked) ? 2 : 1,
                            }}
                          >
                            <RichInlineText text={opt} />
                          </button>
                        );
                      })}
                    </div>
                    {chosen !== undefined && (
                      <div style={{ marginTop: 6, fontSize: 12, color: chosen === q.correctIndex ? 'var(--emerald)' : 'var(--accent)' }}>
                        <CheckCircle2 size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                        <RichInlineText text={q.explanation} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );

  if (embedded) {
    return mainStage;
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '238px minmax(0, 1fr)', height: '100%', minHeight: 0, overflow: 'hidden' }}>
      {/* Clean 238px Left Conservatory Curriculum Sidebar */}
      <aside
        style={{
          borderRight: '1px solid var(--border-subtle)',
          background: 'rgba(13, 19, 29, 0.78)',
          padding: '10px 9px',
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          overflowY: 'auto',
        }}
        aria-label="Módulos de Teoria Viva"
      >
        <div style={{ padding: '4px 6px 8px', borderBottom: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
            <span className="mono" style={{ fontSize: 10, fontWeight: 800, color: 'var(--accent)', letterSpacing: '0.05em', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <BookOpen size={12} /> CURRÍCULO ({masteredCount}/{LIVE_THEORY_MODULE_LIST.length})
            </span>
            <span className="mono" style={{ fontSize: 10, color: 'var(--emerald)' }}>{progressPct}%</span>
          </div>
          <div style={{ height: 4, borderRadius: 99, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${progressPct}%`, background: 'var(--emerald)' }} />
          </div>
          <button
            type="button"
            className="btn btn-sm btn-emerald"
            style={{ width: '100%', marginTop: 8, justifyContent: 'center' }}
            onClick={() => setViewFilter((f) => (f === 'drills' ? 'all' : 'drills'))}
          >
            <Sliders size={12} /> {viewFilter === 'drills' ? 'Ver Tudo + Teoria' : 'Focar: Sobe & Desce'}
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {LIVE_THEORY_MODULE_LIST.map((m) => {
            const active = moduleId === m.id;
            const done = masteredIds.has(m.id);
            return (
              <button
                key={m.id}
                type="button"
                className={`ws-sidebar-btn ${active ? 'active' : ''}`}
                style={{ padding: '7px 8px', fontSize: 11.5 }}
                onClick={() => handleSelectModule(m.id)}
              >
                <span style={{ flex: 1, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {m.shortLabel}
                </span>
                {done ? (
                  <Check size={12} style={{ color: 'var(--emerald)', flexShrink: 0 }} />
                ) : (
                  <span className="mono" style={{ fontSize: 9.5, color: 'var(--text-dim)', flexShrink: 0 }}>
                    {m.stageCode}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </aside>

      {/* Scrollable Main Stage */}
      <div className="ws-pane-scroll" style={{ padding: '12px 16px' }}>
        {mainStage}
      </div>
    </div>
  );
};
