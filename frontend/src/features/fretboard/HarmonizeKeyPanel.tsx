// ============================================================================
// ARTGUITAR v5 — Pillar 2: "Harmonizar em Qualquer Tom" (GuitarTheory.com Style)
// Clean horizontal 12-key strip + Interval Flavor pills + 7 vertical 6-string
// SVG mini-diagram cards + Walk-the-Scale playback synced to Pinned Fretboard!
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Square, Volume2 } from 'lucide-react';
import {
  buildHarmonizedKey,
  HARMONIZE_FLAVORS,
  type HarmonizedDegreeCard,
  type HarmonizeFlavor,
  type PitchClass,
  type TuningDef,
} from '../../theory';
import { audioEngine } from '../../audio/karplusEngine';
import type { FretboardArrow, FretboardDot } from '../../components/Fretboard/InteractiveFretboard';

const KEY_PILLS: readonly { pc: PitchClass; label: string }[] = [
  { pc: 0, label: 'C' },
  { pc: 1, label: 'Db' },
  { pc: 2, label: 'D' },
  { pc: 3, label: 'Eb' },
  { pc: 4, label: 'E' },
  { pc: 5, label: 'F' },
  { pc: 6, label: 'F#' },
  { pc: 7, label: 'G' },
  { pc: 8, label: 'Ab' },
  { pc: 9, label: 'A' },
  { pc: 10, label: 'Bb' },
  { pc: 11, label: 'B' },
];

const HARMONIZE_SCALES: readonly { id: string; label: string }[] = [
  { id: 'major', label: 'Maior (Jônio)' },
  { id: 'minor', label: 'Menor Natural (Eólio)' },
  { id: 'dorian', label: 'Dórico' },
  { id: 'mixolydian', label: 'Mixolídio' },
  { id: 'lydian', label: 'Lídio' },
  { id: 'harmonic_min', label: 'Menor Harmônica' },
];

export interface HarmonizeOverlayPayload {
  dots: FretboardDot[];
  arrows: FretboardArrow[];
  highlightWindow: [number, number] | null;
}

export interface HarmonizeKeyPanelProps {
  rootPc: PitchClass;
  scaleId: string;
  tuning: TuningDef;
  onChangeRoot: (pc: PitchClass) => void;
  onChangeScale: (id: string) => void;
  onOverlayChange: (overlay: HarmonizeOverlayPayload) => void;
}

const MiniVerticalDiagram: React.FC<{ card: HarmonizedDegreeCard }> = ({ card }) => {
  const fretted = card.notes.map((n) => n.f).filter((f) => f > 0);
  const minF = fretted.length ? Math.min(...fretted) : 1;
  const startFret = minF <= 1 ? 1 : minF;
  const fretsShown = 4;
  const w = 98;
  const h = 112;
  const left = 18;
  const top = 18;
  const dx = 13.5;
  const dy = 19;

  // Map high-index (0=e .. 5=E) to visual low-to-high string column (0=E .. 5=e)
  const noteByLowCol = new Map<number, (typeof card.notes)[number]>();
  card.notes.forEach((n) => {
    const col = 5 - n.s;
    noteByLowCol.set(col, n);
  });

  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={98} height={112} style={{ display: 'block', margin: '0 auto' }}>
      {startFret > 1 && (
        <text x={3} y={top + dy * 0.72} fill="#f59e0b" fontSize={9.5} fontWeight={800} fontFamily="'JetBrains Mono', monospace">
          {startFret}
        </text>
      )}
      {[0, 1, 2, 3, 4, 5].map((col) => {
        const x = left + col * dx;
        return (
          <line
            key={col}
            x1={x}
            y1={top}
            x2={x}
            y2={top + fretsShown * dy}
            stroke="#475569"
            strokeWidth={col < 3 ? 1.5 : 1.05}
          />
        );
      })}
      {Array.from({ length: fretsShown + 1 }, (_, fi) => {
        const y = top + fi * dy;
        const isNut = fi === 0 && startFret === 1;
        return (
          <line
            key={fi}
            x1={left}
            y1={y}
            x2={left + 5 * dx}
            y2={y}
            stroke={isNut ? '#e2e8f0' : '#334155'}
            strokeWidth={isNut ? 3.2 : 1}
          />
        );
      })}
      {[0, 1, 2, 3, 4, 5].map((col) => {
        const x = left + col * dx;
        const hit = noteByLowCol.get(col);
        if (!hit) {
          return (
            <text key={col} x={x} y={top - 5} textAnchor="middle" fill="#64748b" fontSize={8.5} fontWeight={700}>
              ×
            </text>
          );
        }
        if (hit.f === 0) {
          return (
            <circle
              key={col}
              cx={x}
              cy={top - 7}
              r={4.2}
              fill={hit.isRoot ? '#f59e0b' : '#14d8a5'}
            />
          );
        }
        const rel = hit.f - startFret + 1;
        const y = top + (Math.max(1, Math.min(fretsShown, rel)) - 0.5) * dy;
        return (
          <g key={col}>
            <circle cx={x} cy={y} r={6.4} fill={hit.isRoot ? '#f59e0b' : '#14d8a5'} />
            <text
              x={x}
              y={y + 2.8}
              textAnchor="middle"
              fill="#081018"
              fontSize={7.5}
              fontWeight={800}
              fontFamily="'JetBrains Mono', monospace"
            >
              {hit.noteName}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

export const HarmonizeKeyPanel: React.FC<HarmonizeKeyPanelProps> = ({
  rootPc,
  scaleId,
  tuning,
  onChangeRoot,
  onChangeScale,
  onOverlayChange,
}) => {
  const [flavor, setFlavor] = useState<HarmonizeFlavor>('3rds');
  const [activeDegIdx, setActiveDegIdx] = useState<number>(0);
  const [walking, setWalking] = useState<boolean>(false);
  const walkTimerRef = useRef<number | null>(null);

  const effectiveScaleId = useMemo(
    () => (HARMONIZE_SCALES.some((s) => s.id === scaleId) ? scaleId : 'major'),
    [scaleId]
  );

  const harmonized = useMemo(
    () => buildHarmonizedKey(rootPc, effectiveScaleId, flavor, tuning),
    [rootPc, effectiveScaleId, flavor, tuning]
  );

  const selectedCard = harmonized.degrees[Math.min(activeDegIdx, Math.max(0, harmonized.degrees.length - 1))] ?? harmonized.degrees[0];

  const stopWalk = () => {
    if (walkTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearInterval(walkTimerRef.current);
      walkTimerRef.current = null;
    }
    setWalking(false);
  };

  useEffect(() => {
    return () => stopWalk();
  }, []);

  // Project active degree notes onto the pinned InteractiveFretboard
  useEffect(() => {
    if (!selectedCard) return;
    const dots: FretboardDot[] = selectedCard.notes.map((n) => ({
      s: n.s,
      f: n.f,
      label: n.noteName,
      role: n.isRoot ? 'root' : 'third',
      pulse: true,
      tooltip: `Grau ${selectedCard.roman}: ${n.noteName} (Casa ${n.f})`,
    }));
    const frets = selectedCard.notes.map((n) => n.f);
    const minF = Math.max(0, Math.min(...frets) - 1);
    const maxF = Math.min(24, Math.max(...frets) + 2);
    onOverlayChange({
      dots,
      arrows: [],
      highlightWindow: [minF, maxF],
    });
  }, [selectedCard, onOverlayChange]);

  const handlePlayCard = (deg: HarmonizedDegreeCard, idx: number) => {
    stopWalk();
    setActiveDegIdx(idx);
    audioEngine.playChord(deg.midis, false);
  };

  const handleWalkScale = () => {
    if (walking) {
      stopWalk();
      return;
    }
    if (!harmonized.degrees.length) return;
    setWalking(true);
    let idx = 0;
    setActiveDegIdx(0);
    audioEngine.playChord(harmonized.degrees[0].midis, false);
    if (typeof window !== 'undefined') {
      walkTimerRef.current = window.setInterval(() => {
        idx += 1;
        if (idx >= harmonized.degrees.length) {
          stopWalk();
          return;
        }
        setActiveDegIdx(idx);
        audioEngine.playChord(harmonized.degrees[idx].midis, false);
      }, 680);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Key & Scale Bar */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '12px 14px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <strong style={{ fontSize: 15 }}>Harmonizar em Qualquer Tom</strong>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Veja instantaneamente os 7 graus em double-stops (3ªs, 4ªs, 5ªs, 6ªs, Oitavas) e Tríades móveis.
            </div>
          </div>
          <select
            className="select"
            value={effectiveScaleId}
            onChange={(e) => {
              stopWalk();
              onChangeScale(e.target.value);
            }}
            style={{ fontSize: 12 }}
          >
            {HARMONIZE_SCALES.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
        </div>

        {/* Horizontal 12-key strip */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {KEY_PILLS.map((k) => (
            <button
              key={k.pc}
              type="button"
              className={`btn btn-sm mono ${rootPc === k.pc ? 'btn-primary' : ''}`}
              onClick={() => {
                stopWalk();
                onChangeRoot(k.pc);
              }}
            >
              {k.label}
            </button>
          ))}
        </div>

        {/* Interval Flavor Pills */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {HARMONIZE_FLAVORS.map((fl) => (
            <button
              key={fl.id}
              type="button"
              className={`btn btn-sm ${flavor === fl.id ? 'btn-emerald' : ''}`}
              onClick={() => {
                stopWalk();
                setFlavor(fl.id);
              }}
            >
              {fl.label}
            </button>
          ))}
        </div>
      </div>

      {/* Summary Hero Card + Walk the Scale */}
      <div
        className="card"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
          padding: '12px 16px',
        }}
      >
        <div style={{ flex: '1 1 360px', display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <strong className="mono" style={{ fontSize: 15, color: 'var(--accent)' }}>
              {harmonized.rootName} {harmonized.scaleName} em {HARMONIZE_FLAVORS.find((f) => f.id === flavor)?.label}
            </strong>
            <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              {harmonized.stringsLabel}
            </span>
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>
            {harmonized.musicalCharacterPt}
          </div>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 2 }}>
            {harmonized.styleTags.map((t) => (
              <span key={t} className="pill" style={{ fontSize: 9.5 }}>{t}</span>
            ))}
          </div>
        </div>

        <button
          type="button"
          className={`btn btn-sm ${walking ? 'btn-rose' : 'btn-primary'}`}
          onClick={handleWalkScale}
        >
          {walking ? <Square size={12} /> : <Play size={12} />}
          {walking ? 'Parar' : 'Caminhar pela Escala (I → VII)'}
        </button>
      </div>

      {/* 7 Degree Mini-Diagram Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(128px, 1fr))',
          gap: 8,
        }}
      >
        {harmonized.degrees.map((deg, idx) => {
          const active = idx === activeDegIdx;
          return (
            <button
              key={deg.degreeNum}
              type="button"
              onClick={() => handlePlayCard(deg, idx)}
              className="card-subtle"
              style={{
                cursor: 'pointer',
                textAlign: 'center',
                padding: '10px 8px',
                borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                background: active ? 'color-mix(in srgb, var(--accent) 10%, var(--bg-card))' : 'var(--bg-card)',
                display: 'flex',
                flexDirection: 'column',
                gap: 3,
              }}
            >
              <div className="mono" style={{ fontSize: 9.5, fontWeight: 800, color: active ? 'var(--accent)' : 'var(--text-muted)' }}>
                GRAU {deg.degreeNum} ({deg.roman})
              </div>
              <div className="mono" style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--text-main)' }}>
                {deg.noteNamesJoined}
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                {deg.intervalQualityPt}
              </div>
              <div className="mono" style={{ fontSize: 9.5, color: 'var(--amber)' }}>
                {deg.baseFret === 0 ? 'Posição Aberta' : `Casa ${deg.baseFret}`}
              </div>
              <MiniVerticalDiagram card={deg} />
              <span className="mono" style={{ fontSize: 9.5, color: 'var(--text-dim)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 3 }}>
                <Volume2 size={10} /> Tocar
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
