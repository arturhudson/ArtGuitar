// ============================================================================
// ARTGUITAR v4.1 — Solo Composition DNA Engine (Contract #3)
// Generates authentic, playable StudyBeat[] solo formulas across all 12 keys
// for 4 signature guitarists:
//   1. Kiko Loureiro / Angra (Nova Era / Carry On)
//   2. Synyster Gates / A7X (Afterlife / Save Me / Cosmic)
//   3. Eric Johnson (Cliffs of Dover)
//   4. Jeff Beck (Blaze of Glory — ±12¢ vocal micro-bends)
// ============================================================================

import { mod12, spellPitchClass, PT_NOTE_LABELS, type PitchClass } from './notes';
import { TUNINGS } from './tunings';
import type { StudyBeat } from './arpeggioMixer';
import type { TechniqueFamily } from './exerciseSpec';

export type DnaId = 'kiko_angra' | 'synyster_gates' | 'eric_johnson' | 'jeff_beck';

export interface DnaNoteRationale {
  stepIndex: number;
  degree: string;
  rolePt: string;
}

export interface DnaFormula {
  id: string;
  dnaId: DnaId;
  artistName: string;
  referenceTracks: string;
  title: string;
  subTechnique: string;
  rootPc: PitchClass;
  keyLabel: string;
  scaleId: string;
  bpmDefault: number;
  techniqueFamily: TechniqueFamily;
  progressionRoman: string;
  activeChordSymbol: string;
  beats: StudyBeat[];
  whyItWorksPt: string;
  noteRationales: DnaNoteRationale[];
  variationChallengePromptPt: string;
}

export interface DnaSubTechniqueMeta {
  id: string;
  label: string;
}

export interface DnaProfileMeta {
  id: DnaId;
  artistName: string;
  shortLabel: string;
  referenceTracks: string;
  badge: string;
  subTechniques: readonly DnaSubTechniqueMeta[];
}

export const DNA_PROFILES: readonly DnaProfileMeta[] = [
  {
    id: 'kiko_angra',
    artistName: 'Kiko Loureiro / Angra',
    shortLabel: 'Kiko / Angra',
    referenceTracks: 'Nova Era • Carry On',
    badge: 'NEOCLÁSSICO & SWEEP',
    subTechniques: [
      { id: 'sweep_5_6', label: 'Sweep 5–6 Cordas (m / Maj / dim7 / add9)' },
      { id: 'pedal_neoclassico', label: 'Pedal Point Neoclássico' },
      { id: 'sextinas_3nps', label: 'Sextinas 3-NPS (Menor Harmônica / Frígio Dom.)' },
    ],
  },
  {
    id: 'synyster_gates',
    artistName: 'Synyster Gates / A7X',
    shortLabel: 'Synyster Gates',
    referenceTracks: 'Afterlife • Save Me • Cosmic',
    badge: 'DIM7 & GYPSY ENCLOSURE',
    subTechniques: [
      { id: 'dim7_symmetric', label: 'Diminuto Simétrico (3 em 3 casas)' },
      { id: 'enclosures_gypsy', label: 'Enclosures Cromáticos / Gypsy Jazz' },
      { id: 'duetos_3as', label: 'Duetos Harmonizados em 3ªs' },
    ],
  },
  {
    id: 'eric_johnson',
    artistName: 'Eric Johnson',
    shortLabel: 'Eric Johnson',
    referenceTracks: 'Cliffs of Dover',
    badge: 'FIVES & SPREAD TRIADS',
    subTechniques: [
      { id: 'pentatonic_fives', label: 'Pentatônica em Grupos de 5 (Fives)' },
      { id: 'spread_triads', label: 'Spread Triads (Tríades Abertas)' },
      { id: 'string_skip_hybrid', label: 'String Skipping + Palhetada Híbrida' },
    ],
  },
  {
    id: 'jeff_beck',
    artistName: 'Jeff Beck',
    shortLabel: 'Jeff Beck',
    referenceTracks: 'Blaze of Glory',
    badge: 'MICRO-BENDS ±12¢',
    subTechniques: [
      { id: 'micro_bends', label: 'Micro-Bends Vocais (¼T, ½T, 1T, 1½T)' },
      { id: 'pre_bends_release', label: 'Pre-Bends & Release Controlado (±12¢)' },
      { id: 'vocal_dynamics', label: 'Expressão Lírica & Dinâmica Vocal' },
    ],
  },
];

function anchorOnString(strIdx0: number, targetPc: PitchClass, minFret = 3, maxOffset = 10): number {
  const open = TUNINGS.standard.midi[strIdx0];
  const off = mod12(targetPc - (open + minFret));
  let f = minFret + off;
  if (f + maxOffset > 23) {
    f = Math.max(1, f - 12);
  }
  return Math.max(1, Math.min(20, f));
}

function mkBeat(s: number, f: number, dur: StudyBeat['dur'], tech: string): StudyBeat {
  return {
    dur,
    tech,
    notes: [{ s: Math.max(1, Math.min(6, s)), f: Math.max(0, Math.min(24, Math.round(f))) }],
  };
}

function noteAt(pcOffset: number, rootPc: PitchClass, flat = false): string {
  return spellPitchClass(mod12(rootPc + pcOffset), flat);
}

function normalizeDnaId(raw: string): DnaId {
  const low = String(raw || '').toLowerCase();
  if (low.includes('synyster') || low.includes('a7x') || low.includes('gates')) return 'synyster_gates';
  if (low.includes('eric') || low.includes('johnson') || low.includes('cliffs')) return 'eric_johnson';
  if (low.includes('jeff') || low.includes('beck') || low.includes('blaze')) return 'jeff_beck';
  if (low.includes('kiko') || low.includes('angra') || low.includes('nova')) return 'kiko_angra';
  return 'kiko_angra';
}

export function generateDnaFormula(
  dnaIdRaw: string,
  rootPcInput: PitchClass,
  subTechniqueId?: string
): DnaFormula {
  const dnaId = normalizeDnaId(dnaIdRaw);
  const rootPc = mod12(Number.isFinite(rootPcInput) ? rootPcInput : 0);
  const flatMinor = [0, 3, 5, 7, 10].includes(rootPc);
  const flatMajor = [1, 3, 5, 8, 10].includes(rootPc);
  const Rm = spellPitchClass(rootPc, flatMinor);
  const R = spellPitchClass(rootPc, flatMajor);
  const ptShort = PT_NOTE_LABELS[rootPc].split(' ')[0];
  const altKeyName = spellPitchClass(mod12(rootPc + 5), true);

  // =========================================================================
  // 1. DNA KIKO LOUREIRO / ANGRA (Nova Era / Carry On)
  // =========================================================================
  if (dnaId === 'kiko_angra') {
    const vDom = noteAt(7, rootPc, false);
    const bVI = noteAt(8, rootPc, true);
    const bVII = noteAt(10, rootPc, true);
    const maj7 = noteAt(11, rootPc, false);
    const min3 = noteAt(3, rootPc, flatMinor);
    const perf5 = noteAt(7, rootPc, flatMinor);

    const sub = subTechniqueId || 'sweep_5_6';
    const fA = anchorOnString(4, rootPc, 2, 7); // root on 5th string (A)
    const fE1 = anchorOnString(0, rootPc, 3, 9); // root on 1st string (e)

    let beats: StudyBeat[];
    let subLabel: string;
    let bpmDefault = 132;
    let techFam: TechniqueFamily = 'sweep_arpeggio';
    let whyItWorksPt: string;
    let rationales: DnaNoteRationale[];

    if (sub === 'pedal_neoclassico') {
      subLabel = 'Pedal Point Neoclássico (Menor Harmônica & Frígio Dominante)';
      techFam = 'alternate_picking';
      bpmDefault = 136;
      // Pedal on string 1 root (fE1) alternating descending Harmonic Minor scalar degrees
      beats = [
        mkBeat(1, fE1, '16', '↓'),
        mkBeat(1, fE1 + 7, '16', '↑'),
        mkBeat(1, fE1, '16', '↓'),
        mkBeat(1, fE1 + 5, '16', '↑'),
        mkBeat(1, fE1, '16', '↓'),
        mkBeat(1, fE1 + 3, '16', '↑'),
        mkBeat(1, fE1, '16', '↓'),
        mkBeat(1, fE1 + 2, '16', '↑'),
        mkBeat(1, fE1 - 1, '16', '↓'),
        mkBeat(1, fE1 + 3, '16', '↑'),
        mkBeat(1, fE1 - 1, '16', '↓'),
        mkBeat(1, fE1, '4', '~'),
      ];
      whyItWorksPt = `Sobre ${Rm}m → ${bVI} → ${bVII} → ${vDom}7 (i – bVI – bVII – V7), o pedal constante na tônica ${Rm} cria eixo gravitacional enquanto os graus superiores descem por ${Rm} Menor Harmônica e mudam para a sensível ${maj7} no acorde dominante ${vDom}7 (Frígio Dominante).`;
      rationales = [
        { stepIndex: 0, degree: '1', rolePt: `Pedal fixo na tônica ${Rm} estabilizando a frase em alta velocidade.` },
        { stepIndex: 1, degree: '5', rolePt: `5ª justa (${perf5}) amplia o alcance melódico sobre ${Rm}m.` },
        { stepIndex: 5, degree: 'b3', rolePt: `3ª menor (${min3}) reafirma a tríade menor antes da troca.` },
        { stepIndex: 8, degree: '7M', rolePt: `Sensível ${maj7} (3ª maior de ${vDom}7) cria tensão neoclássica que resolve em ${Rm}.` },
      ];
    } else if (sub === 'sextinas_3nps') {
      subLabel = 'Sextinas 3-NPS em Menor Harmônica / Frígio Dominante';
      techFam = 'alternate_picking';
      bpmDefault = 128;
      const f6 = anchorOnString(5, rootPc, 2, 7);
      beats = [
        mkBeat(6, f6, '16', '↓'),
        mkBeat(6, f6 + 2, '16', '↑'),
        mkBeat(6, f6 + 3, '16', '↓'),
        mkBeat(5, f6, '16', '↑'),
        mkBeat(5, f6 + 2, '16', '↓'),
        mkBeat(5, f6 + 3, '16', '↑'),
        mkBeat(4, f6 + 1, '16', '↓'),
        mkBeat(4, f6 + 2, '16', '↑'),
        mkBeat(4, f6 + 4, '16', '↓'),
        mkBeat(3, f6 + 2, '16', '↑'),
        mkBeat(3, f6 + 4, '16', '↓'),
        mkBeat(2, f6 + 3, '4', '~'),
      ];
      whyItWorksPt = `Sextinas 3-NPS (3 notas por corda) eliminam saltos irregulares da palheta sobre i – bVI – bVII – V7. A passagem pela 7ª maior (${maj7}) e b6 (${bVI}) conecta diretamente ${Rm} Menor Harmônica com ${vDom} Frígio Dominante no estilo Nova Era / Carry On.`;
      rationales = [
        { stepIndex: 0, degree: '1', rolePt: `Tônica ${Rm} ancora o primeiro pulso da sextina na 6ª corda.` },
        { stepIndex: 4, degree: '5', rolePt: `5ª justa (${perf5}) mantém simetria 3-NPS sem quebra de direção.` },
        { stepIndex: 6, degree: '7M', rolePt: `Sensível harmônica (${maj7}) prepara a cadência dominante ${vDom}7.` },
        { stepIndex: 11, degree: 'b3', rolePt: `Pouso expressivo na 3ª menor (${min3}) com vibrato cantável.` },
      ];
    } else {
      subLabel = 'Sweep Picking 5–6 Cordas (m / Maj / dim7 / add9) + Resolução V7';
      techFam = 'sweep_arpeggio';
      bpmDefault = 126;
      // 5-string Sweep Em/Am/Dm shape (s5 root fA -> s4 fA+2 -> s3 fA+2 -> s2 fA+1 -> s1 fA -> s1 fA+3 -> ... -> s1 fA-1 (V7 leading tone) -> s1 fA)
      beats = [
        mkBeat(5, fA, '16', 'sw↓'),
        mkBeat(4, fA + 2, '16', 'sw↓'),
        mkBeat(3, fA + 2, '16', 'sw↓'),
        mkBeat(2, fA + 1, '16', 'sw↓'),
        mkBeat(1, fA, '16', 'sw↓'),
        mkBeat(1, fA + 3, '16', 'p'),
        mkBeat(1, fA, '16', 'sw↑'),
        mkBeat(2, fA + 1, '16', 'sw↑'),
        mkBeat(3, fA + 2, '16', 'sw↑'),
        mkBeat(2, fA + 2, '16', 'add9'),
        mkBeat(1, fA - 1, '16', '↑'),
        mkBeat(1, fA, '4', '~'),
      ];
      whyItWorksPt = `Por que funciona sobre o acorde (${Rm}m → ${bVI} → ${bVII} → ${vDom}7): o sweep em 5 cordas desenha cada nota estrutural da tríade menor (1–5–1–b3–5–b7/1) em movimento econômico único e adiciona a 9ª (add9) e a sensível ${maj7} (3ª de ${vDom}7) no ápice, como nos solos de Angra — Nova Era e Carry On.`;
      rationales = [
        { stepIndex: 0, degree: '1', rolePt: `Tônica ${Rm} na 5ª corda inicia a varredura descendente (down-sweep).` },
        { stepIndex: 3, degree: 'b3', rolePt: `3ª menor (${min3}) na 2ª corda define a cor menor da tríade.` },
        { stepIndex: 5, degree: '5/add9', rolePt: `Pull-off no topo arremata o sweep e injeta brilho add9 melódico.` },
        { stepIndex: 10, degree: '7M', rolePt: `Sensível ${maj7} sobre ${vDom}7 (Frígio Dominante) puxa com magnetismo para ${Rm}.` },
      ];
    }

    return {
      id: `kiko_${sub}_${rootPc}`,
      dnaId: 'kiko_angra',
      artistName: 'Kiko Loureiro / Angra',
      referenceTracks: 'Nova Era • Carry On',
      title: `DNA Kiko / Angra — ${sub === 'sweep_5_6' ? 'Sweep 5 Cordas + Resolução Neoclássica' : sub === 'pedal_neoclassico' ? 'Pedal Point em Menor Harmônica' : 'Sextinas 3-NPS Frígio Dominante'} (${Rm}m)`,
      subTechnique: subLabel,
      rootPc,
      keyLabel: `${Rm} Menor (${ptShort})`,
      scaleId: 'harmonic_min',
      bpmDefault,
      techniqueFamily: techFam,
      progressionRoman: `i (${Rm}m) – bVI (${bVI}) – bVII (${bVII}) – V7 (${vDom}7)`,
      activeChordSymbol: `${Rm}m → ${vDom}7`,
      beats,
      whyItWorksPt,
      noteRationales: rationales,
      variationChallengePromptPt: `Desafio prático: Crie 2 variações suas em outro tom (ex.: ${altKeyName}m): (1) alterne a inversão entre tríade m, Maj, dim7 e add9 no acorde ${vDom}7; (2) desloque o pico da sextina 1 oitava acima mantendo a limpeza sob alto ganho.`,
    };
  }

  // =========================================================================
  // 2. DNA SYNYSTER GATES (Afterlife / Save Me / Cosmic)
  // =========================================================================
  if (dnaId === 'synyster_gates') {
    const vDom = noteAt(7, rootPc, false);
    const bVI = noteAt(8, rootPc, true);
    const min3 = noteAt(3, rootPc, flatMinor);
    const perf5 = noteAt(7, rootPc, flatMinor);
    const maj7 = noteAt(11, rootPc, false);
    const sub = subTechniqueId || 'dim7_symmetric';

    let beats: StudyBeat[];
    let subLabel: string;
    let bpmDefault = 134;
    let techFam: TechniqueFamily = 'sweep_arpeggio';
    let whyItWorksPt: string;
    let rationales: DnaNoteRationale[];

    if (sub === 'enclosures_gypsy') {
      subLabel = 'Enclosures Cromáticos & Gypsy Jazz (Alvo em 3ª e 5ª)';
      techFam = 'enclosures';
      bpmDefault = 118;
      // Target b3 on string 2 (f3+1 -> enclosure +1 / -1 around target), then target 5 on string 1
      const targetB3 = anchorOnString(1, mod12(rootPc + 3), 3, 8);
      const target5 = anchorOnString(0, mod12(rootPc + 7), 3, 8);
      beats = [
        mkBeat(2, targetB3 + 2, '16', '↓'),
        mkBeat(2, targetB3 - 1, '16', '↑'),
        mkBeat(2, targetB3, '8', '~'),
        mkBeat(1, target5 + 1, '16', '↓'),
        mkBeat(1, target5 - 1, '16', '↑'),
        mkBeat(1, target5, '8', '↓'),
        mkBeat(1, target5 + 4, '16', 'h'),
        mkBeat(1, target5 + 3, '16', 'p'),
        mkBeat(1, target5, '8', '~'),
        mkBeat(2, targetB3 - 2, '4', '~'),
      ];
      whyItWorksPt = `Por que funciona sobre o acorde (${Rm}m → ${vDom}7(b9)): cada enclosure cerca a nota-alvo do acorde (${min3} e ${perf5}) por ½ tom acima e abaixo, criando tensão Gypsy Jazz/Bebop que explode em consonância no tempo forte — assinatura de Save Me e Beast and the Harlot.`;
      rationales = [
        { stepIndex: 0, degree: '4', rolePt: `Aproximação diatônica acima do alvo (${min3}).` },
        { stepIndex: 1, degree: '2', rolePt: `Bordadura inferior antes do pouso magnético na 3ª menor (${min3}).` },
        { stepIndex: 2, degree: 'b3', rolePt: `Alvo resolvido na 3ª menor (${min3}) de ${Rm}m.` },
        { stepIndex: 5, degree: '5', rolePt: `Alvo na 5ª justa (${perf5}) cercado cromáticamente (+1 / -1).` },
      ];
    } else if (sub === 'duetos_3as') {
      subLabel = 'Duetos Harmonizados em 3ªs (Avenged Sevenfold)';
      techFam = 'alternate_picking';
      bpmDefault = 122;
      const gF = anchorOnString(2, rootPc, 2, 10);
      beats = [
        mkBeat(2, gF + 2, '8', '↓'),
        mkBeat(2, gF + 4, '8', '↑'),
        mkBeat(2, gF + 5, '8', '↓'),
        mkBeat(1, gF + 2, '8', '↑'),
        mkBeat(1, gF + 3, '8', '↓'),
        mkBeat(1, gF + 6, '8', '↑'),
        mkBeat(1, gF + 7, '8', '↓'),
        mkBeat(1, gF + 6, '4', '~'),
      ];
      whyItWorksPt = `Por que funciona sobre o acorde (${Rm}m – ${bVI} – ${vDom}7): a melodia guia traça a 3ª, 4ª, 5ª e b6/7M de ${Rm} Menor Harmônica; dobrar uma segunda guitarra em 3ªs diatônicas acima gera o som épico orquestral clássico do A7X (Afterlife / Bat Country).`;
      rationales = [
        { stepIndex: 0, degree: '5', rolePt: `Início cantável na 5ª justa (${perf5}) pronto para harmonia em 3ª acima.` },
        { stepIndex: 3, degree: 'b6', rolePt: `Passagem pela 6ª menor (${bVI}) acompanha o acorde bVI.` },
        { stepIndex: 5, degree: '7M', rolePt: `Sensível ${maj7} gera fricção dramática sobre ${vDom}7.` },
        { stepIndex: 6, degree: '1', rolePt: `Resolução conjunta na oitava da tônica ${Rm}.` },
      ];
    } else {
      subLabel = 'Arpejo Diminuto Simétrico (dim7) deslocado de 3 em 3 casas';
      techFam = 'sweep_arpeggio';
      bpmDefault = 136;
      const dStart = anchorOnString(2, mod12(rootPc + 11), 2, 9); // 7M / V7 leading dim7 root on G string
      beats = [
        mkBeat(3, dStart, '16', 'sw↓'),
        mkBeat(2, dStart + 1, '16', 'sw↓'),
        mkBeat(1, dStart, '16', 'sw↓'),
        mkBeat(1, dStart + 3, '16', 'h'),
        mkBeat(1, dStart + 6, '16', 'sl↑'),
        mkBeat(2, dStart + 4, '16', 'sw↑'),
        mkBeat(3, dStart + 3, '16', 'sw↑'),
        mkBeat(1, dStart + 9, '16', '↓'),
        mkBeat(1, dStart + 6, '16', 'p'),
        mkBeat(1, dStart + 3, '16', '↑'),
        mkBeat(1, dStart + 4, '4', '~'),
      ];
      whyItWorksPt = `Por que funciona sobre o acorde (${vDom}7b9 → ${Rm}m): qualquer acorde dim7 é simétrico (terças menores empilhadas: 3–3–3–3 semitons). Deslocar o mesmo shape de 3 em 3 casas cobre instantaneamente a 3ª (${maj7}), 5ª, b7 e b9 do acorde dominante ${vDom}7(b9), preparando o pouso dramático em ${Rm}m — marca registrada de Afterlife e Save Me.`;
      rationales = [
        { stepIndex: 0, degree: '7M/3(V)', rolePt: `Começa na sensível ${maj7} (3ª de ${vDom}7), gerando tensão dominante imediata.` },
        { stepIndex: 3, degree: 'b2/b9(V)', rolePt: `Salto de 3 casas (+3 semitons) revela a b9 simétrica do acorde ${vDom}7b9.` },
        { stepIndex: 7, degree: 'b6', rolePt: `Terceira transposição simétrica (+9 casas) estende o arpejo no agudo.` },
        { stepIndex: 10, degree: '1', rolePt: `Resolução meio-tom acima para a tônica ${Rm} com vibrato.` },
      ];
    }

    return {
      id: `synyster_${sub}_${rootPc}`,
      dnaId: 'synyster_gates',
      artistName: 'Synyster Gates / Avenged Sevenfold',
      referenceTracks: 'Afterlife • Save Me • Cosmic',
      title: `DNA Synyster Gates — ${sub === 'dim7_symmetric' ? 'Dim7 Simétrico 3 em 3 Casas' : sub === 'enclosures_gypsy' ? 'Enclosures Gypsy Jazz' : 'Duetos em 3ªs'} (${Rm}m)`,
      subTechnique: subLabel,
      rootPc,
      keyLabel: `${Rm} Menor (${ptShort})`,
      scaleId: 'dim_hw',
      bpmDefault,
      techniqueFamily: techFam,
      progressionRoman: `i (${Rm}m) – bVI (${bVI}) – V7b9 (${vDom}7b9) – i (${Rm}m)`,
      activeChordSymbol: `${vDom}7(b9) → ${Rm}m`,
      beats,
      whyItWorksPt,
      noteRationales: rationales,
      variationChallengePromptPt: `Desafio prático: Crie 2 variações suas em outro tom (ex.: ${altKeyName}m): (1) inverta o sentido do dim7 para descer de 3 em 3 casas até a 3ª do acorde i; (2) adicione um enclosure cromático duplo antes da nota final.`,
    };
  }

  // =========================================================================
  // 3. DNA ERIC JOHNSON (Cliffs of Dover)
  // =========================================================================
  if (dnaId === 'eric_johnson') {
    const sub = subTechniqueId || 'pentatonic_fives';
    const IV = noteAt(5, rootPc, flatMajor);
    const V = noteAt(7, rootPc, false);
    const M3 = noteAt(4, rootPc, false);
    const M6 = noteAt(9, rootPc, false);
    const P5 = noteAt(7, rootPc, false);

    // Relative minor pentatonic / Major pentatonic box position
    const fTop = anchorOnString(0, rootPc, 2, 7); // Major pentatonic box root on high E (e.g. G=3)
    const fG = anchorOnString(2, mod12(rootPc + 7), 3, 9); // 5th on G string

    let beats: StudyBeat[];
    let subLabel: string;
    let bpmDefault = 138;
    let techFam: TechniqueFamily = 'hybrid_picking';
    let whyItWorksPt: string;
    let rationales: DnaNoteRationale[];

    if (sub === 'spread_triads') {
      subLabel = 'Spread Triads (Tríades Abertas 1 – 5 – 3 com Salto de Corda)';
      techFam = 'hybrid_picking';
      bpmDefault = 118;
      const fBase = anchorOnString(3, rootPc, 2, 7); // root on D string (s4)
      // Open triad: s4 root (1), s2 +2/+3? Let's compute exact open triad pitches via standard tuning!
      // s4=D3(50), s3=G3(55), s2=B3(59), s1=e4(64)
      const f5_s3 = fBase + 2; // 5th on G string (same visual +2 as D->G fourth = +5, so P5 on s3 is rootFret + 2!)
      const f3_s1 = Math.max(0, Math.min(24, fBase + 1)); // Wait: s4 root = 50+fBase; s1 M3 = 64 + f1 => (64+f1)-(50+fBase) = 14 + (f1 - fBase) ≡ 4 (mod 12) => f1 - fBase = 2!
      const f5_s2 = fBase + 3; // Wait: s2=59, s4=50 -> 9 semitones. 5th (+7) => f2 = fBase - 2 or +10
      beats = [
        mkBeat(4, fBase, '8', '↓'),
        mkBeat(3, fBase + 2, '8', '↑'),
        mkBeat(1, fBase + 2, '8', 'hyb'),
        mkBeat(3, fBase + 2, '8', '↓'),
        mkBeat(4, fBase, '8', '↑'),
        mkBeat(4, fBase + 5, '8', '↓'),
        mkBeat(3, fBase + 7, '8', '↑'),
        mkBeat(1, fBase + 7, '4', 'hyb~'),
      ];
      void f5_s3;
      void f3_s1;
      void f5_s2;
      whyItWorksPt = `Por que funciona sobre o acorde (${R}Maj7 → ${IV} → ${V}): em uma Spread Triad (1–5–3 em oitava aberta), a 3ª Maior (${M3}) fica isolada na corda aguda com timbre cristalino semelhante a piano/violino, enquanto a palhetada híbrida garante articulação estalada e zero embolamento.`;
      rationales = [
        { stepIndex: 0, degree: '1', rolePt: `Tônica ${R} na 4ª corda cria base quente e definida.` },
        { stepIndex: 1, degree: '5', rolePt: `5ª justa (${P5}) na 3ª corda abre espaço acústico amplo.` },
        { stepIndex: 2, degree: '3 (oitava)', rolePt: `3ª Maior (${M3}) beliscada com dedo médio (palhetada híbrida) salta uma corda e brilha como em Cliffs of Dover.` },
        { stepIndex: 7, degree: '3/IV', rolePt: `Desloca o mesmo shape para o IV grau (${IV}), mantendo condução melódica aberta.` },
      ];
    } else if (sub === 'string_skip_hybrid') {
      subLabel = 'String Skipping + Palhetada Híbrida (Cascatas Pentatônicas)';
      techFam = 'hybrid_picking';
      bpmDefault = 128;
      beats = [
        mkBeat(3, fG, '16', '↓'),
        mkBeat(1, fG + 2, '16', 'hyb'),
        mkBeat(2, fG + 2, '16', '↓'),
        mkBeat(1, fG + 4, '16', 'hyb'),
        mkBeat(3, fG + 2, '16', '↓'),
        mkBeat(1, fG + 2, '16', 'hyb'),
        mkBeat(4, fG + 2, '16', '↓'),
        mkBeat(2, fG + 2, '16', 'hyb'),
        mkBeat(3, fG, '8', '↓'),
        mkBeat(1, fG + 2, '4', 'hyb~'),
      ];
      whyItWorksPt = `Por que funciona sobre o acorde (${R} → ${IV} → ${V}): saltar a 2ª corda com a palheta na 3ª/4ª cordas e o dedo médio (m) na 1ª corda substitui arpejos comuns por intervalos largos de 6ªs e oitavas pentatônicas com efeito "koto/harpa" típico de Eric Johnson.`;
      rationales = [
        { stepIndex: 0, degree: '5', rolePt: `5ª (${P5}) na corda G atacada com palheta firme.` },
        { stepIndex: 1, degree: '3', rolePt: `Salto direto para corda e-aguda com dedo médio (hyb) evita movimento cruzado excessivo.` },
        { stepIndex: 3, degree: '5', rolePt: `Abertura intervalar larga cria efeito cascata característico.` },
        { stepIndex: 9, degree: '1/3', rolePt: `Nota final com vibrato limpo sustentando a tríade de ${R}.` },
      ];
    } else {
      subLabel = 'Pentatônica em Grupos de 5 (Fives) + Palhetada Híbrida';
      techFam = 'hybrid_picking';
      bpmDefault = 136;
      // Exact groups of 5 cascading downward through Major Pentatonic box: (5 + 5 + 4/res)
      beats = [
        mkBeat(1, fTop, '16', '↓'),
        mkBeat(2, fTop + 2, '16', 'hyb'),
        mkBeat(1, fTop, '16', '↑'),
        mkBeat(2, fTop + 2, '16', 'p'),
        mkBeat(2, fTop, '16', '↓'),
        // Second 5-note cascade
        mkBeat(2, fTop + 2, '16', '↓'),
        mkBeat(3, fTop + 2, '16', 'hyb'),
        mkBeat(2, fTop, '16', '↑'),
        mkBeat(3, fTop + 2, '16', '↓'),
        mkBeat(3, fTop, '16', 'p'),
        // Resolution into root/6th
        mkBeat(4, fTop + 2, '8', '↓'),
        mkBeat(3, fTop, '4', '~'),
      ];
      whyItWorksPt = `Por que funciona sobre o acorde (${R} – ${IV} – ${V} – ${R}): agrupar 5 notas por bloco dentro de semicolcheias (polirritmia 5:4) faz os acentos da Pentatônica Maior (${R}–${noteAt(2, rootPc)}–${M3}–${P5}–${M6}) mudarem de posição no compasso a cada repetição, criando a fluidez líquida de Cliffs of Dover.`;
      rationales = [
        { stepIndex: 0, degree: '1', rolePt: `Início do 1º grupo de 5 na tônica ${R} (acentuação no tempo 1).` },
        { stepIndex: 1, degree: '6', rolePt: `6ª Maior (${M6}) puxada com palhetada híbrida destaca a cor doce da Pentatônica Maior.` },
        { stepIndex: 5, degree: '6', rolePt: `O 2º grupo de 5 começa na 2ª semicolcheia do tempo 2 (efeito deslocado!).` },
        { stepIndex: 11, degree: '5', rolePt: `Pouso estável na 5ª justa (${P5}) de ${R}.` },
      ];
    }

    return {
      id: `ej_${sub}_${rootPc}`,
      dnaId: 'eric_johnson',
      artistName: 'Eric Johnson',
      referenceTracks: 'Cliffs of Dover • Manhattan',
      title: `DNA Eric Johnson — ${sub === 'pentatonic_fives' ? 'Pentatônica Fives (Grupos de 5)' : sub === 'spread_triads' ? 'Spread Triads & Híbrida' : 'String Skipping Híbrido'} (${R})`,
      subTechnique: subLabel,
      rootPc,
      keyLabel: `${R} Maior (${ptShort})`,
      scaleId: 'penta_major',
      bpmDefault,
      techniqueFamily: techFam,
      progressionRoman: `I (${R}) – IV (${IV}) – V (${V}) – I (${R})`,
      activeChordSymbol: `${R} → ${IV}`,
      beats,
      whyItWorksPt,
      noteRationales: rationales,
      variationChallengePromptPt: `Desafio prático: Crie 2 variações suas em outro tom (ex.: ${altKeyName} Maior): (1) converta a cascata descendente de Fives em sequência ascendente; (2) troque os 2 últimos ataques por uma Spread Triad 1–5–3 com salto de corda.`,
    };
  }

  // =========================================================================
  // 4. DNA JEFF BECK (Blaze of Glory — Vocal Micro-Bends ±12¢)
  // =========================================================================
  const sub = subTechniqueId || 'micro_bends';
  const b3 = noteAt(3, rootPc, flatMinor);
  const IV7 = noteAt(5, rootPc, flatMinor);
  const bVI = noteAt(8, rootPc, true);
  const v7 = noteAt(7, rootPc, false);
  const fB = anchorOnString(1, rootPc, 4, 9); // B string root target for vocal bends
  const fG = anchorOnString(2, mod12(rootPc + 7), 4, 9);

  let beats: StudyBeat[];
  let subLabel: string;
  let bpmDefault = 88;
  let whyItWorksPt: string;
  let rationales: DnaNoteRationale[];

  if (sub === 'pre_bends_release') {
    subLabel = 'Pre-Bends Silenciosos + Release Gradual (Precisão ±12¢)';
    bpmDefault = 82;
    beats = [
      mkBeat(2, fB - 2, '4', 'pb(1T)'),
      mkBeat(2, fB, '8', 'rel↓'),
      mkBeat(2, fB - 2, '4', '~'),
      mkBeat(3, fG - 1, '4', 'pb(½T)'),
      mkBeat(3, fG, '8', 'rel↓'),
      mkBeat(2, fB - 2, '8', 'b(¼T)'),
      mkBeat(2, fB, '4', '~'),
      mkBeat(2, fB + 3, '2', 'b(1½T)'),
    ];
    whyItWorksPt = `Por que funciona sobre o acorde (${Rm}m7 → ${IV7}7): levantar a corda ANTES de palhetar (pre-bend) e soltar até a nota-alvo (${Rm} e ${b3}) imita uma cantora descendo o pitch em porta-voz — exige afinação cirúrgica dentro de ±12¢ para soar vocal e não desafinado.`;
    rationales = [
      { stepIndex: 0, degree: '1 (pb 1T)', rolePt: `Pre-bend de 1 Tom em silêncio atingindo ${Rm} dentro da zona ±12¢.` },
      { stepIndex: 1, degree: 'b7 (rel)', rolePt: `Soltura lenta e chorosa para a b7 de ${Rm}m7.` },
      { stepIndex: 3, degree: '5 (pb ½T)', rolePt: `Pre-bend de ½ Tom resolvendo na 5ª justa.` },
      { stepIndex: 7, degree: 'b3→4 (1½T)', rolePt: `Bend expressivo de 1½ Tom sustentado com vibrato largo.` },
    ];
  } else if (sub === 'vocal_dynamics') {
    subLabel = 'Expressão Lírica sem Palheta (Swell + Slides + ¼T)';
    bpmDefault = 84;
    beats = [
      mkBeat(3, fG, '4', 'sw↓'),
      mkBeat(2, fB, '4', 'b(¼T)'),
      mkBeat(2, fB + 3, '8', 'sl/'),
      mkBeat(2, fB + 5, '4', 'b(1T)'),
      mkBeat(2, fB + 3, '8', 'rel'),
      mkBeat(2, fB, '4', 'b(½T)'),
      mkBeat(3, fG + 2, '4', '¼T~'),
      mkBeat(2, fB, '2', '~'),
    ];
    whyItWorksPt = `Por que funciona sobre o acorde (${Rm}m7 – ${bVI} – ${v7}7): combinar ataque macio com o polegar, slides contínuos e micro-bends de ¼T sobre a 3ª menor (${b3}) cria microtonalidade blues/vocal impossível em teclados, característica de Blaze of Glory.`;
    rationales = [
      { stepIndex: 0, degree: '5', rolePt: `Ataque suave (volume swell) entrando na 5ª sem estalo de palheta.` },
      { stepIndex: 1, degree: '1 (¼T)', rolePt: `Micro-oscilação de ¼T dá respiração humana à tônica ${Rm}.` },
      { stepIndex: 3, degree: '4→5 (1T)', rolePt: `Bend de 1 Tom alcança o clímax melódico da frase.` },
      { stepIndex: 7, degree: '1', rolePt: `Repouso cantabile com vibrato vocal calibrado (±12¢).` },
    ];
  } else {
    subLabel = 'Micro-Bends Vocais (¼T, ½T, 1T, 1½T) + Pre-Bends (±12¢)';
    bpmDefault = 88;
    beats = [
      mkBeat(2, fB + 3, '8', 'b(¼T)'),
      mkBeat(2, fB, '4', '~'),
      mkBeat(2, fB + 1, '8', 'b(½T)'),
      mkBeat(2, fB + 3, '4', 'b(1T)'),
      mkBeat(2, fB + 3, '8', 'rel'),
      mkBeat(1, fB, '4', 'b(1½T)'),
      mkBeat(2, fB, '8', 'pb(1T)'),
      mkBeat(2, fB, '2', '~'),
    ];
    whyItWorksPt = `Por que funciona sobre o acorde (${Rm}m7 → ${IV7}7 → ${v7}7): cada bend mira uma nota estrutural exata — ¼T tensiona a 3ª menor (${b3}) como lamento Blues; ½T conecta 2→b3; 1T atinge a 4ª/5ª e 1½T alcança a 7ª sem mudar de casa! Conectado diretamente ao medidor ±12¢ para precisão absoluta (DNA Jeff Beck — Blaze of Glory).`;
    rationales = [
      { stepIndex: 0, degree: 'b3 (¼T)', rolePt: `Micro-bend de ¼ Tom (~+50 cents) na 3ª menor (${b3}) — assinatura vocal Blues/Beck.` },
      { stepIndex: 2, degree: 'b2/3 (½T)', rolePt: `Bend de ½ Tom cravado dentro de ±12¢ conectando grau de tensão ao alvo.` },
      { stepIndex: 3, degree: 'b3→4 (1T)', rolePt: `Bend completo de 1 Tom com sustentação cantabile.` },
      { stepIndex: 5, degree: '5→b7 (1½T)', rolePt: `Bend dramático de 1½ Tom seguido de pre-bend + resolução na tônica ${Rm}.` },
    ];
  }

  return {
    id: `jeff_beck_${sub}_${rootPc}`,
    dnaId: 'jeff_beck',
    artistName: 'Jeff Beck',
    referenceTracks: 'Blaze of Glory • Cause We’ve Ended As Lovers',
    title: `DNA Jeff Beck — Expressão Vocal & Micro-Bends ±12¢ (${Rm}m)`,
    subTechnique: subLabel,
    rootPc,
    keyLabel: `${Rm} Menor / Dórico (${ptShort})`,
    scaleId: 'blues_minor',
    bpmDefault,
    techniqueFamily: 'bends_vibrato',
    progressionRoman: `i7 (${Rm}m7) – IV7 (${IV7}7) – bVI (${bVI}) – V7 (${v7}7)`,
    activeChordSymbol: `${Rm}m7 → ${IV7}7`,
    beats,
    whyItWorksPt,
    noteRationales: rationales,
    variationChallengePromptPt: `Desafio prático: Crie 2 variações suas em outro tom (ex.: ${altKeyName}m): (1) mantenha todos os bends (¼T, ½T, 1T, 1½T) dentro de ±12¢ no medidor; (2) inverta o último motivo começando por um pre-bend de 1 Tom em corda G.`,
  };
}
