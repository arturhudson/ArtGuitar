// ============================================================================
// ARTGUITAR 2.4 — Gold-Standard Interactive Visual & WebAudio Lesson Labs
// Unit 1 (b1_1 .. b1_6):
//   - b1_1: Interactive SVG Electric Guitar (11 clickable parts) + Live WebAudio
//           Pickup (Neck/Middle/Bridge) & Tone/Volume + Single-Coil vs Humbucker Sim
//   - b1_2: Classical (45°) vs Casual Posture interactive SVG + Ergonomic Checklist
//   - b1_3: 5th-Fret Tuning Method interactive SVG (highlighting G-string 4th-fret
//           exception!) with live A/B unison audio comparison
//   - b1_4: Pick Grip, Attack Angle (USX/DSX slanting) & Pick Thickness Lab
//   - b1_5: Clickable TAB Techniques Deck (h, p, /, b, ~, PM, x) + Rhythm Subdivisions
//   - b1_6: 12-Note Chromatic Map (E-F & B-C natural half-steps) + Octave Geometry Explorer
// ============================================================================

import React, { useMemo, useState } from 'react';
import { Volume2, CheckCircle2, Circle, Sliders, Sparkles, Compass } from 'lucide-react';
import {
  TUNINGS,
  SHARP_NAMES,
  PT_NOTE_LABELS,
  mod12,
  type PitchClass,
} from '../../theory';
import { InteractiveFretboard, type FretboardDot } from '../../components/Fretboard/InteractiveFretboard';
import { audioEngine } from '../../audio/karplusEngine';
import { Unit2_3VisualLab } from './Unit2_3Labs';

// ---- Live WebAudio Pickup + Tone + Volume + Single-Coil/Humbucker Synth ----
function playPickupDemo(opts: {
  pickupPos: 1 | 2 | 3 | 4 | 5; // 1=Neck .. 5=Bridge
  pickupType: 'single' | 'humbucker';
  volume: number; // 1..10
  tone: number; // 1..10
  mode: 'chord' | 'riff';
}) {
  try {
    const ac = audioEngine.getCtx();
    const now = ac.currentTime + 0.02;

    // Master pickup character filter chain
    const bodyFilter = ac.createBiquadFilter();
    bodyFilter.type = 'peaking';
    const toneFilter = ac.createBiquadFilter();
    toneFilter.type = 'lowpass';
    const masterGain = ac.createGain();

    // Pickup position shapes resonant peak & brightness
    const posCutoff = [1550, 2100, 2550, 3200, 4200][opts.pickupPos - 1] ?? 2500;
    const posPeakFreq = [320, 620, 950, 1450, 2100][opts.pickupPos - 1] ?? 950;
    const posPeakGain = opts.pickupType === 'humbucker' ? 5.2 : 2.2;

    // Single-coil is brighter & glassier; Humbucker is thicker & warmer with higher output
    const typeBrightMult = opts.pickupType === 'humbucker' ? 0.72 : 1.18;
    const toneMult = 0.22 + (opts.tone / 10) * 0.95;

    bodyFilter.frequency.setValueAtTime(posPeakFreq, now);
    bodyFilter.Q.setValueAtTime(opts.pickupType === 'humbucker' ? 1.1 : 1.8, now);
    bodyFilter.gain.setValueAtTime(posPeakGain, now);

    toneFilter.frequency.setValueAtTime(Math.max(420, Math.min(7200, posCutoff * typeBrightMult * toneMult)), now);
    toneFilter.Q.setValueAtTime(opts.pickupType === 'single' ? 1.8 : 0.9, now);

    const outLevel = (opts.volume / 10) * (opts.pickupType === 'humbucker' ? 0.24 : 0.17);
    masterGain.gain.setValueAtTime(Math.max(0.02, outLevel), now);

    bodyFilter.connect(toneFilter);
    toneFilter.connect(masterGain);
    masterGain.connect(ac.destination);

    const notes = opts.mode === 'chord' ? [48, 52, 55, 60, 64] : [40, 47, 52, 55, 52, 47];
    const step = opts.mode === 'chord' ? 0.055 : 0.17;

    notes.forEach((midi, idx) => {
      const t0 = now + idx * step;
      const freq = 440 * Math.pow(2, (midi - 69) / 12);
      const osc1 = ac.createOscillator();
      const osc2 = ac.createOscillator();
      const env = ac.createGain();

      osc1.type = 'sawtooth';
      osc2.type = opts.pickupType === 'humbucker' ? 'triangle' : 'square';
      osc1.frequency.setValueAtTime(freq, t0);
      osc2.frequency.setValueAtTime(freq * 2, t0);

      const g2 = ac.createGain();
      g2.gain.setValueAtTime(opts.pickupType === 'single' ? 0.34 : 0.18, t0);

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.exponentialRampToValueAtTime(0.45, t0 + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0008, t0 + (opts.mode === 'chord' ? 1.25 : 0.38));

      osc1.connect(env);
      osc2.connect(g2);
      g2.connect(env);
      env.connect(bodyFilter);

      osc1.start(t0);
      osc2.start(t0);
      const stopAt = t0 + (opts.mode === 'chord' ? 1.3 : 0.42);
      osc1.stop(stopAt);
      osc2.stop(stopAt);
    });
  } catch {
    // Fallback if AudioContext unavailable (e.g. SSR)
  }
}

// ============================================================================
// LAB 1 (b1_1): ELECTRIC GUITAR ANATOMY SVG + LIVE PICKUP/TONE/VOLUME SIMULATOR
// ============================================================================
const GUITAR_PARTS: readonly {
  id: string;
  name: string;
  x: number;
  y: number;
  role: string;
  tip: string;
}[] = [
  { id: 'headstock', name: 'Headstock & Tarraxas', x: 52, y: 88, role: 'Sustenta as 6 tarraxas que regulam a tensão e a afinação de cada corda.', tip: 'Afine sempre subindo a tensão (do grave para o agudo) para eliminar folga nas engrenagens.' },
  { id: 'nut', name: 'Nut (Pestana)', x: 112, y: 102, role: 'Define o ponto zero das cordas soltas e o espaçamento inicial na 1ª casa.', tip: 'Um nut lubrificado (grafite/osso) evita que a corda "estalhe" e desafine durante bends.' },
  { id: 'frets', name: 'Escala & Trastes', x: 250, y: 102, role: 'Cada traste divide a corda em exatamente 1 semitom. Madeiras comuns: Ébano, Rosewood e Maple.', tip: 'Pressione a corda logo ATRÁS do traste metálico — nunca no meio da casa — para som limpo sem trastejamento.' },
  { id: 'neck_pu', name: 'Captador do Braço (Neck)', x: 405, y: 102, role: 'Posicionado onde a corda vibra com maior amplitude: som gordo, grave, quente e redondo.', tip: 'Rei do Jazz limpo, Blues expressivo (SRV/Mayer) e solos cantados de Rock/Metal (Slash/Petrucci).' },
  { id: 'mid_pu', name: 'Captador do Meio (Middle)', x: 452, y: 102, role: 'Equilíbrio entre calor e definição; combinado nas posições 2 e 4 gera o "quack" estalado.', tip: 'Essencial para bases de Funk, Pop, Country e timbres cristalinos estilo Cory Wong/John Mayer.' },
  { id: 'bridge_pu', name: 'Captador da Ponte (Bridge)', x: 498, y: 102, role: 'Próximo à ponte onde a vibração é mais tensa: ataque agressivo, médios cortantes e agudos definidos.', tip: 'Obrigatório para riffs com Palm Mute, distorção high-gain de Metal e chicken pickin\' Country.' },
  { id: 'bridge', name: 'Ponte & Saddles', x: 548, y: 102, role: 'Ancora as cordas no corpo, ajusta altura (ação) e entonação de oitavas (casa 12 vs. corda solta).', tip: 'É aqui que a lateral da sua palma direita encosta de leve para fazer Palm Mute (PM) preciso.' },
  { id: 'switch', name: 'Chave Seletora (5 Posições)', x: 465, y: 158, role: 'Seleciona qual captador (ou combinação) envia sinal para o amplificador.', tip: 'Pos 1 = Braço | Pos 2 = Braço+Meio | Pos 3 = Meio | Pos 4 = Meio+Ponte | Pos 5 = Ponte.' },
  { id: 'volume', name: 'Knob de Volume', x: 515, y: 162, role: 'Controla o nível de saída da guitarra (e o quanto ela empurra o ganho do amplificador!).', tip: 'Truque pro: em amplis valvulados/Ampero com drive, baixar o Volume para 7 limpa o som sem pisar em pedais.' },
  { id: 'tone', name: 'Knob de Tone (Filtro Agudos)', x: 558, y: 156, role: 'Filtro passa-baixa passivo que corta gradualmente as frequências agudas.', tip: 'Em 10 = brilho máximo (Metal/Country); em 5–7 = timbre aveludado (Jazz/Woman Tone do Clapton).' },
  { id: 'jack', name: 'Jack de Saída P10', x: 602, y: 145, role: 'Conecta o cabo blindado (P10) à sua interface Ampero II Stage ou amplificador.', tip: 'Passe o cabo por dentro da correia antes de plugar para nunca arrancar o jack acidentalmente.' },
];

const AnatomyLab: React.FC = () => {
  const [selectedPart, setSelectedPart] = useState<string>('neck_pu');
  const [pickupPos, setPickupPos] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [pickupType, setPickupType] = useState<'single' | 'humbucker'>('humbucker');
  const [volume, setVolume] = useState<number>(9);
  const [tone, setTone] = useState<number>(8);

  const part = GUITAR_PARTS.find((p) => p.id === selectedPart) ?? GUITAR_PARTS[3];
  const posLabels: Record<1 | 2 | 3 | 4 | 5, string> = {
    1: 'Pos 1: Braço (Quente)',
    2: 'Pos 2: Braço + Meio',
    3: 'Pos 3: Meio (Equilibrado)',
    4: 'Pos 4: Meio + Ponte',
    5: 'Pos 5: Ponte (Agressivo)',
  };

  return (
    <div className="card" style={{ borderColor: 'var(--border-strong)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <span className="pill pill-accent"><Sparkles size={11} /> LABORATÓRIO INTERATIVO: ANATOMIA &amp; SIMULADOR DE CAPTADORES</span>
        <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Clique nos pontos da guitarra para inspecionar cada peça</span>
      </div>

      {/* Interactive Studio Signal-Chain & 11-Part Luthier Inspector (Zero crude SVG!) */}
      <div
        className="card-subtle"
        style={{
          padding: '12px',
          marginBottom: 12,
          background: 'linear-gradient(135deg, var(--console-bg) 0%, var(--bg-subtle) 100%)',
          borderColor: 'var(--border-strong)',
        }}
      >
        <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--text-muted)', letterSpacing: '0.06em', marginBottom: 8 }}>
          MAPA INTERATIVO DA GUITARRA ELÉTRICA — DO HEADSTOCK AO JACK DE SAÍDA (CLIQUE EM QUALQUER PEÇA):
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 6 }}>
          {GUITAR_PARTS.map((p, idx) => {
            const active = p.id === selectedPart;
            const isPickupActive =
              (p.id === 'neck_pu' && pickupPos <= 2) ||
              (p.id === 'mid_pu' && pickupPos >= 2 && pickupPos <= 4) ||
              (p.id === 'bridge_pu' && pickupPos >= 4);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedPart(p.id)}
                className="card-subtle"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 10px',
                  textAlign: 'left',
                  cursor: 'pointer',
                  borderColor: active ? 'var(--accent)' : isPickupActive ? 'var(--emerald)' : 'var(--border)',
                  background: active
                    ? 'color-mix(in srgb, var(--accent) 18%, var(--bg-subtle))'
                    : isPickupActive
                    ? 'color-mix(in srgb, var(--emerald) 10%, var(--bg-subtle))'
                    : undefined,
                }}
              >
                <span
                  className="mono"
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 999,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 11,
                    fontWeight: 900,
                    flexShrink: 0,
                    background: active ? 'var(--accent)' : isPickupActive ? 'var(--emerald)' : 'var(--bg-elevated)',
                    color: active || isPickupActive ? '#0c0b0a' : 'var(--text-main)',
                  }}
                >
                  {idx + 1}
                </span>
                <span style={{ fontSize: 11.5, fontWeight: active ? 800 : 600, lineHeight: 1.25 }}>
                  {p.name}
                  {isPickupActive && (
                    <span style={{ display: 'block', fontSize: 9.5, color: 'var(--emerald)', fontWeight: 800 }}>
                      ● ATIVO NA CHAVE
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Part Inspection Card */}
      <div className="card-subtle" style={{ padding: '10px 12px', marginBottom: 12, borderColor: 'var(--accent)' }}>
        <div style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--accent)' }}>{part.name}</div>
        <div style={{ fontSize: 12.5, marginTop: 3 }}>{part.role}</div>
        <div style={{ fontSize: 11.5, color: 'var(--emerald)', marginTop: 4 }}>
          <strong>Dica de Luthieria &amp; Palco:</strong> {part.tip}
        </div>
      </div>

      {/* Live WebAudio Pickup, Tone & Volume Simulator */}
      <div className="card-subtle" style={{ padding: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <strong style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Sliders size={14} style={{ color: 'var(--emerald)' }} /> Simulador Sonoro ao Vivo (Ouça a Diferença Real!)
          </strong>
          <div style={{ display: 'flex', gap: 5 }}>
            <button
              type="button"
              className={`btn btn-sm ${pickupType === 'single' ? 'btn-blue' : ''}`}
              onClick={() => setPickupType('single')}
            >
              Single-Coil (Estalado / Blues-Country)
            </button>
            <button
              type="button"
              className={`btn btn-sm ${pickupType === 'humbucker' ? 'btn-primary' : ''}`}
              onClick={() => setPickupType('humbucker')}
            >
              Humbucker (Gordo / Rock-Metal-Jazz)
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 10 }}>
          {([1, 2, 3, 4, 5] as const).map((pos) => (
            <button
              key={pos}
              type="button"
              className={`btn btn-sm mono ${pickupPos === pos ? 'btn-emerald' : ''}`}
              onClick={() => {
                setPickupPos(pos);
                playPickupDemo({ pickupPos: pos, pickupType, volume, tone, mode: 'chord' });
              }}
            >
              {posLabels[pos]}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }} className="mono">
            <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
              Volume: <strong>{volume}/10</strong>
              <input type="range" min={1} max={10} value={volume} onChange={(e) => setVolume(Number(e.target.value))} style={{ width: 90 }} />
            </label>
            <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
              Tone: <strong>{tone}/10</strong>
              <input type="range" min={1} max={10} value={tone} onChange={(e) => setTone(Number(e.target.value))} style={{ width: 90 }} />
            </label>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => playPickupDemo({ pickupPos, pickupType, volume, tone, mode: 'chord' })}
            >
              <Volume2 size={13} /> Ouvir Acorde C
            </button>
            <button
              type="button"
              className="btn btn-sm btn-blue"
              onClick={() => playPickupDemo({ pickupPos, pickupType, volume, tone, mode: 'riff' })}
            >
              <Volume2 size={13} /> Ouvir Riff Rock
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// LAB 2 (b1_2): POSTURE (CLASSICAL 45° VS CASUAL) + ERGONOMIC CHECKLIST
// ============================================================================
const PostureLab: React.FC = () => {
  const [posture, setPosture] = useState<'classical' | 'casual'>('classical');
  const [checks, setChecks] = useState<Record<string, boolean>>({
    shoulders: false,
    wrist: false,
    thumb: false,
    strap: false,
  });

  const isClassic = posture === 'classical';

  return (
    <div className="card" style={{ borderColor: 'var(--border-strong)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <span className="pill pill-accent"><Sparkles size={11} /> LABORATÓRIO INTERATIVO: BIOMECÂNICA &amp; POSTURA</span>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" className={`btn btn-sm ${isClassic ? 'btn-primary' : ''}`} onClick={() => setPosture('classical')}>
            Postura Clássica (~45° • Shred/Metal/Jazz)
          </button>
          <button type="button" className={`btn btn-sm ${!isClassic ? 'btn-blue' : ''}`} onClick={() => setPosture('casual')}>
            Postura Casual (~15° • Blues/Rock/Palco)
          </button>
        </div>
      </div>

      <div className="grid-2" style={{ gap: 12, alignItems: 'stretch' }}>
        <div
          className="card-subtle"
          style={{
            padding: '14px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 10,
            borderColor: isClassic ? 'var(--accent)' : 'var(--blue)',
            background: 'linear-gradient(145deg, var(--console-bg) 0%, var(--bg-subtle) 100%)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className={`pill ${isClassic ? 'pill-accent' : 'pill-blue'}`}>
              {isClassic ? 'POSTURA CLÁSSICA • ~45°' : 'POSTURA CASUAL • ~15°'}
            </span>
            <span className="mono" style={{ fontSize: 22, fontWeight: 900, color: isClassic ? 'var(--accent)' : 'var(--blue)' }}>
              {isClassic ? '45°' : '15°'}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div className="card-subtle" style={{ padding: '8px 10px' }}>
              <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--text-muted)' }}>APOIO DO CORPO</div>
              <div style={{ fontSize: 12.5, fontWeight: 800, marginTop: 2 }}>
                {isClassic ? 'Perna ESQUERDA (apoio de pé)' : 'Perna DIREITA (pés no chão)'}
              </div>
            </div>
            <div className="card-subtle" style={{ padding: '8px 10px' }}>
              <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--text-muted)' }}>POLEGAR ESQUERDO</div>
              <div style={{ fontSize: 12.5, fontWeight: 800, marginTop: 2 }}>
                {isClassic ? 'Centro atrás do braço' : 'Móvel (sobe para Bends)'}
              </div>
            </div>
            <div className="card-subtle" style={{ padding: '8px 10px' }}>
              <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--text-muted)' }}>PUNHO ESQUERDO</div>
              <div style={{ fontSize: 12.5, fontWeight: 800, marginTop: 2, color: 'var(--emerald)' }}>
                {isClassic ? '100% Neutro / Reto' : 'Leve ângulo natural'}
              </div>
            </div>
            <div className="card-subtle" style={{ padding: '8px 10px' }}>
              <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--text-muted)' }}>IDEAL PARA</div>
              <div style={{ fontSize: 12.5, fontWeight: 800, marginTop: 2 }}>
                {isClassic ? 'Shred, Metal, 3-NPS, Jazz' : 'Blues, Rock Clássico, Palco'}
              </div>
            </div>
          </div>

          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
            {isClassic
              ? 'Elevar o braço a ~45° alinha o punho esquerdo em linha reta com o antebraço, maximizando a abertura de 4–5 casas sem sobrecarregar o túnel do carpo.'
              : 'Ótima para expressão, bends de 1 tom e vibrato de punho — apenas cuide para manter a coluna ereta e não encolher o ombro direito.'}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--emerald)' }}>CHECKLIST ERGONÔMICO ANTES DE TOCAR:</div>
          {[
            ['shoulders', 'Ombros soltos e baixos (zero tensão no trapézio)'],
            ['wrist', 'Punho esquerdo neutro — nunca dobrado a 90°'],
            ['thumb', isClassic ? 'Polegar centrado atrás do braço (entre dedos 1 e 2)' : 'Polegar móvel: atrás p/ escalas, em cima p/ bends'],
            ['strap', 'Correia ajustada na mesma altura sentado e em pé'],
          ].map(([k, lbl]) => {
            const on = Boolean(checks[k]);
            return (
              <button
                key={k}
                type="button"
                className="card-subtle"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 10px',
                  textAlign: 'left',
                  cursor: 'pointer',
                  borderColor: on ? 'var(--emerald)' : 'var(--border)',
                  fontSize: 12,
                }}
                onClick={() => setChecks((p) => ({ ...p, [k]: !p[k] }))}
              >
                {on ? <CheckCircle2 size={15} color="#10b981" /> : <Circle size={15} style={{ opacity: 0.5 }} />}
                <span>{lbl}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// LAB 3 (b1_3): 5TH-FRET TUNING METHOD SVG (HIGHLIGHTING G-STRING 4TH FRET!)
// ============================================================================
const TUNING_PAIRS = [
  { id: 'e_a', fromStr: 6, fret: 5, toStr: 5, note: 'A2', midi: 45, isException: false, label: '6ª Casa 5 (A) = 5ª Solta (A)' },
  { id: 'a_d', fromStr: 5, fret: 5, toStr: 4, note: 'D3', midi: 50, isException: false, label: '5ª Casa 5 (D) = 4ª Solta (D)' },
  { id: 'd_g', fromStr: 4, fret: 5, toStr: 3, note: 'G3', midi: 55, isException: false, label: '4ª Casa 5 (G) = 3ª Solta (G)' },
  { id: 'g_b', fromStr: 3, fret: 4, toStr: 2, note: 'B3', midi: 59, isException: true,  label: 'EXCEÇÃO! 3ª Casa 4 (B) = 2ª Solta (B)' },
  { id: 'b_e', fromStr: 2, fret: 5, toStr: 1, note: 'E4', midi: 64, isException: false, label: '2ª Casa 5 (e) = 1ª Solta (e)' },
] as const;

const TuningLab: React.FC = () => {
  const [activePairId, setActivePairId] = useState<string>('g_b');
  const activePair = TUNING_PAIRS.find((p) => p.id === activePairId) ?? TUNING_PAIRS[3];

  const playComparison = (midi: number) => {
    // Plays reference fretted note followed by target open string in unison!
    audioEngine.playNote(midi, 1.1, 0.28, '');
    window.setTimeout(() => audioEngine.playNote(midi, 1.3, 0.28, ''), 620);
  };

  const dots: FretboardDot[] = [
    {
      s: activePair.fromStr - 1,
      f: activePair.fret,
      label: `C${activePair.fret}`,
      role: activePair.isException ? 'characteristic' : 'root',
      pulse: true,
    },
    {
      s: activePair.toStr - 1,
      f: 0,
      label: '0',
      role: 'pivot',
    },
  ];

  return (
    <div className="card" style={{ borderColor: 'var(--border-strong)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <span className="pill pill-blue"><Sparkles size={11} /> LABORATÓRIO INTERATIVO: REGRA DA 5ª CASA (E EXCEÇÃO DA 4ª CASA)</span>
        <button type="button" className="btn btn-sm btn-primary" onClick={() => playComparison(activePair.midi)}>
          <Volume2 size={13} /> Ouvir Uníssono ({activePair.note})
        </button>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
        {TUNING_PAIRS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`btn btn-sm mono ${activePairId === p.id ? (p.isException ? 'btn-rose' : 'btn-emerald') : ''}`}
            onClick={() => {
              setActivePairId(p.id);
              playComparison(p.midi);
            }}
          >
            {p.isException ? '★ ' : ''}{p.label}
          </button>
        ))}
      </div>

      <InteractiveFretboard tuning={TUNINGS.standard} dots={dots} maxFret={7} compact />

      <div className="card-subtle" style={{ marginTop: 10, fontSize: 12, color: activePair.isException ? 'var(--rose)' : 'var(--text-muted)' }}>
        {activePair.isException
          ? 'Por que a 3ª corda (G) usa a 4ª casa? Porque entre todas as outras cordas vizinhas há uma 4ª Justa (5 semitons), mas entre G e B há uma 3ª Maior (4 semitons) — exatamente essa compensação facilita acordes e pestanas!'
          : 'Toque a casa 5 da corda mais grave e compare com a corda solta abaixo: se ouvir "batimento" (ondulação uau-uau-uau), ajuste a tarraxa até o som ficar totalmente estável e fundido.'}
      </div>
    </div>
  );
};

// ============================================================================
// LAB 4 (b1_4): PICK GRIP, ATTACK ANGLE (USX/DSX) & THICKNESS COMPARATOR
// ============================================================================
const PickLab: React.FC = () => {
  const [angle, setAngle] = useState<number>(25);
  const [thickness, setThickness] = useState<'thin' | 'med' | 'heavy'>('heavy');

  const thickInfo = {
    thin:  { label: '0.60mm (Fina)',  desc: 'Dobra fácil nas cordas — ótima para batidas acústicas leves e strumming aberto, mas imprecisa para Metal/Shred.', tone: 10, vol: 6 },
    med:   { label: '0.88mm (Média)', desc: 'Versátil para Rock Clássico, Blues e Pop: combina leve flexibilidade na base com definição razoável em solos.', tone: 8, vol: 8 },
    heavy: { label: '1.14–2.0mm (Jazz III / Pesada)', desc: 'Zero flexão (resposta instantânea em ms!): padrão ouro de Metal, Fusion, Jazz e Palhetada Alternada rápida.', tone: 6, vol: 10 },
  }[thickness];

  return (
    <div className="card" style={{ borderColor: 'var(--border-strong)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <span className="pill pill-accent"><Sparkles size={11} /> LABORATÓRIO INTERATIVO: PEGADA, ÂNGULO DE ATAQUE &amp; ESPESSURA</span>
      </div>

      <div className="grid-2" style={{ gap: 12, alignItems: 'stretch' }}>
        <div
          className="card-subtle"
          style={{
            padding: '14px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 10,
            background: 'linear-gradient(145deg, var(--console-bg) 0%, var(--bg-subtle) 100%)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="pill pill-emerald">BIOMECÂNICA DA PEGADA (TROY GRADY)</span>
            <span className="mono" style={{ fontSize: 22, fontWeight: 900, color: 'var(--accent)' }}>{angle}°</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div className="card-subtle" style={{ padding: '8px 10px' }}>
              <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--text-muted)' }}>APOIO DO INDICADOR</div>
              <div style={{ fontSize: 12, fontWeight: 700, marginTop: 2 }}>Lateral da 1ª falange curvada (nunca pinça frontal)</div>
            </div>
            <div className="card-subtle" style={{ padding: '8px 10px' }}>
              <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--text-muted)' }}>PONTA EXPOSTA</div>
              <div style={{ fontSize: 12, fontWeight: 700, marginTop: 2, color: 'var(--emerald)' }}>Apenas 3–4 mm para fora</div>
            </div>
            <div className="card-subtle" style={{ padding: '8px 10px' }}>
              <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--text-muted)' }}>ZONA DE ATAQUE</div>
              <div style={{ fontSize: 12, fontWeight: 700, marginTop: 2 }}>
                {angle <= 10 ? 'Plano (0–10°): Máximo punch' : angle <= 32 ? 'Edge Picking (15–32°): Deslize veloz' : 'Rasgado (35–45°): Agressivo/Scratch'}
              </div>
            </div>
            <div className="card-subtle" style={{ padding: '8px 10px' }}>
              <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--text-muted)' }}>ESPESSURA ATUAL</div>
              <div style={{ fontSize: 12, fontWeight: 700, marginTop: 2 }}>{thickInfo.label}</div>
            </div>
          </div>

          <div style={{ height: 8, borderRadius: 999, background: 'var(--bg-elevated)', overflow: 'hidden' }}>
            <div
              style={{
                width: `${Math.round((angle / 45) * 100)}%`,
                height: '100%',
                background: angle <= 10 ? 'var(--blue)' : angle <= 32 ? 'var(--emerald)' : 'var(--accent)',
                transition: 'width 120ms ease',
              }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="card-subtle" style={{ padding: '10px 12px' }}>
            <label className="mono" style={{ fontSize: 12, fontWeight: 800, display: 'block', marginBottom: 6 }}>
              Inclinação da Palheta (Edge Picking): <span style={{ color: 'var(--accent)' }}>{angle}°</span>
            </label>
            <input type="range" min={0} max={45} value={angle} onChange={(e) => setAngle(Number(e.target.value))} style={{ width: '100%' }} />
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>
              {angle <= 10
                ? '0–10° (Plano): timbre encorpado e estalado, mas gera maior atrito ao acelerar acima de 130 BPM.'
                : angle <= 32
                ? '15–32° (Ideal — Troy Grady): a borda da palheta desliza pela corda sem enroscar, destravando velocidade limpa!'
                : '35–45° (Acentuado): produz ataque raspado/agressivo (ótimo para efeito percussivo em Metal/Blues).'}
            </div>
          </div>

          <div className="card-subtle" style={{ padding: '10px 12px' }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--emerald)', marginBottom: 6 }}>COMPARE ESPESSURAS:</div>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 6 }}>
              {(['thin', 'med', 'heavy'] as const).map((tk) => (
                <button
                  key={tk}
                  type="button"
                  className={`btn btn-sm ${thickness === tk ? 'btn-primary' : ''}`}
                  onClick={() => {
                    setThickness(tk);
                    playPickupDemo({ pickupPos: 5, pickupType: tk === 'heavy' ? 'humbucker' : 'single', volume: tk === 'heavy' ? 10 : 7, tone: tk === 'thin' ? 10 : 7, mode: 'riff' });
                  }}
                >
                  {tk === 'thin' ? '0.60mm' : tk === 'med' ? '0.88mm' : '1.5mm Heavy'}
                </button>
              ))}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              <strong style={{ color: 'var(--text-main)' }}>{thickInfo.label}:</strong> {thickInfo.desc}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// LAB 5 (b1_5): CLICKABLE TAB SYMBOLS WITH LIVE AUDIO + RHYTHM SUBDIVISIONS
// ============================================================================
const TAB_SYMBOLS = [
  { code: 'h',  name: 'Hammer-on', tab: '5h7', color: '#34d399', desc: 'Palhete a 1ª nota (casa 5) e martele o dedo na casa 7 SEM palhetar de novo.', midis: [60, 62] },
  { code: 'p',  name: 'Pull-off',  tab: '7p5', color: '#2dd4bf', desc: 'Com ambos dedos posicionados, puxe a corda de leve para baixo saindo da casa 7 para a 5.', midis: [62, 60] },
  { code: '/',  name: 'Slide',     tab: '5/9', color: '#38bdf8', desc: 'Deslize o dedo mantendo pressão constante da casa 5 até a 9 sem levantar.', midis: [60, 62, 64, 67] },
  { code: 'b',  name: 'Bend 1T',   tab: '7b9', color: '#f59e0b', desc: 'Empurre a corda para cima (use 2–3 dedos juntos como suporte!) até soar a altura da casa 9.', midis: [62, 63, 64] },
  { code: '~',  name: 'Vibrato',   tab: '7~~~',color: '#c084fc', desc: 'Oscile a afinação com movimento rotacional do punho (como girar uma maçaneta).', midis: [62, 62.3, 62, 62.3, 62] },
  { code: 'PM', name: 'Palm Mute', tab: 'PM 0-0-0', color: '#f472b6', desc: 'Apoie a lateral da palma bem sobre os saddles da ponte para abafar com peso percussivo.', midis: [40, 40, 40, 40] },
  { code: 'x',  name: 'Ghost / Mute', tab: 'x-x', color: '#94a3b8', desc: 'Encoste os dedos da mão esquerda sobre a corda SEM apertar no traste — som percussivo "chk".', midis: [45, 45] },
] as const;

const TabSymbolsLab: React.FC = () => {
  const [selected, setSelected] = useState<string>('h');
  const active = TAB_SYMBOLS.find((s) => s.code === selected) ?? TAB_SYMBOLS[0];

  const playSymbol = (sym: (typeof TAB_SYMBOLS)[number]) => {
    setSelected(sym.code);
    if (sym.code === 'PM') {
      [0, 150, 300, 450].forEach((ms) => window.setTimeout(() => audioEngine.playNote(40, 0.14, 0.28, 'PM'), ms));
    } else if (sym.code === 'x') {
      audioEngine.playClick(false, true);
      window.setTimeout(() => audioEngine.playClick(false, true), 160);
    } else {
      sym.midis.forEach((m, i) => {
        window.setTimeout(() => audioEngine.playNote(Math.round(m), 0.35, 0.26, ''), i * (sym.code === '/' ? 70 : 180));
      });
    }
  };

  const playSubdiv = (perBeat: number) => {
    const stepMs = Math.round(600 / perBeat);
    for (let i = 0; i < perBeat * 2; i++) {
      window.setTimeout(() => audioEngine.playClick(i % perBeat === 0, i % perBeat !== 0), i * stepMs);
    }
  };

  return (
    <div className="card" style={{ borderColor: 'var(--border-strong)' }}>
      <div style={{ marginBottom: 10 }}>
        <span className="pill pill-accent"><Sparkles size={11} /> LABORATÓRIO INTERATIVO: SÍMBOLOS DE TAB &amp; SUBDIVISÕES RÍTMICAS</span>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        {TAB_SYMBOLS.map((sym) => (
          <button
            key={sym.code}
            type="button"
            className="btn btn-sm mono"
            style={{
              borderColor: selected === sym.code ? sym.color : 'var(--border)',
              background: selected === sym.code ? `color-mix(in srgb, ${sym.color} 22%, var(--bg-subtle))` : undefined,
              color: selected === sym.code ? sym.color : 'var(--text-main)',
              fontWeight: 800,
            }}
            onClick={() => playSymbol(sym)}
          >
            <Volume2 size={12} /> {sym.tab} ({sym.name})
          </button>
        ))}
      </div>

      <div className="card-subtle" style={{ padding: '10px 12px', marginBottom: 12, borderColor: active.color }}>
        <div className="mono" style={{ fontSize: 14, fontWeight: 900, color: active.color }}>
          {active.tab} — {active.name}
        </div>
        <div style={{ fontSize: 12.5, marginTop: 4 }}>{active.desc}</div>
      </div>

      <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--emerald)', marginBottom: 6 }}>
        GUIA VISUAL DE SUBDIVISÕES (CLIQUE PARA OUVIR A 100 BPM):
      </div>
      <div className="grid-4" style={{ gap: 6 }}>
        {[
          { label: 'Semínima (1/4)', count: '1 · 2 · 3 · 4', n: 1 },
          { label: 'Colcheia (1/8)', count: '1 e 2 e 3 e 4 e', n: 2 },
          { label: 'Tercina (1/8T)', count: '1-ti-ta 2-ti-ta', n: 3 },
          { label: 'Semicolcheia (1/16)', count: '1-e-i-a 2-e-i-a', n: 4 },
        ].map((sub) => (
          <button
            key={sub.n}
            type="button"
            className="card-subtle"
            style={{ padding: '8px 10px', textAlign: 'left', cursor: 'pointer' }}
            onClick={() => playSubdiv(sub.n)}
          >
            <div style={{ fontSize: 11.5, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Volume2 size={12} style={{ color: 'var(--accent)' }} /> {sub.label}
            </div>
            <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 3 }}>
              {sub.count}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};

// ============================================================================
// LAB 6 (b1_6): 12-NOTE CHROMATIC MAP (E-F / B-C) + OCTAVE GEOMETRY EXPLORER
// ============================================================================
const OctaveMapLab: React.FC = () => {
  const [rootPc, setRootPc] = useState<PitchClass>(9); // A
  const [octShape, setOctShape] = useState<'6_4' | '5_3' | '4_2' | '3_1'>('6_4');

  const shapeSpec = {
    '6_4': { sLo: 5, sHi: 3, deltaFret: 2, label: '6ª → 4ª Corda (+2 Casas)', desc: 'Mesma geometria de 5ª → 3ª corda: pule 1 corda e avance 2 casas.' },
    '5_3': { sLo: 4, sHi: 2, deltaFret: 2, label: '5ª → 3ª Corda (+2 Casas)', desc: 'Base para riffs em oitavas (Wes Montgomery, Punk, Metalcore).' },
    '4_2': { sLo: 3, sHi: 1, deltaFret: 3, label: '4ª → 2ª Corda (+3 Casas ★)', desc: 'Compensação da corda B! Como G→B é 3ª Maior, a oitava anda +3 casas.' },
    '3_1': { sLo: 2, sHi: 0, deltaFret: 3, label: '3ª → 1ª Corda (+3 Casas ★)', desc: 'Mesma compensação da corda B: pule a corda B e avance +3 casas!' },
  }[octShape];

  const baseFret = mod12(rootPc - TUNINGS.standard.midi[shapeSpec.sLo]);
  const hiFret = baseFret + shapeSpec.deltaFret;

  const dots: FretboardDot[] = useMemo(() => {
    const nm = SHARP_NAMES[rootPc];
    return [
      { s: shapeSpec.sLo, f: baseFret, label: nm, role: 'root', pulse: true },
      { s: shapeSpec.sHi, f: hiFret, label: `${nm}8ª`, role: 'pivot', pulse: true },
    ];
  }, [rootPc, shapeSpec, baseFret, hiFret]);

  const playOctave = () => {
    const m1 = TUNINGS.standard.midi[shapeSpec.sLo] + baseFret;
    const m2 = TUNINGS.standard.midi[shapeSpec.sHi] + hiFret;
    audioEngine.playNote(m1, 0.9, 0.26, '');
    window.setTimeout(() => audioEngine.playNote(m2, 1.0, 0.26, ''), 260);
    window.setTimeout(() => audioEngine.playChord([m1, m2], false), 560);
  };

  return (
    <div className="card" style={{ borderColor: 'var(--border-strong)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <span className="pill pill-emerald"><Compass size={11} /> LABORATÓRIO INTERATIVO: 12 NOTAS, SEMITONS NATURAIS &amp; OITAVAS</span>
        <button type="button" className="btn btn-sm btn-primary" onClick={playOctave}>
          <Volume2 size={13} /> Ouvir Oitava ({SHARP_NAMES[rootPc]})
        </button>
      </div>

      {/* 12-Note Chromatic Strip highlighting E-F and B-C natural half-steps */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 12 }}>
        {SHARP_NAMES.map((nm, pc) => {
          const isNatSemi = pc === 4 || pc === 5 || pc === 11 || pc === 0;
          const isSelected = pc === rootPc;
          return (
            <button
              key={pc}
              type="button"
              className="btn btn-sm mono"
              style={{
                padding: '4px 8px',
                borderColor: isSelected ? 'var(--accent)' : isNatSemi ? 'var(--rose)' : 'var(--border)',
                background: isSelected ? 'var(--accent)' : isNatSemi ? 'color-mix(in srgb, var(--rose) 14%, var(--bg-subtle))' : undefined,
                color: isSelected ? 'var(--accent-text)' : 'var(--text-main)',
                fontWeight: 800,
              }}
              onClick={() => setRootPc(pc as PitchClass)}
            >
              {nm}
            </button>
          );
        })}
        <span style={{ fontSize: 11, color: 'var(--rose)', alignSelf: 'center', marginLeft: 4, fontWeight: 700 }}>
          ★ Semitons Naturais sem sustenido: E–F e B–C
        </span>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        {(['6_4', '5_3', '4_2', '3_1'] as const).map((k) => (
          <button
            key={k}
            type="button"
            className={`btn btn-sm ${octShape === k ? 'btn-emerald' : ''}`}
            onClick={() => setOctShape(k)}
          >
            {k === '6_4' ? '6ª→4ª (+2)' : k === '5_3' ? '5ª→3ª (+2)' : k === '4_2' ? '4ª→2ª (+3 ★)' : '3ª→1ª (+3 ★)'}
          </button>
        ))}
      </div>

      <InteractiveFretboard tuning={TUNINGS.standard} dots={dots} maxFret={15} compact />

      <div className="card-subtle" style={{ marginTop: 10, fontSize: 12 }}>
        <strong style={{ color: 'var(--accent)' }}>{PT_NOTE_LABELS[rootPc]} — {shapeSpec.label}:</strong> {shapeSpec.desc}
      </div>
    </div>
  );
};

// ============================================================================
// MAIN DISPATCHER
// ============================================================================
export const LessonVisualLab: React.FC<{ lessonId: string }> = ({ lessonId }) => {
  switch (lessonId) {
    case 'b1_1':
      return <AnatomyLab />;
    case 'b1_2':
      return <PostureLab />;
    case 'b1_3':
      return <TuningLab />;
    case 'b1_4':
      return <PickLab />;
    case 'b1_5':
      return <TabSymbolsLab />;
    case 'b1_6':
      return <OctaveMapLab />;
    default:
      return <Unit2_3VisualLab lessonId={lessonId} />;
  }
};
