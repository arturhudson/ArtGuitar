// ============================================================================
// ARTGUITAR — Shared Safe Inline Rich Text Renderer
// Parses **bold**, *italic*, ***bold italic*** and `code` cleanly without ever
// leaving literal `**` markdown markers in rendered output.
// ============================================================================

import React from 'react';

export interface RichInlineTextProps {
  text?: string | null;
  className?: string;
}

const TOKEN_RE = /(\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;

function cleanStrayMarkers(raw: string): string {
  return raw.replace(/\*\*/g, '');
}

function renderInnerTokens(inner: string, keyPrefix: string): React.ReactNode {
  const parts = inner.split(/(`[^`]+`|\*[^*\n]+\*)/g);
  return parts.map((part, idx) => {
    const key = `${keyPrefix}_${idx}`;
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={key}
          className="mono"
          style={{
            padding: '1px 5px',
            borderRadius: 5,
            background: 'var(--bg-elevated)',
            color: 'var(--accent)',
            fontSize: '0.9em',
            fontWeight: 700,
          }}
        >
          {cleanStrayMarkers(part.slice(1, -1))}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={key}>{cleanStrayMarkers(part.slice(1, -1))}</em>;
    }
    return <React.Fragment key={key}>{cleanStrayMarkers(part)}</React.Fragment>;
  });
}

export const RichInlineText: React.FC<RichInlineTextProps> = ({ text, className }) => {
  const raw = String(text ?? '');
  if (!raw) return null;

  const parts = raw.split(TOKEN_RE);
  const content = parts.map((part, idx) => {
    if (!part) return null;

    if (part.startsWith('***') && part.endsWith('***') && part.length > 6) {
      return (
        <strong key={idx} style={{ color: 'var(--text-main)' }}>
          <em>{renderInnerTokens(part.slice(3, -3), `bi_${idx}`)}</em>
        </strong>
      );
    }

    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} style={{ color: 'var(--text-main)' }}>
          {renderInnerTokens(part.slice(2, -2), `b_${idx}`)}
        </strong>
      );
    }

    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="mono"
          style={{
            padding: '1px 5px',
            borderRadius: 5,
            background: 'var(--bg-elevated)',
            color: 'var(--accent)',
            fontSize: '0.9em',
            fontWeight: 700,
          }}
        >
          {cleanStrayMarkers(part.slice(1, -1))}
        </code>
      );
    }

    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={idx}>{cleanStrayMarkers(part.slice(1, -1))}</em>;
    }

    return <React.Fragment key={idx}>{cleanStrayMarkers(part)}</React.Fragment>;
  });

  if (className) {
    return <span className={className}>{content}</span>;
  }
  return <>{content}</>;
};
