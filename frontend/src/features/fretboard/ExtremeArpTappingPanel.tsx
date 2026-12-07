// ============================================================================
// ARTGUITAR OS — Sprint 3: Extreme Modern Arpeggios & 2-Color Pianistic Tapping
//   - Mode 1: String-Skipping Arpeggios & Micro-Tetrads (6->4->2 / 5->3->1)
//   - Mode 2: Pianistic Two-Hand Tapping (Left Hand vs. Right Hand Tap Magenta)
//   - All 12 keys, Live Karplus-Strong playback, Synced TAB, Maestro (ms) & GP8
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { Play, Square, Mic, FileMusic, Sparkles, Zap } from 'lucide-react';
import {
  SHARP_NAMES,
  TUNINGS,
  generatePianisticTappingStudy,
  generateStringSkippingStudy,
  type PitchClass,
  type SkipQualityId,
  type SkipStringSetId,
  type TapExtensionId,
  type TuningDef,
} from '../../theory';
import {
  InteractiveFretboard,
  type FretboardDot,
} from '../../components/Fretboard/InteractiveFretboard';
import { audioEngine } from '../../audio/karplusEngine';
import type { StudioScorePayload } from '../../api/client';
import type { EvaluateTargetPayload } from '../practice/PerformanceEvaluatorModal';
import { formatAsciiTab } from '../../components/Tab/TabStrip';

export interface ExtremeArpTappingPanelProps {
  rootPc: PitchClass;
  tuning?: TuningDef;
  onSendToStudio: (score: StudioScorePayload) => void;
  onLaunchEvaluator?: (target: EvaluateTargetPayload) => void;
  onNotify?: (msg: string) => void;
}

export const ExtremeArpTappingPanel: React.FC<ExtremeArpTappingPanelProps> = ({
  rootPc,
  tuning = TUNINGS.standard,
  onSendToStudio,
  onLaunchEvaluator,
  onNotify,
}) => {
  const [mode, setMode] = useState<'skipping' | 'tapping'>('tapping');
  const [localRoot, setLocalRoot] = useState<PitchClass>(rootPc);
  const [skipQuality, setSkipQuality] = useState<SkipQualityId>('m7');
  const [stringSet, setStringSet] = useState<SkipStringSetId>('6_4_2');
  const [tapExt, setTapExt] = useState<TapExtensionId>('Maj9');
  const [bpm, setBpm] = useState<number>(96);
  const [playing, setPlaying] = useState<boolean>(false);
  const [activeIdx, setActiveIdx] = useState<number>(-1);

  useEffect(() => setLocalRoot(rootPc), [rootPc]);
  useEffect(() => () => audioEngine.stopSequence(), []);

  const stop = () => {
    audioEngine.stopSequence();
    setPlaying(false);
    setActiveIdx(-1);
  };

  const study = useMemo(() => {
    if (mode === 'skipping') {
      return generateStringSkippingStudy({ rootPc: localRoot, quality: skipQuality, stringSet, tuning });
    }
    return generatePianisticTappingStudy({ rootPc: localRoot, extension: tapExt, tuning });
  }, [mode, localRoot, skipQuality, stringSet, tapExt, tuning]);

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
        label: n.hand === 'tap' ? `${n.degreeLabel}` : n.degreeLabel,
        // 2-Color distinction: Tap (Right Hand) = magenta 'characteristic', Left Hand = amber/teal
        role: n.hand === 'tap' ? 'characteristic' : n.isTarget ? 'root' : 'third',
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
      tuning.midi,
      (idx) => setActiveIdx(idx),
      () => {
        setPlaying(false);
        setActiveIdx(-1);
      }
    );
  };

  return (
    <div className="card" style={{ borderColor: 'var(--border-strong)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <div>
          <span className="pill pill-accent">
            <Zap size={11} /> LINGUAGEM EXTREMA: STRING SKIPPING &amp; TAPPING PIANÍSTICO (2 CORES)
          </span>
          <h3 style={{ margin: '5px 0 2px', fontSize: 16.5 }}>{study.title}</h3>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{study.subtitle}</div>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className={`btn btn-sm ${playing ? 'btn-rose' : 'btn-primary'}`} onClick={togglePlay}>
            {playing ? <><Square size={12} /> Parar</> : <><Play size={12} /> Ouvir</>}
          </button>
          {onLaunchEvaluator && (
            <button
              type="button"
              className="btn btn-sm btn-emerald"
              onClick={() => {
                stop();
                onLaunchEvaluator({
                  itemKey: `extreme:${mode}:${localRoot}:${mode === 'skipping' ? skipQuality : tapExt}`,
                  title: study.title,
                  category: 'custom',
                  bpm,
                  beats: study.beats,
                });
              }}
            >
              <Mic size={13} /> Avaliar no Maestro (ms)
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm btn-blue"
            onClick={() => {
              onSendToStudio({
                title: study.title,
                bpm,
                rootPc: localRoot,
                beats: study.beats,
                tuningMidis: tuning.midi,
              });
              onNotify?.(`"${study.title}" enviado para o Estúdio TAB / GP8!`);
            }}
          >
            <FileMusic size={13} /> Estúdio TAB / GP8
          </button>
        </div>
      </div>

      {/* Mode Switch + 12-Key + Parameters */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 10 }}>
        <div style={{ display: 'inline-flex', borderRadius: 8, overflow: 'hidden', border: '1px solid var(--border)' }}>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'tapping' ? 'btn-primary' : ''}`}
            style={{ border: 'none', borderRadius: 0 }}
            onClick={() => { stop(); setMode('tapping'); }}
          >
            <Sparkles size={12} /> Tapping Pianístico (2 Cores)
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'skipping' ? 'btn-emerald' : ''}`}
            style={{ border: 'none', borderRadius: 0 }}
            onClick={() => { stop(); setMode('skipping'); }}
          >
            String Skipping (Salto de Cordas)
          </button>
        </div>

        <select className="btn btn-sm mono" value={localRoot} onChange={(e) => { stop(); setLocalRoot(Number(e.target.value) as PitchClass); }}>
          {SHARP_NAMES.map((nm, pc) => <option key={pc} value={pc}>Tom: {nm}</option>)}
        </select>

        {mode === 'skipping' ? (
          <>
            <select className="btn btn-sm" value={skipQuality} onChange={(e) => { stop(); setSkipQuality(e.target.value as SkipQualityId); }}>
              {(['Maj', 'm', 'dim', 'Maj7', 'm7', '7', 'm7b5'] as const).map((q) => (
                <option key={q} value={q}>Qualidade: {q}</option>
              ))}
            </select>
            <select className="btn btn-sm mono" value={stringSet} onChange={(e) => { stop(); setStringSet(e.target.value as SkipStringSetId); }}>
              <option value="6_4_2">Cordas: 6ª → 4ª → 2ª</option>
              <option value="5_3_1">Cordas: 5ª → 3ª → 1ª</option>
            </select>
          </>
        ) : (
          <select className="btn btn-sm mono" value={tapExt} onChange={(e) => { stop(); setTapExt(e.target.value as TapExtensionId); }}>
            {(['Maj9', 'm9', 'm11', '13', 'add9'] as const).map((ext) => (
              <option key={ext} value={ext}>Extensão: {ext}</option>
            ))}
          </select>
        )}

        <label className="mono" style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          BPM: <strong>{bpm}</strong>
          <input type="range" min={60} max={150} step={4} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} style={{ width: 76 }} />
        </label>
      </div>

      {mode === 'tapping' && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 11.5, marginBottom: 8 }}>
          <span className="pill pill-accent">● Cobre / Esmeralda = Mão Esquerda (Hammer-on)</span>
          <span className="pill" style={{ borderColor: '#ec4899', color: '#ec4899' }}>● Magenta (T) = Mão Direita (Tap 9 / 11 / 13)</span>
        </div>
      )}

      <InteractiveFretboard tuning={tuning} dots={dots} activeKeys={activeKeys} maxFret={22} compact />

      <pre
        className="mono"
        style={{
          margin: '10px 0 0',
          padding: '10px 12px',
          borderRadius: 10,
          background: 'var(--console-bg)',
          color: 'var(--console-fg)',
          fontSize: 11.5,
          overflowX: 'auto',
          lineHeight: 1.5,
        }}
      >
        {formatAsciiTab(study.beats, { activeIdx, maxBeats: study.beats.length, barSize: 8 })}
      </pre>
    </div>
  );
};
