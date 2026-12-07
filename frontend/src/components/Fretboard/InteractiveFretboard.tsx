// ============================================================================
// GUITAR ATELIER PRO — Unified Flagship SVG Interactive Fretboard (0–24 Frets)
// Single authoritative fretboard used across Scales, Mixed Arpeggios, Chords,
// Modal Interchange, Synner Academy, and TAB Studio!
// ============================================================================

import React, { useId, useMemo } from 'react';
import { getFretMidi, mod12, spellPitchClass, type PitchClass, type TuningDef } from '../../theory';
import { audioEngine } from '../../audio/karplusEngine';
import type { FretboardWoodId } from '../../api/client';

const LIVE_DEGREE_LABELS: Record<number, string> = {
  0: '1 (Tônica)',
  1: 'b2',
  2: '2',
  3: 'b3',
  4: '3',
  5: '4',
  6: '#4/b5',
  7: '5',
  8: 'b6',
  9: '6',
  10: 'b7',
  11: '7M',
};

export function computeLiveDegreeLabel(
  liveMidi: number | null | undefined,
  rootPc: PitchClass
): string | null {
  if (liveMidi === null || liveMidi === undefined || !Number.isFinite(liveMidi)) return null;
  const semi = mod12(Math.round(liveMidi) - rootPc);
  return LIVE_DEGREE_LABELS[semi] ?? null;
}

export type FretDotRole =
  | 'root'
  | 'third'
  | 'fifth'
  | 'seventh'
  | 'characteristic'
  | 'avoid'
  | 'scale'
  | 'ghost'
  | 'slotA'
  | 'slotB'
  | 'slotC'
  | 'pivot'
  | 'modalAdded'
  | 'active';

export interface FretboardDot {
  s: number; // 0 = 1st string (high e) .. 5 = 6th string (low E)
  f: number; // 0..24
  label: string;
  subLabel?: string;
  role: FretDotRole;
  dimmed?: boolean;
  tooltip?: string;
  pulse?: boolean;
}

export interface FretboardArrow {
  s: number;
  fromFret: number;
  toFret: number;
  label?: string;
  color?: string;
}

export interface InteractiveFretboardProps {
  tuning: TuningDef;
  dots: readonly FretboardDot[];
  arrows?: readonly FretboardArrow[];
  maxFret?: number;
  highlightWindow?: [number, number] | null;
  activeKeys?: ReadonlySet<string>; // `${s}_${f}` currently sounding
  leftHanded?: boolean;
  compact?: boolean;
  allowFreePlay?: boolean;
  wood?: FretboardWoodId;
  onFretClick?: (s: number, f: number, midi: number) => void;
  liveMidi?: number | null;
  liveCents?: number | null;
  liveDegreeLabel?: string | null;
}

const SINGLE_INLAYS = new Set([3, 5, 7, 9, 15, 17, 19, 21]);
const DOUBLE_INLAYS = new Set([12, 24]);

const WOOD_OVERRIDES: Record<FretboardWoodId, { top: string; mid: string; bot: string }> = {
  ebony:    { top: '#1d1a17', mid: '#151210', bot: '#0f0d0b' },
  rosewood: { top: '#3e251a', mid: '#2f1b13', bot: '#22130d' },
  maple:    { top: '#e8cd9c', mid: '#dcb87c', bot: '#cda464' },
};

const ROLE_STYLES: Record<FretDotRole, { fill: string; text: string; stroke: string; glow?: string }> = {
  root:           { fill: '#e07b42', text: '#120d09', stroke: '#fed7aa', glow: 'rgba(224,123,66,0.55)' },
  characteristic: { fill: '#ec4899', text: '#ffffff', stroke: '#fbcfe8', glow: 'rgba(236,72,153,0.52)' },
  avoid:          { fill: '#fb7185', text: '#160509', stroke: '#ffe4e6', glow: 'rgba(251,113,133,0.52)' },
  third:          { fill: '#2dd4bf', text: '#041411', stroke: '#99f6e4' },
  fifth:          { fill: '#58b9e8', text: '#041322', stroke: '#bae6fd' },
  seventh:        { fill: '#c084fc', text: '#11041d', stroke: '#f3e8ff' },
  scale:          { fill: '#35312d', text: '#f5f1eb', stroke: '#6c6359' },
  ghost:          { fill: 'rgba(163,155,145,0.2)', text: '#a39b91', stroke: 'rgba(163,155,145,0.38)' },
  slotA:          { fill: '#e07b42', text: '#120d09', stroke: '#fed7aa' },
  slotB:          { fill: '#58b9e8', text: '#041322', stroke: '#bae6fd' },
  slotC:          { fill: '#c084fc', text: '#0c0416', stroke: '#f3e8ff' },
  pivot:          { fill: '#2dd4bf', text: '#041411', stroke: '#99f6e4', glow: 'rgba(45,212,191,0.62)' },
  modalAdded:     { fill: '#fb7185', text: '#ffffff', stroke: '#fecdd3', glow: 'rgba(251,113,133,0.62)' },
  active:         { fill: '#f59e0b', text: '#120d09', stroke: '#ffffff', glow: 'rgba(245,158,11,0.92)' },
};

export const InteractiveFretboard: React.FC<InteractiveFretboardProps> = ({
  tuning,
  dots,
  arrows = [],
  maxFret = 22,
  highlightWindow = null,
  activeKeys,
  leftHanded = false,
  compact = false,
  allowFreePlay = true,
  wood,
  onFretClick,
  liveMidi = null,
  liveCents = null,
  liveDegreeLabel = null,
}) => {
  const uid = useId().replace(/:/g, '');
  const woodGradId = `gap-wood-${uid}`;
  const wireGradId = `gap-wire-${uid}`;
  const arrowId = `gap-arrow-${uid}`;
  const explicitWood = wood ? WOOD_OVERRIDES[wood] : null;
  const numFrets = Math.max(12, Math.min(24, maxFret));
  const labelColW = 48;
  const nutW = 36;
  const padRight = 18;
  const padTop = compact ? 24 : 28;
  const padBottom = compact ? 22 : 28;
  const rowH = compact ? 27 : 33;
  const boardH = rowH * 5;
  const totalH = padTop + boardH + padBottom;

  // Slightly tapered realistic fret spacing (wider near nut, slightly tighter high up)
  const { fretX, totalW } = useMemo(() => {
    const widths: number[] = [nutW];
    for (let f = 1; f <= numFrets; f++) {
      // Taper smoothly from ~54px down to ~36px
      widths.push(Math.round(55 - (f / 24) * 18));
    }
    const xs: number[] = [labelColW];
    let cur = labelColW;
    for (let f = 0; f <= numFrets; f++) {
      cur += widths[f];
      xs.push(cur);
    }
    return { fretX: xs, totalW: cur + padRight };
  }, [numFrets]);

  const getFretCenterX = (f: number): number => {
    const raw = (fretX[f] + fretX[f + 1]) / 2;
    return leftHanded ? totalW - raw + labelColW - padRight : raw;
  };

  const getWireX = (f: number): number => {
    const raw = fretX[f + 1];
    return leftHanded ? totalW - raw + labelColW - padRight : raw;
  };

  const getStringY = (s: number): number => padTop + s * rowH;

  const dotMap = useMemo(() => {
    const m = new Map<string, FretboardDot>();
    for (const d of dots) {
      if (d.f <= numFrets) m.set(`${d.s}_${d.f}`, d);
    }
    return m;
  }, [dots, numFrets]);

  const handleClick = (s: number, f: number) => {
    const midi = getFretMidi(tuning, s, f);
    audioEngine.playNote(midi, 0.85, 0.25, '');
    onFretClick?.(s, f, midi);
  };

  // Highlight window rectangle bounds
  let winRect: { x: number; w: number } | null = null;
  if (highlightWindow && (highlightWindow[0] > 0 || highlightWindow[1] < numFrets)) {
    const lo = Math.max(0, Math.min(numFrets, highlightWindow[0]));
    const hi = Math.max(lo, Math.min(numFrets, highlightWindow[1]));
    const x1 = leftHanded ? totalW - fretX[hi + 1] + labelColW - padRight : fretX[lo];
    const x2 = leftHanded ? totalW - fretX[lo] + labelColW - padRight : fretX[hi + 1];
    winRect = { x: Math.min(x1, x2), w: Math.abs(x2 - x1) };
  }

  const boardLeft = leftHanded ? padRight : labelColW + nutW;
  const boardRight = leftHanded ? totalW - labelColW - nutW : fretX[numFrets + 1];

  const roundedLiveMidi =
    liveMidi !== null && liveMidi !== undefined && Number.isFinite(liveMidi)
      ? Math.round(liveMidi)
      : null;
  const liveNoteText =
    roundedLiveMidi !== null
      ? `${spellPitchClass(mod12(roundedLiveMidi), false)}${Math.floor(roundedLiveMidi / 12) - 1}`
      : null;
  const liveCentsValid =
    liveCents !== null && liveCents !== undefined && Number.isFinite(liveCents)
      ? Math.round(liveCents)
      : null;
  const liveInTune = liveCentsValid !== null && Math.abs(liveCentsValid) <= 12;

  const liveMatches = useMemo(() => {
    if (roundedLiveMidi === null) return [];
    const list: { s: number; f: number; hasDot: boolean }[] = [];
    for (let s = 0; s < 6; s++) {
      for (let f = 0; f <= numFrets; f++) {
        if (getFretMidi(tuning, s, f) === roundedLiveMidi) {
          list.push({ s, f, hasDot: dotMap.has(`${s}_${f}`) });
        }
      }
    }
    return list;
  }, [roundedLiveMidi, tuning, numFrets, dotMap]);

  return (
    <div className="gap-fretboard-shell">
      {liveNoteText && (
        <div
          className="oled-display mono gap-live-hud"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            padding: '5px 10px',
            marginBottom: 6,
            borderColor: 'rgba(16, 229, 168, 0.55)',
            fontSize: 11.5,
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span className="led-dot on" />
            <span style={{ color: '#10e5a8', fontWeight: 800 }}>AO VIVO</span>
            <span style={{ fontSize: 13.5, fontWeight: 900, color: '#f8fafc' }}>{liveNoteText}</span>
            {liveDegreeLabel && (
              <span className="pill pill-emerald" style={{ fontSize: 10.5, padding: '1px 7px' }}>
                Grau: {liveDegreeLabel}
              </span>
            )}
          </div>
          {liveCentsValid !== null && (
            <span
              style={{
                fontWeight: 800,
                color: liveInTune ? '#10e5a8' : '#f59e0b',
              }}
            >
              {liveCentsValid >= 0 ? `+${liveCentsValid}` : liveCentsValid}¢
            </span>
          )}
        </div>
      )}
      <svg
        viewBox={`0 0 ${totalW} ${totalH}`}
        className="gap-fretboard-svg"
        role="img"
        aria-label="Braço interativo da guitarra"
      >
        <defs>
          <linearGradient id={woodGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" style={{ stopColor: explicitWood ? explicitWood.top : 'var(--wood-top, #1d1a17)' }} />
            <stop offset="50%" style={{ stopColor: explicitWood ? explicitWood.mid : 'var(--wood-mid, #151210)' }} />
            <stop offset="100%" style={{ stopColor: explicitWood ? explicitWood.bot : 'var(--wood-bot, #0f0d0b)' }} />
          </linearGradient>
          <linearGradient id={wireGradId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#64748b" />
            <stop offset="50%" stopColor="#cbd5e1" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
          <marker id={arrowId} markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto">
            <path d="M0,0.5 L6,3.5 L0,6.5 Z" fill="#2dd4bf" />
          </marker>
        </defs>

        {/* Fretboard Wood Surface */}
        <rect
          x={Math.min(boardLeft, boardRight)}
          y={padTop - 10}
          width={Math.abs(boardRight - boardLeft)}
          height={boardH + 20}
          rx={6}
          fill={`url(#${woodGradId})`}
          stroke="var(--wood-border, rgba(255,245,232,0.1))"
          strokeWidth={1.1}
        />

        {/* Active Shape Window Highlight */}
        {winRect && (
          <rect
            x={winRect.x}
            y={padTop - 12}
            width={winRect.w}
            height={boardH + 24}
            rx={6}
            fill="rgba(224,123,66,0.1)"
            stroke="rgba(224,123,66,0.5)"
            strokeWidth={1.5}
            strokeDasharray="4 3"
          />
        )}

        {/* Fret Inlays (Pearloid / Tortoiseshell Dots) */}
        {Array.from({ length: numFrets }, (_, i) => i + 1).map((f) => {
          const cx = getFretCenterX(f);
          const midY = padTop + boardH / 2;
          if (DOUBLE_INLAYS.has(f)) {
            return (
              <g key={`inlay-${f}`} style={{ opacity: 'var(--inlay-opacity, 0.28)' }}>
                <circle cx={cx} cy={padTop + rowH * 1.5} r={5} style={{ fill: 'var(--inlay-fill, #e7e1d6)' }} />
                <circle cx={cx} cy={padTop + rowH * 3.5} r={5} style={{ fill: 'var(--inlay-fill, #e7e1d6)' }} />
              </g>
            );
          }
          if (SINGLE_INLAYS.has(f)) {
            return (
              <circle
                key={`inlay-${f}`}
                cx={cx}
                cy={midY}
                r={5.2}
                style={{ fill: 'var(--inlay-fill, #e7e1d6)', opacity: 'var(--inlay-opacity, 0.26)' }}
              />
            );
          }
          return null;
        })}

        {/* Fret Wires + Ivory Nut */}
        {Array.from({ length: numFrets + 1 }, (_, f) => {
          const x = getWireX(f);
          const isNut = f === 0;
          return (
            <line
              key={`wire-${f}`}
              x1={x}
              y1={padTop - 10}
              x2={x}
              y2={padTop + boardH + 10}
              stroke={isNut ? '#f5efe6' : `url(#${wireGradId})`}
              strokeWidth={isNut ? 5 : 1.7}
              opacity={isNut ? 0.92 : 0.48}
            />
          );
        })}

        {/* Fret Numbers (Top & Bottom) */}
        {Array.from({ length: numFrets + 1 }, (_, f) => {
          const cx = getFretCenterX(f);
          const marked = SINGLE_INLAYS.has(f) || DOUBLE_INLAYS.has(f) || f === 0;
          return (
            <text
              key={`fnum-${f}`}
              x={cx}
              y={padTop - 15}
              textAnchor="middle"
              fontSize={marked ? 10.5 : 9.5}
              fontWeight={marked ? 800 : 600}
              fontFamily="'JetBrains Mono', monospace"
              style={{ fill: marked ? 'var(--fret-num-marked, #e07b42)' : '#78716c' }}
            >
              {f}
            </text>
          );
        })}

        {/* 6 Guitar Strings (Graduated Realistic Thickness) */}
        {[0, 1, 2, 3, 4, 5].map((s) => {
          const y = getStringY(s);
          const thickness = 0.95 + s * 0.36;
          const labelX = leftHanded ? totalW - labelColW / 2 : labelColW / 2;
          return (
            <g key={`str-${s}`}>
              <line
                x1={Math.min(boardLeft, boardRight) - (leftHanded ? 0 : nutW)}
                y1={y}
                x2={Math.max(boardLeft, boardRight) + (leftHanded ? nutW : 0)}
                y2={y}
                style={{ stroke: s >= 3 ? 'var(--string-wound, #d9c5aa)' : 'var(--string-plain, #d4dbe3)' }}
                strokeWidth={thickness}
                opacity={0.78}
              />
              <text
                x={labelX}
                y={y + 4}
                textAnchor="middle"
                fontSize={11}
                fontWeight={800}
                fontFamily="'JetBrains Mono', monospace"
                fill="#58b9e8"
              >
                {s + 1}ª {tuning.labels[s]}
              </text>
            </g>
          );
        })}

        {/* Voice-Leading Arrows (Half-step resolutions in Mixed Arpeggios) */}
        {arrows.map((ar, idx) => {
          if (ar.fromFret > numFrets || ar.toFret > numFrets) return null;
          const x1 = getFretCenterX(ar.fromFret);
          const x2 = getFretCenterX(ar.toFret);
          const y = getStringY(ar.s);
          const midX = (x1 + x2) / 2;
          const curveY = y - 16;
          return (
            <path
              key={`arr-${idx}`}
              d={`M ${x1} ${y - 9} Q ${midX} ${curveY - 6} ${x2} ${y - 9}`}
              fill="none"
              stroke={ar.color ?? '#2dd4bf'}
              strokeWidth={1.8}
              markerEnd={`url(#${arrowId})`}
              opacity={0.9}
            />
          );
        })}

        {/* Interactive Click Zones + Rendered Dots */}
        {[0, 1, 2, 3, 4, 5].map((s) =>
          Array.from({ length: numFrets + 1 }, (_, f) => {
            const key = `${s}_${f}`;
            const dot = dotMap.get(key);
            const isActive = activeKeys?.has(key) ?? false;
            const cx = getFretCenterX(f);
            const cy = getStringY(s);
            const midi = getFretMidi(tuning, s, f);
            const fallbackNote = spellPitchClass(mod12(midi), false);

            if (!dot && !isActive) {
              if (!allowFreePlay) return null;
              return (
                <circle
                  key={`hit-${key}`}
                  cx={cx}
                  cy={cy}
                  r={compact ? 10 : 12}
                  fill="transparent"
                  className="gap-fret-hit"
                  onClick={() => handleClick(s, f)}
                >
                  <title>{`${fallbackNote} • Corda ${s + 1}, Casa ${f} (clique para ouvir)`}</title>
                </circle>
              );
            }

            const role: FretDotRole = isActive ? 'active' : dot!.role;
            const st = ROLE_STYLES[role];
            const isGhost = role === 'ghost';
            const radius = isActive
              ? compact ? 12.5 : 14
              : isGhost
              ? compact ? 8 : 9.5
              : compact ? 10.5 : 12.2;
            const opacity = isActive ? 1 : dot?.dimmed ? 0.24 : isGhost ? 0.72 : 1;
            const label = dot?.label ?? fallbackNote;

            return (
              <g
                key={`dot-${key}`}
                style={{ cursor: 'pointer', opacity }}
                onClick={() => handleClick(s, f)}
              >
                <title>{dot?.tooltip ?? `${label} • Corda ${s + 1}, Casa ${f}`}</title>
                {(st.glow || dot?.pulse || isActive) && !dot?.dimmed && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={radius + (isActive ? 5 : 3.2)}
                    fill={st.glow ?? 'rgba(245,158,11,0.45)'}
                    className={isActive || dot?.pulse ? 'gap-dot-pulse' : undefined}
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={radius}
                  fill={st.fill}
                  stroke={st.stroke}
                  strokeWidth={isActive ? 2.2 : isGhost ? 1 : 1.5}
                />
                <text
                  x={cx}
                  y={cy + (compact ? 3.3 : 3.8)}
                  textAnchor="middle"
                  fontSize={label.length >= 3 ? (compact ? 8 : 9) : compact ? 9.5 : 10.8}
                  fontWeight={800}
                  fontFamily="'JetBrains Mono', monospace"
                  fill={st.text}
                  style={{ pointerEvents: 'none', userSelect: 'none' }}
                >
                  {label}
                </text>
              </g>
            );
          })
        )}

        {/* Live Reactive Emerald Guitar Pitch Overlay */}
        {liveMatches.map(({ s, f, hasDot }) => {
          const cx = getFretCenterX(f);
          const cy = getStringY(s);
          const outerR = compact ? 15 : 17.5;
          return (
            <g key={`live-${s}_${f}`} style={{ pointerEvents: 'none' }}>
              <circle
                cx={cx}
                cy={cy}
                r={outerR}
                fill="rgba(16, 229, 168, 0.16)"
                stroke="#10e5a8"
                strokeWidth={2.4}
              />
              {!hasDot && (
                <>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={compact ? 9.5 : 11}
                    fill="#10e5a8"
                    stroke="#ecfdf5"
                    strokeWidth={1.6}
                  />
                  <text
                    x={cx}
                    y={cy + 3.4}
                    textAnchor="middle"
                    fontSize={compact ? 8.5 : 9.5}
                    fontWeight={900}
                    fontFamily="'JetBrains Mono', monospace"
                    fill="#041411"
                  >
                    {spellPitchClass(mod12(roundedLiveMidi!), false)}
                  </text>
                </>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};
