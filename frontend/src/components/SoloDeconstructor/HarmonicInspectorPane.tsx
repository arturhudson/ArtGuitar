// ============================================================================
// ARTGUITAR v5 — Fixed Right Harmonic Inspector Pane (390px)
// Renders Deep Music Analysis synced with the AlphaTab Score:
//   - Pinned Harmonic X-Ray Card (Active Chord, Origin, Double-Stop, Upper-Structure,
//     Voice-Leading + Live Voicing Diagram)
//   - Scrollable Phrases & Sections, Note-by-Note Table & Study Variations
// ============================================================================

import React, { useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Layers,
  Sparkles,
  Volume2,
  Bookmark,
  ArrowRight,
} from 'lucide-react';
import {
  generateChordVoicings,
  mod12,
  TUNINGS,
  type ChordQualityId,
} from '../../theory';
import {
  type SoloBarSummary,
  type SoloNoteEvent,
  type SoloPhraseSegment,
  type SoloScore,
  type SoloVariationSuggestion,
} from '../../api/client';
import { audioEngine } from '../../audio/karplusEngine';
import { ChordDiagramSvg } from '../Fretboard/ChordDiagramSvg';

export type InspectorSectionFilter = 'all' | 'xray' | 'phrases' | 'notes' | 'variations';

export interface HarmonicInspectorPaneProps {
  score: SoloScore;
  activeBar: number;
  totalMeasures: number;
  scopeMode: 'bar' | 'phrase' | 'all';
  activePhraseId: number | null;
  selectedEvent: SoloNoteEvent | null;
  visibleEvents: SoloNoteEvent[];
  onsetCounts: Map<string, number>;
  functionMeta: Record<string, { label: string; color: string }>;
  techLabelsPt: Record<string, string>;
  filterMode: InspectorSectionFilter;
  onFilterModeChange: (m: InspectorSectionFilter) => void;
  onSelectBar: (bar: number) => void;
  onSelectScopeMode: (m: 'bar' | 'phrase' | 'all') => void;
  onSelectPhrase: (ph: SoloPhraseSegment) => void;
  onSelectEvent: (ev: SoloNoteEvent) => void;
  onSaveVariation: (v: SoloVariationSuggestion) => void;
}

function mapQualityToVoicingId(q: string | undefined): ChordQualityId {
  if (q === 'Maj7' || q === 'm7' || q === '7' || q === 'm' || q === 'dim7' || q === 'm7b5' || q === 'add9' || q === 'sus4' || q === 'mMaj7') {
    return q;
  }
  return q?.includes('m') ? 'm' : 'Maj';
}

export const HarmonicInspectorPane: React.FC<HarmonicInspectorPaneProps> = ({
  score,
  activeBar,
  totalMeasures,
  scopeMode,
  activePhraseId,
  selectedEvent,
  visibleEvents,
  onsetCounts,
  functionMeta,
  techLabelsPt,
  filterMode,
  onFilterModeChange,
  onSelectBar,
  onSelectScopeMode,
  onSelectPhrase,
  onSelectEvent,
  onSaveVariation,
}) => {
  const allChords = score.chords || [];
  const allPhrases = score.phrases || [];
  const allVariations = score.variations || [];
  const barSummaries = score.barSummaries || [];

  const barSummary: SoloBarSummary | undefined = useMemo(
    () => barSummaries.find((b) => b.bar === activeBar),
    [barSummaries, activeBar]
  );

  const activeChordObj = useMemo(() => {
    if (selectedEvent?.activeChord?.symbol) return selectedEvent.activeChord;
    const ch = allChords.find((c) => c.bar === activeBar) || allChords[0];
    return ch
      ? {
          symbol: ch.symbol,
          rootPc: ch.rootPc,
          quality: ch.quality,
          roman: ch.roman,
          harmonicOrigin: ch.harmonicOrigin,
        }
      : null;
  }, [selectedEvent, allChords, activeBar]);

  const voicingPreview = useMemo(() => {
    if (!activeChordObj) return null;
    try {
      const q = mapQualityToVoicingId(activeChordObj.quality);
      const list = generateChordVoicings(mod12(activeChordObj.rootPc) as 0, q, TUNINGS.standard);
      return list[0] ?? null;
    } catch {
      return null;
    }
  }, [activeChordObj]);

  const showXray = filterMode === 'all' || filterMode === 'xray';
  const showPhrases = filterMode === 'all' || filterMode === 'phrases';
  const showNotes = filterMode === 'all' || filterMode === 'notes';
  const showVariations = filterMode === 'all' || filterMode === 'variations';

  const originInfo = barSummary?.harmonicOrigin ?? activeChordObj?.harmonicOrigin ?? null;

  return (
    <aside className="ws-inspector-pane">
      {/* Compact Header + Bar Stepper + Filter Tabs */}
      <div style={{ padding: '10px 12px', borderBottom: '1px solid var(--border)', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <button
            type="button"
            className="btn btn-sm"
            disabled={activeBar <= 1}
            onClick={() => onSelectBar(Math.max(1, activeBar - 1))}
            style={{ padding: '3px 7px' }}
          >
            <ChevronLeft size={13} />
          </button>
          <span className="mono" style={{ fontSize: 12, fontWeight: 700 }}>
            Compasso {activeBar}/{totalMeasures}
            {activeChordObj ? ` • ${activeChordObj.symbol} (${activeChordObj.roman})` : ''}
          </span>
          <button
            type="button"
            className="btn btn-sm"
            disabled={activeBar >= totalMeasures}
            onClick={() => onSelectBar(Math.min(totalMeasures, activeBar + 1))}
            style={{ padding: '3px 7px' }}
          >
            <ChevronRight size={13} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {(
            [
              { id: 'all', label: 'Tudo' },
              { id: 'xray', label: 'Raio-X' },
              { id: 'phrases', label: `Frases (${allPhrases.length})` },
              { id: 'notes', label: `Notas (${visibleEvents.length})` },
              { id: 'variations', label: `Estudos (${allVariations.length})` },
            ] as { id: InspectorSectionFilter; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              className={`btn btn-sm ${filterMode === t.id ? 'btn-primary' : ''}`}
              style={{ padding: '3px 8px', fontSize: 10.5 }}
              onClick={() => onFilterModeChange(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="ws-pane-scroll" style={{ padding: '11px 12px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* 1. DEEP HARMONIC X-RAY CARD */}
        {showXray && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {/* Harmonic Origin + Chord Voicing Preview */}
            {activeChordObj && (
              <div className="card-subtle" style={{ padding: '9px 11px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                    <strong className="mono" style={{ fontSize: 15, color: 'var(--accent)' }}>
                      {activeChordObj.symbol}
                    </strong>
                    <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {activeChordObj.roman}
                    </span>
                    {originInfo && (
                      <span
                        className="pill"
                        style={{
                          fontSize: 9.5,
                          textTransform: 'none',
                          color: originInfo.originType === 'diatonic' ? 'var(--emerald)' : 'var(--amber)',
                          borderColor: originInfo.originType === 'diatonic' ? 'var(--emerald)' : 'var(--amber)',
                        }}
                      >
                        {originInfo.originLabelPt}
                      </span>
                    )}
                  </div>
                  {originInfo?.originDetailPt && (
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.4 }}>
                      {originInfo.originDetailPt}
                    </div>
                  )}
                </div>

                {voicingPreview && (
                  <div
                    onClick={() => audioEngine.playChord(voicingPreview.midis, false)}
                    title={`Tocar voicing ${voicingPreview.label}`}
                    style={{ cursor: 'pointer', flexShrink: 0, width: 64 }}
                  >
                    <ChordDiagramSvg voicing={voicingPreview} compact />
                  </div>
                )}
              </div>
            )}

            {/* Selected Note / Double-Stop Card */}
            {selectedEvent && (
              <div className="oled-display" style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                    <strong className="mono" style={{ fontSize: 18, color: 'var(--accent)' }}>
                      {selectedEvent.noteName}
                      {selectedEvent.isRest ? '' : selectedEvent.octave}
                    </strong>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      Corda {selectedEvent.string} • Casa {selectedEvent.fret}
                    </span>
                    <span className="pill pill-emerald mono" style={{ fontSize: 10 }}>
                      Grau {selectedEvent.degreeOverChord} • Tom {selectedEvent.degreeOverKey}
                    </span>
                  </div>
                  {!selectedEvent.isRest && (
                    <button
                      type="button"
                      className="btn btn-sm btn-blue"
                      style={{ padding: '2px 7px' }}
                      onClick={() => audioEngine.playNote(selectedEvent.midi, 0.55, 0.35, '')}
                    >
                      <Volume2 size={11} /> Ouvir
                    </button>
                  )}
                </div>

                {selectedEvent.doubleStopLabel && (
                  <div className="mono" style={{ fontSize: 11, color: 'var(--emerald)', fontWeight: 700 }}>
                    Bloco ({selectedEvent.doubleStopLabel}):{' '}
                    {(selectedEvent.simultaneousNotes || []).map((n) => `${n.noteName} (${n.degreeOverChord})`).join(' + ')}
                  </div>
                )}

                <div style={{ fontSize: 12.2, lineHeight: 1.48 }}>
                  <strong>Por que funciona:</strong> {selectedEvent.functionReasonPt}
                </div>

                <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                  {selectedEvent.inferredContext?.scaleName || '—'} • {selectedEvent.inferredContext?.arpeggioTag || '—'}
                </div>
              </div>
            )}

            {/* Upper-Structure & Voice-Leading Bar Insights */}
            {(barSummary?.upperStructure || barSummary?.voiceLeadingToNext) && (
              <div className="card-subtle" style={{ padding: '8px 11px', display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11.5 }}>
                {barSummary.upperStructure && (
                  <div>
                    <strong style={{ color: 'var(--purple)' }}>Sobreposto:</strong> {barSummary.upperStructure}
                  </div>
                )}
                {barSummary.voiceLeadingToNext && (
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 5 }}>
                    <ArrowRight size={13} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
                    <span>{barSummary.voiceLeadingToNext}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* 2. PHRASES & CHORD MAP */}
        {showPhrases && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>
                <Layers size={11} style={{ verticalAlign: -1, marginRight: 4 }} />
                FRASES &amp; PROGRESSÃO ({allPhrases.length})
              </span>
              <div style={{ display: 'flex', gap: 4 }}>
                {(['bar', 'phrase', 'all'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`btn btn-sm ${scopeMode === m ? 'btn-emerald' : ''}`}
                    style={{ padding: '2px 6px', fontSize: 10 }}
                    onClick={() => onSelectScopeMode(m)}
                  >
                    {m === 'bar' ? 'Compasso' : m === 'phrase' ? 'Frase' : 'Tudo'}
                  </button>
                ))}
              </div>
            </div>

            {allChords.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, maxHeight: 96, overflowY: 'auto' }}>
                {allChords.map((ch, idx) => {
                  const cur = ch.bar === activeBar;
                  return (
                    <button
                      key={`${ch.symbol}_${idx}`}
                      type="button"
                      className="btn btn-sm mono"
                      style={{
                        padding: '3px 7px',
                        fontSize: 10.5,
                        borderColor: cur ? 'var(--accent)' : 'var(--border)',
                        background: cur ? 'color-mix(in srgb, var(--accent) 16%, var(--bg-subtle))' : undefined,
                      }}
                      onClick={() => {
                        onSelectBar(ch.bar);
                        const root = 48 + mod12(ch.rootPc ?? 0);
                        const midis = ch.chordPcs?.length >= 2 ? ch.chordPcs.map((pc) => 48 + mod12(pc)) : [root, root + 4, root + 7];
                        audioEngine.playChord(midis, false);
                      }}
                    >
                      <span style={{ opacity: 0.65 }}>c.{ch.bar}</span> <strong>{ch.symbol}</strong>
                    </button>
                  );
                })}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {allPhrases.map((ph) => {
                const isSel = scopeMode === 'phrase' && activePhraseId === ph.phraseId;
                return (
                  <button
                    key={ph.phraseId}
                    type="button"
                    className="card-subtle"
                    onClick={() => onSelectPhrase(ph)}
                    style={{
                      textAlign: 'left',
                      padding: '7px 9px',
                      cursor: 'pointer',
                      borderColor: isSel ? 'var(--accent)' : 'var(--border)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 12 }}>{ph.label}</strong>
                      <span className="mono" style={{ fontSize: 10, color: 'var(--blue)' }}>
                        {ph.primaryScale}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{ph.summaryPt}</div>
                    {ph.voiceLeadingPt && (
                      <div style={{ fontSize: 10.5, color: 'var(--accent)', marginTop: 2 }}>{ph.voiceLeadingPt}</div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. NOTE-BY-NOTE ENGINEERING TABLE */}
        {showNotes && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>
              ENGENHARIA NOTA A NOTA ({visibleEvents.length})
            </span>
            <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 8 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.2 }}>
                <thead>
                  <tr style={{ textAlign: 'left', background: 'var(--bg-subtle)', borderBottom: '1px solid var(--border-strong)', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '5px 5px' }}>#</th>
                    <th style={{ padding: '5px 5px' }}>Comp.</th>
                    <th style={{ padding: '5px 5px' }}>Nota</th>
                    <th style={{ padding: '5px 5px' }}>Acorde</th>
                    <th style={{ padding: '5px 5px' }}>Grau</th>
                    <th style={{ padding: '5px 5px' }}>Função</th>
                    <th style={{ padding: '5px 5px' }}>Escala / Arpejo</th>
                    <th style={{ padding: '5px 5px' }}>Técnica</th>
                    <th style={{ padding: '5px 5px' }}>Por que Funciona</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleEvents.map((ev) => {
                    const fnMeta = functionMeta[ev.harmonicFunction] ?? { label: ev.harmonicFunction, color: 'var(--text-muted)' };
                    const isSel = selectedEvent?.index === ev.index;
                    const onsetKey = `${ev.measure}_${Math.round((ev.startSec || 0) * 1000)}`;
                    const isChordHit = !ev.isRest && (onsetCounts.get(onsetKey) ?? 1) > 1;
                    const techPretty = techLabelsPt[ev.technique] || ev.technique || '—';
                    return (
                      <tr
                        key={ev.index}
                        onClick={() => {
                          onSelectEvent(ev);
                          if (!ev.isRest) audioEngine.playNote(ev.midi, 0.45, 0.3, '');
                        }}
                        style={{
                          cursor: 'pointer',
                          borderBottom: '1px solid var(--border)',
                          background: isSel ? 'color-mix(in srgb, var(--accent) 14%, transparent)' : 'transparent',
                        }}
                      >
                        <td className="mono" style={{ padding: '5px 5px' }}>{ev.index + 1}</td>
                        <td className="mono" style={{ padding: '5px 5px' }}>c.{ev.measure}</td>
                        <td className="mono" style={{ padding: '5px 5px', fontWeight: 800 }}>
                          {ev.isRest ? 'Pausa' : `${ev.noteName}${ev.octave}`}
                          {isChordHit && <span style={{ marginLeft: 4, fontSize: 9, color: 'var(--accent)' }}>Bloco</span>}
                        </td>
                        <td className="mono" style={{ padding: '5px 5px' }}>{ev.activeChord?.symbol || '—'}</td>
                        <td className="mono" style={{ padding: '5px 5px', color: 'var(--emerald)', fontWeight: 700 }}>
                          {ev.degreeOverChord} / {ev.degreeOverKey}
                        </td>
                        <td style={{ padding: '5px 5px', color: fnMeta.color, fontWeight: 700 }}>{fnMeta.label}</td>
                        <td style={{ padding: '5px 5px', color: 'var(--text-muted)' }}>
                          {ev.inferredContext?.scaleName || '—'}
                          {ev.inferredContext?.arpeggioTag ? ` • ${ev.inferredContext.arpeggioTag}` : ''}
                        </td>
                        <td style={{ padding: '5px 5px', color: 'var(--text-muted)' }}>{techPretty}</td>
                        <td style={{ padding: '5px 5px' }}>{ev.functionReasonPt}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 4. STUDY VARIATIONS */}
        {showVariations && allVariations.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--emerald)' }}>
              <Sparkles size={11} style={{ verticalAlign: -1, marginRight: 4 }} />
              VARIAÇÕES DE ESTUDO A PARTIR DESTE TRECHO
            </span>
            {allVariations.map((v) => (
              <div key={v.id} className="card-subtle" style={{ padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <strong style={{ fontSize: 12 }}>{v.title}</strong>
                  <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>{v.targetKeyName}</span>
                </div>
                <div style={{ fontSize: 11.2, color: 'var(--text-muted)' }}>{v.descriptionPt}</div>
                <div style={{ display: 'flex', gap: 6, marginTop: 3 }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-blue"
                    style={{ padding: '2px 8px', fontSize: 10.5 }}
                    onClick={() => {
                      v.eventsPreview.forEach((ep, idx) => {
                        window.setTimeout(() => audioEngine.playNote(ep.midi, 0.35, 0.3, ''), idx * 210);
                      });
                    }}
                  >
                    <Volume2 size={10} /> Ouvir
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-emerald"
                    style={{ padding: '2px 8px', fontSize: 10.5 }}
                    onClick={() => onSaveVariation(v)}
                  >
                    <Bookmark size={10} /> Salvar no Cofre
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};
