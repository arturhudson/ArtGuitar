// ============================================================================
// ARTGUITAR 2.4 — Gold-Standard Interactive Visual & WebAudio Labs
// Unit 2 (b2_1 .. b2_5): Fundamentos do Toque na Guitarra
// Unit 3 (b3_1 .. b3_5): Aprendendo os Acordes Essenciais
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, Play, Square, Sparkles, Compass, Repeat } from 'lucide-react';
import {
  TUNINGS,
  SHARP_NAMES,
  PT_NOTE_LABELS,
  mod12,
  type PitchClass,
} from '../../theory';
import { InteractiveFretboard, type FretboardDot } from '../../components/Fretboard/InteractiveFretboard';
import { audioEngine } from '../../audio/karplusEngine';

// ============================================================================
// UNIT 2 — LAB 1 (b2_1): 1 DEDO POR CASA (POSIÇÕES I..IX) + PLAYBACK
// ============================================================================
const Position1FingerLab: React.FC = () => {
  const [posFret, setPosFret] = useState<number>(5);
  const [stringIdx, setStringIdx] = useState<number>(2); // 0=1ª(e)..5=6ª(E)
  const [bpm, setBpm] = useState<number>(75);
  const [activeFinger, setActiveFinger] = useState<number>(-1);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };
  useEffect(() => () => clearTimers(), []);

  const dots: FretboardDot[] = useMemo(() => {
    const out: FretboardDot[] = [];
    for (let i = 0; i < 4; i++) {
      const f = posFret + i;
      out.push({
        s: stringIdx,
        f,
        label: `D${i + 1}`,
        role: i === 0 ? 'root' : i === 3 ? 'characteristic' : 'third',
        pulse: activeFinger === i,
      });
    }
    return out;
  }, [posFret, stringIdx, activeFinger]);

  const playSequence = () => {
    clearTimers();
    const stepMs = Math.round(60000 / bpm / 2);
    const seq = [0, 1, 2, 3, 2, 1, 0];
    seq.forEach((fingerIdx, idx) => {
      const id = window.setTimeout(() => {
        setActiveFinger(fingerIdx);
        const midi = TUNINGS.standard.midi[stringIdx] + posFret + fingerIdx;
        audioEngine.playNote(midi, 0.35, 0.28, '');
      }, idx * stepMs);
      timersRef.current.push(id);
    });
    timersRef.current.push(window.setTimeout(() => setActiveFinger(-1), seq.length * stepMs + 200));
  };

  const strLabels = ['1ª (e)', '2ª (B)', '3ª (G)', '4ª (D)', '5ª (A)', '6ª (E)'];

  return (
    <div className="card" style={{ borderColor: 'var(--border-strong)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <span className="pill pill-accent"><Sparkles size={11} /> LABORATÓRIO INTERATIVO: POSIÇÃO FIXA (1 DEDO POR CASA)</span>
        <button type="button" className="btn btn-sm btn-primary" onClick={playSequence}>
          <Volume2 size={13} /> Ouvir 1–2–3–4–3–2–1 ({bpm} BPM)
        </button>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 10 }}>
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>Posição:</span>
          {[1, 3, 5, 7, 9].map((f) => (
            <button key={f} type="button" className={`btn btn-sm mono ${posFret === f ? 'btn-emerald' : ''}`} onClick={() => setPosFret(f)}>
              Casas {f}–{f + 3}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>Corda:</span>
          {strLabels.map((lbl, idx) => (
            <button key={lbl} type="button" className={`btn btn-sm mono ${stringIdx === idx ? 'btn-blue' : ''}`} onClick={() => setStringIdx(idx)}>
              {lbl}
            </button>
          ))}
        </div>
        <label className="mono" style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 6 }}>
          BPM: <strong>{bpm}</strong>
          <input type="range" min={55} max={120} step={5} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} style={{ width: 80 }} />
        </label>
      </div>

      <InteractiveFretboard tuning={TUNINGS.standard} dots={dots} maxFret={13} compact />

      <div className="card-subtle" style={{ marginTop: 10, fontSize: 12 }}>
        <strong style={{ color: 'var(--accent)' }}>Regra de Conservatório:</strong> Dedo <code>1</code> = casa {posFret}, Dedo <code>2</code> = casa {posFret + 1}, Dedo <code>3</code> = casa {posFret + 2}, Dedo <code>4</code> = casa {posFret + 3}. Mantenha todos os dedos curvados a menos de 1 cm das cordas!
      </div>
    </div>
  );
};

// ============================================================================
// UNIT 2 — LAB 2 (b2_2): SPIDER 24 PERMUTATIONS GENERATOR + LIVE PLAYBACK
// ============================================================================
const SPIDER_PERMS: { id: string; seq: [number, number, number, number]; focus: string }[] = [
  { id: '1-2-3-4', seq: [1, 2, 3, 4], focus: 'Aquecimento linear — foco em manter dedos 1-2-3 ancorados ao subir.' },
  { id: '1-3-2-4', seq: [1, 3, 2, 4], focus: 'Alternância de abertura — quebra a dependência automática de dedos vizinhos.' },
  { id: '1-4-2-3', seq: [1, 4, 2, 3], focus: 'Salto indicador → mindinho — fortalece precisão do dedo 4.' },
  { id: '4-3-2-1', seq: [4, 3, 2, 1], focus: 'Descendente clássico — obriga todos os 4 dedos a chegarem juntos na corda.' },
  { id: '4-2-3-1', seq: [4, 2, 3, 1], focus: 'Independência avançada entre mindinho (4) e anelar (3).' },
  { id: '3-4-2-1', seq: [3, 4, 2, 1], focus: 'Nível Conservatório — ataca diretamente o acoplamento tendinoso de 3 e 4.' },
];

const SpiderLab: React.FC = () => {
  const [permId, setPermId] = useState<string>('1-3-2-4');
  const [bpm, setBpm] = useState<number>(70);
  const [playing, setPlaying] = useState<boolean>(false);
  const [stepIdx, setStepIdx] = useState<number>(-1);
  const timersRef = useRef<number[]>([]);

  const perm = SPIDER_PERMS.find((p) => p.id === permId) ?? SPIDER_PERMS[0];

  const stop = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    setPlaying(false);
    setStepIdx(-1);
  };
  useEffect(() => () => stop(), []);

  // Build 3-string spider run (6th -> 5th -> 4th string) starting at fret 5
  const events = useMemo(() => {
    const out: { s: number; f: number; finger: number }[] = [];
    [5, 4, 3].forEach((s) => {
      perm.seq.forEach((finger) => {
        out.push({ s, f: 4 + finger, finger });
      });
    });
    return out;
  }, [perm]);

  const dots: FretboardDot[] = useMemo(() => {
    const active = stepIdx >= 0 ? events[stepIdx] : null;
    return events.map((ev, idx) => ({
      s: ev.s,
      f: ev.f,
      label: `D${ev.finger}`,
      role: ev.finger === 4 ? 'characteristic' : ev.finger === 1 ? 'root' : 'third',
      pulse: active ? active.s === ev.s && active.f === ev.f && idx === stepIdx : false,
    }));
  }, [events, stepIdx]);

  const togglePlay = () => {
    if (playing) {
      stop();
      return;
    }
    setPlaying(true);
    const stepMs = Math.round(60000 / bpm / 2);
    events.forEach((ev, idx) => {
      const id = window.setTimeout(() => {
        setStepIdx(idx);
        audioEngine.playNote(TUNINGS.standard.midi[ev.s] + ev.f, 0.3, 0.26, '');
      }, idx * stepMs);
      timersRef.current.push(id);
    });
    timersRef.current.push(window.setTimeout(() => stop(), events.length * stepMs + 200));
  };

  return (
    <div className="card" style={{ borderColor: 'var(--border-strong)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <span className="pill pill-accent"><Sparkles size={11} /> LABORATÓRIO INTERATIVO: GERADOR DE PERMUTAÇÕES ARANHA (SPIDER)</span>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <label className="mono" style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 5 }}>
            BPM: <strong>{bpm}</strong>
            <input type="range" min={55} max={120} step={5} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} style={{ width: 76 }} />
          </label>
          <button type="button" className={`btn btn-sm ${playing ? 'btn-rose' : 'btn-primary'}`} onClick={togglePlay}>
            {playing ? <><Square size={12} /> Parar</> : <><Play size={12} /> Ouvir {perm.id}</>}
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        {SPIDER_PERMS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`btn btn-sm mono ${permId === p.id ? 'btn-emerald' : ''}`}
            onClick={() => {
              stop();
              setPermId(p.id);
            }}
          >
            {p.id}
          </button>
        ))}
      </div>

      <InteractiveFretboard tuning={TUNINGS.standard} dots={dots} maxFret={10} compact />

      <div className="card-subtle" style={{ marginTop: 10, fontSize: 12 }}>
        <strong style={{ color: 'var(--emerald)' }}>Foco da Permutação {perm.id}:</strong> {perm.focus}
      </div>
    </div>
  );
};

// ============================================================================
// UNIT 2 — LAB 3 (b2_3): DOWNPICKING VS ALTERNATE PICKING AUDIO LAB
// ============================================================================
const PickingMechLab: React.FC = () => {
  const [mode, setMode] = useState<'down' | 'alt'>('alt');
  const [rootPc, setRootPc] = useState<PitchClass>(4); // E
  const [bpm, setBpm] = useState<number>(100);
  const [cursor, setCursor] = useState<number>(-1);
  const timersRef = useRef<number[]>([]);

  const stop = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    setCursor(-1);
  };
  useEffect(() => () => stop(), []);

  const baseFret = mod12(rootPc - TUNINGS.standard.midi[5]);
  const pattern = [0, 0, 3, 0, 5, 0, 3, 2]; // Classic rock/metal pedal riff

  const playDemo = () => {
    stop();
    const stepMs = Math.round(60000 / bpm / 2);
    pattern.forEach((rel, idx) => {
      const id = window.setTimeout(() => {
        setCursor(idx);
        const midi = TUNINGS.standard.midi[5] + baseFret + rel;
        const isPM = rel === 0;
        audioEngine.playNote(midi, isPM ? 0.16 : 0.28, mode === 'down' ? 0.30 : idx % 2 === 0 ? 0.28 : 0.25, isPM ? 'PM' : '');
      }, idx * stepMs);
      timersRef.current.push(id);
    });
    timersRef.current.push(window.setTimeout(() => setCursor(-1), pattern.length * stepMs + 200));
  };

  return (
    <div className="card" style={{ borderColor: 'var(--border-strong)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <span className="pill pill-accent"><Sparkles size={11} /> LABORATÓRIO INTERATIVO: DOWNPICKING (↓) VS. PALHETADA ALTERNADA (↓ ↑)</span>
        <button type="button" className="btn btn-sm btn-primary" onClick={playDemo}>
          <Volume2 size={13} /> Ouvir em {SHARP_NAMES[rootPc]} ({bpm} BPM)
        </button>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 10 }}>
        <button type="button" className={`btn btn-sm ${mode === 'down' ? 'btn-primary' : ''}`} onClick={() => setMode('down')}>
          Downpicking (↓ ↓ ↓ ↓ — Peso Metal/Punk)
        </button>
        <button type="button" className={`btn btn-sm ${mode === 'alt' ? 'btn-emerald' : ''}`} onClick={() => setMode('alt')}>
          Alternada Estrita (↓ ↑ ↓ ↑ — Velocidade &amp; Economia)
        </button>
        <select className="btn btn-sm mono" value={rootPc} onChange={(e) => setRootPc(Number(e.target.value) as PitchClass)}>
          {SHARP_NAMES.map((nm, pc) => <option key={pc} value={pc}>Tom: {nm}</option>)}
        </select>
        <label className="mono" style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 5 }}>
          BPM: <strong>{bpm}</strong>
          <input type="range" min={70} max={150} step={5} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} style={{ width: 80 }} />
        </label>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 6, marginBottom: 10 }}>
        {pattern.map((rel, idx) => {
          const dir = mode === 'down' ? '↓' : idx % 2 === 0 ? '↓' : '↑';
          const active = cursor === idx;
          return (
            <div
              key={idx}
              className="card-subtle mono"
              style={{
                textAlign: 'center',
                padding: '8px 4px',
                borderColor: active ? 'var(--accent)' : dir === '↓' ? 'var(--border-strong)' : 'var(--emerald)',
                background: active ? 'color-mix(in srgb, var(--accent) 22%, var(--bg-subtle))' : undefined,
              }}
            >
              <div style={{ fontSize: 16, fontWeight: 900, color: dir === '↓' ? 'var(--accent)' : 'var(--emerald)' }}>{dir}</div>
              <div style={{ fontSize: 12, fontWeight: 800 }}>C{baseFret + rel}</div>
              <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>{rel === 0 ? 'PM' : 'OPEN'}</div>
            </div>
          );
        })}
      </div>

      <div className="card-subtle" style={{ fontSize: 12 }}>
        {mode === 'down'
          ? 'No Downpicking (↓ ↓ ↓ ↓), cada colcheia recebe gravidade e ataque idênticos — ideal até ~110–130 BPM em colcheias pesadas.'
          : 'Na Palhetada Alternada (↓ ↑ ↓ ↑), tempos fortes (1, 2, 3, 4) caem sempre em ↓ e contratempos ("e") sempre em ↑ — metade do esforço físico!'}
      </div>
    </div>
  );
};

// ============================================================================
// UNIT 2 — LAB 4 (b2_4): RHYTHM SUBDIVISION PYRAMID + AUDIO METRONOME
// ============================================================================
const SUBDIVS = [
  { id: 'quarter', label: 'Semínima (1/4)', perBeat: 1, count: ['1'], desc: '1 nota exatamente em cima de cada clique do metrônomo.' },
  { id: 'eighth', label: 'Colcheia (1/8)', perBeat: 2, count: ['1', 'e'], desc: '2 notas iguais por clique — base do Rock, Pop e Metal.' },
  { id: 'triplet', label: 'Tercina (1/8T)', perBeat: 3, count: ['1', 'ti', 'ta'], desc: '3 notas iguais por clique — base do Blues, Hard Rock (6/8) e Shred.' },
  { id: 'sixteenth', label: 'Semicolcheia (1/16)', perBeat: 4, count: ['1', 'e', 'i', 'a'], desc: '4 notas iguais por clique — motor do Funk, Thrash e Metal moderno.' },
] as const;

const RhythmPyramidLab: React.FC = () => {
  const [subId, setSubId] = useState<(typeof SUBDIVS)[number]['id']>('sixteenth');
  const [bpm, setBpm] = useState<number>(75);
  const [activeSlot, setActiveSlot] = useState<number>(-1);
  const timersRef = useRef<number[]>([]);

  const sub = SUBDIVS.find((s) => s.id === subId) ?? SUBDIVS[3];
  const stop = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    setActiveSlot(-1);
  };
  useEffect(() => () => stop(), []);

  const playSubdiv = () => {
    stop();
    const total = sub.perBeat * 2; // 2 full beats
    const stepMs = Math.round(60000 / bpm / sub.perBeat);
    for (let i = 0; i < total; i++) {
      const id = window.setTimeout(() => {
        setActiveSlot(i % sub.perBeat);
        const isDownbeat = i % sub.perBeat === 0;
        if (isDownbeat) audioEngine.playClick(i === 0, false);
        audioEngine.playNote(isDownbeat ? 52 : 45, 0.16, isDownbeat ? 0.28 : 0.2, '');
      }, i * stepMs);
      timersRef.current.push(id);
    }
    timersRef.current.push(window.setTimeout(() => setActiveSlot(-1), total * stepMs + 180));
  };

  return (
    <div className="card" style={{ borderColor: 'var(--border-strong)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <span className="pill pill-blue"><Sparkles size={11} /> LABORATÓRIO INTERATIVO: PIRÂMIDE RÍTMICA (1, 2, 3 E 4 NOTAS/TEMPO)</span>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <label className="mono" style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 5 }}>
            BPM: <strong>{bpm}</strong>
            <input type="range" min={55} max={115} step={5} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} style={{ width: 80 }} />
          </label>
          <button type="button" className="btn btn-sm btn-primary" onClick={playSubdiv}>
            <Volume2 size={13} /> Ouvir {sub.label}
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        {SUBDIVS.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`btn btn-sm ${subId === s.id ? 'btn-emerald' : ''}`}
            onClick={() => {
              stop();
              setSubId(s.id);
            }}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${sub.perBeat}, 1fr)`, gap: 8, marginBottom: 10 }}>
        {sub.count.map((syll, idx) => (
          <div
            key={idx}
            className="card-subtle mono"
            style={{
              textAlign: 'center',
              padding: '12px 6px',
              borderColor: activeSlot === idx ? 'var(--accent)' : idx === 0 ? 'var(--emerald)' : 'var(--border)',
              background: activeSlot === idx ? 'color-mix(in srgb, var(--accent) 24%, var(--bg-subtle))' : undefined,
            }}
          >
            <div style={{ fontSize: 16, fontWeight: 900, color: idx === 0 ? 'var(--accent)' : 'var(--text-main)' }}>
              {idx === 0 ? `> ${syll}` : syll}
            </div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
              {idx === 0 ? 'CLIQUE (Acento)' : 'Subdivisão'}
            </div>
          </div>
        ))}
      </div>

      <div className="card-subtle" style={{ fontSize: 12 }}>{sub.desc}</div>
    </div>
  );
};

// ============================================================================
// UNIT 2 — LAB 5 (b2_5): PALM MUTE (PM) VS OPEN RIFF CONTRAST + 2-HAND MUTING
// ============================================================================
const PM_PATTERNS = [
  { id: 'gallop', label: 'Galope Metal (PM–PM–OPEN)', steps: ['PM', 'PM', 'OPEN', 'PM', 'PM', 'OPEN'] as const },
  { id: 'thrash', label: 'Chug Thrash (PM–PM–PM–OPEN)', steps: ['PM', 'PM', 'PM', 'OPEN', 'PM', 'PM', 'PM', 'OPEN'] as const },
  { id: 'sync', label: 'Groove Rock (OPEN–PM–PM–OPEN)', steps: ['OPEN', 'PM', 'PM', 'OPEN', 'PM', 'OPEN'] as const },
];

const MutingPalmMuteLab: React.FC = () => {
  const [patId, setPatId] = useState<string>('gallop');
  const [rootPc, setRootPc] = useState<PitchClass>(4); // E
  const [cursor, setCursor] = useState<number>(-1);
  const timersRef = useRef<number[]>([]);

  const pat = PM_PATTERNS.find((p) => p.id === patId) ?? PM_PATTERNS[0];
  const baseFret = mod12(rootPc - TUNINGS.standard.midi[5]);

  const stop = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    setCursor(-1);
  };
  useEffect(() => () => stop(), []);

  const playGroove = () => {
    stop();
    const stepMs = 190;
    pat.steps.forEach((st, idx) => {
      const id = window.setTimeout(() => {
        setCursor(idx);
        const rootMidi = TUNINGS.standard.midi[5] + baseFret;
        if (st === 'PM') {
          audioEngine.playNote(rootMidi, 0.14, 0.30, 'PM');
        } else {
          audioEngine.playChord([rootMidi, rootMidi + 7, rootMidi + 12], false);
        }
      }, idx * stepMs);
      timersRef.current.push(id);
    });
    timersRef.current.push(window.setTimeout(() => setCursor(-1), pat.steps.length * stepMs + 260));
  };

  return (
    <div className="card" style={{ borderColor: 'var(--border-strong)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <span className="pill pill-accent"><Sparkles size={11} /> LABORATÓRIO INTERATIVO: CONTRASTE PALM MUTE (PM) VS. ACORDE ABERTO</span>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <select className="btn btn-sm mono" value={rootPc} onChange={(e) => setRootPc(Number(e.target.value) as PitchClass)}>
            {SHARP_NAMES.map((nm, pc) => <option key={pc} value={pc}>Tom: {nm}5</option>)}
          </select>
          <button type="button" className="btn btn-sm btn-primary" onClick={playGroove}>
            <Volume2 size={13} /> Ouvir Contraste PM/Aberto
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        {PM_PATTERNS.map((p) => (
          <button key={p.id} type="button" className={`btn btn-sm ${patId === p.id ? 'btn-emerald' : ''}`} onClick={() => setPatId(p.id)}>
            {p.label}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        {pat.steps.map((st, idx) => (
          <div
            key={idx}
            className="card-subtle mono"
            style={{
              flex: '1 1 68px',
              textAlign: 'center',
              padding: '8px 6px',
              borderColor: cursor === idx ? 'var(--accent)' : st === 'OPEN' ? 'var(--emerald)' : 'var(--border)',
              background: cursor === idx ? 'color-mix(in srgb, var(--accent) 22%, var(--bg-subtle))' : undefined,
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 900, color: st === 'OPEN' ? 'var(--emerald)' : 'var(--accent)' }}>{st}</div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{st === 'PM' ? 'Palma na ponte' : 'Levanta 5mm!'}</div>
          </div>
        ))}
      </div>

      <div className="card-subtle" style={{ fontSize: 12 }}>
        <strong style={{ color: 'var(--emerald)' }}>Regra das 2 Mãos em Solos:</strong> Palma direita silencia as cordas <strong>mais graves</strong> que a nota tocada; carne do dedo <code>1</code> esquerdo abafa as cordas <strong>mais agudas</strong>.
      </div>
    </div>
  );
};

// ============================================================================
// UNIT 3 — LAB 1 (b3_1): OS 5 ACORDES ABERTOS MAIORES (C, A, G, E, D)
// ============================================================================
interface OpenChordSpec {
  id: string;
  label: string;
  formula: string;
  bassRule: string;
  /** frets from 6th string (index 5) down to 1st string (index 0): null = muted X */
  frets: (number | null)[]; // [1st(e), 2nd(B), 3rd(G), 4th(D), 5th(A), 6th(E)]
  rootStrs: number[];
}

const OPEN_MAJORS: OpenChordSpec[] = [
  { id: 'C', label: 'C Maior', formula: 'C (1) – E (3) – G (5)', bassRule: 'Toque 5 cordas (abafe a 6ª corda E).', frets: [0, 1, 0, 2, 3, null], rootStrs: [4, 1] },
  { id: 'A', label: 'A Maior', formula: 'A (1) – C# (3) – E (5)', bassRule: 'Toque 5 cordas (abafe a 6ª corda E).', frets: [0, 2, 2, 2, 0, null], rootStrs: [4, 2] },
  { id: 'G', label: 'G Maior', formula: 'G (1) – B (3) – D (5)', bassRule: 'Toque todas as 6 cordas!', frets: [3, 0, 0, 0, 2, 3], rootStrs: [5, 2, 0] },
  { id: 'E', label: 'E Maior', formula: 'E (1) – G# (3) – B (5)', bassRule: 'Toque todas as 6 cordas!', frets: [0, 0, 1, 2, 2, 0], rootStrs: [5, 3, 0] },
  { id: 'D', label: 'D Maior', formula: 'D (1) – F# (3) – A (5)', bassRule: 'Toque apenas 4 cordas (abafe 6ª e 5ª!).', frets: [2, 3, 2, 0, null, null], rootStrs: [3, 1] },
];

const OpenMajorChordsLab: React.FC = () => {
  const [chordId, setChordId] = useState<string>('C');
  const chord = OPEN_MAJORS.find((c) => c.id === chordId) ?? OPEN_MAJORS[0];

  const midis = useMemo(() => {
    const out: number[] = [];
    for (let s = 5; s >= 0; s--) {
      const f = chord.frets[s];
      if (f !== null) out.push(TUNINGS.standard.midi[s] + f);
    }
    return out;
  }, [chord]);

  const dots: FretboardDot[] = useMemo(() => {
    const out: FretboardDot[] = [];
    chord.frets.forEach((f, s) => {
      if (f === null) return;
      const midi = TUNINGS.standard.midi[s] + f;
      out.push({
        s,
        f,
        label: SHARP_NAMES[mod12(midi)],
        role: chord.rootStrs.includes(s) ? 'root' : 'third',
      });
    });
    return out;
  }, [chord]);

  const playArpeggioTest = () => {
    midis.forEach((m, idx) => {
      window.setTimeout(() => audioEngine.playNote(m, 0.8, 0.25, ''), idx * 210);
    });
  };

  return (
    <div className="card" style={{ borderColor: 'var(--border-strong)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <span className="pill pill-accent"><Sparkles size={11} /> LABORATÓRIO INTERATIVO: OS 5 FORMATOS C–A–G–E–D NO BRAÇO</span>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" className="btn btn-sm btn-emerald" onClick={playArpeggioTest}>
            <Volume2 size={13} /> Teste Arpejado (Corda por Corda)
          </button>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => audioEngine.playChord(midis, false)}>
            <Volume2 size={13} /> Ouvir Acorde {chord.id}
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        {OPEN_MAJORS.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`btn btn-sm mono ${chordId === c.id ? 'btn-primary' : ''}`}
            onClick={() => {
              setChordId(c.id);
              const ms: number[] = [];
              for (let s = 5; s >= 0; s--) {
                const f = c.frets[s];
                if (f !== null) ms.push(TUNINGS.standard.midi[s] + f);
              }
              audioEngine.playChord(ms, false);
            }}
          >
            {c.label}
          </button>
        ))}
      </div>

      <InteractiveFretboard tuning={TUNINGS.standard} dots={dots} maxFret={5} compact />

      <div className="card-subtle" style={{ marginTop: 10, fontSize: 12 }}>
        <strong style={{ color: 'var(--accent)' }}>{chord.label} ({chord.formula}):</strong> {chord.bassRule}
      </div>
    </div>
  );
};

// ============================================================================
// UNIT 3 — LAB 2 (b3_2): COMPARADOR A/B/C (MAIOR vs MENOR vs DOMINANTE 7)
// ============================================================================
const QUALITY_FAMILIES = {
  E: {
    maj: { label: 'E Maior (1–3–5)', frets: [0, 0, 1, 2, 2, 0] as (number | null)[], note: '3ª Maior = G# (3ª corda casa 1) — brilhante e estável.' },
    min: { label: 'Em Menor (1–b3–5)', frets: [0, 0, 0, 2, 2, 0] as (number | null)[], note: 'Apenas levantou o dedo 1 (G# → G)! 1 semitom muda toda a emoção.' },
    dom7: { label: 'E7 Dominante (1–3–5–b7)', frets: [0, 0, 1, 0, 2, 0] as (number | null)[], note: 'Adicionou a b7 (D na 4ª corda solta) criando o trítono G#–D que resolve em Am!' },
    resolveTo: [45, 52, 57, 60, 64],
    resolveLabel: 'Ouvir Resolução E7 → Am',
  },
  A: {
    maj: { label: 'A Maior (1–3–5)', frets: [0, 2, 2, 2, 0, null] as (number | null)[], note: '3ª Maior = C# (2ª corda casa 2) — aberto e enérgico.' },
    min: { label: 'Am Menor (1–b3–5)', frets: [0, 1, 2, 2, 0, null] as (number | null)[], note: 'Recuou C# → C (2ª corda casa 1) — som melancólico clássico.' },
    dom7: { label: 'A7 Dominante (1–3–5–b7)', frets: [0, 2, 0, 2, 0, null] as (number | null)[], note: '3ª corda solta (G = b7) forma trítono com C# — puxa direto para D!' },
    resolveTo: [50, 57, 62, 66],
    resolveLabel: 'Ouvir Resolução A7 → D',
  },
  D: {
    maj: { label: 'D Maior (1–3–5)', frets: [2, 3, 2, 0, null, null] as (number | null)[], note: '3ª Maior = F# (1ª corda casa 2).' },
    min: { label: 'Dm Menor (1–b3–5)', frets: [1, 3, 2, 0, null, null] as (number | null)[], note: 'Recuou F# → F (1ª corda casa 1) — 1 semitom abaixo.' },
    dom7: { label: 'D7 Dominante (1–3–5–b7)', frets: [2, 1, 2, 0, null, null] as (number | null)[], note: '2ª corda casa 1 (C = b7) gera o trítono F#–C que resolve em G!' },
    resolveTo: [43, 47, 50, 55, 59, 67],
    resolveLabel: 'Ouvir Resolução D7 → G',
  },
} as const;

const MajorMinorDomLab: React.FC = () => {
  const [fam, setFam] = useState<'E' | 'A' | 'D'>('E');
  const [qual, setQual] = useState<'maj' | 'min' | 'dom7'>('dom7');

  const cur = QUALITY_FAMILIES[fam][qual];
  const fretsToMidis = (frets: (number | null)[]) => {
    const ms: number[] = [];
    for (let s = 5; s >= 0; s--) {
      if (frets[s] !== null) ms.push(TUNINGS.standard.midi[s] + (frets[s] as number));
    }
    return ms;
  };

  const dots: FretboardDot[] = useMemo(() => {
    const out: FretboardDot[] = [];
    cur.frets.forEach((f, s) => {
      if (f === null) return;
      const midi = TUNINGS.standard.midi[s] + f;
      out.push({ s, f, label: SHARP_NAMES[mod12(midi)], role: qual === 'dom7' && s <= 3 ? 'characteristic' : 'third' });
    });
    return out;
  }, [cur, qual]);

  const playResolution = () => {
    const domMidis = fretsToMidis(QUALITY_FAMILIES[fam].dom7.frets);
    audioEngine.playChord(domMidis, false);
    window.setTimeout(() => audioEngine.playChord([...QUALITY_FAMILIES[fam].resolveTo], false), 950);
  };

  return (
    <div className="card" style={{ borderColor: 'var(--border-strong)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <span className="pill pill-blue"><Sparkles size={11} /> LABORATÓRIO A/B/C: MAIOR VS. MENOR VS. DOMINANTE 7</span>
        <button type="button" className="btn btn-sm btn-emerald" onClick={playResolution}>
          <Volume2 size={13} /> {QUALITY_FAMILIES[fam].resolveLabel}
        </button>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        {(['E', 'A', 'D'] as const).map((f) => (
          <button key={f} type="button" className={`btn btn-sm mono ${fam === f ? 'btn-blue' : ''}`} onClick={() => setFam(f)}>
            Família de {f}
          </button>
        ))}
        <span style={{ opacity: 0.4 }}>|</span>
        {(['maj', 'min', 'dom7'] as const).map((q) => (
          <button
            key={q}
            type="button"
            className={`btn btn-sm ${qual === q ? 'btn-primary' : ''}`}
            onClick={() => {
              setQual(q);
              audioEngine.playChord(fretsToMidis(QUALITY_FAMILIES[fam][q].frets), false);
            }}
          >
            {q === 'maj' ? `${fam} Maior` : q === 'min' ? `${fam}m Menor` : `${fam}7 Dominante`}
          </button>
        ))}
      </div>

      <InteractiveFretboard tuning={TUNINGS.standard} dots={dots} maxFret={5} compact />

      <div className="card-subtle" style={{ marginTop: 10, fontSize: 12 }}>
        <strong style={{ color: 'var(--accent)' }}>{cur.label}:</strong> {cur.note}
      </div>
    </div>
  );
};

// ============================================================================
// UNIT 3 — LAB 3 (b3_3): PIVOT-FINGER SWITCH TRAINER (TEMPO 4 RULE)
// ============================================================================
const PIVOT_PAIRS = [
  {
    id: 'C_Am',
    label: 'C ↔ Am (2 Dedos-Pivô!)',
    aName: 'C',
    bName: 'Am',
    aMidis: [48, 52, 55, 60, 64],
    bMidis: [45, 52, 57, 60, 64],
    pivotDots: [
      { s: 1, f: 1, label: 'P1', role: 'pivot' as const, pulse: true },
      { s: 3, f: 2, label: 'P2', role: 'pivot' as const, pulse: true },
    ],
    tip: 'Dedos 1 (2ª casa 1) e 2 (4ª casa 2) ficam COLADOS no braço! Apenas o dedo 3 alterna entre 5ª casa 3 (C) e 3ª casa 2 (Am).',
  },
  {
    id: 'Am_E',
    label: 'Am ↔ E (Bloco Inteiro +1 Corda)',
    aName: 'Am',
    bName: 'E',
    aMidis: [45, 52, 57, 60, 64],
    bMidis: [40, 47, 52, 56, 59, 64],
    pivotDots: [
      { s: 2, f: 1, label: '1', role: 'pivot' as const, pulse: true },
      { s: 3, f: 2, label: '3', role: 'third' as const },
      { s: 4, f: 2, label: '2', role: 'third' as const },
    ],
    tip: 'Exatamente o mesmo formato 1–2–3! Basta mover os 3 dedos juntos 1 corda para cima (E) ou 1 corda para baixo (Am).',
  },
  {
    id: 'G_D',
    label: 'G ↔ D (Dedo 3 Âncora)',
    aName: 'G',
    bName: 'D',
    aMidis: [43, 47, 50, 55, 62, 67],
    bMidis: [50, 57, 62, 66],
    pivotDots: [{ s: 1, f: 3, label: 'P3', role: 'pivot' as const, pulse: true }],
    tip: 'Use a versão de G com dedo 3 na 2ª corda casa 3: esse dedo vira pivô fixo para trocar instantaneamente para D!',
  },
];

const PivotChangeLab: React.FC = () => {
  const [pairId, setPairId] = useState<string>('C_Am');
  const [bpm, setBpm] = useState<number>(72);
  const [beat, setBeat] = useState<number>(-1);
  const [currentChord, setCurrentChord] = useState<'A' | 'B'>('A');
  const timersRef = useRef<number[]>([]);

  const pair = PIVOT_PAIRS.find((p) => p.id === pairId) ?? PIVOT_PAIRS[0];
  const stop = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    setBeat(-1);
  };
  useEffect(() => () => stop(), []);

  const playSwitchDrill = () => {
    stop();
    const beatMs = Math.round(60000 / bpm);
    for (let i = 0; i < 8; i++) {
      const id = window.setTimeout(() => {
        const isSecond = i >= 4;
        setCurrentChord(isSecond ? 'B' : 'A');
        setBeat((i % 4) + 1);
        audioEngine.playClick(i % 4 === 0, false);
        if (i % 4 === 0) {
          audioEngine.playChord(isSecond ? pair.bMidis : pair.aMidis, false);
        }
      }, i * beatMs);
      timersRef.current.push(id);
    }
    timersRef.current.push(window.setTimeout(() => setBeat(-1), 8 * beatMs + 250));
  };

  return (
    <div className="card" style={{ borderColor: 'var(--border-strong)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <span className="pill pill-emerald"><Repeat size={11} /> TREINADOR DE TROCAS COM DEDOS-PIVÔ &amp; REGRA DO TEMPO 4</span>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <label className="mono" style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 5 }}>
            BPM: <strong>{bpm}</strong>
            <input type="range" min={55} max={110} step={5} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} style={{ width: 76 }} />
          </label>
          <button type="button" className="btn btn-sm btn-primary" onClick={playSwitchDrill}>
            <Play size={12} /> Treinar Troca ({pair.aName} → {pair.bName})
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        {PIVOT_PAIRS.map((p) => (
          <button key={p.id} type="button" className={`btn btn-sm ${pairId === p.id ? 'btn-emerald' : ''}`} onClick={() => setPairId(p.id)}>
            {p.label}
          </button>
        ))}
      </div>

      {beat > 0 && (
        <div className="card-subtle mono" style={{ padding: '8px 12px', marginBottom: 10, borderColor: 'var(--accent)', display: 'flex', justifyContent: 'space-between' }}>
          <strong>Acorde Atual: {currentChord === 'A' ? pair.aName : pair.bName}</strong>
          <span>Tempo {beat}/4 {beat === 4 ? '← PREPARE A TROCA!' : ''}</span>
        </div>
      )}

      <InteractiveFretboard tuning={TUNINGS.standard} dots={pair.pivotDots} maxFret={5} compact />

      <div className="card-subtle" style={{ marginTop: 10, fontSize: 12 }}>
        <strong style={{ color: 'var(--emerald)' }}>Dedo-Pivô Destacado:</strong> {pair.tip}
      </div>
    </div>
  );
};

// ============================================================================
// UNIT 3 — LAB 4 (b3_4): POWER CHORDS (5) NOS 12 TONS + STANDARD VS DROP D
// ============================================================================
const PowerChord12KeysLab: React.FC = () => {
  const [rootPc, setRootPc] = useState<PitchClass>(9); // A5
  const [rootString, setRootString] = useState<5 | 4>(5); // 5 = 6ª corda, 4 = 5ª corda
  const [dropD, setDropD] = useState<boolean>(false);

  const lowStringMidi = dropD && rootString === 5 ? 38 : TUNINGS.standard.midi[rootString];
  const baseFret = mod12(rootPc - lowStringMidi);
  const fifthFret = dropD && rootString === 5 ? baseFret : baseFret + 2;
  const octFret = dropD && rootString === 5 ? baseFret : baseFret + 2;

  const dots: FretboardDot[] = useMemo(() => {
    return [
      { s: rootString, f: baseFret, label: '1', role: 'root', pulse: true },
      { s: rootString - 1, f: fifthFret, label: '5', role: 'fifth' },
      { s: rootString - 2, f: octFret, label: '8', role: 'pivot' },
    ];
  }, [rootString, baseFret, fifthFret, octFret]);

  const playSingle = () => {
    const m1 = lowStringMidi + baseFret;
    audioEngine.playChord([m1, m1 + 7, m1 + 12], false);
  };

  const playRockProg = () => {
    // Classic I5 -> bVI5 -> bVII5 -> I5 in chosen key!
    const rootMidi = 40 + mod12(rootPc - 4);
    const offsets = [0, 8, 10, 12];
    offsets.forEach((semi, idx) => {
      window.setTimeout(() => {
        const m = rootMidi + semi;
        audioEngine.playChord([m, m + 7, m + 12], false);
      }, idx * 650);
    });
  };

  return (
    <div className="card" style={{ borderColor: 'var(--border-strong)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <span className="pill pill-accent"><Compass size={11} /> LABORATÓRIO INTERATIVO: POWER CHORDS (1–5–8) NOS 12 TONS</span>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" className="btn btn-sm btn-primary" onClick={playSingle}>
            <Volume2 size={13} /> Ouvir {SHARP_NAMES[rootPc]}5
          </button>
          <button type="button" className="btn btn-sm btn-emerald" onClick={playRockProg}>
            <Volume2 size={13} /> Progressão Metal (I5–bVI5–bVII5)
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 10 }}>
        {SHARP_NAMES.map((nm, pc) => (
          <button
            key={pc}
            type="button"
            className={`btn btn-sm mono ${rootPc === pc ? 'btn-primary' : ''}`}
            style={{ padding: '4px 8px' }}
            onClick={() => setRootPc(pc as PitchClass)}
          >
            {nm}5
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        <button type="button" className={`btn btn-sm ${rootString === 5 ? 'btn-blue' : ''}`} onClick={() => setRootString(5)}>
          Raiz na 6ª Corda (E)
        </button>
        <button type="button" className={`btn btn-sm ${rootString === 4 ? 'btn-blue' : ''}`} onClick={() => { setRootString(4); setDropD(false); }}>
          Raiz na 5ª Corda (A)
        </button>
        {rootString === 5 && (
          <button type="button" className={`btn btn-sm ${dropD ? 'btn-rose' : ''}`} onClick={() => setDropD((v) => !v)}>
            {dropD ? '★ Drop D (Pestana de 1 Dedo!)' : 'Testar em Drop D'}
          </button>
        )}
      </div>

      <InteractiveFretboard tuning={dropD ? TUNINGS.drop_d : TUNINGS.standard} dots={dots} maxFret={15} compact />

      <div className="card-subtle" style={{ marginTop: 10, fontSize: 12 }}>
        <strong style={{ color: 'var(--accent)' }}>{PT_NOTE_LABELS[rootPc]}5 ({dropD ? 'Drop D' : 'Standard'}):</strong>{' '}
        {dropD
          ? `Em Drop D, o Power Chord de ${SHARP_NAMES[rootPc]}5 vira uma barra reta na casa ${baseFret} (cordas 6–5–4) com 1 único dedo!`
          : `Dedo 1 na ${rootString === 5 ? '6ª' : '5ª'} corda casa ${baseFret}, dedo 3 na casa ${fifthFret} (5ª) e dedo 4 na casa ${octFret} (8ª). Abafe as cordas agudas com a base do dedo 1!`}
      </div>
    </div>
  );
};

// ============================================================================
// UNIT 3 — LAB 5 (b3_5): STRUMMING PENDULUM LAB (8 COLCHEIAS + ÁUDIO AO VIVO)
// ============================================================================
type StrumHit = 'D' | 'U' | 'X' | '-';

const STRUM_PRESETS: { id: string; label: string; slots: StrumHit[]; desc: string }[] = [
  { id: 'pop', label: 'Pop/Rock Universal (↓  ↓↑  ↑↓↑)', slots: ['D', '-', 'D', 'U', '-', 'U', 'D', 'U'], desc: 'O padrão mais usado do mundo! Atenção ao movimento no ar ("ghost") no Tempo 3.' },
  { id: 'rock', label: 'Rock Drive (↓ ↓ ↓ ↓)', slots: ['D', '-', 'D', '-', 'D', '-', 'D', '-'], desc: 'Acento forte nos tempos 2 e 4 — energia direta estilo AC/DC e Punk.' },
  { id: 'funk', label: 'Percussivo / Caixa (↓ x ↑ ↓ x ↑)', slots: ['D', '-', 'X', 'U', 'D', '-', 'X', 'U'], desc: 'O "x" (chuck abafado) nos tempos 2 e 4 simula a caixa da bateria na guitarra!' },
  { id: 'balada', label: 'Balada Aberta (↓  ↓↑ ↓  ↓↑)', slots: ['D', '-', 'D', 'U', 'D', '-', 'D', 'U'], desc: 'Foque nos graves no 1 e 3 e abra nas cordas agudas nos contratempos.' },
];

const STRUM_CHORDS: Record<string, number[]> = {
  G: [43, 47, 50, 55, 59, 67],
  C: [48, 52, 55, 60, 64],
  D: [50, 57, 62, 66],
  Em: [40, 47, 52, 55, 59, 64],
  Am: [45, 52, 57, 60, 64],
};

const StrummingPendulumLab: React.FC = () => {
  const [slots, setSlots] = useState<StrumHit[]>(STRUM_PRESETS[0].slots);
  const [presetId, setPresetId] = useState<string>('pop');
  const [chordKey, setChordKey] = useState<string>('G');
  const [bpm, setBpm] = useState<number>(88);
  const [cursor, setCursor] = useState<number>(-1);
  const timersRef = useRef<number[]>([]);

  const stop = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    setCursor(-1);
  };
  useEffect(() => () => stop(), []);

  const toggleSlot = (idx: number) => {
    const isDownSlot = idx % 2 === 0;
    const cycle: StrumHit[] = isDownSlot ? ['D', 'X', '-'] : ['U', 'X', '-'];
    setSlots((prev) => {
      const next = [...prev];
      const curIdx = cycle.indexOf(next[idx]);
      next[idx] = cycle[(curIdx + 1) % cycle.length];
      return next;
    });
  };

  const playPattern = () => {
    stop();
    const stepMs = Math.round(60000 / bpm / 2);
    const midis = STRUM_CHORDS[chordKey] ?? STRUM_CHORDS.G;
    // Play 2 full bars (16 eighth-note slots)
    for (let i = 0; i < 16; i++) {
      const slotIdx = i % 8;
      const hit = slots[slotIdx];
      const id = window.setTimeout(() => {
        setCursor(slotIdx);
        if (hit === 'D') {
          audioEngine.playChord(midis, false);
        } else if (hit === 'U') {
          audioEngine.playChord([...midis].slice(-3).reverse(), false);
        } else if (hit === 'X') {
          audioEngine.playClick(false, true);
        }
      }, i * stepMs);
      timersRef.current.push(id);
    }
    timersRef.current.push(window.setTimeout(() => setCursor(-1), 16 * stepMs + 200));
  };

  const labels = ['1', 'e', '2', 'e', '3', 'e', '4', 'e'];

  return (
    <div className="card" style={{ borderColor: 'var(--border-strong)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <span className="pill pill-accent"><Sparkles size={11} /> LABORATÓRIO INTERATIVO: PÊNDULO DE BATIDA (CLIQUE NOS SLOTS P/ EDITAR)</span>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <select className="btn btn-sm mono" value={chordKey} onChange={(e) => setChordKey(e.target.value)}>
            {Object.keys(STRUM_CHORDS).map((k) => <option key={k} value={k}>Acorde: {k}</option>)}
          </select>
          <label className="mono" style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 5 }}>
            BPM: <strong>{bpm}</strong>
            <input type="range" min={60} max={130} step={4} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} style={{ width: 76 }} />
          </label>
          <button type="button" className="btn btn-sm btn-primary" onClick={playPattern}>
            <Volume2 size={13} /> Ouvir 2 Compassos
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        {STRUM_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`btn btn-sm ${presetId === p.id ? 'btn-emerald' : ''}`}
            onClick={() => {
              stop();
              setPresetId(p.id);
              setSlots([...p.slots]);
            }}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 6, marginBottom: 10 }}>
        {slots.map((hit, idx) => {
          const active = cursor === idx;
          const symbol = hit === 'D' ? '↓' : hit === 'U' ? '↑' : hit === 'X' ? '×' : '·';
          return (
            <button
              key={idx}
              type="button"
              className="card-subtle mono"
              onClick={() => toggleSlot(idx)}
              style={{
                cursor: 'pointer',
                textAlign: 'center',
                padding: '10px 4px',
                borderColor: active ? 'var(--accent)' : hit === '-' ? 'var(--border)' : 'var(--emerald)',
                background: active ? 'color-mix(in srgb, var(--accent) 26%, var(--bg-subtle))' : undefined,
                opacity: hit === '-' ? 0.55 : 1,
              }}
              title="Clique para alternar entre ataque, abafado (×) e passagem no ar (·)"
            >
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{labels[idx]}</div>
              <div style={{ fontSize: 18, fontWeight: 900, color: hit === 'D' ? 'var(--accent)' : hit === 'U' ? 'var(--emerald)' : hit === 'X' ? 'var(--rose)' : 'var(--text-muted)' }}>
                {symbol}
              </div>
              <div style={{ fontSize: 9, color: 'var(--text-muted)' }}>
                {hit === '-' ? 'No ar' : hit === 'X' ? 'Chuck' : hit === 'D' ? 'Baixo' : 'Cima'}
              </div>
            </button>
          );
        })}
      </div>

      <div className="card-subtle" style={{ fontSize: 12 }}>
        <strong style={{ color: 'var(--emerald)' }}>Lei do Pêndulo:</strong> Números (<code>1, 2, 3, 4</code>) são sempre movimento para <strong>baixo</strong>; contratempos (<code>e</code>) são sempre para <strong>cima</strong>. Onde aparece <code>·</code> (No ar), sua mão continua o movimento sem encostar nas cordas!
      </div>
    </div>
  );
};

// ============================================================================
// DISPATCHER FOR UNITS 2 & 3
// ============================================================================
export const Unit2_3VisualLab: React.FC<{ lessonId: string }> = ({ lessonId }) => {
  switch (lessonId) {
    case 'b2_1':
      return <Position1FingerLab />;
    case 'b2_2':
      return <SpiderLab />;
    case 'b2_3':
      return <PickingMechLab />;
    case 'b2_4':
      return <RhythmPyramidLab />;
    case 'b2_5':
      return <MutingPalmMuteLab />;
    case 'b3_1':
      return <OpenMajorChordsLab />;
    case 'b3_2':
      return <MajorMinorDomLab />;
    case 'b3_3':
      return <PivotChangeLab />;
    case 'b3_4':
      return <PowerChord12KeysLab />;
    case 'b3_5':
      return <StrummingPendulumLab />;
    default:
      return null;
  }
};
