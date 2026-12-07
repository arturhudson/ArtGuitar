// ============================================================================
// ARTGUITAR OS — Sprint 3: Chromatic Enclosures & 4-Act Solo Architecture Lab
// Integrated inside Lick Lab (`LickEngineeringView.tsx`)
//   - Generates automatic chromatic enclosures (+1/-1, -1/+1, Diatonic+Chromatic)
//     around chord tones 1-3-5-7 in all 12 keys
//   - Interactive 4-Act Solo Architecture Blueprint
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { Play, Square, Mic, FileMusic, Sparkles, Compass } from 'lucide-react';
import {
  FOUR_ACT_SOLO_GUIDE,
  SHARP_NAMES,
  TUNINGS,
  generateEnclosureStudy,
  type EnclosureStyleId,
  type PitchClass,
} from '../../theory';
import {
  InteractiveFretboard,
  type FretboardDot,
} from '../../components/Fretboard/InteractiveFretboard';
import { audioEngine } from '../../audio/karplusEngine';
import type { StudioScorePayload } from '../../api/client';
import type { EvaluateTargetPayload } from '../practice/PerformanceEvaluatorModal';

export interface EnclosureLabPanelProps {
  onSendToStudio: (score: StudioScorePayload) => void;
  onLaunchEvaluator: (target: EvaluateTargetPayload) => void;
  onNotify: (msg: string) => void;
}

export const EnclosureLabPanel: React.FC<EnclosureLabPanelProps> = ({
  onSendToStudio,
  onLaunchEvaluator,
  onNotify,
}) => {
  const [rootPc, setRootPc] = useState<PitchClass>(9); // A
  const [quality, setQuality] = useState<'Maj7' | 'm7' | '7' | 'm7b5'>('m7');
  const [style, setStyle] = useState<EnclosureStyleId>('above_below');
  const [bpm, setBpm] = useState<number>(88);
  const [playing, setPlaying] = useState<boolean>(false);
  const [activeIdx, setActiveIdx] = useState<number>(-1);

  useEffect(() => () => audioEngine.stopSequence(), []);

  const stop = () => {
    audioEngine.stopSequence();
    setPlaying(false);
    setActiveIdx(-1);
  };

  const study = useMemo(
    () => generateEnclosureStudy({ rootPc, quality, style }),
    [rootPc, quality, style]
  );

  const dots = useMemo<FretboardDot[]>(() => {
    const seen = new Set<string>();
    const out: FretboardDot[] = [];
    for (const n of study.notes) {
      const k = `${n.s}_${n.f}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({
        s: n.s,
        f: n.f,
        label: n.degreeLabel,
        role: n.isTarget ? 'root' : 'characteristic',
      });
    }
    return out;
  }, [study]);

  const activeKeys = useMemo<Set<string>>(() => {
    if (activeIdx < 0 || !study.notes[activeIdx]) return new Set();
    const n = study.notes[activeIdx];
    return new Set([`${n.s}_${n.f}`]);
  }, [study, activeIdx]);

  const togglePlay = () => {
    if (playing) {
      stop();
      return;
    }
    setPlaying(true);
    audioEngine.playBeats(
      study.beats,
      bpm,
      0,
      TUNINGS.standard.midi,
      (idx) => setActiveIdx(idx),
      () => {
        setPlaying(false);
        setActiveIdx(-1);
      }
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="card" style={{ borderColor: 'var(--border-strong)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <div>
            <span className="pill pill-accent">
              <Sparkles size={11} /> LABORATÓRIO DE DESMECANIZAÇÃO &amp; ENCLOSURES CROMÁTICOS
            </span>
            <h3 style={{ margin: '5px 0 2px', fontSize: 17 }}>{study.title}</h3>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{study.subtitle}</div>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className={`btn btn-sm ${playing ? 'btn-rose' : 'btn-primary'}`} onClick={togglePlay}>
              {playing ? <><Square size={12} /> Parar</> : <><Play size={12} /> Ouvir Enclosures</>}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-emerald"
              onClick={() => {
                stop();
                onLaunchEvaluator({
                  itemKey: `enclosure:${rootPc}:${quality}:${style}`,
                  title: study.title,
                  category: 'lick',
                  bpm,
                  beats: study.beats,
                });
              }}
            >
              <Mic size={13} /> Avaliar no Maestro (ms)
            </button>
            <button
              type="button"
              className="btn btn-sm btn-blue"
              onClick={() => {
                onSendToStudio({
                  title: study.title,
                  bpm,
                  rootPc,
                  beats: study.beats,
                  tuningMidis: TUNINGS.standard.midi,
                });
                onNotify(`"${study.title}" enviado para o Estúdio TAB / GP8!`);
              }}
            >
              <FileMusic size={13} /> Estúdio TAB / GP8
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 12 }}>
          <select className="btn btn-sm mono" value={rootPc} onChange={(e) => { stop(); setRootPc(Number(e.target.value) as PitchClass); }}>
            {SHARP_NAMES.map((nm, pc) => <option key={pc} value={pc}>Tom: {nm}</option>)}
          </select>

          <select className="btn btn-sm mono" value={quality} onChange={(e) => { stop(); setQuality(e.target.value as 'Maj7' | 'm7' | '7' | 'm7b5'); }}>
            <option value="m7">Acorde: m7</option>
            <option value="Maj7">Acorde: Maj7</option>
            <option value="7">Acorde: 7 (Dominante)</option>
            <option value="m7b5">Acorde: m7b5</option>
          </select>

          <select className="btn btn-sm" value={style} onChange={(e) => { stop(); setStyle(e.target.value as EnclosureStyleId); }}>
            <option value="above_below">Padrão: +1 → -1 → Alvo (Bebop/Fusion)</option>
            <option value="below_above">Padrão: -1 → +1 → Alvo (Blues/Jazz)</option>
            <option value="diatonic_chromatic">Padrão: Diatônica (+2) → Cromática (-1) → Alvo</option>
          </select>

          <label className="mono" style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            BPM: <strong>{bpm}</strong>
            <input type="range" min={60} max={140} step={4} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} style={{ width: 76 }} />
          </label>
        </div>

        <InteractiveFretboard tuning={TUNINGS.standard} dots={dots} activeKeys={activeKeys} maxFret={19} compact />
      </div>

      {/* 4-Act Solo Architecture Guide */}
      <div className="card">
        <span className="pill pill-emerald" style={{ marginBottom: 8 }}>
          <Compass size={11} /> ARQUITETURA DE SOLO EM 4 ATOS (DESMECANIZAÇÃO MUSICAL)
        </span>
        <div className="grid-2" style={{ gap: 10, marginTop: 8 }}>
          {FOUR_ACT_SOLO_GUIDE.map((item) => (
            <div key={item.act} className="card-subtle" style={{ padding: '11px 13px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                <strong style={{ fontSize: 13, color: 'var(--accent)' }}>{item.act}</strong>
                <span className="pill mono" style={{ fontSize: 10 }}>{item.bars}</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.55 }}>{item.tip}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
