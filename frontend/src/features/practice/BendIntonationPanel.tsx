// ============================================================================
// ARTGUITAR 3.0 — Phase B: Expressive Bend & Pre-Bend Intonation Trainer (Cents)
// Uses continuous `midiFloat` from octave-safe YIN (`analyzeGuitarFrame`) to
// measure live bend pitch in cents (-50¢ .. 0¢ .. +50¢) with emerald ±12¢ lock!
// ============================================================================

import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Volume2, Sparkles, CheckCircle2 } from 'lucide-react';
import {
  TUNINGS,
  SHARP_NAMES,
  mod12,
  getFretMidi,
} from '../../theory';
import { audioEngine } from '../../audio/karplusEngine';
import { useOptionalPersistentAudio } from '../../context/PersistentAudioHost';

interface BendSpec {
  id: 'quarter' | 'half' | 'full' | 'minor3';
  label: string;
  semitones: number;
  centsDelta: number;
  vibe: string;
}

const BEND_TARGETS: readonly BendSpec[] = [
  { id: 'quarter', label: '¼ Tom (+50¢ • Blues)', semitones: 0.5, centsDelta: 50, vibe: 'Micro-bend de Blues na b3 (BB King, SRV, Albert King)' },
  { id: 'half', label: '½ Tom (+100¢)', semitones: 1, centsDelta: 100, vibe: 'Bend curto cirúrgico (tensão → resolução cromática)' },
  { id: 'full', label: '1 Tom (+200¢)', semitones: 2, centsDelta: 200, vibe: 'Rei do Rock, Metal e Blues (Gilmour, Slash, Petrucci)' },
  { id: 'minor3', label: '1½ Tom (+300¢)', semitones: 3, centsDelta: 300, vibe: 'Bend vocal extremo estilo David Gilmour / Albert King' },
];

const BEND_STRINGS = [
  { s: 2, label: '3ª Corda (G)' },
  { s: 1, label: '2ª Corda (B)' },
  { s: 0, label: '1ª Corda (e)' },
] as const;

export const BendIntonationPanel: React.FC<{ onNotify?: (msg: string) => void }> = ({ onNotify }) => {
  const [bendId, setBendId] = useState<BendSpec['id']>('full');
  const [stringIdx, setStringIdx] = useState<number>(2); // 3rd string G
  const [fret, setFret] = useState<number>(7);
  const [preBendMode, setPreBendMode] = useState<boolean>(false);

  // Global persistent guitar input state (R3.1)
  const persistent = useOptionalPersistentAudio();
  const listening = persistent?.liveInputEnabled ?? false;
  const livePitch = persistent?.livePitch ?? null;
  const [liveCentsDiff, setLiveCentsDiff] = useState<number | null>(null);
  const [liveNoteLabel, setLiveNoteLabel] = useState<string>('—');
  const [inZoneMs, setInZoneMs] = useState<number>(0);
  const [hits, setHits] = useState<number>(0);
  const [lastHitCents, setLastHitCents] = useState<number | null>(null);
  const [errMsg, setErrMsg] = useState<string>('');

  const holdStartRef = useRef<number>(0);
  const scoredLockRef = useRef<boolean>(false);

  const spec = BEND_TARGETS.find((b) => b.id === bendId) ?? BEND_TARGETS[2];
  const baseMidi = getFretMidi(TUNINGS.standard, stringIdx, fret);
  const targetMidiFloat = baseMidi + spec.semitones;
  const baseName = SHARP_NAMES[mod12(baseMidi)];
  const targetName =
    spec.id === 'quarter'
      ? `${baseName} +¼T`
      : SHARP_NAMES[mod12(Math.round(targetMidiFloat))];

  // Keep latest target inside ref
  const targetRef = useRef<number>(targetMidiFloat);
  targetRef.current = targetMidiFloat;

  useEffect(() => {
    if (!listening) {
      setLiveCentsDiff(null);
      setLiveNoteLabel('—');
      setInZoneMs(0);
      holdStartRef.current = 0;
      scoredLockRef.current = false;
      return;
    }
    if (livePitch && livePitch.rms > 0.006 && livePitch.confidence >= 0.72) {
      const centsDiff = Math.round((livePitch.midiFloat - targetRef.current) * 100);
      setLiveNoteLabel(`${livePitch.noteName}${livePitch.octave}`);
      if (Math.abs(centsDiff) <= 350) {
        setLiveCentsDiff(centsDiff);
        if (Math.abs(centsDiff) <= 12) {
          const now = performance.now();
          if (!holdStartRef.current) holdStartRef.current = now;
          const elapsed = now - holdStartRef.current;
          setInZoneMs(elapsed);
          if (elapsed >= 320 && !scoredLockRef.current) {
            scoredLockRef.current = true;
            setHits((h) => h + 1);
            setLastHitCents(centsDiff);
            onNotify?.(`Bend cravado dentro de ±12¢ (${centsDiff >= 0 ? '+' : ''}${centsDiff}¢)!`);
          }
        } else {
          holdStartRef.current = 0;
          setInZoneMs(0);
          if (Math.abs(centsDiff) > 45) scoredLockRef.current = false;
        }
      }
    } else {
      holdStartRef.current = 0;
      setInZoneMs(0);
      scoredLockRef.current = false;
    }
  }, [listening, livePitch, onNotify]);

  const toggleMic = async () => {
    setErrMsg('');
    if (!persistent) {
      setErrMsg('Host de áudio global indisponível neste modo.');
      return;
    }
    scoredLockRef.current = false;
    holdStartRef.current = 0;
    await persistent.toggleLiveInput();
    if (persistent.liveInputError) {
      setErrMsg(persistent.liveInputError);
    }
  };

  const playReference = () => {
    audioEngine.playNote(baseMidi, 0.75, 0.28, '');
    window.setTimeout(() => {
      // Exact target pitch (even for quarter-tone bend via simple WebAudio or nearest MIDI)
      if (spec.id === 'quarter') {
        try {
          const ac = audioEngine.getCtx();
          const osc = ac.createOscillator();
          const g = ac.createGain();
          osc.type = 'triangle';
          osc.frequency.value = 440 * Math.pow(2, (targetMidiFloat - 69) / 12);
          g.gain.setValueAtTime(0.001, ac.currentTime);
          g.gain.exponentialRampToValueAtTime(0.24, ac.currentTime + 0.02);
          g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.9);
          osc.connect(g);
          g.connect(ac.destination);
          osc.start();
          osc.stop(ac.currentTime + 0.95);
        } catch {
          audioEngine.playNote(baseMidi + 1, 0.85, 0.28, '');
        }
      } else {
        audioEngine.playNote(Math.round(targetMidiFloat), 0.95, 0.28, '');
      }
    }, 650);
  };

  const clamped = liveCentsDiff !== null ? Math.max(-60, Math.min(60, liveCentsDiff)) : 0;
  const meterPct = ((clamped + 60) / 120) * 100;
  const isNailed = liveCentsDiff !== null && Math.abs(liveCentsDiff) <= 12;

  return (
    <div className="card" style={{ borderColor: 'var(--border-strong)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        <div>
          <span className="pill pill-emerald">
            <Sparkles size={11} /> TREINO DE EXPRESSÃO &amp; AFINAÇÃO DE BENDS EM CENTS (±12¢)
          </span>
          <h3 style={{ margin: '6px 0 2px', fontSize: 17 }}>
            {preBendMode ? 'Pre-Bend & Release' : 'Bend Expressivo'}: {BEND_STRINGS.find((x) => x.s === stringIdx)?.label} Casa {fret} ({baseName} → {targetName})
          </h3>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{spec.vibe}</div>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-sm btn-blue" onClick={playReference}>
            <Volume2 size={13} /> Ouvir Base → Alvo
          </button>
          <button
            type="button"
            className={`btn btn-sm ${listening ? 'btn-rose' : 'btn-primary'}`}
            onClick={toggleMic}
          >
            {listening ? <><MicOff size={13} /> Desligar Guitarra</> : <><Mic size={13} /> Conectar Guitarra</>}
          </button>
        </div>
      </div>

      {/* Bend Controls */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 12 }}>
        {BEND_TARGETS.map((b) => (
          <button
            key={b.id}
            type="button"
            className={`btn btn-sm ${bendId === b.id ? 'btn-primary' : ''}`}
            onClick={() => setBendId(b.id)}
          >
            {b.label}
          </button>
        ))}
        <button
          type="button"
          className={`btn btn-sm ${preBendMode ? 'btn-emerald' : ''}`}
          onClick={() => setPreBendMode((v) => !v)}
        >
          {preBendMode ? '★ Modo: Pre-Bend + Release' : 'Modo: Bend Normal'}
        </button>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 14 }}>
        {BEND_STRINGS.map((st) => (
          <button
            key={st.s}
            type="button"
            className={`btn btn-sm mono ${stringIdx === st.s ? 'btn-blue' : ''}`}
            onClick={() => setStringIdx(st.s)}
          >
            {st.label}
          </button>
        ))}
        <label className="mono" style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
          Casa Inicial: <strong>{fret}</strong>
          <input type="range" min={5} max={15} value={fret} onChange={(e) => setFret(Number(e.target.value))} style={{ width: 96 }} />
        </label>
      </div>

      {/* Live Cents Gauge Meter */}
      <div
        className="card-subtle"
        style={{
          padding: '16px',
          borderColor: isNailed ? 'var(--emerald)' : 'var(--border-strong)',
          background: isNailed ? 'color-mix(in srgb, var(--emerald) 14%, var(--bg-subtle))' : undefined,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <div className="mono" style={{ fontSize: 13 }}>
            Nota Detectada: <strong>{liveNoteLabel}</strong>
          </div>
          <div
            className="mono"
            style={{
              fontSize: 22,
              fontWeight: 900,
              color: liveCentsDiff === null ? 'var(--text-muted)' : isNailed ? 'var(--emerald)' : 'var(--accent)',
            }}
          >
            {liveCentsDiff === null
              ? 'Toque o bend...'
              : `${liveCentsDiff >= 0 ? '+' : ''}${liveCentsDiff}¢ ${isNailed ? '✓ CRAVADO!' : liveCentsDiff < 0 ? '↑ Suba mais' : '↓ Passou!'}`}
          </div>
          <div className="mono" style={{ fontSize: 12, color: 'var(--emerald)' }}>
            <CheckCircle2 size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            Acertos: <strong>{hits}</strong>
            {lastHitCents !== null && ` (último: ${lastHitCents >= 0 ? '+' : ''}${lastHitCents}¢)`}
          </div>
        </div>

        {/* Visual -60¢ .. 0¢ .. +60¢ bar with highlighted ±12¢ green target zone */}
        <div style={{ position: 'relative', height: 26, borderRadius: 999, background: 'var(--console-bg)', overflow: 'hidden', border: '1px solid var(--border)' }}>
          {/* ±12¢ Emerald Sweet Spot (40% .. 60% of -60..+60 range) */}
          <div
            style={{
              position: 'absolute',
              left: '40%',
              width: '20%',
              top: 0,
              bottom: 0,
              background: 'rgba(16, 185, 129, 0.28)',
              borderLeft: '2px solid #10b981',
              borderRight: '2px solid #10b981',
            }}
          />
          {/* Center 0¢ line */}
          <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 2, background: '#f8fafc', opacity: 0.65 }} />
          {/* Live needle */}
          {liveCentsDiff !== null && (
            <div
              style={{
                position: 'absolute',
                left: `calc(${meterPct}% - 5px)`,
                top: 2,
                bottom: 2,
                width: 10,
                borderRadius: 999,
                background: isNailed ? '#10b981' : '#e07b42',
                boxShadow: isNailed ? '0 0 12px #10b981' : '0 0 8px #e07b42',
                transition: 'left 45ms linear',
              }}
            />
          )}
        </div>
        <div className="mono" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: 'var(--text-muted)', marginTop: 4 }}>
          <span>-60¢ (baixo)</span>
          <span style={{ color: 'var(--emerald)', fontWeight: 800 }}>ZONA VERDE: ±12¢ ({Math.min(100, Math.round((inZoneMs / 320) * 100))}%)</span>
          <span>+60¢ (alto)</span>
        </div>

        {preBendMode && (
          <div style={{ marginTop: 10, fontSize: 12, color: 'var(--text-muted)' }}>
            <strong>Dica Pre-Bend:</strong> Empurre a corda silenciosamente até a altura de <strong>{targetName}</strong>, palhete já afinado na zona verde e depois solte suavemente de volta para <strong>{baseName}</strong>!
          </div>
        )}
        {errMsg && <div style={{ marginTop: 8, fontSize: 12, color: 'var(--rose)' }}>{errMsg}</div>}
      </div>
    </div>
  );
};
