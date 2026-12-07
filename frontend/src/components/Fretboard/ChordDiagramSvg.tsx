// ============================================================================
// GUITAR ATELIER PRO — Playable Guitar Chord Diagram SVG (CAGED, Triad, Shell, Drop 2)
// ============================================================================

import React from 'react';
import type { GuitarVoicing } from '../../theory';
import { audioEngine } from '../../audio/karplusEngine';

interface ChordDiagramSvgProps {
  voicing: GuitarVoicing;
  title?: string;
  selected?: boolean;
  compact?: boolean;
  onSelect?: (voicing: GuitarVoicing) => void;
}

export const ChordDiagramSvg: React.FC<ChordDiagramSvgProps> = ({
  voicing,
  title,
  selected = false,
  compact = false,
  onSelect,
}) => {
  const startFret = voicing.minFret <= 1 ? 1 : voicing.minFret;
  const fretsShown = Math.max(4, Math.min(5, voicing.maxFret - startFret + 1));
  const w = 136;
  const h = 152;
  const left = 26;
  const top = 28;
  const dx = 18;
  const dy = 22;
  const rootSet = new Set(voicing.rootStrings);

  const handlePlay = () => {
    audioEngine.playChord(voicing.midis, false);
    onSelect?.(voicing);
  };

  return (
    <button
      type="button"
      onClick={handlePlay}
      className={`gap-voicing-card ${selected ? 'active' : ''}`}
      style={compact ? { padding: 4 } : undefined}
      title={`${voicing.label} — clique para ouvir e projetar no braço`}
    >
      {!compact && <div className="gap-voicing-title">{title ?? voicing.label}</div>}
      <svg viewBox={`0 0 ${w} ${h}`} width={compact ? 58 : 126} height={compact ? 65 : 140}>
        {startFret > 1 && (
          <text
            x={6}
            y={top + dy * 0.72}
            fill="#f59e0b"
            fontSize={10.5}
            fontWeight={800}
            fontFamily="'JetBrains Mono', monospace"
          >
            {startFret}ª
          </text>
        )}

        {/* Strings */}
        {[0, 1, 2, 3, 4, 5].map((s) => {
          const x = left + s * dx;
          return (
            <line
              key={s}
              x1={x}
              y1={top}
              x2={x}
              y2={top + fretsShown * dy}
              stroke="#64748b"
              strokeWidth={s < 3 ? 1.8 : 1.15}
            />
          );
        })}

        {/* Frets */}
        {Array.from({ length: fretsShown + 1 }, (_, f) => {
          const y = top + f * dy;
          const isNut = f === 0 && startFret === 1;
          return (
            <line
              key={f}
              x1={left}
              y1={y}
              x2={left + 5 * dx}
              y2={y}
              stroke={isNut ? '#f8fafc' : '#475569'}
              strokeWidth={isNut ? 4 : 1.2}
            />
          );
        })}

        {/* Markers */}
        {voicing.frets.map((fr, sIdx) => {
          const x = left + sIdx * dx;
          const isRoot = rootSet.has(sIdx);
          if (fr < 0) {
            return (
              <text
                key={sIdx}
                x={x}
                y={top - 8}
                textAnchor="middle"
                fill="#fb7185"
                fontSize={11}
                fontWeight={800}
              >
                ×
              </text>
            );
          }
          if (fr === 0) {
            return (
              <circle
                key={sIdx}
                cx={x}
                cy={top - 11}
                r={4.2}
                fill={isRoot ? '#f59e0b' : 'none'}
                stroke={isRoot ? '#f59e0b' : '#34d399'}
                strokeWidth={1.8}
              />
            );
          }
          const relRow = fr - startFret + 1;
          if (relRow < 1 || relRow > fretsShown) return null;
          const y = top + (relRow - 0.5) * dy;
          return (
            <g key={sIdx}>
              <circle cx={x} cy={y} r={7.2} fill={isRoot ? '#f59e0b' : '#38bdf8'} />
              <text
                x={x}
                y={y + 3.2}
                textAnchor="middle"
                fill="#090b10"
                fontSize={8.5}
                fontWeight={800}
                fontFamily="'JetBrains Mono', monospace"
              >
                {fr}
              </text>
            </g>
          );
        })}
      </svg>
    </button>
  );
};
