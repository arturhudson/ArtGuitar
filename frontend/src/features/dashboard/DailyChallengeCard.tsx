// ============================================================================
// ARTGUITAR 3.0 — Phase B: Daily 5-Question Challenge (2 min) with SQLite Streak
// 5 varied conservatory questions seeded deterministically by YYYY-MM-DD:
//   1. Ear Training (live Karplus-Strong interval/chord)
//   2. Fretboard Note/Degree Identification
//   3. Functional Harmony (V7 -> I / Modal Interchange)
//   4. Symmetric Cycles (b3rds / M3rds / Triad Pairs)
//   5. Style Application (Rock/Metal, Blues, Jazz, Country)
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { Flame, Volume2, CheckCircle2, Sparkles, Play } from 'lucide-react';
import {
  SHARP_NAMES,
  TUNINGS,
  buildCycleChords,
  formatChordSymbol,
  getFretMidi,
  mod12,
  type PitchClass,
} from '../../theory';
import { audioEngine } from '../../audio/karplusEngine';
import { apiClient } from '../../api/client';

interface DailyQuestion {
  category: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  playMidis?: number[];
}

function hashDayKey(dk: string): number {
  let h = 2166136261;
  for (let i = 0; i < dk.length; i++) {
    h ^= dk.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function buildDaily5Questions(dayKey: string): DailyQuestion[] {
  const seed = hashDayKey(dayKey);
  const root1 = (seed % 12) as PitchClass;
  const root2 = ((seed + 5) % 12) as PitchClass;
  const root3 = ((seed + 7) % 12) as PitchClass;

  // Q1: Ear — Major vs Minor vs Dom7 triad/tetrad
  const earQuals = [
    { label: 'Tríade Maior (1–3–5)', intervals: [0, 4, 7] },
    { label: 'Tríade Menor (1–b3–5)', intervals: [0, 3, 7] },
    { label: 'Dominante 7 (1–3–5–b7)', intervals: [0, 4, 7, 10] },
    { label: 'Meio-Diminuto (m7b5)', intervals: [0, 3, 6, 10] },
  ];
  const q1Idx = seed % earQuals.length;
  const q1Midis = earQuals[q1Idx].intervals.map((iv) => 48 + root1 + iv);

  // Q2: Fretboard — Identify note on string/fret
  const strIdx = (seed >> 2) % 6;
  const fret = 3 + ((seed >> 4) % 9);
  const q2Midi = getFretMidi(TUNINGS.standard, strIdx, fret);
  const q2Pc = mod12(q2Midi);
  const q2Opts = [
    SHARP_NAMES[q2Pc],
    SHARP_NAMES[mod12(q2Pc + 1)],
    SHARP_NAMES[mod12(q2Pc + 2)],
    SHARP_NAMES[mod12(q2Pc + 5)],
  ];
  const q2Shift = seed % 4;
  const q2Rotated = q2Opts.map((_, i) => q2Opts[(i + q2Shift) % 4]);
  const q2Correct = q2Rotated.indexOf(SHARP_NAMES[q2Pc]);
  const strNames = ['1ª (e)', '2ª (B)', '3ª (G)', '4ª (D)', '5ª (A)', '6ª (E)'];

  // Q3: Functional Harmony — V7 -> I resolution
  const domSym = formatChordSymbol(root2, '7');
  const resPc = mod12(root2 + 5) as PitchClass;
  const resSym = formatChordSymbol(resPc, 'Maj7');
  const q3Pool = [
    resSym,
    formatChordSymbol(mod12(root2 + 2) as PitchClass, 'm7'),
    formatChordSymbol(mod12(root2 + 7) as PitchClass, 'Maj7'),
    formatChordSymbol(mod12(root2 + 10) as PitchClass, 'Maj7'),
  ];
  const q3Shift = (seed + 1) % 4;
  const q3Opts = q3Pool.map((_, i) => q3Pool[(i + q3Shift) % 4]);

  // Q4: Symmetric Cycles — Next chord in b3rds!
  const cyc = buildCycleChords(root3, 'm7', 'minor_thirds');
  const q4Pool = [
    cyc[1].symbol,
    formatChordSymbol(mod12(root3 + 2) as PitchClass, 'm7'),
    formatChordSymbol(mod12(root3 + 4) as PitchClass, 'm7'),
    formatChordSymbol(mod12(root3 + 5) as PitchClass, 'm7'),
  ];
  const q4Shift = (seed + 2) % 4;
  const q4Opts = q4Pool.map((_, i) => q4Pool[(i + q4Shift) % 4]);

  // Q5: Style Application
  const styleBank: DailyQuestion[] = [
    {
      category: 'Aplicação • Rock & Metal',
      prompt: 'Qual modo sobre um acorde dominante (ex.: E7) gera a tensão Neoclássica/Metal com b2 e 3ª Maior?',
      options: ['Jônio', 'Frígio Dominante (5º modo da Menor Harmônica)', 'Lídio', 'Pentatônica Maior'],
      correctIndex: 1,
      explanation: 'O Frígio Dominante (1 – b2 – 3 – 4 – 5 – b6 – b7) é a assinatura de Yngwie Malmsteen, Symphony X e A7X.',
    },
    {
      category: 'Aplicação • Blues & Country',
      prompt: 'Qual técnica de fraseado cria o som "doce e agressivo" clássico do Blues/Country sobre acordes dominantes?',
      options: ['Misturar 3ª Menor (b3) resolvendo com bend/hammer na 3ª Maior (3)', 'Evitar a 3ª completamente', 'Tocar apenas Lócrio', 'Usar só semínimas sem bend'],
      correctIndex: 0,
      explanation: 'A hibridização b3 → 3 (com micro-bend de ¼ tom ou hammer-on) é o coração do Blues e Country.',
    },
    {
      category: 'Aplicação • Jazz & Fusion',
      prompt: 'Quais 2 notas definem o Voice Leading mínimo (condução de vozes) em uma cadência ii–V–I?',
      options: ['Apenas Tônica e 5ª', 'As notas-guia: 3ª e 7ª de cada acorde (movendo ½ tom!)', 'Apenas a 9ª', 'Cordas soltas aleatórias'],
      correctIndex: 1,
      explanation: 'A 7ª do acorde ii cai exatamente ½ tom para virar a 3ª do acorde V7, e a 7ª do V7 cai ½ tom para a 3ª do I!',
    },
  ];

  return [
    {
      category: '1/5 • Ouvido',
      prompt: `Clique em "Ouvir" e identifique a qualidade do acorde tocado em ${SHARP_NAMES[root1]}:`,
      options: earQuals.map((e) => e.label),
      correctIndex: q1Idx,
      explanation: `O acorde tocado foi ${SHARP_NAMES[root1]} — ${earQuals[q1Idx].label}.`,
      playMidis: q1Midis,
    },
    {
      category: '2/5 • Braço',
      prompt: `Qual nota está na ${strNames[strIdx]}, Casa ${fret} (afinação padrão)?`,
      options: q2Rotated,
      correctIndex: q2Correct,
      explanation: `Na ${strNames[strIdx]}, a casa ${fret} é exatamente a nota ${SHARP_NAMES[q2Pc]}.`,
      playMidis: [q2Midi],
    },
    {
      category: '3/5 • Harmonia Funcional',
      prompt: `Para qual acorde de tônica o dominante ${domSym} resolve com maior força natural (V7 → I)?`,
      options: q3Opts,
      correctIndex: q3Opts.indexOf(resSym),
      explanation: `${domSym} é o V7 de ${resSym} (5ª justa abaixo).`,
    },
    {
      category: '4/5 • Ciclos Simétricos (b3rds)',
      prompt: `Começando em ${cyc[0].symbol}, qual é o próximo arpejo no Ciclo em Terças Menores (b3rds • +3 semitons)?`,
      options: q4Opts,
      correctIndex: q4Opts.indexOf(cyc[1].symbol),
      explanation: `Em b3rds (+3 semitons): ${cyc.map((c) => c.symbol).join(' → ')}.`,
    },
    styleBank[seed % styleBank.length],
  ];
}

export const DailyChallengeCard: React.FC<{ onNotify?: (msg: string) => void }> = ({ onNotify }) => {
  const todayKey = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const questions = useMemo(() => buildDaily5Questions(todayKey), [todayKey]);

  const [status, setStatus] = useState<{
    completed_today: boolean;
    today_run: { score: number; total: number } | null;
    current_streak: number;
    best_streak: number;
  }>({ completed_today: false, today_run: null, current_streak: 0, best_streak: 0 });

  const [open, setOpen] = useState<boolean>(false);
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [startedAt, setStartedAt] = useState<number>(0);

  useEffect(() => {
    apiClient.getDailyChallengeStatus(todayKey).then((res) => {
      if (res?.ok) {
        setStatus({
          completed_today: res.completed_today,
          today_run: res.today_run,
          current_streak: res.current_streak,
          best_streak: res.best_streak,
        });
      }
    });
  }, [todayKey]);

  const startChallenge = () => {
    setOpen(true);
    setStepIdx(0);
    setAnswers([]);
    setStartedAt(Date.now());
  };

  const curQ = questions[stepIdx];
  const chosen = answers[stepIdx];
  const isFinished = answers.length === questions.length && stepIdx === questions.length - 1 && chosen !== undefined;

  const pickOption = async (optIdx: number) => {
    if (chosen !== undefined) return;
    const next = [...answers];
    next[stepIdx] = optIdx;
    setAnswers(next);

    if (stepIdx === questions.length - 1) {
      const score = next.reduce((acc, ans, idx) => acc + (ans === questions[idx].correctIndex ? 1 : 0), 0);
      const durSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      const res = await apiClient.submitDailyChallenge({
        day_key: todayKey,
        score,
        total: questions.length,
        duration_sec: durSec,
        answers: next,
      });
      if (res?.ok) {
        setStatus({
          completed_today: true,
          today_run: { score, total: questions.length },
          current_streak: res.current_streak,
          best_streak: res.best_streak,
        });
        onNotify?.(`Desafio Diário concluído: ${score}/${questions.length}! Streak: ${res.current_streak} dia(s).`);
      }
    }
  };

  return (
    <div className="card" style={{ borderColor: status.completed_today ? 'var(--emerald)' : 'var(--accent)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <span className="pill pill-accent">
            <Sparkles size={11} /> DESAFIO DIÁRIO (5 PERGUNTAS • 2 MIN)
          </span>
          <h3 style={{ margin: '6px 0 2px', fontSize: 16 }}>
            Ouvido + Braço + Harmonia + Ciclos b3rds + Estilo
          </h3>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {status.completed_today && status.today_run
              ? `Concluído hoje: ${status.today_run.score}/${status.today_run.total} acertos!`
              : 'Mantenha seu cérebro musical afiado em 2 minutos por dia.'}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div className="card-subtle mono" style={{ padding: '6px 12px', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Flame size={15} style={{ color: status.current_streak > 0 ? '#f59e0b' : 'var(--text-muted)' }} />
            <span>Streak: <strong>{status.current_streak}d</strong></span>
            <span style={{ opacity: 0.5 }}>|</span>
            <span>Recorde: <strong>{status.best_streak}d</strong></span>
          </div>

          <button
            type="button"
            className={`btn btn-sm ${status.completed_today ? 'btn-emerald' : 'btn-primary'}`}
            onClick={open ? () => setOpen(false) : startChallenge}
          >
            {open ? 'Fechar' : status.completed_today ? <><CheckCircle2 size={13} /> Refazer Hoje</> : <><Play size={13} /> Iniciar Desafio (2 min)</>}
          </button>
        </div>
      </div>

      {open && curQ && (
        <div className="card-subtle" style={{ marginTop: 12, padding: '12px 14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <span className="pill pill-blue">{curQ.category}</span>
            {curQ.playMidis && (
              <button
                type="button"
                className="btn btn-sm btn-emerald"
                onClick={() => audioEngine.playChord(curQ.playMidis!, false)}
              >
                <Volume2 size={13} /> Ouvir Exemplo
              </button>
            )}
          </div>

          <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 10 }}>{curQ.prompt}</div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 6 }}>
            {curQ.options.map((opt, oi) => {
              const isPicked = chosen === oi;
              const isRight = oi === curQ.correctIndex;
              let borderColor = 'var(--border)';
              if (chosen !== undefined) {
                if (isRight) borderColor = 'var(--emerald)';
                else if (isPicked) borderColor = 'var(--rose)';
              }
              return (
                <button
                  key={oi}
                  type="button"
                  className="card-subtle"
                  onClick={() => pickOption(oi)}
                  style={{
                    textAlign: 'left',
                    cursor: chosen === undefined ? 'pointer' : 'default',
                    padding: '9px 11px',
                    borderColor,
                    borderWidth: chosen !== undefined && (isRight || isPicked) ? 2 : 1,
                    fontSize: 12.5,
                    fontWeight: isPicked || (chosen !== undefined && isRight) ? 800 : 500,
                  }}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          {chosen !== undefined && (
            <div style={{ marginTop: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ fontSize: 12, color: chosen === curQ.correctIndex ? 'var(--emerald)' : 'var(--accent)' }}>
                {chosen === curQ.correctIndex ? '✓ Certo! ' : '✗ Explicação: '}
                {curQ.explanation}
              </div>
              {!isFinished ? (
                <button type="button" className="btn btn-sm btn-primary" onClick={() => setStepIdx((i) => i + 1)}>
                  Próxima Pergunta →
                </button>
              ) : (
                <span className="pill pill-emerald">
                  <CheckCircle2 size={12} /> Desafio Salvo no Streak!
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
