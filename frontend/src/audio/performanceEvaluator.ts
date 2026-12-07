// ============================================================================
// ARTGUITAR 2.0 — Real-Time Note-by-Note Performance Evaluator & Offline Coach
// Evaluates live guitar takes against any StudyBeat[] exercise or lick:
//   - Pitch accuracy (%) + bend/intonation cents error
//   - Timing accuracy (%) + per-note millisecond offset (-rush / +drag ms!)
//   - Per-bar accuracy heatmap identifying the exact weakest measure to loop
//   - Contextual Offline Coach ("Maestro ArtGuitar") generating a concrete
//     20-minute targeted practice prescription directly from take telemetry!
// ============================================================================

import { TUNINGS, getFretMidi, mod12, spellPitchClass, type StudyBeat, type TuningDef } from '../theory';

export interface CalibrationExerciseDef {
  id: string;
  title: string;
  subtitle: string;
  bpm: number;
  beats: StudyBeat[];
}

/**
 * Built-in clean calibration & accuracy check exercises so the guitarist can
 * immediately verify input signal, YIN pitch tracking, and ms timing accuracy!
 */
export const CALIBRATION_EXERCISES: readonly CalibrationExerciseDef[] = [
  {
    id: 'cal_open_strings',
    title: 'Calibração 1 — Cordas Soltas (E - A - D - G - B - e)',
    subtitle: 'Semínimas lentas • Ideal para testar afinação, gate e latência da interface',
    bpm: 76,
    beats: [
      { dur: '4', tech: '↓', notes: [{ s: 6, f: 0 }] },
      { dur: '4', tech: '↓', notes: [{ s: 5, f: 0 }] },
      { dur: '4', tech: '↓', notes: [{ s: 4, f: 0 }] },
      { dur: '4', tech: '↓', notes: [{ s: 3, f: 0 }] },
      { dur: '4', tech: '↓', notes: [{ s: 2, f: 0 }] },
      { dur: '4', tech: '↓', notes: [{ s: 1, f: 0 }] },
      { dur: '4', tech: '↓', notes: [{ s: 2, f: 0 }] },
      { dur: '4', tech: '↓', notes: [{ s: 3, f: 0 }] },
    ],
  },
  {
    id: 'cal_chromatic_5',
    title: 'Calibração 2 — Cromático 1-2-3-4 na Casa 5 (Semínimas)',
    subtitle: '8 notas estáveis (casas 5-6-7-8) • Perfeito para conferir precisão em ms',
    bpm: 84,
    beats: [
      { dur: '4', tech: '↓', notes: [{ s: 6, f: 5 }] },
      { dur: '4', tech: '↑', notes: [{ s: 6, f: 6 }] },
      { dur: '4', tech: '↓', notes: [{ s: 6, f: 7 }] },
      { dur: '4', tech: '↑', notes: [{ s: 6, f: 8 }] },
      { dur: '4', tech: '↓', notes: [{ s: 5, f: 5 }] },
      { dur: '4', tech: '↑', notes: [{ s: 5, f: 6 }] },
      { dur: '4', tech: '↓', notes: [{ s: 5, f: 7 }] },
      { dur: '4', tech: '↑', notes: [{ s: 5, f: 8 }] },
    ],
  },
  {
    id: 'cal_pent_am',
    title: 'Calibração 3 — Pentatônica Am Box 1 (Colcheias)',
    subtitle: 'Subindo da 6ª até 1ª corda • Testa troca de corda e timing de colcheias',
    bpm: 84,
    beats: [
      { dur: '8', tech: '↓', notes: [{ s: 6, f: 5 }] },
      { dur: '8', tech: '↑', notes: [{ s: 6, f: 8 }] },
      { dur: '8', tech: '↓', notes: [{ s: 5, f: 5 }] },
      { dur: '8', tech: '↑', notes: [{ s: 5, f: 7 }] },
      { dur: '8', tech: '↓', notes: [{ s: 4, f: 5 }] },
      { dur: '8', tech: '↑', notes: [{ s: 4, f: 7 }] },
      { dur: '8', tech: '↓', notes: [{ s: 3, f: 5 }] },
      { dur: '8', tech: '↑', notes: [{ s: 3, f: 7 }] },
      { dur: '8', tech: '↓', notes: [{ s: 2, f: 5 }] },
      { dur: '8', tech: '↑', notes: [{ s: 2, f: 8 }] },
      { dur: '8', tech: '↓', notes: [{ s: 1, f: 5 }] },
      { dur: '8', tech: '↑', notes: [{ s: 1, f: 8 }] },
    ],
  },
];

/**
 * Applies audio-interface latency compensation and filters double-trigger
 * transient glitches (same MIDI re-fired within `minSamePitchGapMs`).
 */
export function settleCapturedOnsets(
  raw: readonly CapturedOnsetEvent[],
  latencyCompMs = 0,
  minSamePitchGapMs = 65
): CapturedOnsetEvent[] {
  const out: CapturedOnsetEvent[] = [];
  for (const ev of raw) {
    const adjustedMs = Math.round(ev.timeMs - latencyCompMs);
    const prev = out[out.length - 1];
    if (prev && prev.midi === ev.midi && adjustedMs - prev.timeMs < minSamePitchGapMs) {
      continue;
    }
    out.push({ ...ev, timeMs: adjustedMs });
  }
  return out;
}

export interface ExpectedNoteEvent {
  index: number;
  barNumber: number;
  beatIndex: number;
  expectedMs: number;
  durationMs: number;
  expectedMidi: number;
  expectedNoteName: string;
  string: number;
  fret: number;
  tech: string;
}

export interface CapturedOnsetEvent {
  timeMs: number;
  midi: number;
  cents: number;
  rms: number;
}

export type NoteEvalStatus = 'perfect' | 'early' | 'late' | 'wrong_pitch' | 'missed';

export interface EvaluatedNoteResult {
  index: number;
  barNumber: number;
  expectedMs: number;
  expectedMidi: number;
  expectedNoteName: string;
  string: number;
  fret: number;
  tech: string;
  playedMidi: number | null;
  playedNoteName: string | null;
  offsetMs: number | null; // negative = rushed (adiantado), positive = dragged (atrasado)
  centsError: number | null;
  status: NoteEvalStatus;
  noteScore: number; // 0..100
}

export interface BarPerformanceSummary {
  barNumber: number;
  noteCount: number;
  score: number;
  pitchPct: number;
  timingPct: number;
  avgOffsetMs: number;
  tendency: 'rush' | 'drag' | 'tight';
}

export interface CoachStep {
  minutes: number;
  title: string;
  bpm: number;
  detail: string;
  loopBar?: number;
}

export interface CoachPrescription {
  headline: string;
  diagnosis: string;
  recommendedBpm: number;
  focusBar: number;
  steps: CoachStep[];
}

export interface TakeEvaluationReport {
  overallScore: number;
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
  pitchScore: number;
  timingScore: number;
  avgOffsetMs: number;
  tendency: 'rush' | 'drag' | 'tight';
  hitCount: number;
  missedCount: number;
  wrongPitchCount: number;
  totalNotes: number;
  weakestBar: number;
  barBreakdown: BarPerformanceSummary[];
  notes: EvaluatedNoteResult[];
  coach: CoachPrescription;
}

function durToQuarters(dur: string): number {
  const clean = String(dur || '8').replace('.', '');
  const base =
    clean === '1' ? 4 :
    clean === '2' ? 2 :
    clean === '4' ? 1 :
    clean === '16' ? 0.25 :
    clean === '32' ? 0.125 : 0.5;
  return String(dur).includes('.') ? base * 1.5 : base;
}

/**
 * Converts a StudyBeat[] sequence into an exact millisecond timeline with bar numbers
 * (assuming 4/4 = 4 quarter beats per bar). Optional barRange slices a targeted loop!
 */
export function buildExpectedTimeline(
  beats: readonly StudyBeat[],
  bpm: number,
  deltaFret = 0,
  tuning: TuningDef = TUNINGS.standard,
  barRange?: [number, number] | null
): { events: ExpectedNoteEvent[]; totalDurationMs: number; totalBars: number } {
  const quarterMs = 60000 / Math.max(40, bpm || 100);
  const raw: ExpectedNoteEvent[] = [];
  let cursorQuarters = 0;

  beats.forEach((b, bi) => {
    const q = durToQuarters(b.dur || '8');
    const barNum = Math.floor(cursorQuarters / 4) + 1;
    const notes = b.notes || [];
    if (notes.length > 0) {
      // For chords, track the top (most prominent melodic) note for monophonic pitch matching
      const primary = [...notes].sort((a, c) => a.s - c.s)[0];
      const f = Math.max(0, Math.min(24, primary.f + deltaFret));
      const s = Math.max(1, Math.min(6, primary.s));
      const midi = getFretMidi(tuning, s - 1, f);
      raw.push({
        index: raw.length,
        barNumber: barNum,
        beatIndex: bi,
        expectedMs: Math.round(cursorQuarters * quarterMs),
        durationMs: Math.round(q * quarterMs),
        expectedMidi: midi,
        expectedNoteName: spellPitchClass(mod12(midi), false),
        string: s,
        fret: f,
        tech: b.tech || '',
      });
    }
    cursorQuarters += q;
  });

  const totalBars = Math.max(1, Math.ceil(cursorQuarters / 4));

  if (barRange) {
    const [bStart, bEnd] = barRange;
    const filtered = raw.filter((e) => e.barNumber >= bStart && e.barNumber <= bEnd);
    if (filtered.length > 0) {
      const origin = filtered[0].expectedMs;
      const rebased = filtered.map((e, i) => ({
        ...e,
        index: i,
        expectedMs: e.expectedMs - origin,
      }));
      const last = rebased[rebased.length - 1];
      return {
        events: rebased,
        totalDurationMs: last.expectedMs + last.durationMs,
        totalBars,
      };
    }
  }

  return {
    events: raw,
    totalDurationMs: Math.round(cursorQuarters * quarterMs),
    totalBars,
  };
}

/**
 * Grades a captured guitar take against expected note events note-by-note.
 * Computes exact millisecond timing offset, pitch accuracy, per-bar heatmap & Coach plan.
 */
export function evaluateRecordedTake(
  expected: readonly ExpectedNoteEvent[],
  captured: readonly CapturedOnsetEvent[],
  bpm: number,
  title = 'Exercício'
): TakeEvaluationReport {
  if (!expected.length) {
    const emptyCoach = generateCoachPrescription(title, bpm, 0, 0, 0, 0, 'tight', 1, []);
    return {
      overallScore: 0,
      grade: 'D',
      pitchScore: 0,
      timingScore: 0,
      avgOffsetMs: 0,
      tendency: 'tight',
      hitCount: 0,
      missedCount: 0,
      wrongPitchCount: 0,
      totalNotes: 0,
      weakestBar: 1,
      barBreakdown: [],
      notes: [],
      coach: emptyCoach,
    };
  }

  const usedCap = new Set<number>();
  const results: EvaluatedNoteResult[] = [];

  for (const exp of expected) {
    // Search window scales naturally with note duration (min 150ms, max 340ms)
    const maxWindow = Math.max(150, Math.min(340, exp.durationMs * 0.88));

    let bestIdx = -1;
    let bestCost = Infinity;

    for (let ci = 0; ci < captured.length; ci++) {
      if (usedCap.has(ci)) continue;
      const cap = captured[ci];
      const dt = Math.abs(cap.timeMs - exp.expectedMs);
      if (dt > maxWindow) continue;
      const pitchMatch =
        cap.midi === exp.expectedMidi ||
        mod12(cap.midi) === mod12(exp.expectedMidi); // tolerate octave harmonic detection glitches
      const cost = dt + (pitchMatch ? 0 : 120);
      if (cost < bestCost) {
        bestCost = cost;
        bestIdx = ci;
      }
    }

    if (bestIdx < 0) {
      results.push({
        index: exp.index,
        barNumber: exp.barNumber,
        expectedMs: exp.expectedMs,
        expectedMidi: exp.expectedMidi,
        expectedNoteName: exp.expectedNoteName,
        string: exp.string,
        fret: exp.fret,
        tech: exp.tech,
        playedMidi: null,
        playedNoteName: null,
        offsetMs: null,
        centsError: null,
        status: 'missed',
        noteScore: 0,
      });
      continue;
    }

    usedCap.add(bestIdx);
    const cap = captured[bestIdx];
    const offsetMs = Math.round(cap.timeMs - exp.expectedMs);
    const absDt = Math.abs(offsetMs);
    const exactPitch = cap.midi === exp.expectedMidi || Math.abs(cap.midi - exp.expectedMidi) === 12;

    let status: NoteEvalStatus;
    let noteScore: number;

    if (!exactPitch) {
      status = 'wrong_pitch';
      noteScore = Math.max(15, Math.round(45 - absDt * 0.15));
    } else if (absDt <= 32) {
      status = 'perfect';
      noteScore = Math.max(92, Math.round(100 - absDt * 0.22 - Math.abs(cap.cents) * 0.1));
    } else if (offsetMs < 0) {
      status = 'early';
      noteScore = Math.max(45, Math.round(94 - (absDt - 32) * 0.38));
    } else {
      status = 'late';
      noteScore = Math.max(45, Math.round(94 - (absDt - 32) * 0.38));
    }

    results.push({
      index: exp.index,
      barNumber: exp.barNumber,
      expectedMs: exp.expectedMs,
      expectedMidi: exp.expectedMidi,
      expectedNoteName: exp.expectedNoteName,
      string: exp.string,
      fret: exp.fret,
      tech: exp.tech,
      playedMidi: cap.midi,
      playedNoteName: spellPitchClass(mod12(cap.midi), false),
      offsetMs,
      centsError: cap.cents,
      status,
      noteScore,
    });
  }

  const totalNotes = results.length;
  const hitNotes = results.filter((r) => r.status === 'perfect' || r.status === 'early' || r.status === 'late');
  const missedCount = results.filter((r) => r.status === 'missed').length;
  const wrongPitchCount = results.filter((r) => r.status === 'wrong_pitch').length;

  const pitchScore = Math.round((hitNotes.length / totalNotes) * 100);
  const timedNotes = results.filter((r) => r.offsetMs !== null);
  const timingScore = timedNotes.length
    ? Math.round(
        (timedNotes.reduce((acc, r) => acc + Math.max(0, 100 - Math.max(0, Math.abs(r.offsetMs!) - 20) * 0.55), 0) /
          totalNotes)
      )
    : 0;

  const avgOffsetMs = timedNotes.length
    ? Math.round((timedNotes.reduce((a, r) => a + (r.offsetMs ?? 0), 0) / timedNotes.length) * 10) / 10
    : 0;

  const tendency: 'rush' | 'drag' | 'tight' =
    avgOffsetMs <= -18 ? 'rush' : avgOffsetMs >= 18 ? 'drag' : 'tight';

  const overallScore = Math.round(results.reduce((a, r) => a + r.noteScore, 0) / totalNotes);
  const grade: 'S' | 'A' | 'B' | 'C' | 'D' =
    overallScore >= 93 ? 'S' :
    overallScore >= 84 ? 'A' :
    overallScore >= 72 ? 'B' :
    overallScore >= 55 ? 'C' : 'D';

  // Per-bar heatmap
  const barMap = new Map<number, EvaluatedNoteResult[]>();
  for (const r of results) {
    const arr = barMap.get(r.barNumber) ?? [];
    arr.push(r);
    barMap.set(r.barNumber, arr);
  }

  const barBreakdown: BarPerformanceSummary[] = Array.from(barMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([barNumber, items]) => {
      const bScore = Math.round(items.reduce((a, x) => a + x.noteScore, 0) / items.length);
      const bHits = items.filter((x) => x.status !== 'missed' && x.status !== 'wrong_pitch').length;
      const bPitch = Math.round((bHits / items.length) * 100);
      const bTimed = items.filter((x) => x.offsetMs !== null);
      const bOff = bTimed.length
        ? Math.round((bTimed.reduce((a, x) => a + (x.offsetMs ?? 0), 0) / bTimed.length) * 10) / 10
        : 0;
      const bTim = bTimed.length
        ? Math.round(
            bTimed.reduce((a, x) => a + Math.max(0, 100 - Math.max(0, Math.abs(x.offsetMs!) - 20) * 0.55), 0) /
              items.length
          )
        : 0;
      const bTend: 'rush' | 'drag' | 'tight' = bOff <= -18 ? 'rush' : bOff >= 18 ? 'drag' : 'tight';
      return {
        barNumber,
        noteCount: items.length,
        score: bScore,
        pitchPct: bPitch,
        timingPct: bTim,
        avgOffsetMs: bOff,
        tendency: bTend,
      };
    });

  const weakestBar = barBreakdown.length
    ? [...barBreakdown].sort((a, b) => a.score - b.score)[0].barNumber
    : 1;

  const coach = generateCoachPrescription(
    title,
    bpm,
    overallScore,
    pitchScore,
    timingScore,
    avgOffsetMs,
    tendency,
    weakestBar,
    barBreakdown
  );

  return {
    overallScore,
    grade,
    pitchScore,
    timingScore,
    avgOffsetMs,
    tendency,
    hitCount: hitNotes.length,
    missedCount,
    wrongPitchCount,
    totalNotes,
    weakestBar,
    barBreakdown,
    notes: results,
    coach,
  };
}

/**
 * Offline Deterministic Contextual Coach ("Maestro ArtGuitar" — zero API key!).
 * Reads exact ms timing errors, pitch drops, and weakest bars to prescribe a real
 * 20-minute surgical practice plan!
 */
export function generateCoachPrescription(
  title: string,
  bpm: number,
  overallScore: number,
  pitchScore: number,
  timingScore: number,
  avgOffsetMs: number,
  tendency: 'rush' | 'drag' | 'tight',
  weakestBar: number,
  bars: readonly BarPerformanceSummary[]
): CoachPrescription {
  const weakObj = bars.find((b) => b.barNumber === weakestBar);
  const absMs = Math.abs(Math.round(avgOffsetMs));

  if (overallScore >= 92) {
    const nextBpm = Math.min(220, Math.round(bpm * 1.07));
    return {
      headline: `Excelente domínio em ${bpm} BPM — pronto para subir para ${nextBpm} BPM!`,
      diagnosis: `Precisão geral de ${overallScore}% (Pitch ${pitchScore}% • Timing ${timingScore}% • desvio médio ${avgOffsetMs >= 0 ? '+' : ''}${avgOffsetMs}ms). Seu ataque está limpo e consistente.`,
      recommendedBpm: nextBpm,
      focusBar: weakestBar,
      steps: [
        { minutes: 4, title: 'Consolidação Relaxada', bpm, detail: `Toque "${title}" 4× seguidas em ${bpm} BPM focando zero tensão no pulso e limpeza de muting.` },
        { minutes: 6, title: 'Escalada de Velocidade', bpm: nextBpm, detail: `Ative o Speed Builder de ${bpm} até ${nextBpm} BPM (+2 BPM a cada 2 repetições limpas).` },
        { minutes: 5, title: 'Transposição no Braço', bpm: Math.round(bpm * 0.9), detail: 'Transponha o mesmo fraseado +5 casas (ou em outra região) para libertar da memória muscular fixa.' },
        { minutes: 5, title: 'Aplicação com Drone', bpm, detail: 'Ligue o Drone Harmônico no topo e improvise usando o motivo central como pergunta e resposta.' },
      ],
    };
  }

  const slowBpm = Math.max(50, Math.round(bpm * 0.75));
  const midBpm = Math.max(55, Math.round(bpm * 0.88));

  let diagnosis = '';
  let headline = '';

  if (pitchScore < timingScore - 10) {
    headline = `Foco Principal: Limpeza de Notas no Compasso ${weakestBar} (${slowBpm} BPM)`;
    diagnosis = `Sua precisão de notas ficou em ${pitchScore}% (especialmente no Compasso ${weakestBar}: ${weakObj?.pitchPct ?? pitchScore}%). Antes de buscar velocidade, precisamos cravar a digitação e o sincronismo mão esquerda/direita.`;
  } else if (tendency === 'rush') {
    headline = `Você está apressando em média ${absMs}ms — foque no Compasso ${weakestBar}`;
    diagnosis = `O avaliador detectou tendência a adiantar o pulso (${avgOffsetMs}ms de média; Compasso ${weakestBar} marcou ${weakObj?.score ?? overallScore}%). Adiantar normalmente indica tensão na mão direita ou antecipação antes da mudança de corda.`;
  } else if (tendency === 'drag') {
    headline = `Você está atrasando em média +${absMs}ms — isole o Compasso ${weakestBar}`;
    diagnosis = `O avaliador detectou atraso médio de +${absMs}ms (Compasso ${weakestBar}: ${weakObj?.score ?? overallScore}%). Geralmente acontece quando a mão esquerda chega atrasada na troca de posição ou salto de corda.`;
  } else {
    headline = `Ajuste Cirúrgico no Compasso ${weakestBar} para romper os 90%`;
    diagnosis = `Desempenho equilibrado (${overallScore}%), mas o Compasso ${weakestBar} (${weakObj?.score ?? overallScore}%) está puxando sua média para baixo. Isolá-lo em loop fechado resolve o gargalo rápido.`;
  }

  return {
    headline,
    diagnosis,
    recommendedBpm: slowBpm,
    focusBar: weakestBar,
    steps: [
      {
        minutes: 5,
        title: `Isolamento do Compasso ${weakestBar} (Lento)`,
        bpm: slowBpm,
        loopBar: weakestBar,
        detail: `Coloque o Compasso ${weakestBar} em loop a ${slowBpm} BPM. Exagere a precisão rítmica em cima do clique ${tendency === 'rush' ? '(espere o clique cair — não antecipe!)' : '(prepare o dedo da mão esquerda 1 batida antes)'}.`,
      },
      {
        minutes: 5,
        title: 'Conexão de Fronteira (Compasso Anterior → Alvo)',
        bpm: midBpm,
        loopBar: weakestBar,
        detail: `Una a entrada e saída do Compasso ${weakestBar} a ${midBpm} BPM até acertar 5 ciclos consecutivos sem erro de nota.`,
      },
      {
        minutes: 5,
        title: 'Escalada Progressiva com Speed Builder',
        bpm: midBpm,
        detail: `Suba de ${midBpm} BPM até ${bpm} BPM aumentando +3 BPM somente quando fechar o trecho acima de 88%.`,
      },
      {
        minutes: 5,
        title: 'Take de Prova Completo',
        bpm,
        detail: `Grave um novo take completo de "${title}" em ${bpm} BPM e compare a redução do desvio em ms no Dashboard!`,
      },
    ],
  };
}
