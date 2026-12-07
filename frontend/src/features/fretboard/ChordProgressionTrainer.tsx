// ============================================================================
// ARTGUITAR 3.0 — Phase B Pro Upgrade: Live Chord Progression & Voice-Leading Lab
//   - Toggle: Algarismos Romanos | Números de Nashville (1, 2m7, 4, 5, b7...)
//   - Real Guide-Tone Voice Leading (3rd & 7th shortest semitone motion per bar!)
//   - Style Grooves WebAudio: Rock/Metal PM | Blues Shuffle | Jazz Swing | Country Boom-Chick
//   - Per-Bar Scale & Outside Cycle Suggestion Chips (clickable!)
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Square, Plus, Trash2, Sparkles, ArrowRight } from 'lucide-react';
import {
  CHORD_QUALITIES,
  CHORD_QUALITY_LIST,
  PT_NOTE_LABELS,
  formatChordSymbol,
  mod12,
  spellPitchClass,
  type ChordQualityId,
  type PitchClass,
} from '../../theory';
import { audioEngine } from '../../audio/karplusEngine';
import { DRUM_GROOVES, drumMachine, type DrumGrooveId } from '../../audio/drumMachineEngine';

export interface LiveChordBar {
  id: string;
  rootPc: PitchClass;
  quality: ChordQualityId;
  roman: string;
}

type StyleGrooveId = 'rock_pm' | 'blues_shuffle' | 'jazz_swing' | 'country_boom';

const STYLE_GROOVES: readonly { id: StyleGrooveId; label: string }[] = [
  { id: 'rock_pm', label: 'Rock / Metal (PM Chug)' },
  { id: 'blues_shuffle', label: 'Blues Shuffle (12/8)' },
  { id: 'jazz_swing', label: 'Jazz Swing (Comping 2&4)' },
  { id: 'country_boom', label: 'Country (Boom-Chick)' },
];

interface PresetDef {
  id: string;
  label: string;
  bpm: number;
  defaultGroove: StyleGrooveId;
  steps: { semi: number; quality: ChordQualityId; roman: string }[];
}

const PROGRESSION_PRESETS: readonly PresetDef[] = [
  {
    id: 'blues12',
    label: 'Blues 12 Compassos (I7–IV7–V7)',
    bpm: 88,
    defaultGroove: 'blues_shuffle',
    steps: [
      { semi: 0, quality: '7', roman: 'I7' },
      { semi: 5, quality: '7', roman: 'IV7' },
      { semi: 0, quality: '7', roman: 'I7' },
      { semi: 0, quality: '7', roman: 'I7' },
      { semi: 5, quality: '7', roman: 'IV7' },
      { semi: 5, quality: '7', roman: 'IV7' },
      { semi: 0, quality: '7', roman: 'I7' },
      { semi: 0, quality: '7', roman: 'I7' },
      { semi: 7, quality: '7', roman: 'V7' },
      { semi: 5, quality: '7', roman: 'IV7' },
      { semi: 0, quality: '7', roman: 'I7' },
      { semi: 7, quality: '7', roman: 'V7' },
    ],
  },
  {
    id: 'ii_v_i_maj',
    label: 'ii – V – I Jazz Maior',
    bpm: 96,
    defaultGroove: 'jazz_swing',
    steps: [
      { semi: 2, quality: 'm7', roman: 'ii7' },
      { semi: 7, quality: '7', roman: 'V7' },
      { semi: 0, quality: 'Maj7', roman: 'IMaj7' },
      { semi: 9, quality: '7', roman: 'VI7' },
    ],
  },
  {
    id: 'ii_v_i_min',
    label: 'iiø – V7 – i Jazz Menor',
    bpm: 92,
    defaultGroove: 'jazz_swing',
    steps: [
      { semi: 2, quality: 'm7b5', roman: 'iiø' },
      { semi: 7, quality: '7', roman: 'V7' },
      { semi: 0, quality: 'm7', roman: 'im7' },
      { semi: 0, quality: 'm7', roman: 'im7' },
    ],
  },
  {
    id: 'dorian_vamp',
    label: 'Vamp Dórico Fusion (im7 – IV7)',
    bpm: 102,
    defaultGroove: 'rock_pm',
    steps: [
      { semi: 0, quality: 'm7', roman: 'im7' },
      { semi: 0, quality: 'm7', roman: 'im7' },
      { semi: 5, quality: '7', roman: 'IV7' },
      { semi: 5, quality: '7', roman: 'IV7' },
    ],
  },
  {
    id: 'pop_4',
    label: 'Pop / Country / Rock (I–V–vi–IV)',
    bpm: 98,
    defaultGroove: 'country_boom',
    steps: [
      { semi: 0, quality: 'Maj7', roman: 'I' },
      { semi: 7, quality: 'Maj', roman: 'V' },
      { semi: 9, quality: 'm7', roman: 'vi' },
      { semi: 5, quality: 'Maj7', roman: 'IV' },
    ],
  },
  {
    id: 'andalusian',
    label: 'Metal / Fusion Menor (i – bVII – bVI – V7)',
    bpm: 94,
    defaultGroove: 'rock_pm',
    steps: [
      { semi: 0, quality: 'm7', roman: 'im7' },
      { semi: 10, quality: '7', roman: 'bVII7' },
      { semi: 8, quality: 'Maj7', roman: 'bVIMaj7' },
      { semi: 7, quality: '7', roman: 'V7' },
    ],
  },
];

const NASHVILLE_DEGREE_MAP: Record<number, string> = {
  0: '1',
  1: 'b2',
  2: '2',
  3: 'b3',
  4: '3',
  5: '4',
  6: '#4',
  7: '5',
  8: 'b6',
  9: '6',
  10: 'b7',
  11: '7',
};

/** Converts any chord relative to tonicPc into Nashville Number System notation (e.g. 1, 2m7, 5, b7). */
export function formatNashvilleNumber(chordRoot: PitchClass, tonicPc: PitchClass, quality: ChordQualityId): string {
  const semi = mod12(chordRoot - tonicPc);
  const num = NASHVILLE_DEGREE_MAP[semi] ?? '1';
  if (quality === 'Maj') return num;
  if (quality === 'Maj7') return `${num}Δ`;
  if (quality === 'm') return `${num}m`;
  if (quality === 'm7') return `${num}m7`;
  if (quality === 'm7b5') return `${num}ø`;
  return `${num}${quality}`;
}

/** Computes minimum semitone voice-leading path between guide tones (3rd/7th) of two chords. */
export function computeVoiceLeadingHint(cur: LiveChordBar, next: LiveChordBar): string {
  const q1 = CHORD_QUALITIES[cur.quality] ?? CHORD_QUALITIES.Maj7;
  const q2 = CHORD_QUALITIES[next.quality] ?? CHORD_QUALITIES.Maj7;
  // Guide tones are 3rd (index 1) and 7th (index 3 if present, else 5th)
  const g1 = [q1.intervals[1] ?? 4, q1.intervals[3] ?? q1.intervals[2] ?? 7].map((iv) => mod12(cur.rootPc + iv) as PitchClass);
  const g2 = [q2.intervals[1] ?? 4, q2.intervals[3] ?? q2.intervals[2] ?? 7].map((iv) => mod12(next.rootPc + iv) as PitchClass);

  let bestFrom = g1[0];
  let bestTo = g2[0];
  let bestStep = 99;
  for (const a of g1) {
    for (const b of g2) {
      let diff = mod12(b - a);
      if (diff > 6) diff -= 12;
      if (Math.abs(diff) < Math.abs(bestStep)) {
        bestStep = diff;
        bestFrom = a;
        bestTo = b;
      }
    }
  }
  const n1 = spellPitchClass(bestFrom, false);
  const n2 = spellPitchClass(bestTo, false);
  if (bestStep === 0) return `${n1} = ${n2} (Nota comum)`;
  return `${n1} → ${n2} (${bestStep > 0 ? '+' : ''}${bestStep}st)`;
}

function suggestScaleForChord(quality: ChordQualityId): { scaleId: string; label: string } {
  if (quality === '7' || quality === '7b9' || quality === '7#11') return { scaleId: 'mixolydian', label: 'Mixolídio' };
  if (quality === 'm7b5') return { scaleId: 'locrian', label: 'Lócrio' };
  if (quality === 'm' || quality === 'm7') return { scaleId: 'dorian', label: 'Dórico' };
  if (quality === 'Maj7#11') return { scaleId: 'lydian', label: 'Lídio' };
  return { scaleId: 'major', label: 'Jônio/Lídio' };
}

function buildBars(rootPc: PitchClass, preset: PresetDef): LiveChordBar[] {
  return preset.steps.map((st, idx) => ({
    id: `${preset.id}_${idx}`,
    rootPc: mod12(rootPc + st.semi) as PitchClass,
    quality: st.quality,
    roman: st.roman,
  }));
}

function chordToMidis(rootPc: PitchClass, quality: ChordQualityId): number[] {
  const q = CHORD_QUALITIES[quality] ?? CHORD_QUALITIES.Maj7;
  const base = 48 + rootPc; // C3..B3
  return q.degrees.map((d) => base + d.semi);
}

interface ChordProgressionTrainerProps {
  rootPc: PitchClass;
  onActiveChange: (state: { playing: boolean; current: LiveChordBar | null; next: LiveChordBar | null }) => void;
  onSelectScale?: (rootPc: PitchClass, scaleId: string) => void;
}

export const ChordProgressionTrainer: React.FC<ChordProgressionTrainerProps> = ({
  rootPc,
  onActiveChange,
  onSelectScale,
}) => {
  const [presetId, setPresetId] = useState<string>('ii_v_i_maj');
  const [bars, setBars] = useState<LiveChordBar[]>(() => buildBars(rootPc, PROGRESSION_PRESETS[1]));
  const [bpm, setBpm] = useState<number>(96);
  const [withClick, setWithClick] = useState<boolean>(false);
  const [withDrums, setWithDrums] = useState<boolean>(true);
  const [drumGroove, setDrumGroove] = useState<DrumGrooveId>('jazz_swing');
  const [drumVol, setDrumVol] = useState<number>(0.72);
  const [notationMode, setNotationMode] = useState<'roman' | 'nashville'>('nashville');
  const [groove, setGroove] = useState<StyleGrooveId>('jazz_swing');
  const [playing, setPlaying] = useState<boolean>(false);
  const [activeIdx, setActiveIdx] = useState<number>(-1);
  const [activeBeat, setActiveBeat] = useState<number>(0);

  // Custom chord adder
  const [addRoot, setAddRoot] = useState<PitchClass>(rootPc);
  const [addQual, setAddQual] = useState<ChordQualityId>('m7');

  const timerRef = useRef<number | null>(null);
  const barsRef = useRef(bars);
  barsRef.current = bars;
  const grooveRef = useRef(groove);
  grooveRef.current = groove;
  const withDrumsRef = useRef(withDrums);
  withDrumsRef.current = withDrums;
  const drumGrooveRef = useRef(drumGroove);
  drumGrooveRef.current = drumGroove;
  const drumVolRef = useRef(drumVol);
  drumVolRef.current = drumVol;

  const mapStyleToDrum = (sg: StyleGrooveId): DrumGrooveId => {
    if (sg === 'blues_shuffle') return 'blues_shuffle';
    if (sg === 'jazz_swing') return 'jazz_swing';
    if (sg === 'country_boom') return 'country_train';
    return 'rock_44';
  };

  const applyPreset = (id: string) => {
    stopLoop();
    const p = PROGRESSION_PRESETS.find((x) => x.id === id) ?? PROGRESSION_PRESETS[0];
    setPresetId(p.id);
    setBpm(p.bpm);
    setGroove(p.defaultGroove);
    setDrumGroove(p.id === 'andalusian' ? 'metal_double' : mapStyleToDrum(p.defaultGroove));
    setBars(buildBars(rootPc, p));
  };

  useEffect(() => {
    if (playing) return;
    const p = PROGRESSION_PRESETS.find((x) => x.id === presetId);
    if (p) setBars(buildBars(rootPc, p));
    setAddRoot(rootPc);
  }, [rootPc]);

  const stopLoop = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    audioEngine.stopClicks();
    setPlaying(false);
    setActiveIdx(-1);
    setActiveBeat(0);
    onActiveChange({ playing: false, current: null, next: null });
  };

  useEffect(() => {
    return () => stopLoop();
  }, []);

  const startLoop = () => {
    if (!bars.length) return;
    stopLoop();
    setPlaying(true);

    const quarterMs = Math.round(60000 / Math.max(40, bpm));
    let totalBeat = 0;

    const fireBeat = () => {
      const list = barsRef.current;
      if (!list.length) {
        stopLoop();
        return;
      }
      const barIdx = Math.floor(totalBeat / 4) % list.length;
      const beatInBar = (totalBeat % 4) + 1;
      const cur = list[barIdx];
      const nxt = list[(barIdx + 1) % list.length];
      const g = grooveRef.current;
      const midis = chordToMidis(cur.rootPc, cur.quality);
      const bassMidi = 36 + cur.rootPc;

      setActiveIdx(barIdx);
      setActiveBeat(beatInBar);

      if (withClick) {
        audioEngine.playClick(beatInBar === 1, g === 'jazz_swing' && (beatInBar === 2 || beatInBar === 4), undefined, 0.65);
      }

      if (beatInBar === 1) {
        onActiveChange({ playing: true, current: cur, next: nxt });
        if (withDrumsRef.current) {
          const ac = audioEngine.getCtx();
          drumMachine.scheduleBar(drumGrooveRef.current, bpm, ac.currentTime + 0.02, drumVolRef.current, barIdx === 0);
        }
      }

      // Stylized WebAudio Groove Accompaniment
      if (g === 'rock_pm') {
        if (beatInBar === 1) {
          audioEngine.playChord([bassMidi, bassMidi + 7, bassMidi + 12], false);
        } else {
          audioEngine.playNote(bassMidi, 0.16, 0.28, 'PM');
          window.setTimeout(() => audioEngine.playNote(bassMidi, 0.14, 0.24, 'PM'), Math.round(quarterMs * 0.5));
        }
      } else if (g === 'blues_shuffle') {
        audioEngine.playChord(midis, false);
        window.setTimeout(() => {
          audioEngine.playNote(bassMidi + 7, 0.18, 0.22, '');
        }, Math.round(quarterMs * 0.66)); // True 12/8 triplet swing feel!
      } else if (g === 'jazz_swing') {
        if (beatInBar === 1) {
          audioEngine.playChord(midis, false);
        } else if (beatInBar === 3) {
          window.setTimeout(() => audioEngine.playChord(midis.slice(1), false), Math.round(quarterMs * 0.66));
        }
      } else {
        // Country Boom-Chick: alternating bass (1 & 3) + bright upper chord chop (2 & 4)
        if (beatInBar === 1) audioEngine.playNote(bassMidi, 0.32, 0.30, '');
        else if (beatInBar === 3) audioEngine.playNote(bassMidi + 7, 0.32, 0.28, '');
        else audioEngine.playChord(midis.slice(-3), false);
      }

      totalBeat++;
    };

    fireBeat();
    timerRef.current = window.setInterval(fireBeat, quarterMs);
  };

  const nextChordLabel = useMemo(() => {
    if (activeIdx < 0 || !bars.length) return null;
    const nxt = bars[(activeIdx + 1) % bars.length];
    return formatChordSymbol(nxt.rootPc, nxt.quality);
  }, [activeIdx, bars]);

  return (
    <div className="card" style={{ borderColor: playing ? 'var(--emerald)' : 'var(--border)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }}>
        <div>
          <span className="pill pill-emerald"><Sparkles size={11} /> PROGRESSÕES PRO • NASHVILLE, VOICE LEADING &amp; LEVADAS</span>
          <h3 style={{ margin: '5px 0 0', fontSize: 15.5 }}>
            Treinador de Mudanças de Acorde no Braço (1-3-5-7 + Guias de Voz + Escalas)
          </h3>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <button
            className={`btn btn-sm ${playing ? 'btn-rose' : 'btn-primary'}`}
            onClick={playing ? stopLoop : startLoop}
          >
            {playing ? <Square size={13} /> : <Play size={13} />}{' '}
            {playing ? 'Parar' : 'Tocar Levada'}
          </button>

          <div style={{ display: 'inline-flex', borderRadius: 8, overflow: 'hidden', border: '1px solid var(--border)' }}>
            <button
              type="button"
              className={`btn btn-sm ${notationMode === 'roman' ? 'btn-blue' : ''}`}
              style={{ border: 'none', borderRadius: 0 }}
              onClick={() => setNotationMode('roman')}
            >
              Romano
            </button>
            <button
              type="button"
              className={`btn btn-sm ${notationMode === 'nashville' ? 'btn-emerald' : ''}`}
              style={{ border: 'none', borderRadius: 0 }}
              onClick={() => setNotationMode('nashville')}
            >
              Nashville
            </button>
          </div>

          <select
            className="select"
            style={{ fontSize: 11.5, padding: '4px 7px' }}
            value={groove}
            onChange={(e) => setGroove(e.target.value as StyleGrooveId)}
            title="Levada rítmica WebAudio por estilo"
          >
            {STYLE_GROOVES.map((g) => (
              <option key={g.id} value={g.id}>{g.label}</option>
            ))}
          </select>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <button className="btn btn-sm" disabled={playing} onClick={() => setBpm((v) => Math.max(45, v - 4))}>-4</button>
            <span className="mono" style={{ fontSize: 12, fontWeight: 800, minWidth: 60, textAlign: 'center' }}>{bpm} BPM</span>
            <button className="btn btn-sm" disabled={playing} onClick={() => setBpm((v) => Math.min(180, v + 4))}>+4</button>
          </div>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5, cursor: 'pointer' }}>
            <input type="checkbox" checked={withDrums} onChange={(e) => setWithDrums(e.target.checked)} />
            Bateria
          </label>
          {withDrums && (
            <>
              <select
                className="select"
                style={{ fontSize: 11, padding: '3px 6px' }}
                value={drumGroove}
                onChange={(e) => setDrumGroove(e.target.value as DrumGrooveId)}
                title="Groove da Bateria Real"
              >
                {DRUM_GROOVES.map((dg) => (
                  <option key={dg.id} value={dg.id}>{dg.shortLabel}</option>
                ))}
              </select>
              <input
                type="range"
                min={0.15}
                max={1.1}
                step={0.05}
                value={drumVol}
                onChange={(e) => setDrumVol(Number(e.target.value))}
                style={{ width: 58 }}
                title="Volume da Bateria"
              />
            </>
          )}
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5, cursor: 'pointer' }}>
            <input type="checkbox" checked={withClick} onChange={(e) => setWithClick(e.target.checked)} />
            Clique
          </label>
        </div>
      </div>

      {/* Presets Strip */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 10 }}>
        {PROGRESSION_PRESETS.map((p) => (
          <button
            key={p.id}
            className={`btn btn-sm ${presetId === p.id ? 'btn-blue' : ''}`}
            onClick={() => applyPreset(p.id)}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Live Bar Grid with Nashville + Voice Leading + Scale Chips */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 7, marginBottom: 10 }}>
        {bars.map((b, i) => {
          const isCur = playing && i === activeIdx;
          const isNxt = playing && i === (activeIdx + 1) % bars.length;
          const nxtBar = bars[(i + 1) % bars.length];
          const vlHint = nxtBar ? computeVoiceLeadingHint(b, nxtBar) : '';
          const recScale = suggestScaleForChord(b.quality);
          const degLabel =
            notationMode === 'nashville'
              ? formatNashvilleNumber(b.rootPc, rootPc, b.quality)
              : b.roman;

          return (
            <div
              key={b.id}
              className="card-subtle"
              onClick={() => {
                audioEngine.playChord(chordToMidis(b.rootPc, b.quality), false);
                onActiveChange({
                  playing: false,
                  current: b,
                  next: nxtBar ?? null,
                });
              }}
              style={{
                padding: '8px 10px',
                cursor: 'pointer',
                position: 'relative',
                borderColor: isCur ? 'var(--emerald)' : isNxt ? 'var(--accent)' : undefined,
                background: isCur
                  ? 'color-mix(in srgb, var(--emerald) 18%, var(--bg-subtle))'
                  : undefined,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="mono" style={{ fontSize: 10, color: isCur ? 'var(--emerald)' : 'var(--accent)', fontWeight: 800 }}>
                  C.{i + 1} • {degLabel}
                </span>
                {bars.length > 2 && !playing && (
                  <button
                    type="button"
                    style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setBars((prev) => prev.filter((x) => x.id !== b.id));
                    }}
                    title="Remover compasso"
                  >
                    <Trash2 size={11} />
                  </button>
                )}
              </div>

              <div className="mono" style={{ fontSize: 15, fontWeight: 800, marginTop: 2 }}>
                {formatChordSymbol(b.rootPc, b.quality)}
              </div>

              {/* Voice Leading Guide-Tone Path */}
              <div className="mono" style={{ fontSize: 9.5, color: 'var(--emerald)', marginTop: 3 }}>
                <ArrowRight size={9} style={{ verticalAlign: 'middle', marginRight: 2 }} />
                VL: {vlHint}
              </div>

              {/* Clickable Suggested Scale Chip */}
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 5 }}>
                <button
                  type="button"
                  className="pill"
                  style={{ fontSize: 9.5, cursor: 'pointer', padding: '1px 6px' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectScale?.(b.rootPc, recScale.scaleId);
                  }}
                  title={`Abrir ${spellPitchClass(b.rootPc)} ${recScale.label} no Braço`}
                >
                  {spellPitchClass(b.rootPc)} {recScale.label}
                </button>
              </div>

              {isCur && (
                <div style={{ display: 'flex', gap: 3, marginTop: 5 }}>
                  {[1, 2, 3, 4].map((bt) => (
                    <span
                      key={bt}
                      style={{
                        flex: 1,
                        height: 4,
                        borderRadius: 99,
                        background: bt <= activeBeat ? 'var(--emerald)' : 'rgba(255,255,255,0.14)',
                      }}
                    />
                  ))}
                </div>
              )}
              {isNxt && (
                <div style={{ fontSize: 9, color: 'var(--accent)', fontWeight: 800, marginTop: 4 }}>PRÓXIMO →</div>
              )}
            </div>
          );
        })}
      </div>

      {/* Custom Chord Adder + Status */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <select className="select mono" style={{ fontSize: 11.5, padding: '4px 7px' }} value={addRoot} onChange={(e) => setAddRoot(Number(e.target.value) as PitchClass)}>
            {PT_NOTE_LABELS.map((l, i) => <option key={i} value={i}>{l.split(' ')[0]}</option>)}
          </select>
          <select className="select" style={{ fontSize: 11.5, padding: '4px 7px' }} value={addQual} onChange={(e) => setAddQual(e.target.value as ChordQualityId)}>
            {CHORD_QUALITY_LIST.slice(0, 12).map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}
          </select>
          <button
            className="btn btn-sm"
            disabled={playing}
            onClick={() =>
              setBars((prev) => [
                ...prev,
                { id: `cust_${Date.now()}`, rootPc: addRoot, quality: addQual, roman: 'Custom' },
              ])
            }
          >
            <Plus size={13} /> Adicionar Compasso
          </button>
        </div>

        {playing && nextChordLabel && (
          <span className="pill pill-accent mono" style={{ fontSize: 11 }}>
            Guias de voz apontando para {nextChordLabel}!
          </span>
        )}
      </div>
    </div>
  );
};
