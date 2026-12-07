// ============================================================================
// ARTGUITAR 3.0 — Phase B: Scale Dash / Fretboard Rush + SQLite Error Log
// Fast reflex game accepting BOTH InteractiveFretboard click AND plugged guitar
// (Ampero II via octave-safe YIN — validating exact MIDI when a specific string
// is requested!). Logs every miss to SQLite (`fretboard_error_log`) and links
// weak spots directly back to FretboardWorkspace with full deep-links!
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Zap,
  Mic,
  MicOff,
  Compass,
  CheckCircle2,
  AlertTriangle,
  Play,
  Square,
} from 'lucide-react';
import {
  TUNINGS,
  SHARP_NAMES,
  PT_NOTE_LABELS,
  getFretMidi,
  mod12,
  spellScale,
  type PitchClass,
} from '../../theory';
import {
  InteractiveFretboard,
  computeLiveDegreeLabel,
  type FretboardDot,
} from '../../components/Fretboard/InteractiveFretboard';
import { audioEngine } from '../../audio/karplusEngine';
import { useOptionalPersistentAudio } from '../../context/PersistentAudioHost';
import { apiClient } from '../../api/client';

type DashMode = 'notes' | 'intervals' | 'degrees';

interface DashPrompt {
  mode: DashMode;
  promptText: string;
  targetLabel: string;
  rootPc: PitchClass;
  scaleId: string;
  expectedPc: PitchClass;
  /** If non-null, validates exact string + MIDI */
  requiredString: number | null; // 0=1ª(e)..5=6ª(E)
  expectedMidi: number | null;
  expectedFret: number | null;
}

interface WeakSpotItem {
  mode: string;
  expected_pc: number;
  string_idx: number | null;
  target_label: string;
  miss_count: number;
  last_missed: string;
}

const STRING_NAMES_PT = ['1ª (e)', '2ª (B)', '3ª (G)', '4ª (D)', '5ª (A)', '6ª (E)'];

const INTERVAL_DEFS: readonly { semi: number; name: string }[] = [
  { semi: 3, name: '3ª Menor (b3)' },
  { semi: 4, name: '3ª Maior (3)' },
  { semi: 5, name: '4ª Justa (4)' },
  { semi: 6, name: 'Trítono (b5/#4)' },
  { semi: 7, name: '5ª Justa (5)' },
  { semi: 9, name: '6ª Maior (6)' },
  { semi: 10, name: '7ª Menor (b7)' },
  { semi: 11, name: '7ª Maior (7M)' },
];

const DEGREE_SCALES = [
  { id: 'major', label: 'Maior' },
  { id: 'minor', label: 'Menor Natural' },
  { id: 'dorian', label: 'Dórico' },
  { id: 'mixolydian', label: 'Mixolídio' },
  { id: 'harmonic_minor', label: 'Menor Harmônica' },
];

function makeRandomPrompt(mode: DashMode): DashPrompt {
  const s = Math.floor(Math.random() * 6);
  if (mode === 'notes') {
    const pc = Math.floor(Math.random() * 12) as PitchClass;
    const fret = mod12(pc - TUNINGS.standard.midi[s]);
    const midi = getFretMidi(TUNINGS.standard, s, fret);
    return {
      mode,
      promptText: `Toque ou clique em ${SHARP_NAMES[pc]} na ${STRING_NAMES_PT[s]} (casas 0–11)`,
      targetLabel: `${SHARP_NAMES[pc]} na ${STRING_NAMES_PT[s]}`,
      rootPc: pc,
      scaleId: 'major',
      expectedPc: pc,
      requiredString: s,
      expectedMidi: midi,
      expectedFret: fret,
    };
  }

  if (mode === 'intervals') {
    const rootPc = Math.floor(Math.random() * 12) as PitchClass;
    const iv = INTERVAL_DEFS[Math.floor(Math.random() * INTERVAL_DEFS.length)];
    const expectedPc = mod12(rootPc + iv.semi) as PitchClass;
    return {
      mode,
      promptText: `Ache a ${iv.name} de ${SHARP_NAMES[rootPc]} em qualquer corda!`,
      targetLabel: `${iv.name} de ${SHARP_NAMES[rootPc]} (${SHARP_NAMES[expectedPc]})`,
      rootPc,
      scaleId: iv.semi === 3 || iv.semi === 10 ? 'dorian' : 'major',
      expectedPc,
      requiredString: null,
      expectedMidi: null,
      expectedFret: null,
    };
  }

  // degrees
  const rootPc = Math.floor(Math.random() * 12) as PitchClass;
  const scChoice = DEGREE_SCALES[Math.floor(Math.random() * DEGREE_SCALES.length)];
  const sp = spellScale(rootPc, scChoice.id);
  const degIdx = 1 + Math.floor(Math.random() * (sp.notes.length - 1));
  const targetNote = sp.notes[degIdx];
  return {
    mode,
    promptText: `Ache o ${degIdx + 1}º grau (${targetNote.degree.label}) de ${SHARP_NAMES[rootPc]} ${scChoice.label}!`,
    targetLabel: `${targetNote.degree.label} de ${SHARP_NAMES[rootPc]} ${scChoice.label} (${targetNote.name})`,
    rootPc,
    scaleId: scChoice.id,
    expectedPc: targetNote.pc,
    requiredString: null,
    expectedMidi: null,
    expectedFret: null,
  };
}

export interface ScaleDashPanelProps {
  onReviewInFretboard?: (rootPc: PitchClass, scaleId: string) => void;
  onNotify?: (msg: string) => void;
}

export const ScaleDashPanel: React.FC<ScaleDashPanelProps> = ({
  onReviewInFretboard,
  onNotify,
}) => {
  const [mode, setMode] = useState<DashMode>('notes');
  const [running, setRunning] = useState<boolean>(false);
  const [timeLeft, setTimeLeft] = useState<number>(60);
  const [score, setScore] = useState<number>(0);
  const [misses, setMisses] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [prompt, setPrompt] = useState<DashPrompt>(() => makeRandomPrompt('notes'));
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [weakSpots, setWeakSpots] = useState<WeakSpotItem[]>([]);

  // Global persistent guitar input (R3.1)
  const persistent = useOptionalPersistentAudio();
  const guitarOn = persistent?.liveInputEnabled ?? false;
  const livePitch = persistent?.livePitch ?? null;
  const cooldownRef = useRef<number>(0);
  const promptRef = useRef<DashPrompt>(prompt);
  promptRef.current = prompt;

  const refreshErrors = async () => {
    const res = await apiClient.getFretboardErrors(25, true);
    if (res?.ok) setWeakSpots(res.weak_spots ?? []);
  };

  useEffect(() => {
    refreshErrors();
  }, []);

  // Countdown timer when running
  useEffect(() => {
    if (!running) return;
    if (timeLeft <= 0) {
      setRunning(false);
      onNotify?.(`Scale Dash encerrado! Placar: ${score} acertos • ${misses} erros.`);
      return;
    }
    const id = window.setTimeout(() => setTimeLeft((t) => t - 1), 1000);
    return () => window.clearTimeout(id);
  }, [running, timeLeft, score, misses, onNotify]);

  useEffect(() => {
    if (!guitarOn || !livePitch) return;
    const now = performance.now();
    if (now <= cooldownRef.current) return;
    if (livePitch.rms > 0.01 && livePitch.confidence >= 0.78 && Math.abs(livePitch.cents) <= 32) {
      cooldownRef.current = now + 750;
      evaluateAttempt(mod12(livePitch.midi) as PitchClass, livePitch.midi, null, null, 'guitar');
    }
  }, [guitarOn, livePitch]);

  const evaluateAttempt = (
    playedPc: PitchClass,
    playedMidi: number,
    clickedString: number | null,
    clickedFret: number | null,
    source: 'click' | 'guitar'
  ) => {
    const cur = promptRef.current;
    let isCorrect = false;
    if (cur.requiredString !== null && cur.expectedMidi !== null) {
      if (source === 'click') {
        isCorrect = clickedString === cur.requiredString && playedPc === cur.expectedPc;
      } else {
        // Plugged guitar: validate exact MIDI (within octave of requested string fret 0..12)
        isCorrect = Math.abs(playedMidi - cur.expectedMidi) === 0 || Math.abs(playedMidi - (cur.expectedMidi + 12)) === 0;
      }
    } else {
      isCorrect = playedPc === cur.expectedPc;
    }

    if (isCorrect) {
      setScore((s) => s + 1);
      setStreak((st) => st + 1);
      setFeedback({ ok: true, text: `✓ Correto! ${cur.targetLabel}` });
      setPrompt(makeRandomPrompt(cur.mode));
    } else {
      setMisses((m) => m + 1);
      setStreak(0);
      setFeedback({
        ok: false,
        text: `✗ Você tocou ${SHARP_NAMES[playedPc]} — alvo era ${cur.targetLabel} (salvo no Log de Erros!)`,
      });
      apiClient
        .logFretboardError({
          mode: cur.mode,
          target_label: cur.targetLabel,
          expected_pc: cur.expectedPc,
          played_pc: playedPc,
          string_idx: cur.requiredString ?? clickedString,
          fret: cur.expectedFret ?? clickedFret,
          input_source: source,
        })
        .then(() => refreshErrors());
    }
  };

  const toggleGuitar = async () => {
    if (!persistent) {
      onNotify?.('Host de áudio global indisponível — você pode jogar clicando direto no braço!');
      return;
    }
    await persistent.toggleLiveInput();
  };

  const startSprint = () => {
    setScore(0);
    setMisses(0);
    setStreak(0);
    setTimeLeft(60);
    setFeedback(null);
    setPrompt(makeRandomPrompt(mode));
    setRunning(true);
  };

  const hintDots = useMemo<FretboardDot[]>(() => {
    if (prompt.mode === 'intervals') {
      // Show root reference dots so student calculates interval from root!
      const out: FretboardDot[] = [];
      for (let s = 0; s < 6; s++) {
        const f = mod12(prompt.rootPc - TUNINGS.standard.midi[s]);
        if (f <= 12) {
          out.push({ s, f, label: SHARP_NAMES[prompt.rootPc], role: 'root' });
        }
      }
      return out;
    }
    return [];
  }, [prompt]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="card" style={{ borderColor: 'var(--border-strong)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <div>
            <span className="pill pill-accent">
              <Zap size={11} /> SCALE DASH / FRETBOARD RUSH (CLIQUE OU GUITARRA PLUGADA)
            </span>
            <h3 style={{ margin: '6px 0 2px', fontSize: 17 }}>{prompt.promptText}</h3>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${running ? 'btn-rose' : 'btn-primary'}`}
              onClick={running ? () => setRunning(false) : startSprint}
            >
              {running ? <><Square size={12} /> Parar ({timeLeft}s)</> : <><Play size={12} /> Iniciar Sprint 60s</>}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${guitarOn ? 'btn-emerald' : 'btn-blue'}`}
              onClick={toggleGuitar}
            >
              {guitarOn ? <><MicOff size={13} /> Guitarra Ligada</> : <><Mic size={13} /> Conectar Guitarra</>}
            </button>
          </div>
        </div>

        {/* Mode selector + Live HUD */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            {(
              [
                ['notes', 'Notas no Braço (Corda Exata)'],
                ['intervals', 'Intervalos a partir da Raiz'],
                ['degrees', 'Graus de Escala/Modo'],
              ] as const
            ).map(([mId, lbl]) => (
              <button
                key={mId}
                type="button"
                className={`btn btn-sm ${mode === mId ? 'btn-emerald' : ''}`}
                onClick={() => {
                  setMode(mId);
                  setPrompt(makeRandomPrompt(mId));
                  setFeedback(null);
                }}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="mono" style={{ display: 'flex', gap: 12, fontSize: 12.5 }}>
            <span>Tempo: <strong>{timeLeft}s</strong></span>
            <span style={{ color: 'var(--emerald)' }}>Acertos: <strong>{score}</strong></span>
            <span style={{ color: 'var(--rose)' }}>Erros: <strong>{misses}</strong></span>
            <span style={{ color: 'var(--accent)' }}>Combo: <strong>{streak}x</strong></span>
          </div>
        </div>

        {feedback && (
          <div
            className="card-subtle"
            style={{
              padding: '8px 12px',
              marginBottom: 10,
              fontSize: 12.5,
              fontWeight: 700,
              borderColor: feedback.ok ? 'var(--emerald)' : 'var(--rose)',
              color: feedback.ok ? 'var(--emerald)' : 'var(--rose)',
            }}
          >
            {feedback.text}
          </div>
        )}

        <InteractiveFretboard
          tuning={TUNINGS.standard}
          dots={hintDots}
          maxFret={12}
          allowFreePlay
          liveMidi={guitarOn ? (livePitch?.midi ?? null) : null}
          liveCents={guitarOn ? (livePitch?.cents ?? null) : null}
          liveDegreeLabel={guitarOn ? computeLiveDegreeLabel(livePitch?.midi, prompt.rootPc) : null}
          onFretClick={(s, f, midi) => {
            audioEngine.playNote(midi, 0.45, 0.24, '');
            evaluateAttempt(mod12(midi) as PitchClass, midi, s, f, 'click');
          }}
        />
      </div>

      {/* SQLite Error Log & Weak Spots Review Card */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
          <strong style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <AlertTriangle size={14} style={{ color: 'var(--accent)' }} />
            Log de Erros &amp; Pontos Fracos Salvos no SQLite ({weakSpots.length})
          </strong>
          {weakSpots.length > 0 && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={async () => {
                await apiClient.resolveFretboardError({});
                refreshErrors();
              }}
            >
              <CheckCircle2 size={12} /> Limpar Todos
            </button>
          )}
        </div>

        {weakSpots.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Nenhum erro pendente no log! Toque uma rodada acima — qualquer nota errada aparece aqui com botão direto para revisão no Braço.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 8 }}>
            {weakSpots.map((w, idx) => (
              <div
                key={`${w.expected_pc}_${w.string_idx}_${idx}`}
                className="card-subtle"
                style={{ padding: '9px 11px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
              >
                <div>
                  <div style={{ fontSize: 12.5, fontWeight: 800 }}>
                    {w.target_label || PT_NOTE_LABELS[w.expected_pc as PitchClass]}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--rose)' }}>
                    {w.miss_count}× erro(s) • modo {w.mode}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  {onReviewInFretboard && (
                    <button
                      type="button"
                      className="btn btn-sm btn-blue"
                      onClick={() => onReviewInFretboard(w.expected_pc as PitchClass, w.mode === 'degrees' ? 'dorian' : 'major')}
                    >
                      <Compass size={12} /> Revisar
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm"
                    title="Marcar ponto fraco como resolvido"
                    onClick={async () => {
                      await apiClient.resolveFretboardError({
                        expected_pc: w.expected_pc,
                        string_idx: w.string_idx,
                      });
                      refreshErrors();
                    }}
                  >
                    <CheckCircle2 size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
