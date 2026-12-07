// ============================================================================
// ARTGUITAR v4.0 — Instant Synthetic Band Panel (12 Keys, Zero MP3) (R3.4)
//   - 8 Real Styles (II-V-I Maj/Min, Dorian Fusion, Blues 12 Bars, Rock Vamp,
//     Neoclassical i-bVI-bVII-V7, Lydian, Neo-Soul) across all 12 keys
//   - Independent Drums / Bass / E-Piano mutes on 25ms/120ms lookahead clock
//   - Synced InteractiveFretboard (active chord + next guide tones + liveMidi)
//   - Real-time guitar hit feedback (NOTA-GUIA CRAVADA / CHORD TONE NA MOSCA)
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Disc3, Play, Square, Volume2, VolumeX, Compass } from 'lucide-react';
import {
  PT_NOTE_LABELS,
  TUNINGS,
  getFretMidi,
  mod12,
  spellPitchClass,
  type PitchClass,
} from '../../theory';
import {
  InteractiveFretboard,
  computeLiveDegreeLabel,
  type FretboardDot,
} from '../../components/Fretboard/InteractiveFretboard';
import { useStudioStore } from '../../store/useStudioStore';
import { useOptionalPersistentAudio } from '../../context/PersistentAudioHost';
import {
  BAND_STYLES,
  SyntheticBandScheduler,
  evaluateLiveBandHit,
  realizeBandProgression,
  type BandStyleId,
  type RealizedBandBar,
} from './syntheticBandEngine';

export interface SyntheticBandPanelProps {
  onNotify?: (msg: string) => void;
}

export const SyntheticBandPanel: React.FC<SyntheticBandPanelProps> = ({ onNotify }) => {
  const storeRootPc = useStudioStore((s) => s.rootPc);
  const setStoreRootPc = useStudioStore((s) => s.setRootPc);
  const wood = useStudioStore((s) => s.wood);
  const leftHanded = useStudioStore((s) => s.leftHanded);
  const openFretboard = useStudioStore((s) => s.openFretboard);

  const persistent = useOptionalPersistentAudio();
  const liveOn = persistent?.liveInputEnabled ?? false;
  const livePitch = persistent?.livePitch ?? null;
  const setLiveChordState = persistent?.setLiveChordState;

  const [styleId, setStyleId] = useState<BandStyleId>('ii_v_i_maj');
  const [bpm, setBpm] = useState<number>(108);
  const [playing, setPlaying] = useState<boolean>(false);
  const [curBarIdx, setCurBarIdx] = useState<number>(0);
  const [curBeat, setCurBeat] = useState<number>(0);
  const [muteDrums, setMuteDrums] = useState<boolean>(false);
  const [muteBass, setMuteBass] = useState<boolean>(false);
  const [muteKeys, setMuteKeys] = useState<boolean>(false);

  const schedulerRef = useRef<SyntheticBandScheduler | null>(null);
  if (!schedulerRef.current) {
    schedulerRef.current = new SyntheticBandScheduler();
  }

  const realized = useMemo(
    () => realizeBandProgression(styleId, storeRootPc),
    [styleId, storeRootPc]
  );

  const activeBar: RealizedBandBar = realized.bars[curBarIdx % realized.bars.length] ?? realized.bars[0];
  const nextBar: RealizedBandBar = realized.bars[(curBarIdx + 1) % realized.bars.length] ?? realized.bars[0];

  useEffect(() => {
    schedulerRef.current?.updateMutes({ drums: muteDrums, bass: muteBass, keys: muteKeys });
  }, [muteDrums, muteBass, muteKeys]);

  useEffect(() => {
    schedulerRef.current?.updateBpm(bpm);
  }, [bpm]);

  useEffect(() => {
    schedulerRef.current?.updateBars(realized.bars, realized.def.feel);
  }, [realized]);

  useEffect(() => {
    return () => {
      schedulerRef.current?.stop();
    };
  }, []);

  // Sync active chord to PersistentAudioHost so StudioBandWorkspace neck stays aligned too
  useEffect(() => {
    if (!setLiveChordState) return;
    if (!playing) {
      setLiveChordState({ playing: false, current: null, next: null });
      return;
    }
    setLiveChordState({
      playing: true,
      current: {
        id: `sb_${activeBar.barIdx}`,
        rootPc: activeBar.rootPc,
        quality: activeBar.quality,
        roman: activeBar.roman,
      },
      next: {
        id: `sb_${nextBar.barIdx}`,
        rootPc: nextBar.rootPc,
        quality: nextBar.quality,
        roman: nextBar.roman,
      },
    });
  }, [playing, activeBar, nextBar, setLiveChordState]);

  const stopBand = () => {
    schedulerRef.current?.stop();
    setPlaying(false);
    setCurBarIdx(0);
    setCurBeat(0);
  };

  const togglePlay = () => {
    if (playing) {
      stopBand();
      return;
    }
    setCurBarIdx(0);
    setCurBeat(0);
    setPlaying(true);
    schedulerRef.current?.start({
      bars: realized.bars,
      bpm,
      feel: realized.def.feel,
      mutes: { drums: muteDrums, bass: muteBass, keys: muteKeys },
      onStep: (barIdx, beatInBar) => {
        setCurBarIdx(barIdx);
        setCurBeat(beatInBar);
      },
    });
    onNotify?.(`Banda Sintética iniciada: ${realized.def.title} em ${spellPitchClass(storeRootPc, false)} (${bpm} BPM)`);
  };

  const handleSelectStyle = (id: BandStyleId) => {
    stopBand();
    setStyleId(id);
    const def = BAND_STYLES.find((s) => s.id === id);
    if (def) setBpm(def.defaultBpm);
  };

  const hitQuality = evaluateLiveBandHit(liveOn ? livePitch?.midi : null, activeBar);

  // Fretboard dots: active scale + active chord tones (third/root) + next guide tones (pivot)
  const dots = useMemo<FretboardDot[]>(() => {
    const out: FretboardDot[] = [];
    for (let s = 0; s < 6; s++) {
      for (let f = 0; f <= 20; f++) {
        const midi = getFretMidi(TUNINGS.standard, s, f);
        const pc = mod12(midi) as PitchClass;
        const isRoot = pc === activeBar.rootPc;
        const inChord = activeBar.chordPcs.has(pc);
        const inNextGuide = nextBar.guideTonePcs.has(pc);
        if (!isRoot && !inChord && !inNextGuide) continue;
        out.push({
          s,
          f,
          label: spellPitchClass(pc, false),
          role: isRoot ? 'root' : inChord ? 'third' : 'pivot',
          pulse: isRoot,
        });
      }
    }
    return out;
  }, [activeBar, nextBar]);

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12, borderColor: playing ? 'var(--emerald)' : 'var(--border)' }}>
      {/* Header & Independent Channel Mutes */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <span className="pill pill-accent">BANDA SINTÉTICA WEBAUDIO • 12 TONS • ZERO MP3</span>
          <h3 style={{ margin: '6px 0 2px', fontSize: 17 }}>
            {realized.def.title} — Tom {spellPitchClass(storeRootPc, false)} ({bpm} BPM)
          </h3>
          <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            {realized.def.styleLabel} • Bateria + Baixo + E-Piano com Mutes Independentes
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            className="select mono"
            style={{ fontSize: 11.5, padding: '4px 8px' }}
            value={storeRootPc}
            onChange={(e) => setStoreRootPc(Number(e.target.value) as PitchClass)}
            aria-label="Tom da Banda Sintética"
          >
            {PT_NOTE_LABELS.map((lbl, pc) => (
              <option key={pc} value={pc}>
                Tom: {lbl.split(' ')[0]}
              </option>
            ))}
          </select>

          <label className="mono" style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            BPM:
            <input
              type="number"
              className="input mono"
              min={45}
              max={220}
              value={bpm}
              onChange={(e) => setBpm(Math.max(45, Math.min(220, Number(e.target.value) || 100)))}
              style={{ width: 54, padding: '3px 6px', fontSize: 11.5 }}
              aria-label="BPM da Banda Sintética"
            />
          </label>

          <button
            type="button"
            className={`btn btn-sm ${muteDrums ? '' : 'btn-blue'}`}
            onClick={() => setMuteDrums((v) => !v)}
          >
            {muteDrums ? <VolumeX size={12} /> : <Volume2 size={12} />} Bateria
          </button>
          <button
            type="button"
            className={`btn btn-sm ${muteBass ? '' : 'btn-blue'}`}
            onClick={() => setMuteBass((v) => !v)}
          >
            {muteBass ? <VolumeX size={12} /> : <Volume2 size={12} />} Baixo
          </button>
          <button
            type="button"
            className={`btn btn-sm ${muteKeys ? '' : 'btn-blue'}`}
            onClick={() => setMuteKeys((v) => !v)}
          >
            {muteKeys ? <VolumeX size={12} /> : <Volume2 size={12} />} Teclado
          </button>

          <button
            type="button"
            className={`btn btn-sm ${playing ? 'btn-rose' : 'btn-emerald'}`}
            onClick={togglePlay}
          >
            {playing ? <Square size={13} /> : <Play size={13} />}
            {playing ? 'Parar Banda' : 'Tocar Banda'}
          </button>
        </div>
      </div>

      {/* 8 Style Selector */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
        {BAND_STYLES.map((st) => (
          <button
            key={st.id}
            type="button"
            className={`btn btn-sm ${st.id === styleId ? 'btn-emerald' : ''}`}
            onClick={() => handleSelectStyle(st.id)}
          >
            <Disc3 size={12} /> {st.title}
          </button>
        ))}
      </div>

      {/* Bar Sequencer Grid (4 or 12 Bars) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
          gap: 8,
        }}
      >
        {realized.bars.map((bar) => {
          const isCur = bar.barIdx === activeBar.barIdx;
          return (
            <div
              key={bar.barIdx}
              className="oled-display mono"
              onClick={() => {
                setCurBarIdx(bar.barIdx);
                openFretboard({ rootPc: bar.rootPc, scaleId: bar.scaleId, subTab: 'scales' });
              }}
              style={{
                padding: '9px 11px',
                cursor: 'pointer',
                borderColor: isCur ? 'var(--amber)' : 'var(--border)',
                background: isCur ? 'rgba(245, 158, 11, 0.1)' : undefined,
              }}
              title="Clique para abrir esta escala no Braço Completo"
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: 'var(--text-muted)' }}>
                <span>Comp. {bar.barIdx + 1}</span>
                <span>{bar.roman}</span>
              </div>
              <div style={{ fontSize: 19, fontWeight: 900, color: isCur ? 'var(--amber)' : 'var(--text-main)', marginTop: 2 }}>
                {bar.symbol}
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--accent)', marginTop: 2 }}>
                {bar.scaleShortName}
              </div>
              {isCur && (
                <div style={{ display: 'flex', gap: 4, marginTop: 6 }}>
                  {[0, 1, 2, 3].map((b) => (
                    <span
                      key={b}
                      style={{
                        flex: 1,
                        height: 4,
                        borderRadius: 2,
                        background: curBeat === b && playing ? 'var(--emerald)' : 'rgba(255,255,255,0.1)',
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Live Guide-Tone & Chord-Tone Feedback Bar */}
      <div
        className="oled-display mono"
        style={{
          padding: '8px 12px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
          fontSize: 11.5,
        }}
      >
        <span>
          ALVOS ({activeBar.symbol}):{' '}
          <strong style={{ color: 'var(--amber)' }}>
            {Array.from(activeBar.chordPcs)
              .map((pc) => spellPitchClass(pc, false))
              .join(' – ')}
          </strong>{' '}
          • Guias Próx. ({nextBar.symbol}):{' '}
          <strong style={{ color: 'var(--accent)' }}>
            {Array.from(nextBar.guideTonePcs)
              .map((pc) => spellPitchClass(pc, false))
              .join(' / ')}
          </strong>
        </span>

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span
            className={`pill ${
              hitQuality === 'guide_tone'
                ? 'pill-emerald'
                : hitQuality === 'chord_tone'
                ? 'pill-accent'
                : ''
            }`}
          >
            {hitQuality === 'guide_tone'
              ? `NOTA-GUIA CRAVADA: ${livePitch?.noteName}!`
              : hitQuality === 'chord_tone'
              ? `CHORD TONE NA MOSCA: ${livePitch?.noteName}`
              : liveOn && livePitch
              ? `Tocando: ${livePitch.noteName}${livePitch.octave}`
              : 'Pluge a guitarra para validar notas-guia'}
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => openFretboard({ rootPc: activeBar.rootPc, scaleId: activeBar.scaleId, subTab: 'scales' })}
          >
            <Compass size={12} /> Ver Escala
          </button>
        </div>
      </div>

      <InteractiveFretboard
        tuning={TUNINGS.standard}
        dots={dots}
        wood={wood}
        leftHanded={leftHanded}
        liveMidi={liveOn ? (livePitch?.midi ?? null) : null}
        liveCents={liveOn ? (livePitch?.cents ?? null) : null}
        liveDegreeLabel={
          liveOn ? computeLiveDegreeLabel(livePitch?.midi, activeBar.rootPc) : null
        }
        compact
      />
    </div>
  );
};
