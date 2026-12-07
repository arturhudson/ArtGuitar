// ============================================================================
// ARTGUITAR OS — Sprint 1: Modo "Solo" (Inspired by Tom Quayle's Solo App)
//   - Displays real chord changes in all 12 keys (ii-V-I, Blues, Metal, Country)
//   - Prompts live functional interval targets (3rd, b7, 5th, 9th...)
//   - Advances ONLY when the exact target pitch class (mod12) is played on guitar
//     (Ampero II YIN) OR clicked on the InteractiveFretboard!
//   - Fresh-attack / transient guard when two consecutive targets share the same
//     pitch class (e.g. F in Dm7 -> G7) so sustain NEVER auto-advances!
//   - Optional fretboard region lock (Casas 1-5, 5-9, 8-12, 12-16)
//   - Free mode vs. Pulsed mode + Error Log SQLite integration
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  Sparkles,
  RotateCcw,
  Eye,
  EyeOff,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import {
  SHARP_NAMES,
  SOLO_PROGRESSIONS,
  SOLO_REGIONS,
  TUNINGS,
  generateSoloTargets,
  mod12,
  type PitchClass,
  type SoloProgressionId,
  type SoloRegionId,
  type SoloTargetPoolId,
} from '../../theory';
import {
  InteractiveFretboard,
  computeLiveDegreeLabel,
  type FretboardDot,
} from '../../components/Fretboard/InteractiveFretboard';
import { audioEngine } from '../../audio/karplusEngine';
import { useOptionalPersistentAudio } from '../../context/PersistentAudioHost';
import { apiClient } from '../../api/client';

export interface SoloModePanelProps {
  /** Optional exam mode: runs an 8-bar surprise progression and reports score on finish */
  examSurpriseMode?: boolean;
  initialRootPc?: PitchClass;
  onExamComplete?: (hits: number, total: number) => void;
  onNotify?: (msg: string) => void;
}

export const SoloModePanel: React.FC<SoloModePanelProps> = ({
  examSurpriseMode = false,
  initialRootPc = 0,
  onExamComplete,
  onNotify,
}) => {
  const [rootPc, setRootPc] = useState<PitchClass>(initialRootPc);
  const [progId, setProgId] = useState<SoloProgressionId>(examSurpriseMode ? 'ii_v_i_maj' : 'ii_v_i_maj');
  const [pool, setPool] = useState<SoloTargetPoolId>('guide_3_7');
  const [regionId, setRegionId] = useState<SoloRegionId>('pos5_9');
  const [seed, setSeed] = useState<number>(() => (examSurpriseMode ? Math.floor(Math.random() * 100) + 1 : 17));
  const [blindMode, setBlindMode] = useState<boolean>(true);
  const [timingMode, setTimingMode] = useState<'free' | 'pulsed'>('free');
  const [bpm, setBpm] = useState<number>(76);

  const [stepIdx, setStepIdx] = useState<number>(0);
  const [hits, setHits] = useState<number>(0);
  const [misses, setMisses] = useState<number>(0);
  const [avgReactionMs, setAvgReactionMs] = useState<number>(0);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [finished, setFinished] = useState<boolean>(false);

  // Global Persistent Guitar Input (R3.1)
  const persistent = useOptionalPersistentAudio();
  const guitarOn = persistent?.liveInputEnabled ?? false;
  const livePitch = persistent?.livePitch ?? null;
  const liveNote = guitarOn && livePitch ? `${livePitch.noteName}${livePitch.octave}` : '—';
  const stepStartRef = useRef<number>(Date.now());
  const reactionSumRef = useRef<number>(0);
  const reactionCountRef = useRef<number>(0);

  // Fresh-attack guard refs (Refinement #2: prevent sustain auto-advance on same pitch class!)
  const requireFreshAttackRef = useRef<boolean>(false);
  const prevRmsRef = useRef<number>(0);
  const prevHfRmsRef = useRef<number>(0);
  const sawSilenceRef = useRef<boolean>(true);
  const cooldownUntilRef = useRef<number>(0);

  const targets = useMemo(
    () =>
      generateSoloTargets({
        rootPc,
        progressionId: progId,
        pool,
        barsCount: examSurpriseMode ? 8 : 8,
        seed,
      }),
    [rootPc, progId, pool, examSurpriseMode, seed]
  );

  const regionSpec = SOLO_REGIONS.find((r) => r.id === regionId) ?? SOLO_REGIONS[0];
  const curTarget = targets[stepIdx] ?? targets[0];
  const nextTarget = targets[stepIdx + 1] ?? null;

  const curTargetRef = useRef(curTarget);
  curTargetRef.current = curTarget;
  const stepIdxRef = useRef(stepIdx);
  stepIdxRef.current = stepIdx;
  const targetsRef = useRef(targets);
  targetsRef.current = targets;
  const hitsRef = useRef(hits);
  hitsRef.current = hits;
  const finishedRef = useRef(finished);
  finishedRef.current = finished;

  const resetSession = (newSeed?: number) => {
    if (newSeed !== undefined) setSeed(newSeed);
    setStepIdx(0);
    setHits(0);
    setMisses(0);
    setAvgReactionMs(0);
    setFeedback(null);
    setFinished(false);
    reactionSumRef.current = 0;
    reactionCountRef.current = 0;
    stepStartRef.current = Date.now();
    requireFreshAttackRef.current = false;
  };

  // Optional pulsed metronome click
  useEffect(() => {
    if (timingMode !== 'pulsed' || finished) return;
    const ms = Math.round(60000 / Math.max(40, bpm));
    let beat = 0;
    const id = window.setInterval(() => {
      audioEngine.playClick(beat % 4 === 0, false, undefined, 0.55);
      beat++;
    }, ms);
    return () => window.clearInterval(id);
  }, [timingMode, bpm, finished]);

  // Consume global live pitch frames with fresh-attack transient guard
  useEffect(() => {
    if (!guitarOn) return;
    if (!livePitch || livePitch.rms < 0.006) {
      sawSilenceRef.current = true;
      prevRmsRef.current = livePitch?.rms ?? 0;
      prevHfRmsRef.current = livePitch?.hfRms ?? 0;
      return;
    }

    const now = performance.now();
    const isPickTransient =
      sawSilenceRef.current ||
      livePitch.hfRms > Math.max(0.004, prevHfRmsRef.current * 1.55) ||
      livePitch.recentRms > Math.max(0.012, prevRmsRef.current * 1.5);

    prevRmsRef.current = livePitch.recentRms;
    prevHfRmsRef.current = livePitch.hfRms;

    if (livePitch.confidence >= 0.78 && Math.abs(livePitch.cents) <= 32) {
      if (now > cooldownUntilRef.current) {
        const pc = mod12(livePitch.midi) as PitchClass;
        if (!requireFreshAttackRef.current || isPickTransient) {
          cooldownUntilRef.current = now + 520;
          sawSilenceRef.current = false;
          handleNoteAttempt(pc, 'guitar');
        }
      }
    }
  }, [guitarOn, livePitch]);

  const handleNoteAttempt = (playedPc: PitchClass, source: 'click' | 'guitar', clickedFret?: number) => {
    if (finishedRef.current) return;
    const cur = curTargetRef.current;
    if (!cur) return;

    // Region check on click if region is locked
    if (source === 'click' && regionSpec.window && clickedFret !== undefined) {
      const [lo, hi] = regionSpec.window;
      if (clickedFret < lo || clickedFret > hi) {
        setFeedback({ ok: false, text: `Fique dentro da região ${regionSpec.label}!` });
        return;
      }
    }

    if (playedPc === cur.expectedPc) {
      const elapsed = Math.max(100, Date.now() - stepStartRef.current);
      reactionSumRef.current += elapsed;
      reactionCountRef.current += 1;
      setAvgReactionMs(Math.round(reactionSumRef.current / reactionCountRef.current));

      const nextHits = hitsRef.current + 1;
      setHits(nextHits);
      setFeedback({
        ok: true,
        text: `✓ Cravado! ${cur.expectedNoteName} = ${cur.intervalLabel} de ${cur.chordSymbol} (${elapsed}ms)`,
      });

      const nxtIdx = stepIdxRef.current + 1;
      if (nxtIdx >= targetsRef.current.length) {
        setFinished(true);
        onNotify?.(`Modo Solo concluído: ${nextHits}/${targetsRef.current.length} alvos cravados!`);
        onExamComplete?.(nextHits, targetsRef.current.length);
      } else {
        const nxt = targetsRef.current[nxtIdx];
        // Refinement #2: if consecutive target has the SAME pitch class, demand a fresh pick transient!
        requireFreshAttackRef.current = nxt.expectedPc === cur.expectedPc;
        sawSilenceRef.current = false;
        setStepIdx(nxtIdx);
        stepStartRef.current = Date.now();
        // Briefly play next chord context softly so student hears the new harmony!
        audioEngine.playChord(nxt.chordMidis, false);
      }
    } else {
      setMisses((m) => m + 1);
      setFeedback({
        ok: false,
        text: `✗ Você tocou ${SHARP_NAMES[playedPc]} — alvo é ${cur.intervalLabel} de ${cur.chordSymbol}!`,
      });
      apiClient.logFretboardError({
        mode: 'solo_target',
        target_label: `${cur.intervalLabel} de ${cur.chordSymbol} (${cur.expectedNoteName})`,
        expected_pc: cur.expectedPc,
        played_pc: playedPc,
        input_source: source,
      });
    }
  };

  const toggleGuitar = async () => {
    if (!persistent) {
      onNotify?.('Host de áudio global indisponível — clique direto no braço para treinar!');
      return;
    }
    await persistent.toggleLiveInput();
  };

  // Fretboard dots: in Blind Mode show nothing; in Hint Mode show only the current chord's root!
  const dots = useMemo<FretboardDot[]>(() => {
    if (blindMode || !curTarget) return [];
    const out: FretboardDot[] = [];
    for (let s = 0; s < 6; s++) {
      for (let f = 0; f <= 16; f++) {
        if (regionSpec.window && (f < regionSpec.window[0] || f > regionSpec.window[1])) continue;
        if (mod12(TUNINGS.standard.midi[s] + f) === curTarget.chordRootPc) {
          out.push({ s, f, label: SHARP_NAMES[curTarget.chordRootPc], role: 'root' });
        }
      }
    }
    return out;
  }, [blindMode, curTarget, regionSpec]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="card" style={{ borderColor: finished ? 'var(--emerald)' : 'var(--accent)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <div>
            <span className="pill pill-accent">
              <Sparkles size={11} /> MODO &quot;SOLO&quot; (TOM QUAYLE) — NOTAS-ALVO SOBRE MUDANÇAS DE ACORDE
            </span>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
              Só avança quando ouve a função intervalar correta na guitarra (com proteção anti-sustain em notas repetidas!).
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm btn-blue"
              onClick={() => curTarget && audioEngine.playChord(curTarget.chordMidis, false)}
            >
              <Volume2 size={13} /> Ouvir Acorde ({curTarget?.chordSymbol})
            </button>
            <button
              type="button"
              className={`btn btn-sm ${guitarOn ? 'btn-emerald' : 'btn-primary'}`}
              onClick={toggleGuitar}
            >
              {guitarOn ? <><MicOff size={13} /> Guitarra Ativa ({liveNote})</> : <><Mic size={13} /> Conectar Guitarra</>}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => resetSession(seed + 1)}>
              <RotateCcw size={13} /> Reiniciar
            </button>
          </div>
        </div>

        {/* Controls (hidden in strict Surprise Exam mode except region & blind toggle) */}
        {!examSurpriseMode && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 12 }}>
            <select
              className="btn btn-sm mono"
              value={rootPc}
              onChange={(e) => {
                setRootPc(Number(e.target.value) as PitchClass);
                resetSession();
              }}
            >
              {SHARP_NAMES.map((nm, pc) => (
                <option key={pc} value={pc}>Tom: {nm}</option>
              ))}
            </select>

            <select
              className="btn btn-sm"
              value={progId}
              onChange={(e) => {
                setProgId(e.target.value as SoloProgressionId);
                resetSession();
              }}
            >
              {SOLO_PROGRESSIONS.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>

            <select
              className="btn btn-sm"
              value={pool}
              onChange={(e) => {
                setPool(e.target.value as SoloTargetPoolId);
                resetSession();
              }}
            >
              <option value="guide_3_7">Alvos: Guias de Voz (3ª &amp; 7ª)</option>
              <option value="triads">Alvos: Tríades (1, 3, 5)</option>
              <option value="tetrads">Alvos: Tétrades (1, 3, 5, 7)</option>
              <option value="tensions">Alvos: Tensões (9, 11, 13)</option>
            </select>

            <select
              className="btn btn-sm mono"
              value={regionId}
              onChange={(e) => setRegionId(e.target.value as SoloRegionId)}
            >
              {SOLO_REGIONS.map((r) => (
                <option key={r.id} value={r.id}>Região: {r.label}</option>
              ))}
            </select>

            <button
              type="button"
              className={`btn btn-sm ${timingMode === 'pulsed' ? 'btn-emerald' : ''}`}
              onClick={() => setTimingMode((m) => (m === 'free' ? 'pulsed' : 'free'))}
            >
              <Clock size={12} /> {timingMode === 'free' ? 'Tempo: Livre' : `Com Pulso (${bpm} BPM)`}
            </button>

            {timingMode === 'pulsed' && (
              <input
                type="range"
                min={50}
                max={120}
                step={4}
                value={bpm}
                onChange={(e) => setBpm(Number(e.target.value))}
                style={{ width: 72 }}
              />
            )}

            <button
              type="button"
              className={`btn btn-sm ${!blindMode ? 'btn-blue' : ''}`}
              onClick={() => setBlindMode((v) => !v)}
            >
              {blindMode ? <><EyeOff size={12} /> Modo Cego</> : <><Eye size={12} /> Dica: Tônica</>}
            </button>
          </div>
        )}

        {/* BIG LIVE TARGET PROMPT CARD */}
        {curTarget && !finished ? (
          <div
            className="card-subtle"
            style={{
              padding: '14px 16px',
              marginBottom: 12,
              borderColor: 'var(--accent)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div>
              <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                COMPASSO {stepIdx + 1}/{targets.length} • {curTarget.roman}
              </div>
              <div style={{ fontSize: 22, fontWeight: 900, marginTop: 2 }}>
                Toque a <span style={{ color: 'var(--emerald)' }}>{curTarget.intervalLabel}</span> de{' '}
                <span className="mono" style={{ color: 'var(--accent)' }}>{curTarget.chordSymbol}</span>
              </div>
              {nextTarget && (
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                  Próximo: <strong>{nextTarget.intervalLabel}</strong> de <strong className="mono">{nextTarget.chordSymbol}</strong>
                </div>
              )}
            </div>

            <div className="mono" style={{ textAlign: 'right', fontSize: 12.5 }}>
              <div style={{ color: 'var(--emerald)' }}>Acertos: <strong>{hits}/{targets.length}</strong></div>
              <div style={{ color: 'var(--rose)' }}>Erros: <strong>{misses}</strong></div>
              {avgReactionMs > 0 && <div>Reação média: <strong>{avgReactionMs}ms</strong></div>}
            </div>
          </div>
        ) : (
          <div
            className="card-subtle"
            style={{
              padding: '14px 16px',
              marginBottom: 12,
              borderColor: 'var(--emerald)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--emerald)' }}>
              <CheckCircle2 size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Progressão concluída! {hits}/{targets.length} acertos • {misses} erro(s) • Reação média: {avgReactionMs}ms
            </div>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => resetSession(seed + 3)}>
              Nova Rodada
            </button>
          </div>
        )}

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
          dots={dots}
          highlightWindow={regionSpec.window}
          maxFret={16}
          allowFreePlay
          liveMidi={guitarOn ? (livePitch?.midi ?? null) : null}
          liveCents={guitarOn ? (livePitch?.cents ?? null) : null}
          liveDegreeLabel={
            guitarOn
              ? computeLiveDegreeLabel(livePitch?.midi, curTarget?.chordRootPc ?? rootPc)
              : null
          }
          onFretClick={(_s, f, midi) => {
            audioEngine.playNote(midi, 0.45, 0.25, '');
            handleNoteAttempt(mod12(midi) as PitchClass, 'click', f);
          }}
        />
      </div>
    </div>
  );
};
