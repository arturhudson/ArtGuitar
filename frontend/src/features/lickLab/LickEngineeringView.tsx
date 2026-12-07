// ============================================================================
// ARTGUITAR 2.0 — Lick Lab & Engineering Studio
//   1) Catálogo & Raio-X (52 Licks dos Mestres): Automatic degree/role X-Ray,
//      Speed Builder (+BPM auto-ramp every 2 loops), Evaluate Take, Bookmark
//   2) Mutador de Licks: Region Remap, Melodic Inversion, Retrograde,
//      Modal Shift (Dorian -> Altered/Lydian/Mixolydian/Harmonic Minor) & Rhythm
//   3) Construtor por Blocos & Meu Cofre Pessoal (SQLite user_licks)
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Dna,
  Play,
  Square,
  Repeat,
  Mic,
  Bookmark,
  Sparkles,
  FileMusic,
  Save,
  Trash2,
  Plus,
  Shuffle,
  Gauge,
} from 'lucide-react';
import { MASTERS_LICKS, type MasterLick } from '../../data/academyData';
import {
  PT_NOTE_LABELS,
  TUNINGS,
  LICK_BUILDING_BLOCKS,
  analyzeLickAnatomy,
  mutateLick,
  mod12,
  spellPitchClass,
  type LickMutationKind,
  type PitchClass,
  type StudyBeat,
} from '../../theory';
import { NECK_REGIONS, type NeckRegionId } from '../../audio/guitarMapping';
import { InteractiveFretboard, type FretboardDot } from '../../components/Fretboard/InteractiveFretboard';
import { audioEngine } from '../../audio/karplusEngine';
import { apiClient, type StudioScorePayload, type UserLickRecord } from '../../api/client';
import type { EvaluateTargetPayload } from '../practice/PerformanceEvaluatorModal';
import { EnclosureLabPanel } from './EnclosureLabPanel';
import { DnaFormulaGeneratorPanel } from './DnaFormulaGeneratorPanel';
import { formatAsciiTab, TabStrip } from '../../components/Tab/TabStrip';

type LickLabSubTab = 'catalog' | 'mutator' | 'builder' | 'enclosures' | 'dna';

interface LickEngineeringViewProps {
  onSendToStudio: (score: StudioScorePayload) => void;
  onExportGP8: (title: string, bpm: number, beats: StudyBeat[]) => void;
  onLaunchEvaluator: (target: EvaluateTargetPayload) => void;
  onNotify: (msg: string) => void;
}

const TARGET_MODES = [
  { id: 'dorian', label: 'Dórico (6M Solar)' },
  { id: 'aeolian', label: 'Menor Natural (Eólio)' },
  { id: 'mixolydian', label: 'Mixolídio (Dominante b7)' },
  { id: 'lydian', label: 'Lídio (#4 Brilhante)' },
  { id: 'harmonic_min', label: 'Menor Harmônica (7M)' },
  { id: 'phrygian_dom', label: 'Frígio Dominante (b2 + 3M)' },
  { id: 'altered', label: 'Alterada (Tensão Jazz/Fusion)' },
  { id: 'pent_minor', label: 'Pentatônica Menor' },
];

function inferScaleFromTag(tag: string): string {
  const low = (tag || '').toLowerCase();
  if (low.includes('alterad')) return 'altered';
  if (low.includes('lídi') || low.includes('lidi')) return 'lydian';
  if (low.includes('dóric') || low.includes('doric')) return 'dorian';
  if (low.includes('mixol')) return 'mixolydian';
  if (low.includes('harmônic') || low.includes('harmonic')) return 'harmonic_min';
  if (low.includes('frígi') || low.includes('frigi')) return 'phrygian_dom';
  if (low.includes('pentat')) return 'pent_minor';
  if (low.includes('maior') || low.includes('jônio')) return 'major';
  return 'aeolian';
}

export const LickEngineeringView: React.FC<LickEngineeringViewProps> = ({
  onSendToStudio,
  onExportGP8,
  onLaunchEvaluator,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<LickLabSubTab>('catalog');
  const [catFilter, setCatFilter] = useState<string>('Todos');
  const [search, setSearch] = useState<string>('');
  const [selectedLick, setSelectedLick] = useState<MasterLick>(MASTERS_LICKS[MASTERS_LICKS.length - 14] ?? MASTERS_LICKS[0]);
  const [keyRoot, setKeyRoot] = useState<PitchClass>(mod12(selectedLick.baseRoot));
  const [bpm, setBpm] = useState<number>(selectedLick.bpm);
  const [loop, setLoop] = useState<boolean>(false);
  const [speedRamp, setSpeedRamp] = useState<boolean>(false);
  const [speedStep, setSpeedStep] = useState<number>(4);
  const [playing, setPlaying] = useState<boolean>(false);
  const [activeIdx, setActiveIdx] = useState<number>(-1);
  const loopCycleRef = useRef<number>(0);
  const speedStateRef = useRef({ loop, speedRamp, speedStep, bpm });
  speedStateRef.current = { loop, speedRamp, speedStep, bpm };

  // Mutator state
  const [mutBeats, setMutBeats] = useState<StudyBeat[]>(selectedLick.beats);
  const [mutScaleId, setMutScaleId] = useState<string>('dorian');
  const [mutRegion, setMutRegion] = useState<NeckRegionId>('mid');
  const [mutLog, setMutLog] = useState<string>('Original carregado — aplique qualquer mutação abaixo.');

  // Builder & Vault state
  const [buildTitle, setBuildTitle] = useState<string>('Meu Lick de Engenharia #1');
  const [buildRoot, setBuildRoot] = useState<PitchClass>(9);
  const [buildScale, setBuildScale] = useState<string>('dorian');
  const [buildBpm, setBuildBpm] = useState<number>(100);
  const [buildBeats, setBuildBeats] = useState<StudyBeat[]>([...LICK_BUILDING_BLOCKS[0].beats, ...LICK_BUILDING_BLOCKS[1].beats]);
  const [vault, setVault] = useState<UserLickRecord[]>([]);

  const loadVault = async () => {
    const res = await apiClient.listUserLicks();
    if (res?.ok) setVault(res.licks);
  };

  useEffect(() => {
    loadVault();
    return () => audioEngine.stopSequence();
  }, []);

  const categories = useMemo(() => {
    const s = new Set<string>(['Todos']);
    MASTERS_LICKS.forEach((l) => s.add(l.cat));
    return Array.from(s);
  }, []);

  const filteredLicks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return MASTERS_LICKS.filter((l) => {
      const okCat = catFilter === 'Todos' || l.cat === catFilter;
      const okQ =
        !q ||
        l.title.toLowerCase().includes(q) ||
        l.artist.toLowerCase().includes(q) ||
        l.scaleTag.toLowerCase().includes(q);
      return okCat && okQ;
    });
  }, [catFilter, search]);

  const deltaFret = useMemo(() => {
    let d = ((keyRoot - mod12(selectedLick.baseRoot)) + 12) % 12;
    if (d > 6) d -= 12;
    return d;
  }, [keyRoot, selectedLick.baseRoot]);

  const selectMasterLick = (l: MasterLick) => {
    stopPlay();
    setSelectedLick(l);
    setKeyRoot(mod12(l.baseRoot));
    setBpm(l.bpm);
    setMutBeats(l.beats);
    setMutScaleId(inferScaleFromTag(l.scaleTag));
    setMutLog(`Base: ${l.artist} — ${l.title}`);
  };

  const activeScaleId = inferScaleFromTag(selectedLick.scaleTag);

  const catalogAnatomy = useMemo(
    () => analyzeLickAnatomy(selectedLick.beats, keyRoot, activeScaleId, deltaFret),
    [selectedLick.beats, keyRoot, activeScaleId, deltaFret]
  );

  const mutAnatomy = useMemo(
    () => analyzeLickAnatomy(mutBeats, keyRoot, mutScaleId, 0),
    [mutBeats, keyRoot, mutScaleId]
  );

  const buildAnatomy = useMemo(
    () => analyzeLickAnatomy(buildBeats, buildRoot, buildScale, 0),
    [buildBeats, buildRoot, buildScale]
  );

  const dotsFromAnatomy = (ana: ReturnType<typeof analyzeLickAnatomy>): FretboardDot[] => {
    const seen = new Set<string>();
    const out: FretboardDot[] = [];
    for (const n of ana.notes) {
      const key = `${n.string - 1}_${n.fret}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        s: n.string - 1,
        f: n.fret,
        label: n.degreeLabel,
        role:
          n.role === 'root'
            ? 'root'
            : n.role === 'chord_tone'
            ? 'third'
            : n.role === 'blue_note' || n.role === 'chromatic'
            ? 'avoid'
            : 'characteristic',
      });
    }
    return out;
  };

  const stopPlay = () => {
    audioEngine.stopSequence();
    setPlaying(false);
    setActiveIdx(-1);
    loopCycleRef.current = 0;
  };

  const playSequence = (seqBeats: readonly StudyBeat[], startBpm: number, dFret = 0) => {
    if (playing) {
      stopPlay();
      return;
    }
    if (!seqBeats.length) return;
    setPlaying(true);
    loopCycleRef.current = 0;
    let curBpm = startBpm;

    const run = () => {
      audioEngine.playBeats(
        seqBeats,
        curBpm,
        dFret,
        TUNINGS.standard.midi,
        (idx) => setActiveIdx(idx),
        () => {
          const cfg = speedStateRef.current;
          if (cfg.loop || cfg.speedRamp) {
            loopCycleRef.current++;
            if (cfg.speedRamp && loopCycleRef.current % 2 === 0) {
              curBpm = Math.min(210, curBpm + cfg.speedStep);
              setBpm(curBpm);
            }
            run();
          } else {
            stopPlay();
          }
        }
      );
    };
    run();
  };

  const applyMutation = (kind: LickMutationKind, label: string) => {
    stopPlay();
    const next = mutateLick(mutBeats, kind, {
      rootPc: keyRoot,
      targetScaleId: mutScaleId,
      region: mutRegion,
      transposeDelta: 0,
    });
    setMutBeats(next);
    setMutLog(`Mutação aplicada: ${label}`);
    onNotify(`Lick mutado: ${label}!`);
  };

  const saveToVault = async (titleStr: string, beatsArr: StudyBeat[], rpc: PitchClass, scId: string, tempo: number, formula: string, refArtist = 'Autoral') => {
    const res = await apiClient.saveUserLick({
      title: titleStr,
      artist_ref: refArtist,
      style: scId,
      root_pc: rpc,
      scale_id: scId,
      bpm: tempo,
      target_bpm: Math.min(200, tempo + 20),
      formula_summary: formula,
      beats: beatsArr,
    });
    if (res?.ok) {
      onNotify(`Salvo no seu Cofre de Licks: ${titleStr}!`);
      await loadVault();
    }
  };

  const handleToggleBookmark = async () => {
    const res = await apiClient.toggleBookmark({
      item_key: `lick:${selectedLick.id}`,
      item_type: 'lick',
      title: `${selectedLick.artist} — ${selectedLick.title}`,
      subtitle: `${selectedLick.cat} • ${selectedLick.bpm} BPM`,
    });
    if (res?.ok) onNotify(res.bookmarked ? 'Lick salvo nos Favoritos do Painel!' : 'Removido dos Favoritos.');
  };

  const activeKeysCatalog = useMemo(() => {
    if (activeIdx < 0 || !selectedLick.beats[activeIdx]) return new Set<string>();
    return new Set(selectedLick.beats[activeIdx].notes.map((n) => `${n.s - 1}_${Math.max(0, Math.min(24, n.f + deltaFret))}`));
  }, [activeIdx, selectedLick.beats, deltaFret]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="mode-tabs">
        <button className={`mode-tab ${subTab === 'catalog' ? 'active' : ''}`} onClick={() => { stopPlay(); setSubTab('catalog'); }}>
          <Dna size={15} /> 1. Catálogo & Raio-X ({MASTERS_LICKS.length} Licks)
        </button>
        <button className={`mode-tab ${subTab === 'mutator' ? 'active' : ''}`} onClick={() => { stopPlay(); setSubTab('mutator'); }}>
          <Shuffle size={15} /> 2. Mutador de Licks (Modo, Região & Inversão)
        </button>
        <button className={`mode-tab ${subTab === 'builder' ? 'active' : ''}`} onClick={() => { stopPlay(); setSubTab('builder'); }}>
          <Plus size={15} /> 3. Construtor & Meu Cofre ({vault.length})
        </button>
        <button className={`mode-tab ${subTab === 'enclosures' ? 'active' : ''}`} onClick={() => { stopPlay(); setSubTab('enclosures'); }}>
          <Sparkles size={15} /> 4. Enclosures &amp; Solo 4 Atos
        </button>
        <button className={`mode-tab ${subTab === 'dna' ? 'active' : ''}`} onClick={() => { stopPlay(); setSubTab('dna'); }}>
          <Dna size={15} /> 5. Fórmulas DNA (Kiko • Synyster • EJ • Jeff Beck)
        </button>
      </div>

      {subTab === 'dna' && (
        <DnaFormulaGeneratorPanel
          onSendToStudio={onSendToStudio}
          onExportGP8={onExportGP8}
          onLaunchEvaluator={onLaunchEvaluator}
          onNotify={onNotify}
        />
      )}

      {subTab === 'enclosures' && (
        <EnclosureLabPanel
          onSendToStudio={onSendToStudio}
          onLaunchEvaluator={onLaunchEvaluator}
          onNotify={onNotify}
        />
      )}

      {/* ---- SUB-TAB 1: CATALOG + HARMONIC X-RAY + SPEED BUILDER ---- */}
      {subTab === 'catalog' && (
        <div style={{ display: 'grid', gridTemplateColumns: '320px minmax(0, 1fr)', gap: 14, alignItems: 'start' }}>
          {/* Left catalog selector */}
          <div className="card" style={{ padding: 12, maxHeight: '78vh', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <input
              className="input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar artista, estilo ou técnica..."
            />
            <select className="select" value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5, flex: 1 }}>
              {filteredLicks.map((l) => {
                const cur = l.id === selectedLick.id;
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => selectMasterLick(l)}
                    style={{
                      textAlign: 'left',
                      padding: '9px 10px',
                      borderRadius: 10,
                      border: `1px solid ${cur ? 'var(--border-strong)' : 'var(--border)'}`,
                      background: cur ? 'color-mix(in srgb, var(--accent) 14%, transparent)' : 'var(--bg-subtle)',
                      color: 'var(--text-main)',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                      <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--accent)' }}>{l.cat}</span>
                      <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>{l.bpm} BPM</span>
                    </div>
                    <div style={{ fontSize: 12.5, fontWeight: 700, marginTop: 2 }}>{l.title}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{l.artist}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right X-Ray Stage */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="card">
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 12 }}>
                <div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                    <span className="pill pill-accent">{selectedLick.cat}</span>
                    <span className="pill pill-blue">{selectedLick.scaleTag}</span>
                    <span className="pill">{selectedLick.level}</span>
                  </div>
                  <h2 style={{ margin: '4px 0 2px', fontSize: 19 }}>{selectedLick.artist} — {selectedLick.title}</h2>
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{selectedLick.focus}</div>
                </div>
                <button className="btn btn-sm" onClick={handleToggleBookmark} title="Favoritar no Painel">
                  <Bookmark size={14} /> Favoritar
                </button>
              </div>

              {/* Transport + Speed Builder + Evaluate Take */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginBottom: 12 }}>
                <button
                  className={`btn btn-sm ${playing ? 'btn-rose' : 'btn-primary'}`}
                  onClick={() => playSequence(selectedLick.beats, bpm, deltaFret)}
                >
                  {playing ? <Square size={13} /> : <Play size={13} />} {playing ? 'Parar' : 'Ouvir Lick'}
                </button>

                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <button className="btn btn-sm" onClick={() => setBpm((v) => Math.max(45, v - 5))}>-5</button>
                  <span className="mono" style={{ fontSize: 12.5, fontWeight: 800, minWidth: 64, textAlign: 'center' }}>{bpm} BPM</span>
                  <button className="btn btn-sm" onClick={() => setBpm((v) => Math.min(210, v + 5))}>+5</button>
                </div>

                <select className="select mono" value={keyRoot} onChange={(e) => setKeyRoot(Number(e.target.value) as PitchClass)}>
                  {PT_NOTE_LABELS.map((lbl, i) => <option key={i} value={i}>Tom: {lbl}</option>)}
                </select>

                <button className={`btn btn-sm ${loop ? 'btn-emerald' : ''}`} onClick={() => setLoop((v) => !v)}>
                  <Repeat size={13} /> Loop
                </button>

                <button
                  className={`btn btn-sm ${speedRamp ? 'btn-primary' : ''}`}
                  onClick={() => {
                    setSpeedRamp((v) => !v);
                    if (!speedRamp) setLoop(true);
                  }}
                  title="Aumenta BPM automaticamente a cada 2 ciclos do loop!"
                >
                  <Gauge size={13} /> Speed Builder (+{speedStep} BPM)
                </button>

                {speedRamp && (
                  <select className="select mono" value={speedStep} onChange={(e) => setSpeedStep(Number(e.target.value))}>
                    <option value={2}>+2 BPM / 2× loop</option>
                    <option value={4}>+4 BPM / 2× loop</option>
                    <option value={6}>+6 BPM / 2× loop</option>
                  </select>
                )}

                <button
                  className="btn btn-sm btn-emerald"
                  onClick={() => {
                    stopPlay();
                    onLaunchEvaluator({
                      itemKey: `lick:${selectedLick.id}`,
                      title: `${selectedLick.artist} — ${selectedLick.title}`,
                      category: 'lick',
                      bpm,
                      beats: selectedLick.beats,
                      deltaFret,
                    });
                  }}
                >
                  <Mic size={13} /> Avaliar Meu Take (ms)
                </button>

                <button
                  className="btn btn-sm btn-blue"
                  onClick={() =>
                    onSendToStudio({
                      title: `${selectedLick.artist} — ${selectedLick.title}`,
                      bpm,
                      rootPc: keyRoot,
                      beats: selectedLick.beats.map((b) => ({
                        ...b,
                        notes: b.notes.map((n) => ({ s: n.s, f: Math.max(0, Math.min(24, n.f + deltaFret)) })),
                      })),
                    })
                  }
                >
                  <FileMusic size={13} /> AlphaTab
                </button>

                <button
                  className="btn btn-sm"
                  onClick={() =>
                    onExportGP8(
                      `${selectedLick.artist} - ${selectedLick.title}`,
                      bpm,
                      selectedLick.beats.map((b) => ({
                        ...b,
                        notes: b.notes.map((n) => ({ s: n.s, f: Math.max(0, Math.min(24, n.f + deltaFret)) })),
                      }))
                    )
                  }
                >
                  GP8
                </button>
              </div>

              {/* Fretboard X-Ray (colored by harmonic role!) */}
              <InteractiveFretboard
                tuning={TUNINGS.standard}
                dots={dotsFromAnatomy(catalogAnatomy)}
                activeKeys={activeKeysCatalog}
                maxFret={22}
                compact
              />

              <TabStrip beats={selectedLick.beats} delta={deltaFret} activeIdx={activeIdx} style={{ marginTop: 10 }} />
            </div>

            {/* AUTOMATIC HARMONIC & TECHNICAL X-RAY PANEL */}
            <div className="card">
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <span className="pill pill-accent"><Sparkles size={12} /> RAIO-X DE ENGENHARIA DO LICK</span>
                <span className="pill pill-blue">{catalogAnatomy.dominantMechanic}</span>
              </div>
              <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 4 }}>{catalogAnatomy.formulaSummary}</div>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 12 }}>{catalogAnatomy.musicalInsight}</div>

              <div className="grid-4" style={{ marginBottom: 12 }}>
                <div className="kpi-tile">
                  <span className="kpi-lbl">Chord Tones</span>
                  <strong className="display-num" style={{ color: 'var(--emerald)' }}>{catalogAnatomy.chordTonePct}%</strong>
                </div>
                <div className="kpi-tile">
                  <span className="kpi-lbl">Tensões (9/11/13)</span>
                  <strong className="display-num" style={{ color: 'var(--blue)' }}>{catalogAnatomy.tensionPct}%</strong>
                </div>
                <div className="kpi-tile">
                  <span className="kpi-lbl">Cromático / Blue</span>
                  <strong className="display-num" style={{ color: 'var(--rose)' }}>{catalogAnatomy.chromaticPct}%</strong>
                </div>
                <div className="kpi-tile">
                  <span className="kpi-lbl">Região & Span</span>
                  <strong className="display-num mono" style={{ fontSize: 16 }}>
                    {catalogAnatomy.minFret}–{catalogAnatomy.maxFret} <small>({catalogAnatomy.fretSpan}c)</small>
                  </strong>
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
                <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-muted)' }}>GRAUS USADOS:</span>
                {catalogAnatomy.degreeCounts.map((dg) => (
                  <span
                    key={dg.degree}
                    className={`pill mono ${
                      dg.role === 'root'
                        ? 'pill-accent'
                        : dg.role === 'chord_tone'
                        ? 'pill-emerald'
                        : dg.role === 'tension'
                        ? 'pill-blue'
                        : 'pill-rose'
                    }`}
                  >
                    {dg.degree} ({dg.count}×)
                  </span>
                ))}
                <button
                  className="btn btn-sm btn-primary"
                  style={{ marginLeft: 'auto' }}
                  onClick={() => {
                    setMutBeats(
                      selectedLick.beats.map((b) => ({
                        ...b,
                        notes: b.notes.map((n) => ({ s: n.s, f: Math.max(0, Math.min(24, n.f + deltaFret)) })),
                      }))
                    );
                    setMutScaleId(activeScaleId);
                    setMutLog(`Base pronta para mutar: ${selectedLick.title}`);
                    setSubTab('mutator');
                  }}
                >
                  <Shuffle size={13} /> Mutar Este Lick →
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---- SUB-TAB 2: LICK MUTATOR ---- */}
      {subTab === 'mutator' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <div>
                <span className="pill pill-accent">MOTOR CRIATIVO DE MUTAÇÃO DE LICKS</span>
                <h3 style={{ margin: '5px 0 2px', fontSize: 17 }}>Multiplique 1 Lick em 10 Variações Musicais Tocáveis</h3>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{mutLog}</div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button className={`btn btn-sm ${playing ? 'btn-rose' : 'btn-primary'}`} onClick={() => playSequence(mutBeats, bpm, 0)}>
                  {playing ? <Square size={13} /> : <Play size={13} />} {playing ? 'Parar' : 'Ouvir Mutado'}
                </button>
                <button
                  className="btn btn-sm btn-emerald"
                  onClick={() =>
                    saveToVault(
                      `${selectedLick.title} (Mutado)`,
                      mutBeats,
                      keyRoot,
                      mutScaleId,
                      bpm,
                      mutAnatomy.formulaSummary,
                      selectedLick.artist
                    )
                  }
                >
                  <Save size={13} /> Salvar no Cofre
                </button>
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    setMutBeats(selectedLick.beats);
                    setMutLog('Resetado para o lick original.');
                  }}
                >
                  Resetar Original
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 12 }}>
              <select className="select mono" value={keyRoot} onChange={(e) => setKeyRoot(Number(e.target.value) as PitchClass)}>
                {PT_NOTE_LABELS.map((l, i) => <option key={i} value={i}>Tônica: {l}</option>)}
              </select>
              <select className="select" value={mutScaleId} onChange={(e) => setMutScaleId(e.target.value)}>
                {TARGET_MODES.map((m) => <option key={m.id} value={m.id}>Modo Alvo: {m.label}</option>)}
              </select>
              <select className="select" value={mutRegion} onChange={(e) => setMutRegion(e.target.value as NeckRegionId)}>
                {NECK_REGIONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
              <button className="btn btn-sm btn-blue" onClick={() => applyMutation('region_remap', `Remapeado para ${mutRegion}`)}>
                Remapear Região no Braço
              </button>
              <button className="btn btn-sm btn-primary" onClick={() => applyMutation('modal_shift', `Adaptado para modo ${mutScaleId}`)}>
                Adaptar para Modo Alvo
              </button>
              <button className="btn btn-sm" onClick={() => applyMutation('invert', 'Inversão Melódica Diatônica')}>
                Inversão Melódica
              </button>
              <button className="btn btn-sm" onClick={() => applyMutation('retrograde', 'Retrógrado (De trás p/ frente)')}>
                Retrógrado
              </button>
              <button className="btn btn-sm" onClick={() => applyMutation('rhythm_double', 'Dobrar Velocidade (Subdivisão)')}>
                2× Subdivisão
              </button>
              <button className="btn btn-sm" onClick={() => applyMutation('rhythm_half', 'Metade da Subdivisão')}>
                ½ Subdivisão
              </button>
              <button className="btn btn-sm" onClick={() => applyMutation('rhythm_displace', 'Deslocamento Rítmico (+1)')}>
                Deslocar Ritmo
              </button>
            </div>

            <InteractiveFretboard tuning={TUNINGS.standard} dots={dotsFromAnatomy(mutAnatomy)} maxFret={22} compact />
            <div style={{ fontSize: 12.5, fontWeight: 700, marginTop: 10 }}>{mutAnatomy.formulaSummary}</div>
            <TabStrip beats={mutBeats} delta={0} activeIdx={activeIdx} style={{ marginTop: 8 }} />
          </div>
        </div>
      )}

      {/* ---- SUB-TAB 3: LICK BUILDER BY BLOCKS & PERSONAL VAULT ---- */}
      {subTab === 'builder' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <input className="input" style={{ flex: 1, minWidth: 220 }} value={buildTitle} onChange={(e) => setBuildTitle(e.target.value)} />
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <select className="select mono" value={buildRoot} onChange={(e) => setBuildRoot(Number(e.target.value) as PitchClass)}>
                  {PT_NOTE_LABELS.map((l, i) => <option key={i} value={i}>Tom: {l}</option>)}
                </select>
                <select className="select" value={buildScale} onChange={(e) => setBuildScale(e.target.value)}>
                  {TARGET_MODES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                </select>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <button className="btn btn-sm" onClick={() => setBuildBpm((v) => Math.max(45, v - 5))}>-5</button>
                  <span className="mono" style={{ fontSize: 12, fontWeight: 800, minWidth: 58, textAlign: 'center' }}>{buildBpm} BPM</span>
                  <button className="btn btn-sm" onClick={() => setBuildBpm((v) => Math.min(200, v + 5))}>+5</button>
                </div>
                <button className={`btn btn-sm ${playing ? 'btn-rose' : 'btn-primary'}`} onClick={() => playSequence(buildBeats, buildBpm, 0)}>
                  {playing ? <Square size={13} /> : <Play size={13} />} Ouvir
                </button>
                <button
                  className="btn btn-sm btn-emerald"
                  onClick={() => saveToVault(buildTitle, buildBeats, buildRoot, buildScale, buildBpm, buildAnatomy.formulaSummary)}
                >
                  <Save size={13} /> Salvar no Cofre
                </button>
                <button
                  className="btn btn-sm btn-blue"
                  onClick={() =>
                    onLaunchEvaluator({
                      itemKey: `custom:${buildTitle}`,
                      title: buildTitle,
                      category: 'custom',
                      bpm: buildBpm,
                      beats: buildBeats,
                    })
                  }
                >
                  <Mic size={13} /> Avaliar Take
                </button>
                <button className="btn btn-sm btn-rose" onClick={() => setBuildBeats([])}>
                  <Trash2 size={13} /> Limpar
                </button>
              </div>
            </div>

            {/* 12 Modular Blocks */}
            <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--accent)', marginBottom: 6 }}>
              CLIQUE NOS BLOCOS DE ENGENHARIA PARA ENCAIXAR NO SEU LICK ({buildBeats.length} notas):
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(215px, 1fr))', gap: 8, marginBottom: 14 }}>
              {LICK_BUILDING_BLOCKS.map((blk) => (
                <button
                  key={blk.id}
                  type="button"
                  className="card-subtle"
                  style={{ textAlign: 'left', cursor: 'pointer', padding: '9px 10px' }}
                  onClick={() => {
                    // Shift block (authored around A=9) to buildRoot
                    let d = ((buildRoot - 9) + 12) % 12;
                    if (d > 6) d -= 12;
                    const shifted = blk.beats.map((b) => ({
                      ...b,
                      notes: b.notes.map((n) => ({ s: n.s, f: Math.max(0, Math.min(22, n.f + d)) })),
                    }));
                    setBuildBeats((p) => [...p, ...shifted]);
                  }}
                >
                  <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--accent)' }}>{blk.category}</div>
                  <div style={{ fontSize: 12, fontWeight: 700, marginTop: 2 }}>+ {blk.name}</div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>{blk.description}</div>
                </button>
              ))}
            </div>

            <InteractiveFretboard tuning={TUNINGS.standard} dots={dotsFromAnatomy(buildAnatomy)} maxFret={22} compact />
            <div style={{ fontSize: 12, fontWeight: 700, marginTop: 8 }}>{buildAnatomy.formulaSummary}</div>
            <pre className="dark-console mono" style={{ marginTop: 8, fontSize: 11.5, overflowX: 'auto' }}>
              {buildBeats.length ? formatAsciiTab(buildBeats, 0, activeIdx) : 'Clique nos blocos acima para montar seu lick!'}
            </pre>
          </div>

          {/* Personal Lick Vault (SQLite) */}
          <div className="card">
            <span className="pill pill-emerald">MEU COFRE PESSOAL DE LICKS ({vault.length})</span>
            <h3 style={{ margin: '6px 0 10px', fontSize: 15.5 }}>Licks Criados & Mutados Salvos no SQLite</h3>
            {vault.length === 0 ? (
              <div className="card-subtle" style={{ textAlign: 'center', fontSize: 12.5, color: 'var(--text-muted)', padding: 20 }}>
                Salve qualquer lick do Construtor ou Mutador para montar seu repertório pessoal de vocabulário!
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {vault.map((lk) => (
                  <div key={lk.id} className="card-subtle" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '9px 12px' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 700 }}>
                        {lk.title} <span className="mono" style={{ fontSize: 11, color: 'var(--accent)' }}>({spellPitchClass(mod12(lk.root_pc), false)} • {lk.bpm} BPM)</span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{lk.formula_summary || lk.artist_ref}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <button className="btn btn-sm btn-primary" onClick={() => playSequence(lk.beats, lk.bpm, 0)}>
                        <Play size={12} /> Ouvir
                      </button>
                      <button
                        className="btn btn-sm btn-emerald"
                        onClick={() =>
                          onLaunchEvaluator({
                            itemKey: `user_lick:${lk.id}`,
                            title: lk.title,
                            category: 'lick',
                            bpm: lk.bpm,
                            beats: lk.beats,
                          })
                        }
                      >
                        <Mic size={12} /> Avaliar
                      </button>
                      <button className="btn btn-sm btn-blue" onClick={() => onExportGP8(lk.title, lk.bpm, lk.beats)}>
                        GP8
                      </button>
                      <button
                        className="btn btn-sm btn-rose"
                        onClick={async () => {
                          await apiClient.deleteUserLick(lk.id);
                          await loadVault();
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
