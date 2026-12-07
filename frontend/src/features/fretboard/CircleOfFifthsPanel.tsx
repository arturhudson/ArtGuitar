// ============================================================================
// ARTGUITAR 2.3 — Live Animated 3D Pop-Out Circle of Fifths & Song Harmonic Radar
//   - Outer ring: Major / Power chords | Inner ring: Relative Minor chords
//   - Real-time 3D raised / extruded pop-out slice for the CURRENT chord
//   - Theme-aware opaque AAA palette across Ébano, Grafite & Papel Luthier
//   - Smooth non-obscuring curved harmonic arrows (Prev -> Current -> Next)
//   - Detected Song Progressions (Roman numerals + 1-click Loop A-B!)
//   - Song Chord Usage Breakdown & Clickable / Editable Full Chord Timeline!
// ============================================================================

import React, { useMemo, useState } from 'react';
import { Play, Compass, Repeat, Sparkles, Pencil, Check, X } from 'lucide-react';
import { PT_NOTE_LABELS, spellPitchClass, mod12, type PitchClass } from '../../theory';
import { audioEngine } from '../../audio/karplusEngine';
import type {
  ChordUsageStat,
  DetectedChordSegment,
  DetectedProgressionPattern,
} from '../../api/client';
import { formatAudioTime } from './BackingTracksPanel';

export interface CircleOfFifthsPanelProps {
  rootPc: PitchClass;
  onSelectRoot: (pc: PitchClass) => void;
  onGoToScales: () => void;
  trackTitle?: string;
  chords?: readonly DetectedChordSegment[];
  activeChordIdx?: number;
  prevChord?: DetectedChordSegment | null;
  currentChord?: DetectedChordSegment | null;
  nextChord?: DetectedChordSegment | null;
  progressions?: readonly DetectedProgressionPattern[];
  chordStats?: readonly ChordUsageStat[];
  onSeekTo?: (sec: number) => void;
  onLoopRange?: (startSec: number, endSec: number) => void;
  onEditChord?: (segIndex: number, updated: DetectedChordSegment) => void;
}

const CIRCLE_ITEMS: readonly { pc: PitchClass; maj: string; min: string; minPc: PitchClass; sig: string }[] = [
  { pc: 0,  maj: 'C',     min: 'Am',  minPc: 9,  sig: '0 acidentes' },
  { pc: 7,  maj: 'G',     min: 'Em',  minPc: 4,  sig: '1# (F#)' },
  { pc: 2,  maj: 'D',     min: 'Bm',  minPc: 11, sig: '2# (F#, C#)' },
  { pc: 9,  maj: 'A',     min: 'F#m', minPc: 6,  sig: '3# (F#, C#, G#)' },
  { pc: 4,  maj: 'E',     min: 'C#m', minPc: 1,  sig: '4# (F#, C#, G#, D#)' },
  { pc: 11, maj: 'B',     min: 'G#m', minPc: 8,  sig: '5#' },
  { pc: 6,  maj: 'F#/Gb', min: 'D#m', minPc: 3,  sig: '6# / 6b' },
  { pc: 1,  maj: 'Db',    min: 'Bbm', minPc: 10, sig: '5b' },
  { pc: 8,  maj: 'Ab',    min: 'Fm',  minPc: 5,  sig: '4b (Bb, Eb, Ab, Db)' },
  { pc: 3,  maj: 'Eb',    min: 'Cm',  minPc: 0,  sig: '3b (Bb, Eb, Ab)' },
  { pc: 10, maj: 'Bb',    min: 'Gm',  minPc: 7,  sig: '2b (Bb, Eb)' },
  { pc: 5,  maj: 'F',     min: 'Dm',  minPc: 2,  sig: '1b (Bb)' },
];

const NOTE_LABELS_12 = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

// Conservatory enharmonic spelling for triad chord tones (e.g. E -> E · G# · B, Eb -> Eb · G · Bb)
const FLAT_MAJOR_ROOTS = new Set([1, 3, 5, 8, 10]);
const FLAT_MINOR_ROOTS = new Set([0, 2, 5, 7, 9, 10]);

function chordSegmentToMidis(rootPc: number, quality: string): number[] {
  const b = 48 + mod12(rootPc);
  if (quality === 'm') return [b, b + 3, b + 7, b + 12];
  if (quality === '5') return [b, b + 7, b + 12];
  return [b, b + 4, b + 7, b + 12];
}

function spellChordNotes(rootPc: number, quality: string): string[] {
  const rpc = mod12(rootPc);
  const useFlat = quality === 'm' ? FLAT_MINOR_ROOTS.has(rpc) : FLAT_MAJOR_ROOTS.has(rpc);
  const ivs = quality === 'm' ? [0, 3, 7] : quality === '5' ? [0, 7] : [0, 4, 7];
  return ivs.map((iv) => spellPitchClass(mod12(rpc + iv), useFlat));
}

function annularWedgePath(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  a0: number,
  a1: number
): string {
  const x1 = cx + rOuter * Math.cos(a0);
  const y1 = cy + rOuter * Math.sin(a0);
  const x2 = cx + rOuter * Math.cos(a1);
  const y2 = cy + rOuter * Math.sin(a1);
  const x3 = cx + rInner * Math.cos(a1);
  const y3 = cy + rInner * Math.sin(a1);
  const x4 = cx + rInner * Math.cos(a0);
  const y4 = cy + rInner * Math.sin(a0);
  return `M${x1.toFixed(2)},${y1.toFixed(2)} A${rOuter},${rOuter} 0 0,1 ${x2.toFixed(2)},${y2.toFixed(2)} L${x3.toFixed(2)},${y3.toFixed(2)} A${rInner},${rInner} 0 0,0 ${x4.toFixed(2)},${y4.toFixed(2)} Z`;
}

function outerArcPath(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const x1 = cx + r * Math.cos(a0);
  const y1 = cy + r * Math.sin(a0);
  const x2 = cx + r * Math.cos(a1);
  const y2 = cy + r * Math.sin(a1);
  return `M${x1.toFixed(2)},${y1.toFixed(2)} A${r},${r} 0 0,1 ${x2.toFixed(2)},${y2.toFixed(2)}`;
}

interface CircleAnchor {
  x: number;
  y: number;
  idx: number;
  isMin: boolean;
  am: number;
}

// Anchors positioned on the clean inner lip of each wedge so curved arrows NEVER obscure chord labels!
function getCircleAnchor(
  chord: DetectedChordSegment | null | undefined,
  cx: number,
  cy: number,
  rIn: number,
  rMid: number
): CircleAnchor | null {
  if (!chord) return null;
  const isMin = chord.quality === 'm';
  const idx = isMin
    ? CIRCLE_ITEMS.findIndex((c) => c.minPc === mod12(chord.root_pc))
    : CIRCLE_ITEMS.findIndex((c) => c.pc === mod12(chord.root_pc));
  if (idx < 0) return null;
  const a0 = ((idx * 30 - 105) * Math.PI) / 180;
  const a1 = (((idx + 1) * 30 - 105) * Math.PI) / 180;
  const am = (a0 + a1) / 2;
  const r = isMin ? rIn + 8 : rMid + 9;
  return { x: cx + r * Math.cos(am), y: cy + r * Math.sin(am), idx, isMin, am };
}

function buildCurvedArrowPath(from: CircleAnchor, to: CircleAnchor, cx: number, cy: number): string {
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2;
  // Pull control point gently toward center hub so the arc sweeps cleanly without burying text
  const qx = mx * 0.45 + cx * 0.55;
  const qy = my * 0.45 + cy * 0.55;
  return `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${qx.toFixed(1)} ${qy.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
}

export const CircleOfFifthsPanel: React.FC<CircleOfFifthsPanelProps> = ({
  rootPc,
  onSelectRoot,
  onGoToScales,
  trackTitle,
  chords = [],
  activeChordIdx = -1,
  prevChord = null,
  currentChord = null,
  nextChord = null,
  progressions = [],
  chordStats = [],
  onSeekTo,
  onLoopRange,
  onEditChord,
}) => {
  const [editingIdx, setEditingIdx] = useState<number>(-1);
  const [editRoot, setEditRoot] = useState<number>(0);
  const [editQual, setEditQual] = useState<'Maj' | 'm' | '5'>('Maj');

  // Expanded 420x420 viewBox gives generous breathing room for 3D popped-out slices & drop shadows!
  const cx = 210;
  const cy = 210;
  const rOut = 170;
  const rMid = 112;
  const rIn = 62;

  const cur = CIRCLE_ITEMS.find((c) => c.pc === rootPc) ?? CIRCLE_ITEMS[0];
  const flatBias = [1, 3, 5, 8, 10].includes(rootPc);
  const ivName = spellPitchClass(mod12(rootPc + 5), flatBias);
  const vName = spellPitchClass(mod12(rootPc + 7), flatBias);
  const iiName = spellPitchClass(mod12(rootPc + 2), flatBias);
  const subVName = spellPitchClass(mod12(rootPc + 1), true);

  const prevAnchor = useMemo(() => getCircleAnchor(prevChord, cx, cy, rIn, rMid), [prevChord]);
  const curAnchor = useMemo(() => getCircleAnchor(currentChord, cx, cy, rIn, rMid), [currentChord]);
  const nextAnchor = useMemo(() => getCircleAnchor(nextChord, cx, cy, rIn, rMid), [nextChord]);

  const currentSpelledNotes = useMemo(
    () => (currentChord ? spellChordNotes(currentChord.root_pc, currentChord.quality) : []),
    [currentChord]
  );
  const prevSpelledNotes = useMemo(
    () => (prevChord ? spellChordNotes(prevChord.root_pc, prevChord.quality) : []),
    [prevChord]
  );
  const nextSpelledNotes = useMemo(
    () => (nextChord ? spellChordNotes(nextChord.root_pc, nextChord.quality) : []),
    [nextChord]
  );

  // Locate active & next wedge metadata for elevated Z-ordered rendering
  const activeSliceInfo = useMemo(() => {
    if (!currentChord) return null;
    const isMin = currentChord.quality === 'm';
    const idx = isMin
      ? CIRCLE_ITEMS.findIndex((c) => c.minPc === mod12(currentChord.root_pc))
      : CIRCLE_ITEMS.findIndex((c) => c.pc === mod12(currentChord.root_pc));
    if (idx < 0) return null;
    const a0 = ((idx * 30 - 105) * Math.PI) / 180;
    const a1 = (((idx + 1) * 30 - 105) * Math.PI) / 180;
    const am = (a0 + a1) / 2;
    return { item: CIRCLE_ITEMS[idx], idx, isMin, a0, a1, am, chord: currentChord };
  }, [currentChord]);

  const nextSliceInfo = useMemo(() => {
    if (!nextChord) return null;
    const isMin = nextChord.quality === 'm';
    const idx = isMin
      ? CIRCLE_ITEMS.findIndex((c) => c.minPc === mod12(nextChord.root_pc))
      : CIRCLE_ITEMS.findIndex((c) => c.pc === mod12(nextChord.root_pc));
    if (idx < 0) return null;
    // Skip if identical to active slice
    if (activeSliceInfo && activeSliceInfo.idx === idx && activeSliceInfo.isMin === isMin) return null;
    const a0 = ((idx * 30 - 105) * Math.PI) / 180;
    const a1 = (((idx + 1) * 30 - 105) * Math.PI) / 180;
    const am = (a0 + a1) / 2;
    return { item: CIRCLE_ITEMS[idx], idx, isMin, a0, a1, am, chord: nextChord };
  }, [nextChord, activeSliceInfo]);

  const playCadence = (type: 'classic' | 'jazz') => {
    const b = 48 + rootPc;
    const seq =
      type === 'classic'
        ? [
            { midis: [b, b + 4, b + 7, b + 11] },
            { midis: [b + 5, b + 9, b + 12, b + 16] },
            { midis: [b + 7, b + 11, b + 14, b + 17] },
            { midis: [b, b + 4, b + 7, b + 11] },
          ]
        : [
            { midis: [b + 2, b + 5, b + 9, b + 12] },
            { midis: [b + 7, b + 11, b + 14, b + 17] },
            { midis: [b, b + 4, b + 7, b + 11] },
          ];
    audioEngine.playChordProgression(seq, 100, 2, false);
  };

  const commitChordEdit = () => {
    if (editingIdx < 0 || !chords[editingIdx] || !onEditChord) {
      setEditingIdx(-1);
      return;
    }
    const base = chords[editingIdx];
    const lbl =
      editQual === 'm'
        ? `${NOTE_LABELS_12[editRoot]}m`
        : editQual === '5'
        ? `${NOTE_LABELS_12[editRoot]}5`
        : NOTE_LABELS_12[editRoot];
    onEditChord(editingIdx, {
      ...base,
      root_pc: editRoot,
      quality: editQual,
      chord: lbl,
      notes: spellChordNotes(editRoot, editQual),
    });
    setEditingIdx(-1);
  };

  const hasSongHarmonics = chords.length > 0 || Boolean(currentChord);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="grid-2" style={{ alignItems: 'start' }}>
        {/* Left: Live Animated 3D Pop-Out Circle of Fifths SVG */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
            <span className="pill pill-accent">CÍRCULO DE QUINTAS VIVO</span>
            {hasSongHarmonics && (
              <div style={{ display: 'flex', gap: 6, fontSize: 10.5, alignItems: 'center' }} className="mono">
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '2px 7px',
                    borderRadius: 99,
                    background: 'var(--cof-cur-grad-end)',
                    color: 'var(--cof-cur-text)',
                    fontWeight: 800,
                  }}
                >
                  ● Atual
                </span>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '2px 7px',
                    borderRadius: 99,
                    background: 'var(--cof-next-fill)',
                    color: 'var(--cof-next-text)',
                    border: '1px solid var(--cof-next-stroke)',
                    fontWeight: 800,
                  }}
                >
                  ⇢ Próximo
                </span>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '2px 7px',
                    borderRadius: 99,
                    background: 'var(--cof-prev-fill)',
                    color: 'var(--cof-prev-text)',
                    fontWeight: 700,
                  }}
                >
                  ● Anterior
                </span>
              </div>
            )}
          </div>

          <svg viewBox="0 0 420 420" style={{ width: '100%', maxWidth: 405, overflow: 'visible' }}>
            <defs>
              {/* Luminous 3D surface gradient for the raised ACTIVE chord slice */}
              <linearGradient id="cof-active-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" style={{ stopColor: 'var(--cof-cur-grad-start)' }} />
                <stop offset="100%" style={{ stopColor: 'var(--cof-cur-grad-end)' }} />
              </linearGradient>

              {/* Ambient base shadow under the studio dial */}
              <filter id="cof-wheel-shadow" x="-15%" y="-15%" width="130%" height="130%">
                <feDropShadow dx="0" dy="8" stdDeviation="10" floodColor="#000000" floodOpacity="0.28" />
              </filter>

              {/* Dramatic 3D elevation drop-shadow + subtle warm aura for the lifted active wedge */}
              <filter id="cof-lift-shadow" x="-35%" y="-35%" width="170%" height="170%">
                <feDropShadow dx="0" dy="8" stdDeviation="7" floodColor="#000000" floodOpacity="0.58" />
                <feDropShadow dx="0" dy="0" stdDeviation="4.5" style={{ floodColor: 'var(--cof-cur-grad-start)' }} floodOpacity="0.52" />
              </filter>

              {/* Soft elevation shadow for the upcoming NEXT wedge */}
              <filter id="cof-next-shadow" x="-25%" y="-25%" width="150%" height="150%">
                <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#000000" floodOpacity="0.38" />
              </filter>

              {/* Compact, refined arrowheads that never cover chord names */}
              <marker id="cof-arrow-next" markerWidth="6.5" markerHeight="6.5" refX="5.2" refY="3.25" orient="auto">
                <path d="M0.5,0.8 L6,3.25 L0.5,5.7 Z" fill="var(--cof-next-stroke)" />
              </marker>
              <marker id="cof-arrow-prev" markerWidth="6" markerHeight="6" refX="4.8" refY="3" orient="auto">
                <path d="M0.5,0.8 L5.4,3 L0.5,5.2 Z" fill="var(--cof-prev-stroke)" />
              </marker>
            </defs>

            {/* Layer 0: Solid Studio Dial Chassis (eliminates washout on light themes & adds physical depth) */}
            <circle
              cx={cx}
              cy={cy}
              r={rOut + 5}
              fill="var(--cof-chassis)"
              stroke="var(--cof-stroke)"
              strokeWidth={2}
              filter="url(#cof-wheel-shadow)"
            />

            {/* Layer 1: Base Wheel Slices (Resting, Selected Tonic & Previous) */}
            {CIRCLE_ITEMS.map((item, i) => {
              const a0 = ((i * 30 - 105) * Math.PI) / 180;
              const a1 = (((i + 1) * 30 - 105) * Math.PI) / 180;
              const am = (a0 + a1) / 2;
              const isSelectedKey = item.pc === rootPc;

              const isMajCur = Boolean(activeSliceInfo && !activeSliceInfo.isMin && activeSliceInfo.idx === i);
              const isMajNext = Boolean(nextSliceInfo && !nextSliceInfo.isMin && nextSliceInfo.idx === i);
              const isMajPrev = Boolean(prevChord && prevChord.quality !== 'm' && mod12(prevChord.root_pc) === item.pc);

              const isMinCur = Boolean(activeSliceInfo && activeSliceInfo.isMin && activeSliceInfo.idx === i);
              const isMinNext = Boolean(nextSliceInfo && nextSliceInfo.isMin && nextSliceInfo.idx === i);
              const isMinPrev = Boolean(prevChord && prevChord.quality === 'm' && mod12(prevChord.root_pc) === item.minPc);

              const majFill = isMajPrev
                ? 'var(--cof-prev-fill)'
                : isSelectedKey
                ? 'var(--cof-tonic-maj)'
                : 'var(--cof-maj-idle)';

              const minFill = isMinPrev
                ? 'var(--cof-prev-fill)'
                : isSelectedKey
                ? 'var(--cof-tonic-min)'
                : 'var(--cof-min-idle)';

              const majTextFill = isMajPrev
                ? 'var(--cof-prev-text)'
                : isSelectedKey
                ? 'var(--cof-tonic-text)'
                : 'var(--cof-maj-text)';

              const minTextFill = isMinPrev
                ? 'var(--cof-prev-text)'
                : isSelectedKey
                ? 'var(--cof-tonic-text)'
                : 'var(--cof-min-text)';

              return (
                <g key={item.pc} onClick={() => onSelectRoot(item.pc)} style={{ cursor: 'pointer' }}>
                  {/* Outer Major / Power Base Wedge (dimmed recess when popped out above!) */}
                  <path
                    className="cof-slice-base"
                    d={annularWedgePath(cx, cy, rMid, rOut, a0, a1)}
                    fill={isMajCur ? 'var(--cof-chassis)' : majFill}
                    stroke={isMajPrev ? 'var(--cof-prev-stroke)' : 'var(--cof-stroke)'}
                    strokeWidth={isMajPrev ? 2 : 1.6}
                  />
                  {!isMajCur && !isMajNext && (
                    <text
                      x={(cx + 141 * Math.cos(am)).toFixed(1)}
                      y={(cy + 141 * Math.sin(am) + 4.5).toFixed(1)}
                      textAnchor="middle"
                      fill={majTextFill}
                      fontSize={isMajPrev ? 13.5 : 12.5}
                      fontWeight={800}
                      style={{ pointerEvents: 'none' }}
                    >
                      {item.maj}
                    </text>
                  )}

                  {/* Inner Relative Minor Base Wedge */}
                  <path
                    className="cof-slice-base"
                    d={annularWedgePath(cx, cy, rIn, rMid, a0, a1)}
                    fill={isMinCur ? 'var(--cof-chassis)' : minFill}
                    stroke={isMinPrev ? 'var(--cof-prev-stroke)' : 'var(--cof-stroke)'}
                    strokeWidth={isMinPrev ? 1.9 : 1.5}
                  />
                  {!isMinCur && !isMinNext && (
                    <text
                      x={(cx + 87 * Math.cos(am)).toFixed(1)}
                      y={(cy + 87 * Math.sin(am) + 4).toFixed(1)}
                      textAnchor="middle"
                      fill={minTextFill}
                      fontSize={isMinPrev ? 12 : 11}
                      fontWeight={isMinPrev ? 800 : 700}
                      style={{ pointerEvents: 'none' }}
                    >
                      {item.min}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Layer 2: Elevated NEXT (Próximo) Wedge — gentle anticipation lift with opaque high-contrast teal */}
            {nextSliceInfo && (() => {
              const { item, isMin, a0, a1, am, chord } = nextSliceInfo;
              const lift = isMin ? 3.2 : 5.5;
              const dx = lift * Math.cos(am);
              const dy = lift * Math.sin(am);
              const rI = isMin ? rIn - 1 : rMid;
              const rO = isMin ? rMid + 3 : rOut + 2.5;
              const padA = isMin ? 0.018 : 0.01;
              const tx = cx + dx + (isMin ? 88 : 143) * Math.cos(am);
              const ty = cy + dy + (isMin ? 88 : 143) * Math.sin(am) + 4.5;
              const label = isMin ? item.min : chord.quality === '5' ? chord.chord : item.maj;

              return (
                <g
                  className="cof-next-lift"
                  filter="url(#cof-next-shadow)"
                  onClick={() => onSelectRoot(item.pc)}
                  style={{ cursor: 'pointer' }}
                >
                  <path
                    d={annularWedgePath(cx + dx, cy + dy, rI, rO, a0 - padA, a1 + padA)}
                    fill="var(--cof-next-fill)"
                    stroke="var(--cof-next-stroke)"
                    strokeWidth={2.3}
                    strokeDasharray="6 3"
                  />
                  <text
                    x={tx.toFixed(1)}
                    y={ty.toFixed(1)}
                    textAnchor="middle"
                    fill="var(--cof-next-text)"
                    fontSize={isMin ? 12.5 : 14}
                    fontWeight={900}
                    style={{ pointerEvents: 'none' }}
                  >
                    {label}
                  </text>
                </g>
              );
            })()}

            {/* Layer 3: Refined Non-Obscuring Harmonic Motion Arrows (Prev -> Current -> Next) */}
            {prevAnchor && curAnchor && (prevAnchor.idx !== curAnchor.idx || prevAnchor.isMin !== curAnchor.isMin) && (
              <path
                d={buildCurvedArrowPath(prevAnchor, curAnchor, cx, cy)}
                fill="none"
                stroke="var(--cof-prev-stroke)"
                strokeOpacity={0.78}
                strokeWidth={1.9}
                strokeDasharray="4 3"
                markerEnd="url(#cof-arrow-prev)"
                style={{ pointerEvents: 'none' }}
              />
            )}
            {curAnchor && nextAnchor && (curAnchor.idx !== nextAnchor.idx || curAnchor.isMin !== nextAnchor.isMin) && (
              <path
                className="cof-arrow-flow"
                d={buildCurvedArrowPath(curAnchor, nextAnchor, cx, cy)}
                fill="none"
                stroke="var(--cof-next-stroke)"
                strokeWidth={2.4}
                strokeDasharray="7 4"
                markerEnd="url(#cof-arrow-next)"
                style={{ pointerEvents: 'none' }}
              />
            )}

            {/* Layer 4: 3D RAISED / POPPED-OUT ACTIVE CHORD SLICE (On Top of All Neighbors!) */}
            {activeSliceInfo && (() => {
              const { item, isMin, a0, a1, am, chord } = activeSliceInfo;
              // Physically pop the wedge outward & enlarge it so it sits unmistakably HIGHER above the wheel!
              const lift = isMin ? 7.5 : 13.5;
              const dx = lift * Math.cos(am);
              const dy = lift * Math.sin(am);
              const rI = isMin ? rIn - 2 : rMid - 3;
              const rO = isMin ? rMid + 13 : rOut + 7.5;
              const padA = isMin ? 0.048 : 0.026;
              const rLabel = (rI + rO) / 2;
              const tx = cx + dx + rLabel * Math.cos(am);
              const ty = cy + dy + rLabel * Math.sin(am);
              const label = isMin ? item.min : chord.quality === '5' ? chord.chord : item.maj;

              return (
                <g
                  key={`pop-${chord.chord}-${activeChordIdx}`}
                  className="cof-pop-active"
                  onClick={() => audioEngine.playChord(chordSegmentToMidis(chord.root_pc, chord.quality), false)}
                  style={{ cursor: 'pointer' }}
                >
                  {/* 3D Extruded Side Wall / Bevel Thickness underneath the lifted slice */}
                  <path
                    d={annularWedgePath(cx + dx, cy + dy + 5.5, rI, rO, a0 - padA, a1 + padA)}
                    fill="var(--cof-cur-skirt)"
                    opacity={0.95}
                  />

                  {/* Main Elevated Luminous Top Face with Deep 3D Drop Shadow */}
                  <path
                    d={annularWedgePath(cx + dx, cy + dy, rI, rO, a0 - padA, a1 + padA)}
                    fill="url(#cof-active-grad)"
                    stroke="var(--cof-cur-rim)"
                    strokeWidth={2.6}
                    filter="url(#cof-lift-shadow)"
                  />

                  {/* Animated Pulsing Luminous Crest Arc along the outer lip */}
                  <path
                    className="cof-active-halo"
                    d={outerArcPath(cx + dx, cy + dy, rO + 3.5, a0 - padA, a1 + padA)}
                    fill="none"
                    stroke="var(--cof-cur-grad-start)"
                    strokeLinecap="round"
                    style={{ pointerEvents: 'none' }}
                  />

                  {/* Bold High-Contrast Chord Name + Roman Degree directly on the raised slice */}
                  <text
                    x={tx.toFixed(1)}
                    y={(ty + 1.5).toFixed(1)}
                    textAnchor="middle"
                    fill="var(--cof-cur-text)"
                    fontSize={isMin ? 15 : 16.5}
                    fontWeight={900}
                    style={{
                      pointerEvents: 'none',
                      textShadow: '0 1px 4px rgba(0,0,0,0.45)',
                    }}
                  >
                    {label}
                  </text>
                  {chord.roman && chord.roman !== '—' && (
                    <text
                      x={tx.toFixed(1)}
                      y={(ty + 14.5).toFixed(1)}
                      textAnchor="middle"
                      fill="var(--cof-cur-rim)"
                      fontSize={9.5}
                      fontWeight={800}
                      fontFamily="'JetBrains Mono', monospace"
                      style={{
                        pointerEvents: 'none',
                        textShadow: '0 1px 3px rgba(0,0,0,0.55)',
                      }}
                    >
                      {chord.roman}
                    </text>
                  )}
                </g>
              );
            })()}

            {/* Layer 5: Center Hub — Live Current Chord + Conservatory Spelled Notes (or Key when idle) */}
            <circle
              cx={cx}
              cy={cy}
              r={rIn - 2}
              fill="var(--cof-hub-fill)"
              stroke={currentChord ? 'var(--cof-cur-grad-start)' : 'var(--cof-hub-ring)'}
              strokeWidth={2.6}
            />
            {currentChord ? (
              <>
                <text
                  x={cx}
                  y={cy - 15}
                  textAnchor="middle"
                  fill="var(--cof-next-stroke)"
                  fontSize={10.5}
                  fontWeight={800}
                  fontFamily="'JetBrains Mono', monospace"
                >
                  {currentChord.roman}
                </text>
                <text
                  x={cx}
                  y={cy + 6}
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize={22}
                  fontWeight={900}
                  fontFamily="'JetBrains Mono', monospace"
                >
                  {currentChord.chord}
                </text>
                <text
                  x={cx}
                  y={cy + 23}
                  textAnchor="middle"
                  fill="var(--cof-cur-grad-start)"
                  fontSize={10.5}
                  fontWeight={800}
                  fontFamily="'JetBrains Mono', monospace"
                >
                  {currentSpelledNotes.join(' · ')}
                </text>
              </>
            ) : (
              <>
                <text x={cx} y={cy - 4} textAnchor="middle" fill="var(--cof-cur-grad-start)" fontSize={22} fontWeight={900}>
                  {cur.maj}
                </text>
                <text x={cx} y={cy + 16} textAnchor="middle" fill="var(--blue)" fontSize={12} fontWeight={800}>
                  {cur.min}
                </text>
              </>
            )}
          </svg>

          {/* Live [Ant -> Atual -> Próx] Trio Strip right under the wheel */}
          {hasSongHarmonics && (
            <div style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1.35fr 1fr', gap: 6 }}>
              <div className="card-subtle" style={{ textAlign: 'center', padding: '7px 6px' }}>
                <div style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--text-muted)' }}>ANTERIOR</div>
                <div className="mono" style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-muted)' }}>
                  {prevChord ? prevChord.chord : '—'}
                </div>
                <div className="mono" style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>
                  {prevChord ? prevSpelledNotes.join('·') : ''}
                </div>
              </div>
              <div
                className="card-subtle"
                style={{
                  textAlign: 'center',
                  padding: '7px 6px',
                  borderColor: 'var(--accent)',
                  background: 'color-mix(in srgb, var(--accent) 15%, var(--bg-subtle))',
                }}
              >
                <div style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--accent)' }}>
                  TOCANDO AGORA {currentChord ? `(${currentChord.roman})` : ''}
                </div>
                <div className="mono" style={{ fontSize: 18, fontWeight: 900 }}>
                  {currentChord ? currentChord.chord : '—'}
                </div>
                <div className="mono" style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--emerald)' }}>
                  {currentChord ? currentSpelledNotes.join(' · ') : ''}
                </div>
              </div>
              <div className="card-subtle" style={{ textAlign: 'center', padding: '7px 6px', borderColor: 'var(--emerald)' }}>
                <div style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--emerald)' }}>PRÓXIMO</div>
                <div className="mono" style={{ fontSize: 15, fontWeight: 800 }}>
                  {nextChord ? nextChord.chord : '—'}
                </div>
                <div className="mono" style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>
                  {nextChord ? nextSpelledNotes.join('·') : ''}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Song Detected Progressions & Key Relationships */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Detected Song Progressions & Chord Usage Stats */}
          {(progressions.length > 0 || chordStats.length > 0) && (
            <div className="card" style={{ borderColor: 'var(--border-strong)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                <span className="pill pill-emerald"><Sparkles size={11} /> PROGRESSÕES DETECTADAS NA MÚSICA</span>
                {trackTitle && (
                  <span style={{ fontSize: 11, color: 'var(--text-muted)', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {trackTitle}
                  </span>
                )}
              </div>

              {progressions.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
                  {progressions.map((prog, pi) => (
                    <div
                      key={pi}
                      className="card-subtle"
                      style={{
                        padding: '8px 10px',
                        display: 'flex',
                        flexWrap: 'wrap',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <div>
                        <div className="mono" style={{ fontSize: 13.5, fontWeight: 800 }}>
                          {prog.sequence.join(' → ')}
                        </div>
                        <div className="mono" style={{ fontSize: 10.5, color: 'var(--accent)', marginTop: 2 }}>
                          Graus: {prog.romans.join(' – ')} •{' '}
                          <span style={{ color: 'var(--text-muted)' }}>
                            {prog.count}× na faixa ({formatAudioTime(prog.first_start)}–{formatAudioTime(prog.first_end)})
                          </span>
                        </div>
                      </div>
                      {onLoopRange && (
                        <button
                          className="btn btn-sm btn-emerald"
                          onClick={() => onLoopRange(prog.first_start, prog.first_end)}
                          title="Pular para esta progressão e ativar Loop A–B nela!"
                        >
                          <Repeat size={12} /> Loop A–B
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {chordStats.length > 0 && (
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--text-muted)', marginBottom: 6 }}>
                    ACORDES MAIS TOCADOS NA MÚSICA (CLIQUE PARA OUVIR):
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                    {chordStats.map((st) => (
                      <button
                        key={st.chord}
                        type="button"
                        className="btn btn-sm mono"
                        style={{ padding: '4px 8px', fontSize: 11 }}
                        onClick={() => audioEngine.playChord(chordSegmentToMidis(st.root_pc, st.quality), false)}
                        title={`Notas: ${spellChordNotes(st.root_pc, st.quality).join(' · ')} • Grau: ${st.roman} • ${st.total_sec}s`}
                      >
                        <strong>{st.chord}</strong>
                        <span style={{ color: 'var(--accent)', marginLeft: 3 }}>{st.roman}</span>
                        <span style={{ color: 'var(--text-muted)', marginLeft: 4 }}>{st.pct}%</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Classic Circle of Fifths Theory Card */}
          <div className="card">
            <span className="pill pill-accent">CAMPO &amp; RELAÇÕES DO TOM ({cur.maj} / {cur.min})</span>
            <h3 style={{ margin: '8px 0 4px', fontSize: 18 }}>
              {PT_NOTE_LABELS[rootPc]} Maior / {cur.min}
            </h3>
            <p style={{ margin: '0 0 12px', fontSize: 12.5, color: 'var(--text-muted)' }}>
              Armadura de clave: <strong style={{ color: 'var(--text-main)' }}>{cur.sig}</strong>
            </p>

            <div className="grid-2" style={{ marginBottom: 12 }}>
              <div className="card-subtle" style={{ padding: '8px 10px' }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)' }}>SUBDOMINANTE (IV)</div>
                <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: 'var(--emerald)' }}>
                  {ivName}maj7
                </div>
              </div>
              <div className="card-subtle" style={{ padding: '8px 10px' }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)' }}>DOMINANTE (V7)</div>
                <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: 'var(--accent)' }}>
                  {vName}7
                </div>
              </div>
              <div className="card-subtle" style={{ padding: '8px 10px' }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)' }}>RELATIVA MENOR (vi)</div>
                <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: 'var(--blue)' }}>
                  {cur.min}7
                </div>
              </div>
              <div className="card-subtle" style={{ padding: '8px 10px' }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)' }}>SUBV7 (TRÍTONO)</div>
                <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: 'var(--purple)' }}>
                  {subVName}7 → {cur.maj}
                </div>
              </div>
            </div>

            <div className="card-subtle" style={{ marginBottom: 12, fontSize: 12 }}>
              <strong>Cadência ii–V–I:</strong>{' '}
              <span className="mono" style={{ color: 'var(--accent)', fontWeight: 800 }}>
                {iiName}m7 → {vName}7 → {cur.maj}maj7
              </span>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <button className="btn btn-primary btn-sm" onClick={() => playCadence('classic')}>
                <Play size={13} /> Ouvir I–IV–V7–I
              </button>
              <button className="btn btn-blue btn-sm" onClick={() => playCadence('jazz')}>
                <Play size={13} /> Ouvir ii–V–I
              </button>
              <button className="btn btn-sm" onClick={onGoToScales}>
                <Compass size={13} /> Ver Shapes
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Full Clickable & Editable Chord Timeline of the Song */}
      {chords.length > 0 && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
            <div>
              <span className="pill pill-blue">MAPA COMPLETO DE ACORDES DA MÚSICA ({chords.length} TROCAS)</span>
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)', marginLeft: 8 }}>
                Clique em qualquer acorde para pular para aquele segundo (ou no lápis ✎ para corrigir e salvar)
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, maxHeight: 220, overflowY: 'auto' }}>
            {chords.map((seg, idx) => {
              const isActive = idx === activeChordIdx;
              const isEditing = idx === editingIdx;

              if (isEditing) {
                return (
                  <div
                    key={`${seg.start}_${idx}`}
                    className="card-subtle"
                    style={{ padding: '4px 6px', display: 'inline-flex', alignItems: 'center', gap: 4, borderColor: 'var(--accent)' }}
                  >
                    <select
                      className="select mono"
                      style={{ padding: '2px 4px', fontSize: 11 }}
                      value={editRoot}
                      onChange={(e) => setEditRoot(Number(e.target.value))}
                    >
                      {NOTE_LABELS_12.map((n, ni) => <option key={ni} value={ni}>{n}</option>)}
                    </select>
                    <select
                      className="select mono"
                      style={{ padding: '2px 4px', fontSize: 11 }}
                      value={editQual}
                      onChange={(e) => setEditQual(e.target.value as 'Maj' | 'm' | '5')}
                    >
                      <option value="Maj">Maior</option>
                      <option value="m">Menor</option>
                      <option value="5">Power 5</option>
                    </select>
                    <button className="btn btn-sm btn-emerald" style={{ padding: '2px 5px' }} onClick={commitChordEdit}>
                      <Check size={11} />
                    </button>
                    <button className="btn btn-sm" style={{ padding: '2px 5px' }} onClick={() => setEditingIdx(-1)}>
                      <X size={11} />
                    </button>
                  </div>
                );
              }

              return (
                <div
                  key={`${seg.start}_${idx}`}
                  onClick={() => onSeekTo?.(seg.start)}
                  className="mono"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '5px 8px',
                    borderRadius: 8,
                    cursor: 'pointer',
                    fontSize: 11.5,
                    border: `1px solid ${isActive ? 'var(--accent)' : 'var(--border)'}`,
                    background: isActive ? 'var(--accent)' : 'var(--bg-subtle)',
                    color: isActive ? 'var(--accent-text)' : 'var(--text-main)',
                    fontWeight: isActive ? 900 : 700,
                  }}
                  title={`${seg.chord} (${seg.roman}) • Notas: ${spellChordNotes(seg.root_pc, seg.quality).join(' · ')} • ${formatAudioTime(seg.start)}–${formatAudioTime(seg.end)}`}
                >
                  <span style={{ fontSize: 9.5, opacity: 0.72 }}>{formatAudioTime(seg.start)}</span>
                  <span>{seg.chord}</span>
                  <span style={{ fontSize: 9.5, opacity: 0.78 }}>{seg.roman}</span>
                  {onEditChord && (
                    <button
                      type="button"
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'inherit',
                        opacity: 0.65,
                        cursor: 'pointer',
                        padding: 0,
                        display: 'inline-flex',
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingIdx(idx);
                        setEditRoot(mod12(seg.root_pc));
                        setEditQual(seg.quality === 'm' ? 'm' : seg.quality === '5' ? '5' : 'Maj');
                      }}
                      title="Corrigir este acorde"
                    >
                      <Pencil size={10} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
