// ============================================================================
// ARTGUITAR v5 — Song Lab Mode inside Pillar 1 (Inspired by GuitarTheory.com)
// Two-column Chord Progression & Real-Time Key/Scale Analyzer + Tab Sheet
// that sends compositions directly into the Harmonic Deconstructor or GP5!
// ============================================================================

import React, { useMemo, useRef, useState } from 'react';
import { Play, Plus, Trash2, Compass, Microscope, Download, Sparkles } from 'lucide-react';
import {
  analyzeProgression,
  CHORD_QUALITIES,
  CHORD_QUALITY_LIST,
  formatChordSymbol,
  getScale,
  mod12,
  SHARP_NAMES,
  spellPitchClass,
  TUNINGS,
  type ChordQualityId,
  type PitchClass,
  type StudyBeat,
} from '../../theory';
import { apiClient, type SoloScore } from '../../api/client';
import { audioEngine } from '../../audio/karplusEngine';
import { useStudioStore } from '../../store/useStudioStore';
import { buildFretboardShape } from '../../theory/shapes';

interface SongLabChord {
  id: string;
  rootPc: PitchClass;
  quality: ChordQualityId;
  bars: number;
}

const PROGRESSION_TEMPLATES: readonly {
  id: string;
  label: string;
  style: string;
  bpm: number;
  chords: { rootPc: PitchClass; quality: ChordQualityId; bars: number }[];
}[] = [
  {
    id: 'neosoul_golden',
    label: 'Neo-Soul E Maior (IV7M – I7M – i(maj7) – ii7)',
    style: 'Neo-Soul / Chord-Melody',
    bpm: 87,
    chords: [
      { rootPc: 9, quality: 'Maj7', bars: 1 },
      { rootPc: 4, quality: 'Maj7', bars: 1 },
      { rootPc: 4, quality: 'mMaj7', bars: 1 },
      { rootPc: 6, quality: 'm7', bars: 1 },
    ],
  },
  {
    id: 'neoclassical_am',
    label: 'Neoclássico / Power Metal (i – bVI – bVII – V7)',
    style: 'Metal / Angra',
    bpm: 132,
    chords: [
      { rootPc: 9, quality: 'm', bars: 1 },
      { rootPc: 5, quality: 'Maj', bars: 1 },
      { rootPc: 7, quality: 'Maj', bars: 1 },
      { rootPc: 4, quality: '7', bars: 1 },
    ],
  },
  {
    id: 'jazz_251',
    label: 'Jazz Cadência ii–V–I (Dm7 – G7 – Cmaj7 – A7)',
    style: 'Jazz / Fusion',
    bpm: 112,
    chords: [
      { rootPc: 2, quality: 'm7', bars: 1 },
      { rootPc: 7, quality: '7', bars: 1 },
      { rootPc: 0, quality: 'Maj7', bars: 1 },
      { rootPc: 9, quality: '7', bars: 1 },
    ],
  },
  {
    id: 'blues_g7',
    label: 'Blues Dominante I7 – IV7 – I7 – V7 (Sol)',
    style: 'Blues / Rock',
    bpm: 108,
    chords: [
      { rootPc: 7, quality: '7', bars: 1 },
      { rootPc: 0, quality: '7', bars: 1 },
      { rootPc: 7, quality: '7', bars: 1 },
      { rootPc: 2, quality: '7', bars: 1 },
    ],
  },
];

export interface SongLabPanelProps {
  onSendAnalyzedScore: (score: SoloScore) => void;
  onNotify: (msg: string) => void;
}

export const SongLabPanel: React.FC<SongLabPanelProps> = ({ onSendAnalyzedScore, onNotify }) => {
  const openFretboard = useStudioStore((s) => s.openFretboard);

  const [songName, setSongName] = useState<string>('Estudo Autoral — Song Lab');
  const [styleName, setStyleName] = useState<string>('Neo-Soul / Chord-Melody');
  const [bpm, setBpm] = useState<number>(92);
  const [chords, setChords] = useState<SongLabChord[]>(() =>
    PROGRESSION_TEMPLATES[0].chords.map((c, i) => ({ ...c, id: `ch_${i}` }))
  );
  const [newRoot, setNewRoot] = useState<PitchClass>(9);
  const [newQuality, setNewQuality] = useState<ChordQualityId>('m7');
  const [tabBeats, setTabBeats] = useState<StudyBeat[]>([]);
  const [busy, setBusy] = useState<boolean>(false);
  const tapTimesRef = useRef<number[]>([]);

  const progressionTokens = useMemo(
    () => chords.map((c) => formatChordSymbol(c.rootPc, c.quality)),
    [chords]
  );

  const analysis = useMemo(
    () => analyzeProgression(progressionTokens.join(' | ') || 'C | G | Am | F'),
    [progressionTokens]
  );

  const handleTapTempo = () => {
    const now = performance.now();
    const list = tapTimesRef.current.filter((t) => now - t < 2500);
    list.push(now);
    tapTimesRef.current = list;
    if (list.length >= 2) {
      const diffs = list.slice(1).map((t, i) => t - list[i]);
      const avgMs = diffs.reduce((a, b) => a + b, 0) / diffs.length;
      const calcBpm = Math.max(40, Math.min(220, Math.round(60000 / avgMs)));
      setBpm(calcBpm);
    }
  };

  const handlePlayProgression = () => {
    const stepMs = Math.round((60 / Math.max(40, bpm)) * 1000 * 2);
    chords.forEach((c, idx) => {
      window.setTimeout(() => {
        const q = CHORD_QUALITIES[c.quality] ?? CHORD_QUALITIES.Maj;
        const base = 48 + c.rootPc;
        const midis = q.intervals.map((iv) => base + iv);
        audioEngine.playChord(midis, false);
      }, idx * stepMs);
    });
  };

  const handleInsertScaleRun = () => {
    const rPc = mod12(analysis?.keyRootPc ?? chords[0]?.rootPc ?? 0);
    const scId = analysis?.modeId ?? 'major';
    const sc = getScale(scId);
    const shape = buildFretboardShape({
      rootPc: rPc,
      degrees: sc.degrees,
      tuning: TUNINGS.standard,
      system: sc.degrees.length >= 6 ? '3nps' : '2nps',
      positionIndex: 0,
    });
    const asc = [...shape.notes].sort((a, b) => a.midi - b.midi || b.s - a.s).slice(0, 8);
    const newBeats: StudyBeat[] = asc.map((n, i) => ({
      dur: '8',
      tech: i % 2 === 0 ? '↓' : '↑',
      notes: [{ s: n.s + 1, f: n.f }],
    }));
    setTabBeats((prev) => [...prev, ...newBeats]);
    onNotify(`Frase gerada em ${spellPitchClass(rPc, false)} ${sc.shortName} (+8 notas)!`);
  };

  const handleAnalyzeInDissector = async () => {
    const beatsToUse =
      tabBeats.length > 0
        ? tabBeats
        : chords.flatMap((c) => {
            const q = CHORD_QUALITIES[c.quality] ?? CHORD_QUALITIES.Maj;
            return q.intervals.slice(0, 4).map((iv, idx) => {
              const targetPc = mod12(c.rootPc + iv);
              const s = Math.max(1, Math.min(4, 4 - idx));
              const open = TUNINGS.standard.midi[s - 1];
              const f = mod12(targetPc - open) + (idx > 0 ? 4 : 0);
              return { dur: '4', tech: '↓', notes: [{ s, f: Math.min(19, Math.max(0, f)) }] };
            });
          });
    setBusy(true);
    const res = await apiClient.deconstructSolo({
      format: 'json',
      title: songName.trim() || 'Composição Song Lab',
      chordsText: progressionTokens.join(' | '),
      bpmOverride: bpm,
      contentText: JSON.stringify({
        title: songName.trim() || 'Composição Song Lab',
        bpm,
        beats: beatsToUse,
      }),
    });
    setBusy(false);
    if (res?.ok) {
      onSendAnalyzedScore(res);
      onNotify('Composição analisada e aberta no Destrinchador!');
    } else {
      onNotify(res?.error || 'Falha ao analisar composição.');
    }
  };

  const handleExportGp5 = async () => {
    const beatsToUse = tabBeats.length ? tabBeats : [{ dur: '4', tech: '↓', notes: [{ s: 3, f: 5 }] }];
    const blob = await apiClient.exportGp5({
      title: songName || 'SongLab',
      bpm,
      beats: beatsToUse,
      tuning: [...TUNINGS.standard.midi],
    });
    if (!blob) {
      onNotify('Falha ao gerar arquivo .gp5.');
      return;
    }
    if (typeof document !== 'undefined' && typeof URL !== 'undefined') {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${songName.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'SongLab'}.gp5`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }
    onNotify('Arquivo .gp5 exportado!');
  };

  return (
    <div className="ws-pane-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Song Title Header */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <input
          className="input"
          value={songName}
          onChange={(e) => setSongName(e.target.value)}
          placeholder="Nome da música ou ideia..."
          style={{ flex: '1 1 260px', fontSize: 13.5, fontWeight: 700 }}
        />
        <select
          className="select"
          value={styleName}
          onChange={(e) => setStyleName(e.target.value)}
          style={{ fontSize: 12 }}
        >
          <option>Neo-Soul / Chord-Melody</option>
          <option>Rock / Metal</option>
          <option>Jazz / Fusion</option>
          <option>Blues</option>
          <option>Country</option>
        </select>
        <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={handleAnalyzeInDissector}>
          <Microscope size={13} /> {busy ? 'Analisando...' : 'Analisar no Raio-X'}
        </button>
      </div>

      {/* 2-Column Progression Builder + Real-Time Key Analysis (GuitarTheory Song Lab ergonomics) */}
      <div className="grid-2" style={{ alignItems: 'start' }}>
        {/* Left: Chord Progression Builder */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: 13.5 }}>Progressão de Acordes</strong>
            <select
              className="select"
              style={{ fontSize: 11.5, maxWidth: 230 }}
              defaultValue=""
              onChange={(e) => {
                const tpl = PROGRESSION_TEMPLATES.find((t) => t.id === e.target.value);
                if (!tpl) return;
                setStyleName(tpl.style);
                setBpm(tpl.bpm);
                setChords(tpl.chords.map((c, idx) => ({ ...c, id: `tpl_${Date.now()}_${idx}` })));
              }}
            >
              <option value="" disabled>Carregar template...</option>
              {PROGRESSION_TEMPLATES.map((t) => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {chords.map((c, idx) => {
              const sym = formatChordSymbol(c.rootPc, c.quality);
              return (
                <div
                  key={c.id}
                  className="card-subtle"
                  style={{ padding: '6px 10px', display: 'inline-flex', alignItems: 'center', gap: 8 }}
                >
                  <span className="mono" style={{ fontSize: 13.5, fontWeight: 800, cursor: 'pointer' }}
                    onClick={() => {
                      const q = CHORD_QUALITIES[c.quality] ?? CHORD_QUALITIES.Maj;
                      audioEngine.playChord(q.intervals.map((iv) => 48 + c.rootPc + iv), false);
                    }}
                  >
                    <small style={{ color: 'var(--text-muted)', marginRight: 4 }}>{idx + 1}.</small>
                    {sym}
                  </span>
                  <button
                    type="button"
                    onClick={() => setChords((prev) => prev.filter((x) => x.id !== c.id))}
                    style={{ background: 'transparent', border: 'none', color: 'var(--rose)', cursor: 'pointer', padding: 0 }}
                    title="Remover acorde"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              );
            })}
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              className="select mono"
              value={newRoot}
              onChange={(e) => setNewRoot(Number(e.target.value) as PitchClass)}
            >
              {SHARP_NAMES.map((nm, pc) => (
                <option key={pc} value={pc}>{nm}</option>
              ))}
            </select>
            <select
              className="select mono"
              value={newQuality}
              onChange={(e) => setNewQuality(e.target.value as ChordQualityId)}
            >
              {CHORD_QUALITY_LIST.map((q) => (
                <option key={q.id} value={q.id}>{q.symbol || 'Maj'} — {q.name}</option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-sm btn-emerald"
              onClick={() => setChords((prev) => [...prev, { id: `c_${Date.now()}`, rootPc: newRoot, quality: newQuality, bars: 1 }])}
            >
              <Plus size={12} /> Acorde
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>BPM:</span>
            <input
              type="number"
              className="input mono"
              min={40}
              max={220}
              value={bpm}
              onChange={(e) => setBpm(Number(e.target.value) || 90)}
              style={{ width: 64 }}
            />
            <button type="button" className="btn btn-sm" onClick={handleTapTempo}>Tap</button>
            <button type="button" className="btn btn-sm btn-blue" onClick={handlePlayProgression}>
              <Play size={12} /> Tocar Progressão
            </button>
          </div>
        </div>

        {/* Right: Real-Time Key & Scale Analysis */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: 13.5 }}>Análise de Tonalidade &amp; Escalas</strong>
            {analysis && (
              <button
                type="button"
                className="btn btn-sm btn-emerald"
                onClick={() =>
                  openFretboard({
                    rootPc: analysis.keyRootPc,
                    scaleId: analysis.modeId,
                    subTab: 'explore',
                  })
                }
              >
                <Compass size={12} /> Ver no Braço
              </button>
            )}
          </div>

          {analysis ? (
            <>
              <div className="oled-display" style={{ padding: '9px 12px' }}>
                <div className="mono" style={{ fontSize: 15, fontWeight: 800, color: 'var(--accent)' }}>
                  {analysis.keyName} {analysis.modeName}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
                  Centro tonal detectado para <strong>{progressionTokens.join(' → ')}</strong>.
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {analysis.chords.map((ca, idx) => (
                  <div
                    key={`${ca.raw}_${idx}`}
                    className="card-subtle"
                    style={{ padding: '7px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}
                  >
                    <div>
                      <strong className="mono" style={{ fontSize: 13 }}>{ca.raw}</strong>{' '}
                      <span className="mono" style={{ fontSize: 11, color: 'var(--accent)' }}>({ca.roman})</span>
                    </div>
                    <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {getScale(ca.recommendedScaleId).shortName} • {ca.sourceDetail}
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
              Adicione ao menos 2 acordes para identificar tonalidades e escalas compatíveis.
            </div>
          )}
        </div>
      </div>

      {/* Bottom Tab Sketch Strip */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <strong style={{ fontSize: 13 }}>Rascunho de Melodia / TAB ({tabBeats.length} eventos)</strong>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm btn-blue" onClick={handleInsertScaleRun}>
              <Sparkles size={12} /> Inserir Frase da Escala
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setTabBeats((p) => p.slice(0, -1))} disabled={!tabBeats.length}>
              Desfazer
            </button>
            <button type="button" className="btn btn-sm" onClick={handleExportGp5}>
              <Download size={12} /> Exportar .gp5
            </button>
          </div>
        </div>

        <div className="oled-display mono" style={{ padding: '8px 12px', fontSize: 11.5, color: 'var(--text-muted)' }}>
          {tabBeats.length === 0
            ? 'Clique em "Inserir Frase da Escala" para gerar melodia sobre sua progressão ou clique em "Analisar no Raio-X" para abrir diretamente os acordes no Destrinchador.'
            : tabBeats.map((b, i) => `C${b.notes[0]?.s}·c${b.notes[0]?.f}${i % 4 === 3 ? ' | ' : '  '}`).join('')}
        </div>
      </div>
    </div>
  );
};
