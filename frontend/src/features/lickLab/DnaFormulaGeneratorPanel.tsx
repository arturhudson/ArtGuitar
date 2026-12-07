// ============================================================================
// ARTGUITAR v4.1 — Laboratório DNA de Composição de Solos (12 Tons)
// Kiko / Angra • Synyster Gates • Eric Johnson • Jeff Beck (±12¢)
// Gera StudyBeat[] jogáveis no Speed Trainer 65% → 100%, exportáveis para
// Estúdio TAB / .gp5 / GP8 e salváveis no Cofre Pessoal (SQLite).
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Dna,
  Play,
  Square,
  Repeat,
  Gauge,
  FileMusic,
  Download,
  Bookmark,
  Sparkles,
  Mic,
  Activity,
  Shuffle,
} from 'lucide-react';
import {
  DNA_PROFILES,
  generateDnaFormula,
  SHARP_NAMES,
  TUNINGS,
  getFretMidi,
  mod12,
  spellPitchClass,
  type DnaId,
  type PitchClass,
  type StudyBeat,
} from '../../theory';
import { apiClient, type StudioScorePayload } from '../../api/client';
import { useStudioStore } from '../../store/useStudioStore';
import { useOptionalPersistentAudio } from '../../context/PersistentAudioHost';
import { audioEngine } from '../../audio/karplusEngine';
import {
  InteractiveFretboard,
  computeLiveDegreeLabel,
  type FretboardDot,
} from '../../components/Fretboard/InteractiveFretboard';
import { TabStrip } from '../../components/Tab/TabStrip';
import type { EvaluateTargetPayload } from '../practice/PerformanceEvaluatorModal';

export interface DnaFormulaGeneratorPanelProps {
  onSendToStudio: (score: StudioScorePayload) => void;
  onExportGP8: (title: string, bpm: number, beats: StudyBeat[]) => void;
  onLaunchEvaluator?: (target: EvaluateTargetPayload) => void;
  onNotify: (msg: string) => void;
}

export const DnaFormulaGeneratorPanel: React.FC<DnaFormulaGeneratorPanelProps> = ({
  onSendToStudio,
  onExportGP8,
  onLaunchEvaluator,
  onNotify,
}) => {
  const storeRootPc = useStudioStore((s) => s.rootPc);
  const setStoreRootPc = useStudioStore((s) => s.setRootPc);
  const wood = useStudioStore((s) => s.wood);
  const leftHanded = useStudioStore((s) => s.leftHanded);
  const openPlugged = useStudioStore((s) => s.openPlugged);
  const persistent = useOptionalPersistentAudio();

  const [dnaId, setDnaId] = useState<DnaId>('kiko_angra');
  const [subTechId, setSubTechId] = useState<string>('sweep_5_6');
  const [rootPc, setRootPcState] = useState<PitchClass>(storeRootPc ?? 9);
  const [speedPct, setSpeedPct] = useState<number>(65);
  const [loopOn, setLoopOn] = useState<boolean>(true);
  const [autoRampOn, setAutoRampOn] = useState<boolean>(true);
  const [playing, setPlaying] = useState<boolean>(false);
  const [activeBeatIdx, setActiveBeatIdx] = useState<number>(-1);
  const [selectedRationaleIdx, setSelectedRationaleIdx] = useState<number>(0);

  const cycleRef = useRef<number>(0);
  const playCfgRef = useRef({ speedPct, loopOn, autoRampOn });
  playCfgRef.current = { speedPct, loopOn, autoRampOn };

  useEffect(() => {
    return () => audioEngine.stopSequence();
  }, []);

  const profileMeta = useMemo(
    () => DNA_PROFILES.find((p) => p.id === dnaId) ?? DNA_PROFILES[0],
    [dnaId]
  );

  const formula = useMemo(
    () => generateDnaFormula(dnaId, rootPc, subTechId),
    [dnaId, rootPc, subTechId]
  );

  const currentBpm = useMemo(
    () => Math.max(40, Math.min(240, Math.round((formula.bpmDefault * speedPct) / 100))),
    [formula.bpmDefault, speedPct]
  );

  const fretboardDots = useMemo<FretboardDot[]>(() => {
    const seen = new Set<string>();
    const out: FretboardDot[] = [];
    formula.beats.forEach((b: StudyBeat, bIdx: number) => {
      b.notes.forEach((n: StudyBeat['notes'][number]) => {
        const s0 = Math.max(0, Math.min(5, n.s - 1));
        const f = Math.max(0, Math.min(24, n.f));
        const k = `${s0}_${f}`;
        if (seen.has(k)) return;
        seen.add(k);
        const midi = getFretMidi(TUNINGS.standard, s0, f);
        const isRoot = mod12(midi) === formula.rootPc;
        const rationale = formula.noteRationales.find((r) => r.stepIndex === bIdx);
        out.push({
          s: s0,
          f,
          label: rationale?.degree || spellPitchClass(mod12(midi), false),
          subLabel: spellPitchClass(mod12(midi), false),
          role: isRoot ? 'root' : b.tech.includes('b') || b.tech.includes('pb') ? 'characteristic' : 'third',
        });
      });
    });
    return out;
  }, [formula]);

  const activeKeys = useMemo<Set<string>>(() => {
    if (activeBeatIdx < 0 || !formula.beats[activeBeatIdx]) return new Set<string>();
    return new Set<string>(formula.beats[activeBeatIdx].notes.map((n: StudyBeat['notes'][number]) => `${n.s - 1}_${n.f}`));
  }, [activeBeatIdx, formula.beats]);

  const stopPlay = () => {
    audioEngine.stopSequence();
    setPlaying(false);
    setActiveBeatIdx(-1);
    cycleRef.current = 0;
  };

  const selectDna = (nextId: DnaId) => {
    stopPlay();
    setDnaId(nextId);
    const meta = DNA_PROFILES.find((p) => p.id === nextId);
    if (meta?.subTechniques[0]) {
      setSubTechId(meta.subTechniques[0].id);
    }
    setSelectedRationaleIdx(0);
  };

  const togglePlay = () => {
    if (playing) {
      stopPlay();
      return;
    }
    setPlaying(true);
    cycleRef.current = 0;

    const runCycle = (pct: number) => {
      const runBpm = Math.max(40, Math.min(240, Math.round((formula.bpmDefault * pct) / 100)));
      audioEngine.playBeats(
        formula.beats,
        runBpm,
        0,
        TUNINGS.standard.midi,
        (idx) => setActiveBeatIdx(idx),
        () => {
          const cfg = playCfgRef.current;
          if (!cfg.loopOn && !cfg.autoRampOn) {
            stopPlay();
            return;
          }
          cycleRef.current += 1;
          let nextPct = cfg.speedPct;
          if (cfg.autoRampOn && cycleRef.current % 2 === 0) {
            nextPct = Math.min(100, cfg.speedPct + 5);
            setSpeedPct(nextPct);
          }
          runCycle(nextPct);
        }
      );
    };

    runCycle(speedPct);
  };

  const handleDownloadGp5 = async () => {
    const blob = await apiClient.exportGp5({
      title: formula.title,
      bpm: currentBpm,
      beats: formula.beats,
    });
    if (!blob) {
      onNotify('Falha ao exportar .gp5 — verifique se o servidor local está ativo.');
      return;
    }
    if (typeof document !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${formula.id}.gp5`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }
    onNotify(`Arquivo .gp5 exportado: ${formula.title}`);
  };

  const handleSaveVariation = async (targetPc: PitchClass) => {
    const altFormula = generateDnaFormula(dnaId, targetPc, subTechId);
    const res = await apiClient.saveUserLick({
      title: `${altFormula.title} (Variação)`,
      artist_ref: altFormula.artistName,
      style: altFormula.scaleId,
      root_pc: altFormula.rootPc,
      scale_id: altFormula.scaleId,
      bpm: Math.round(altFormula.bpmDefault * 0.65),
      target_bpm: altFormula.bpmDefault,
      formula_summary: altFormula.whyItWorksPt,
      beats: altFormula.beats,
    });
    if (res?.ok) {
      onNotify(`Variação em ${altFormula.keyLabel} salva no seu Cofre!`);
    } else {
      onNotify(`Variação em ${altFormula.keyLabel} carregada no laboratório.`);
    }
  };

  const liveCents = persistent?.liveInputEnabled ? persistent.livePitch?.cents ?? null : null;
  const inBendWindow = liveCents !== null && Math.abs(liveCents) <= 12;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Header + 4 DNA Selectors + 12-Key Live Transposer */}
      <div className="card" style={{ borderColor: 'var(--border-strong)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <div>
            <span className="pill pill-accent">
              <Dna size={11} /> LABORATÓRIO DE FÓRMULAS DNA • ENGENHARIA AUTORAL NOS 12 TONS
            </span>
            <h2 style={{ margin: '6px 0 2px', fontSize: 18 }}>{formula.title}</h2>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {profileMeta.referenceTracks} • Progressão:{' '}
              <strong className="mono" style={{ color: 'var(--accent)' }}>
                {formula.progressionRoman}
              </strong>
            </div>
          </div>

          <span className="pill pill-emerald mono">
            {formula.keyLabel} • {formula.bpmDefault} BPM (100%)
          </span>
        </div>

        {/* 4 DNA Artist Tabs */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(205px, 1fr))', gap: 8, marginBottom: 10 }}>
          {DNA_PROFILES.map((p) => {
            const active = p.id === dnaId;
            return (
              <button
                key={p.id}
                type="button"
                className="card-subtle"
                onClick={() => selectDna(p.id)}
                style={{
                  textAlign: 'left',
                  padding: '9px 11px',
                  cursor: 'pointer',
                  borderColor: active ? 'var(--accent)' : 'var(--border)',
                  borderWidth: active ? 2 : 1,
                }}
              >
                <div className="mono" style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--accent)' }}>
                  {p.badge}
                </div>
                <div style={{ fontSize: 13, fontWeight: 800, marginTop: 2 }}>{p.artistName}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{p.referenceTracks}</div>
              </button>
            );
          })}
        </div>

        {/* Sub-technique selector */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
          {profileMeta.subTechniques.map((st) => (
            <button
              key={st.id}
              type="button"
              className={`btn btn-sm ${subTechId === st.id ? 'btn-primary' : ''}`}
              onClick={() => {
                stopPlay();
                setSubTechId(st.id);
              }}
            >
              {st.label}
            </button>
          ))}
        </div>

        {/* Live 12-Key Selector */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
          <span className="mono" style={{ fontSize: 11, fontWeight: 800, color: 'var(--emerald)', marginRight: 4 }}>
            <Sparkles size={11} style={{ verticalAlign: -1 }} /> TOM (12 TONS):
          </span>
          {SHARP_NAMES.map((nm, pc) => (
            <button
              key={pc}
              type="button"
              className={`btn btn-sm mono ${rootPc === pc ? 'btn-emerald' : ''}`}
              style={{ padding: '3px 8px' }}
              onClick={() => {
                stopPlay();
                setRootPcState(pc as PitchClass);
                setStoreRootPc(pc as PitchClass);
              }}
            >
              {nm}
            </button>
          ))}
        </div>
      </div>

      {/* Stage: Transport Speed Trainer 65%->100% + Fretboard + TabStrip */}
      <div className="card">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <button
              type="button"
              className={`btn btn-sm ${playing ? 'btn-rose' : 'btn-primary'}`}
              onClick={togglePlay}
            >
              {playing ? <Square size={13} /> : <Play size={13} />} {playing ? 'Parar' : `Tocar (${currentBpm} BPM)`}
            </button>

            <span className="mono" style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 800 }}>
              Speed Trainer 65% → 100%:
            </span>
            {[65, 75, 85, 100].map((pct) => (
              <button
                key={pct}
                type="button"
                className={`btn btn-sm mono ${speedPct === pct ? 'btn-blue' : ''}`}
                style={{ padding: '3px 7px' }}
                onClick={() => setSpeedPct(pct)}
              >
                {pct}%
              </button>
            ))}

            <button
              type="button"
              className={`btn btn-sm ${loopOn ? 'btn-emerald' : ''}`}
              onClick={() => setLoopOn((v) => !v)}
            >
              <Repeat size={12} /> Loop
            </button>
            <button
              type="button"
              className={`btn btn-sm ${autoRampOn ? 'btn-primary' : ''}`}
              onClick={() => {
                setAutoRampOn((v) => !v);
                if (!autoRampOn) setLoopOn(true);
              }}
            >
              <Gauge size={12} /> Auto 65%→100%
            </button>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {onLaunchEvaluator && (
              <button
                type="button"
                className="btn btn-sm btn-emerald"
                onClick={() => {
                  stopPlay();
                  onLaunchEvaluator({
                    itemKey: formula.id,
                    title: formula.title,
                    category: 'lick',
                    bpm: currentBpm,
                    beats: formula.beats,
                    techniqueFamily: formula.techniqueFamily,
                  });
                }}
              >
                <Mic size={12} /> Maestro 5ms
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm btn-blue"
              onClick={() =>
                onSendToStudio({
                  title: formula.title,
                  bpm: currentBpm,
                  rootPc: formula.rootPc,
                  beats: formula.beats,
                })
              }
            >
              <FileMusic size={12} /> Estúdio TAB
            </button>
            <button type="button" className="btn btn-sm" onClick={handleDownloadGp5}>
              <Download size={12} /> .gp5
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onExportGP8(formula.title, currentBpm, formula.beats)}
            >
              GP8
            </button>
          </div>
        </div>

        <InteractiveFretboard
          tuning={TUNINGS.standard}
          dots={fretboardDots}
          activeKeys={activeKeys}
          wood={wood}
          leftHanded={leftHanded}
          maxFret={24}
          liveMidi={persistent?.liveInputEnabled ? (persistent.livePitch?.midi ?? null) : null}
          liveCents={liveCents}
          liveDegreeLabel={
            persistent?.liveInputEnabled
              ? computeLiveDegreeLabel(persistent.livePitch?.midi, formula.rootPc)
              : null
          }
          compact
        />

        <TabStrip beats={formula.beats} activeIdx={activeBeatIdx} maxBeats={32} style={{ marginTop: 10 }} />
      </div>

      {/* Jeff Beck ±12¢ Micro-Bend Meter + Harmonic "Por que funciona" + 2 Variations Challenge */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 12 }}>
        {/* Por que funciona sobre o acorde */}
        <div className="card">
          <span className="pill pill-blue" style={{ marginBottom: 8 }}>
            POR QUE FUNCIONA SOBRE O ACORDE ({formula.activeChordSymbol})
          </span>
          <p style={{ margin: '6px 0 10px', fontSize: 13, lineHeight: 1.6, color: 'var(--text-main)' }}>
            {formula.whyItWorksPt}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
            {formula.noteRationales.map((nr, i) => (
              <button
                key={i}
                type="button"
                className={`btn btn-sm mono ${selectedRationaleIdx === i ? 'btn-primary' : ''}`}
                onClick={() => setSelectedRationaleIdx(i)}
              >
                Passo {nr.stepIndex + 1} ({nr.degree})
              </button>
            ))}
          </div>
          {formula.noteRationales[selectedRationaleIdx] && (
            <div className="card-subtle" style={{ padding: '9px 11px', fontSize: 12.5 }}>
              <strong>Grau {formula.noteRationales[selectedRationaleIdx].degree}:</strong>{' '}
              {formula.noteRationales[selectedRationaleIdx].rolePt}
            </div>
          )}
        </div>

        {/* Desafio + Medidor ±12¢ */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* Micro-Bends ±12¢ OLED Meter */}
          <div
            className="oled-display"
            style={{
              padding: '10px 12px',
              borderColor: dnaId === 'jeff_beck' ? 'var(--emerald)' : 'var(--border-strong)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <span className="mono" style={{ fontSize: 11, fontWeight: 800, color: 'var(--emerald)' }}>
                <Activity size={12} style={{ verticalAlign: -2 }} /> MEDIDOR DE MICRO-BENDS (ALVO ±12¢)
              </span>
              <button
                type="button"
                className="btn btn-sm"
                style={{ padding: '2px 7px', fontSize: 10.5 }}
                onClick={() => openPlugged('bends')}
              >
                Abrir Bends ±12¢
              </button>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
              <span className="mono" style={{ fontSize: 12 }}>
                Escala Vocal: <strong>¼T • ½T • 1T • 1½T</strong>
              </span>
              <span
                className="mono"
                style={{
                  fontSize: 13,
                  fontWeight: 900,
                  color: inBendWindow ? 'var(--emerald)' : 'var(--accent)',
                }}
              >
                {liveCents !== null ? `${liveCents >= 0 ? '+' : ''}${liveCents}¢` : 'Alvo ±12¢'}
              </span>
            </div>
          </div>

          {/* Crie 2 variações suas em outro tom */}
          <div>
            <span className="pill pill-emerald" style={{ marginBottom: 6 }}>
              DESAFIO PRÁTICO • CRIE 2 VARIAÇÕES SUAS EM OUTRO TOM
            </span>
            <p style={{ margin: '6px 0 10px', fontSize: 12.5, lineHeight: 1.55, color: 'var(--text-muted)' }}>
              {formula.variationChallengePromptPt}
            </p>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-sm btn-blue"
                onClick={() => {
                  const nextPc = mod12(rootPc + 5);
                  setRootPcState(nextPc);
                  setStoreRootPc(nextPc);
                  onNotify(`Transposto +5 semitons para ${SHARP_NAMES[nextPc]} — grave sua variação!`);
                }}
              >
                <Shuffle size={12} /> Transpor Desafio (+5ª)
              </button>
              <button
                type="button"
                className="btn btn-sm btn-emerald"
                onClick={() => handleSaveVariation(mod12(rootPc + 5))}
              >
                <Bookmark size={12} /> Salvar Variação no Cofre
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
