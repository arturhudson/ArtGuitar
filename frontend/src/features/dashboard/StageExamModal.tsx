// ============================================================================
// ARTGUITAR OS — Sprint 1: Official 3-Gate Stage Promotion Exam Modal
//   - Gate 1: Live Knowledge Quiz (Ear + Fretboard + Harmony, >= 80%)
//   - Gate 2: Plugged Maestro Exam (Pitch >= 90%, Calibrated Pulse ±ms, Min BPM)
//   - Gate 3: 8-Bar Surprise Solo Mode (>= 6/8) OR 30–60s Evolution Diary Take
//   - Preserves already-passed gates across sessions in SQLite `stage_exam_attempts`!
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  CheckCircle2,
  Circle,
  Award,
  Mic,
  Volume2,
  Sparkles,
  Headphones,
} from 'lucide-react';
import { apiClient } from '../../api/client';
import { audioEngine } from '../../audio/karplusEngine';
import {
  buildStageExamQuestions,
  generateStageMechanicEtude,
  type PitchClass,
} from '../../theory';
import { SoloModePanel } from '../practice/SoloModePanel';
import { EvolutionDiaryPanel } from './EvolutionDiaryPanel';
import type { EvaluateTargetPayload } from '../practice/PerformanceEvaluatorModal';

interface StageExamModalProps {
  open: boolean;
  stageId: number;
  stageCode: string;
  stageTitle: string;
  scaleId: string;
  onClose: () => void;
  onLaunchMaestro: (target: EvaluateTargetPayload) => void;
  onPromoted: () => void;
  onNotify: (msg: string) => void;
}

export const StageExamModal: React.FC<StageExamModalProps> = ({
  open,
  stageId,
  stageCode,
  stageTitle,
  scaleId,
  onClose,
  onLaunchMaestro,
  onPromoted,
  onNotify,
}) => {
  const [activeGate, setActiveGate] = useState<1 | 2 | 3>(1);
  const [gate3Choice, setGate3Choice] = useState<'solo' | 'diary'>('solo');
  const [criteria, setCriteria] = useState({ min_quiz_pct: 80, min_pitch_pct: 90, max_spread_ms: 28, min_bpm: 85 });
  const [attempt, setAttempt] = useState({
    gate1_quiz_pct: 0,
    gate1_passed: 0,
    gate2_pitch_pct: 0,
    gate2_spread_ms: 999,
    gate2_bpm: 0,
    gate2_passed: 0,
    gate3_type: '',
    gate3_score: 0,
    gate3_passed: 0,
    promoted: 0,
  });

  const questions = useMemo(() => buildStageExamQuestions(stageId), [stageId]);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});

  const refreshExam = async () => {
    const res = await apiClient.getStageExam(stageId);
    if (res?.ok) {
      setCriteria(res.criteria);
      setAttempt(res.attempt);
    }
  };

  useEffect(() => {
    if (open) {
      refreshExam();
      setQuizAnswers({});
    }
  }, [open, stageId]);

  if (!open) return null;

  const submitGate1Quiz = async () => {
    const correct = questions.reduce((acc, q, idx) => acc + (quizAnswers[idx] === q.correctIndex ? 1 : 0), 0);
    const pct = Math.round((correct / questions.length) * 100);
    const res = await apiClient.recordStageExamGate(stageId, { gate: 1, quiz_pct: pct });
    await refreshExam();
    if (pct >= criteria.min_quiz_pct) {
      onNotify(`Portão 1 APROVADO com ${pct}%!`);
      if (res?.promoted_now) onPromoted();
    } else {
      onNotify(`Quiz em ${pct}% (mínimo ${criteria.min_quiz_pct}%). Revise e tente novamente!`);
    }
  };

  const launchGate2Maestro = () => {
    const etude = generateStageMechanicEtude({
      stageId,
      rootPc: ((stageId * 5) % 12) as PitchClass,
      scaleId: scaleId || 'dorian',
      targetBpm: criteria.min_bpm,
    });
    onLaunchMaestro({
      itemKey: `exam:stage:${stageId}`,
      title: `PROVA ${stageCode} — ${etude.title}`,
      category: 'custom',
      bpm: criteria.min_bpm,
      beats: etude.beats,
      examStageId: stageId,
      onExamTakeComplete: async ({ pitchPct, spreadMs, bpm }) => {
        const res = await apiClient.recordStageExamGate(stageId, {
          gate: 2,
          pitch_pct: pitchPct,
          spread_ms: spreadMs,
          bpm,
        });
        await refreshExam();
        if (pitchPct >= criteria.min_pitch_pct && spreadMs <= criteria.max_spread_ms && bpm >= criteria.min_bpm) {
          onNotify(`Portão 2 APROVADO! Pitch ${pitchPct}% • Pulso ±${Math.round(spreadMs)}ms • ${bpm} BPM`);
          if (res?.promoted_now) onPromoted();
        } else {
          onNotify(`Take registrado (Pitch ${pitchPct}% / Pulso ±${Math.round(spreadMs)}ms / ${bpm} BPM). Meta: Pitch ≥${criteria.min_pitch_pct}%, Pulso ≤±${criteria.max_spread_ms}ms, BPM ≥${criteria.min_bpm}.`);
        }
      },
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose} style={{ zIndex: 90 }}>
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{ width: 'min(960px, 96vw)', maxHeight: '92vh', overflowY: 'auto', padding: 20 }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 14 }}>
          <div>
            <span className="pill pill-accent">
              <Award size={12} /> PROVA DE PROMOÇÃO DE ETAPA ({stageCode}) — 3 PORTÕES REAIS
            </span>
            <h2 style={{ margin: '6px 0 2px', fontSize: 19 }}>{stageTitle}</h2>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Os portões aprovados ficam salvos no SQLite entre sessões. Feche os 3 portões para subir automaticamente de faixa!
            </div>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose}><X size={15} /></button>
        </div>

        {attempt.promoted ? (
          <div className="card-subtle" style={{ padding: '12px 14px', marginBottom: 14, borderColor: 'var(--emerald)', color: 'var(--emerald)', fontWeight: 800 }}>
            <Sparkles size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            ETAPA {stageCode} APROVADA &amp; PROMOVIDA! Todos os 3 Portões concluídos com rigor de conservatório!
          </div>
        ) : null}

        {/* 3-GATE STEPPER */}
        <div className="grid-3" style={{ gap: 8, marginBottom: 14 }}>
          {[
            { g: 1 as const, title: 'Portão 1: Quiz Vivo', passed: Boolean(attempt.gate1_passed), detail: `Melhor: ${attempt.gate1_quiz_pct}% (meta ≥${criteria.min_quiz_pct}%)` },
            { g: 2 as const, title: 'Portão 2: Prova Maestro', passed: Boolean(attempt.gate2_passed), detail: `Pitch ${attempt.gate2_pitch_pct}% • ${attempt.gate2_bpm} BPM (meta ≥${criteria.min_pitch_pct}% / ${criteria.min_bpm} BPM)` },
            { g: 3 as const, title: 'Portão 3: Desafio / Diário', passed: Boolean(attempt.gate3_passed), detail: attempt.gate3_passed ? `Aprovado (${attempt.gate3_type})` : 'Solo 8 comp. OU Áudio 30–60s' },
          ].map((item) => (
            <button
              key={item.g}
              type="button"
              className="card-subtle"
              onClick={() => setActiveGate(item.g)}
              style={{
                textAlign: 'left',
                cursor: 'pointer',
                padding: '10px 12px',
                borderColor: item.passed ? 'var(--emerald)' : activeGate === item.g ? 'var(--accent)' : 'var(--border)',
                borderWidth: activeGate === item.g || item.passed ? 2 : 1,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 800, color: item.passed ? 'var(--emerald)' : 'var(--text-main)' }}>
                {item.passed ? <CheckCircle2 size={15} /> : <Circle size={15} />}
                {item.title}
              </div>
              <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 4 }}>{item.detail}</div>
            </button>
          ))}
        </div>

        {/* GATE 1: LIVE KNOWLEDGE QUIZ */}
        {activeGate === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {questions.map((q, qi) => (
              <div key={qi} className="card-subtle" style={{ padding: '10px 12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <strong style={{ fontSize: 13 }}>{q.prompt}</strong>
                  {q.playMidis && (
                    <button
                      type="button"
                      className="btn btn-sm btn-emerald"
                      onClick={() => {
                        if (q.playAsScale) {
                          q.playMidis!.forEach((m, i) =>
                            window.setTimeout(() => audioEngine.playNote(m, 0.42, 0.28, ''), i * 220)
                          );
                        } else {
                          audioEngine.playChord(q.playMidis!, false);
                        }
                      }}
                    >
                      <Volume2 size={12} /> Ouvir
                    </button>
                  )}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 6 }}>
                  {q.options.map((opt, oi) => (
                    <button
                      key={oi}
                      type="button"
                      className={`btn btn-sm ${quizAnswers[qi] === oi ? 'btn-primary' : ''}`}
                      style={{ justifyContent: 'flex-start', textAlign: 'left' }}
                      onClick={() => setQuizAnswers((prev) => ({ ...prev, [qi]: oi }))}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <button
              type="button"
              className="btn btn-primary"
              disabled={Object.keys(quizAnswers).length < questions.length}
              onClick={submitGate1Quiz}
            >
              Validar Portão 1 (Meta ≥ {criteria.min_quiz_pct}%)
            </button>
          </div>
        )}

        {/* GATE 2: PLUGGED MAESTRO EXAM */}
        {activeGate === 2 && (
          <div className="card-subtle" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 14, fontWeight: 800 }}>Critérios Objetivos do Portão 2 (Imune à Latência USB):</div>
            <div className="grid-3" style={{ gap: 8 }}>
              <div className="card" style={{ padding: '10px', textAlign: 'center' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>PITCH MÍNIMO</div>
                <div className="mono" style={{ fontSize: 20, fontWeight: 900, color: 'var(--emerald)' }}>≥ {criteria.min_pitch_pct}%</div>
              </div>
              <div className="card" style={{ padding: '10px', textAlign: 'center' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>PULSO INTERNO (±MS)</div>
                <div className="mono" style={{ fontSize: 20, fontWeight: 900, color: 'var(--blue)' }}>≤ ±{criteria.max_spread_ms}ms</div>
              </div>
              <div className="card" style={{ padding: '10px', textAlign: 'center' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>BPM MÍNIMO DA ETAPA</div>
                <div className="mono" style={{ fontSize: 20, fontWeight: 900, color: 'var(--accent)' }}>≥ {criteria.min_bpm} BPM</div>
              </div>
            </div>
            <button type="button" className="btn btn-primary" onClick={launchGate2Maestro}>
              <Mic size={14} /> Abrir Prova Plugada no Maestro
            </button>
          </div>
        )}

        {/* GATE 3: SURPRISE SOLO 8 BARS OR EVOLUTION DIARY AUDIO */}
        {activeGate === 3 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`btn btn-sm ${gate3Choice === 'solo' ? 'btn-primary' : ''}`}
                onClick={() => setGate3Choice('solo')}
              >
                <Sparkles size={13} /> Opção A: Desafio Surpresa (8 Compassos Modo Solo • ≥6/8)
              </button>
              <button
                type="button"
                className={`btn btn-sm ${gate3Choice === 'diary' ? 'btn-emerald' : ''}`}
                onClick={() => setGate3Choice('diary')}
              >
                <Headphones size={13} /> Opção B: Gravar Áudio no Diário de Evolução (30–60s)
              </button>
            </div>

            {gate3Choice === 'solo' ? (
              <SoloModePanel
                examSurpriseMode
                initialRootPc={((stageId * 5) % 12) as PitchClass}
                onNotify={onNotify}
                onExamComplete={async (hits) => {
                  const res = await apiClient.recordStageExamGate(stageId, {
                    gate: 3,
                    type: 'solo_surprise',
                    score: hits,
                  });
                  await refreshExam();
                  if (hits >= 6) {
                    onNotify(`Portão 3 APROVADO no Desafio Surpresa (${hits}/8)!`);
                    if (res?.promoted_now) onPromoted();
                  }
                }}
              />
            ) : (
              <EvolutionDiaryPanel
                stageId={stageId}
                defaultLabel={`Prova ${stageCode} — Take Oficial`}
                compact
                onNotify={onNotify}
                onTakeSaved={async (takeId) => {
                  const res = await apiClient.recordStageExamGate(stageId, {
                    gate: 3,
                    type: 'audio_diary',
                    diary_id: takeId,
                    score: 100,
                  });
                  await refreshExam();
                  onNotify(`Portão 3 APROVADO e salvo no Diário de Evolução!`);
                  if (res?.promoted_now) onPromoted();
                }}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};
