// ============================================================================
// ARTGUITAR v4.0 — Unified ASCII Tablature OLED Renderer (Single Source of Truth)
// Replaces 6 duplicated makeAsciiTab / beatsToAscii helpers across views.
// ============================================================================

import React from 'react';
import type { StudyBeat } from '../../theory';

export interface FormatAsciiTabOptions {
  delta?: number;
  activeIdx?: number;
  maxBeats?: number;
  barSize?: number;
}

export function formatAsciiTab(
  beats: readonly StudyBeat[],
  optsOrDelta: FormatAsciiTabOptions | number = {},
  activeIdxArg = -1,
  maxBeatsArg = 32
): string {
  const opts: FormatAsciiTabOptions =
    typeof optsOrDelta === 'number'
      ? { delta: optsOrDelta, activeIdx: activeIdxArg, maxBeats: maxBeatsArg }
      : optsOrDelta;

  const delta = opts.delta ?? 0;
  const activeIdx = opts.activeIdx ?? -1;
  const maxBeats = opts.maxBeats ?? 32;
  const barSize = opts.barSize ?? 8;

  const names = ['e', 'B', 'G', 'D', 'A', 'E'];
  const lines = names.map((n) => `${n}|-`);
  const techRow = ['  '];

  const sliced = beats.slice(0, maxBeats);
  sliced.forEach((b, idx) => {
    const noteMap: Record<number, string> = {};
    (b.notes || []).forEach((n) => {
      const fret = Math.max(0, Math.min(24, (n.f || 0) + delta));
      noteMap[Math.max(0, Math.min(5, (n.s || 1) - 1))] = String(fret);
    });
    const w = Math.max(2, ...Object.values(noteMap).map((v) => v.length)) + 1;
    for (let s = 0; s < 6; s++) {
      const val = noteMap[s] !== undefined ? noteMap[s] : '-';
      lines[s] += idx === activeIdx ? `[${val}]` : val.padEnd(w, '-');
    }
    techRow.push((b.tech || ' ').slice(0, 2).padEnd(idx === activeIdx ? w + 1 : w, ' '));
    if ((idx + 1) % barSize === 0 && idx < sliced.length - 1) {
      for (let s = 0; s < 6; s++) lines[s] += '|-';
      techRow.push('  ');
    }
  });

  return `${techRow.join('')}\n${lines.map((l) => l + '|').join('\n')}`;
}

export interface TabStripProps {
  beats: readonly StudyBeat[];
  delta?: number;
  activeIdx?: number;
  maxBeats?: number;
  fontSize?: number;
  style?: React.CSSProperties;
}

export const TabStrip: React.FC<TabStripProps> = ({
  beats,
  delta = 0,
  activeIdx = -1,
  maxBeats = 32,
  fontSize = 11.5,
  style,
}) => {
  return (
    <pre
      className="dark-console mono"
      style={{
        margin: 0,
        fontSize,
        overflowX: 'auto',
        lineHeight: 1.45,
        ...style,
      }}
    >
      {formatAsciiTab(beats, { delta, activeIdx, maxBeats })}
    </pre>
  );
};
