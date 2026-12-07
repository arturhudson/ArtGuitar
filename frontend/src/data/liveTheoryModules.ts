// ============================================================================
// ARTGUITAR v4.0 — Phase 3: Live 12-Key 4-Layer Conservatory Theory Modules
// Changing `rootPc` (0..11) dynamically transposes ALL notes, clickable Harmonic
// Field chords, A vs. B audio comparisons, 4-style applications, fretboard dots,
// applied StudyBeat[] etudes, II-V-I Guide-Tone chains & Quiz questions!
//   1. greek_modes         — Modos Gregos, Notas-Chave & Avoid Notes
//   2. deep_blues          — Blues Profundo, Hibridização b3→3 + 6ª, Substitutos & Turnarounds
//   3. harmonic_symmetric  — Menor Harmônica, Frígio Dominante & Escalas Simétricas
//   4. melodic_minor       — Menor Melódica, Lídio Dominante, Lócrio #2 & Alterada
//   5. ii_v_i_guide_tones  — Cadência II–V–I, Voice Leading (3ª↔7ª) & SubV7
//   6. rhythm_polyrhythm   — Rítmica Avançada, Compassos Ímpares (5/4, 7/8) & Polirritmia
// ============================================================================

import { mod12, spellPitchClass, PT_NOTE_LABELS, type PitchClass } from '../theory/notes';
import { formatChordSymbol } from '../theory/voicings';
import { TUNINGS, type StudyBeat, type TechniqueFamily } from '../theory';

export type LiveTheoryModuleId =
  | 'foundations_intervals'
  | 'greek_modes'
  | 'triads_spread_caged'
  | 'modal_interchange_sec_dom'
  | 'deep_blues'
  | 'pentatonic_superimposition'
  | 'harmonic_symmetric'
  | 'melodic_minor'
  | 'ii_v_i_guide_tones'
  | 'jazz_251_drop23'
  | 'country_hybrid_doublestops'
  | 'rhythm_polyrhythm';

export interface LiveTheoryModuleMeta {
  id: LiveTheoryModuleId;
  order: number;
  shortLabel: string;
  badge: string;
  stageCode: string;
}

export const LIVE_THEORY_MODULE_LIST: readonly LiveTheoryModuleMeta[] = [
  { id: 'foundations_intervals',      order: 1,  shortLabel: '1. Intervalos, Escalas & Campo',     badge: 'S01 • FUNDAÇÃO MUSICAL',     stageCode: 'S01' },
  { id: 'greek_modes',                order: 2,  shortLabel: '2. Modos Gregos & Brilho',           badge: 'S05 • MODOS & BRILHO',       stageCode: 'S05' },
  { id: 'triads_spread_caged',        order: 3,  shortLabel: '3. Tríades & Spread CAGED',          badge: 'S04 • TRÍADES ABERTAS',      stageCode: 'S04' },
  { id: 'modal_interchange_sec_dom',  order: 4,  shortLabel: '4. Empréstimo Modal & Dom. Sec.',    badge: 'S05 • HARMONIA MODERNA',     stageCode: 'S05' },
  { id: 'deep_blues',                 order: 5,  shortLabel: '5. Blues Profundo & Híbrido',        badge: 'S07 • BLUES & TURNAROUND',   stageCode: 'S07' },
  { id: 'pentatonic_superimposition', order: 6,  shortLabel: '6. Superposição Pentatônica',        badge: 'S07 • INSIDE & OUTSIDE',     stageCode: 'S07' },
  { id: 'harmonic_symmetric',         order: 7,  shortLabel: '7. Menor Harmônica & Simétricas',    badge: 'S06 • METAL & SIMÉTRICAS',   stageCode: 'S06' },
  { id: 'melodic_minor',              order: 8,  shortLabel: '8. Menor Melódica & 7alt',           badge: 'S08 • JAZZ MINOR & 7ALT',    stageCode: 'S08' },
  { id: 'ii_v_i_guide_tones',         order: 9,  shortLabel: '9. II–V–I, Notas-Guia & Bebop',      badge: 'S08 • VOICE LEADING',        stageCode: 'S08' },
  { id: 'jazz_251_drop23',            order: 10, shortLabel: '10. Jazz ii–V–I & Drop 2/3',         badge: 'S08 • VOICINGS DROP 2 & 3',  stageCode: 'S08' },
  { id: 'country_hybrid_doublestops', order: 11, shortLabel: '11. Country Hybrid & Double-Stops',  badge: 'S09 • HYBRID & DOUBLE-STOP', stageCode: 'S09' },
  { id: 'rhythm_polyrhythm',          order: 12, shortLabel: '12. Polirritmia & Compassos 7/8',    badge: 'S10 • RITMO AVANÇADO',       stageCode: 'S10' },
];

export interface LiveTheoryChord {
  roman: string;
  symbol: string;
  role: string;
  midis: number[];
}

export interface LiveTheoryComparison {
  title: string;
  labelA: string;
  midisA: number[];
  labelB: string;
  midisB: number[];
  takeaway: string;
}

export interface LiveTheoryQuizQ {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface GuideToneChainStep {
  chordSymbol: string;
  roman: string;
  thirdName: string;
  seventhName: string;
  resolutionHint: string;
  midis: number[];
}

export interface ModuleScaleLink {
  scaleId: string;
  roleLabel: string;
}

export interface LiveTheoryModule {
  id: LiveTheoryModuleId;
  badge: string;
  title: string;
  subtitle: string;
  scaleIdForFretboard: string;
  moduleScales: readonly ModuleScaleLink[];
  sections: { heading: string; body: string }[];
  harmonicFieldTitle: string;
  harmonicField: LiveTheoryChord[];
  comparisons: LiveTheoryComparison[];
  styleApplications: { style: 'Rock & Metal' | 'Blues' | 'Jazz' | 'Country'; text: string }[];
  quiz: LiveTheoryQuizQ[];
  etudeTitle: string;
  etudeBpm: number;
  etudeTechniqueFamily: TechniqueFamily;
  etudeBeats: StudyBeat[];
  guideToneChain?: GuideToneChainStep[];
  hasPolyrhythmLab?: boolean;
}

function n(pc: number, flat = false): string {
  return spellPitchClass(mod12(pc) as PitchClass, flat);
}

function MName(pc: number): string {
  return spellPitchClass(mod12(pc) as PitchClass, false);
}

function anchorOnString(strIdx0: number, targetPc: PitchClass, minFret = 3, maxFret = 14): number {
  const open = TUNINGS.standard.midi[strIdx0];
  for (let f = minFret; f <= maxFret; f++) {
    if (mod12(open + f) === targetPc) return f;
  }
  return Math.max(1, Math.min(20, mod12(targetPc - open) + 4));
}

function mkBeat(s1to6: number, f: number, dur: StudyBeat['dur'], tech: string): StudyBeat {
  return { dur, tech, notes: [{ s: s1to6, f: Math.max(0, Math.min(24, Math.round(f))) }] };
}

export function buildLiveTheoryModule(
  moduleId: LiveTheoryModuleId,
  rootPc: PitchClass
): LiveTheoryModule {
  const flat = [1, 3, 5, 8, 10].includes(rootPc);
  const R = n(rootPc, flat);
  const Rpt = PT_NOTE_LABELS[rootPc];

  // ==========================================================================
  // MODULE 1: INTERVALOS, ESCALA MAIOR & CAMPO HARMÔNICO
  // ==========================================================================
  if (moduleId === 'foundations_intervals') {
    const M2 = n(rootPc + 2, flat);
    const b3 = n(rootPc + 3, flat);
    const M3 = n(rootPc + 4, false);
    const P4 = n(rootPc + 5, flat);
    const P5 = n(rootPc + 7, flat);
    const M6 = n(rootPc + 9, false);
    const M7 = n(rootPc + 11, false);
    const iiSym = formatChordSymbol(mod12(rootPc + 2) as PitchClass, 'm7', flat);
    const iiiSym = formatChordSymbol(mod12(rootPc + 4) as PitchClass, 'm7', false);
    const ivSym = formatChordSymbol(mod12(rootPc + 5) as PitchClass, 'Maj7', flat);
    const vSym = formatChordSymbol(mod12(rootPc + 7) as PitchClass, '7', flat);
    const viSym = formatChordSymbol(mod12(rootPc + 9) as PitchClass, 'm7', false);
    const viiSym = formatChordSymbol(mod12(rootPc + 11) as PitchClass, 'm7b5', false);
    const fBase = anchorOnString(5, rootPc, 2, 10);

    const etudeBeats: StudyBeat[] = [
      mkBeat(6, fBase, '8', '↓'),
      mkBeat(6, fBase + 2, '8', '↑'),
      mkBeat(6, fBase + 4, '8', '↓'),
      mkBeat(5, fBase, '8', '↑'),
      mkBeat(5, fBase + 2, '8', '↓'),
      mkBeat(5, fBase + 4, '8', '↑'),
      mkBeat(4, fBase + 1, '8', '↓'),
      mkBeat(4, fBase + 2, '8', '↑'),
      mkBeat(4, fBase + 1, '8', '↓'),
      mkBeat(5, fBase + 4, '8', '↑'),
      mkBeat(5, fBase + 2, '8', '↓'),
      mkBeat(6, fBase, '4', '~'),
    ];

    return {
      id: 'foundations_intervals',
      badge: 'MÓDULO 1 • INTERVALOS, ESCALA MAIOR & CAMPO HARMÔNICO',
      title: `Fundação Musical em ${Rpt}: Os 12 Intervalos & Campo Harmônico Completo`,
      subtitle: `Escala Maior (${R} – ${M2} – ${M3} – ${P4} – ${P5} – ${M6} – ${M7}) • Fórmula T–T–S–T–T–T–S e formação de tríades/tétrades`,
      scaleIdForFretboard: 'major',
      moduleScales: [
        { scaleId: 'major', roleLabel: 'Escala Maior (Base Jônio)' },
        { scaleId: 'minor', roleLabel: 'Menor Relativa (Eólio)' },
        { scaleId: 'penta_major', roleLabel: 'Penta Maior (5 notas)' },
        { scaleId: 'penta_minor', roleLabel: 'Penta Menor Relativa' },
      ],
      sections: [
        {
          heading: `1. O Mapa de Intervalos no Braço a partir de ${R}`,
          body: `Todo acorde e toda escala nascem da distância em semitons (casas) a partir da tônica ${R}: 1 casa = 2ªm, 2 casas = 2ªM (${M2}), 3 casas = 3ªm (${b3}), 4 casas = 3ªM (${M3}), 5 casas = 4ªJ (${P4}), 6 casas = Trítono (#4/b5), 7 casas = 5ªJ (${P5}), 9 casas = 6ªM (${M6}), 10 casas = b7 e 11 casas = 7ªM (${M7}).`,
        },
        {
          heading: `2. Fórmula T–T–S–T–T–T–S & Empilhamento em Terças`,
          body: `Aplicando Tom-Tom-Semitom-Tom-Tom-Tom-Semitom em ${R}, obtemos ${R}–${M2}–${M3}–${P4}–${P5}–${M6}–${M7}. Empilhando notas pulando de 2 em 2 graus (1–3–5–7) dentro dessa mesma régua, nasce automaticamente o Campo Harmônico inteiro sem decoreba!`,
        },
        {
          heading: `3. Os 3 Grupos Funcionais (Tônica, Subdominante, Dominante)`,
          body: `I (${R}Maj7), iii (${iiiSym}) e vi (${viSym}) são áreas de Repouso; ii (${iiSym}) e IV (${ivSym}) geram Movimento/Preparação; V7 (${vSym}) e viiø (${viiSym}) carregam o trítono de tensão que puxa de volta para ${R}Maj7.`,
        },
      ],
      harmonicFieldTitle: `Campo Harmônico de ${R} Maior em Tétrades (Clique para Ouvir)`,
      harmonicField: [
        { roman: 'IMaj7', symbol: `${R}Maj7`, role: 'Tônica (Repouso)', midis: [48 + rootPc, 48 + rootPc + 4, 48 + rootPc + 7, 48 + rootPc + 11] },
        { roman: 'iim7', symbol: iiSym, role: 'Subdominante (Prepara V7)', midis: [48 + mod12(rootPc + 2), 48 + mod12(rootPc + 5), 48 + mod12(rootPc + 9), 48 + rootPc] },
        { roman: 'iiim7', symbol: iiiSym, role: 'Mediante (Substitui I)', midis: [48 + mod12(rootPc + 4), 48 + mod12(rootPc + 7), 48 + mod12(rootPc + 11), 60 + mod12(rootPc + 2)] },
        { roman: 'IVMaj7', symbol: ivSym, role: 'Subdominante Brilhante', midis: [48 + mod12(rootPc + 5), 48 + mod12(rootPc + 9), 60 + rootPc, 60 + mod12(rootPc + 4)] },
        { roman: 'V7', symbol: vSym, role: 'Dominante (Trítono)', midis: [48 + mod12(rootPc + 7), 48 + mod12(rootPc + 11), 60 + mod12(rootPc + 2), 60 + mod12(rootPc + 5)] },
        { roman: 'vim7', symbol: viSym, role: 'Relativa Menor', midis: [48 + mod12(rootPc + 9), 60 + rootPc, 60 + mod12(rootPc + 4), 60 + mod12(rootPc + 7)] },
        { roman: 'viiø', symbol: viiSym, role: 'Sensível Meio-Diminuta', midis: [48 + mod12(rootPc + 11), 60 + mod12(rootPc + 2), 60 + mod12(rootPc + 5), 60 + mod12(rootPc + 9)] },
      ],
      comparisons: [
        {
          title: `Comparador A vs. B: Terça Maior (${M3}) vs. Terça Menor (${b3}) em ${R}`,
          labelA: `A: ${R} Maior (${R}–${M3}–${P5})`,
          midisA: [48 + rootPc, 48 + rootPc + 4, 48 + rootPc + 7, 60 + rootPc],
          labelB: `B: ${R} Menor (${R}–${b3}–${P5})`,
          midisB: [48 + rootPc, 48 + rootPc + 3, 48 + rootPc + 7, 60 + rootPc],
          takeaway: `A 3ª é o intervalo que define o gênero do acorde (alegre vs. melancólico) — 1 único semitom muda tudo!`,
        },
        {
          title: `Comparador A vs. B: Cadência Plagal (${ivSym}→${R}) vs. Autêntica (${vSym}→${R})`,
          labelA: `A: Plagal ${ivSym} → ${R}Maj7`,
          midisA: [48 + mod12(rootPc + 5), 48 + mod12(rootPc + 9), 48 + rootPc, 48 + rootPc + 4],
          labelB: `B: Autêntica ${vSym} → ${R}Maj7 (Com Sensível ${M7}!)`,
          midisB: [48 + mod12(rootPc + 7), 48 + mod12(rootPc + 11), 48 + rootPc, 48 + rootPc + 4],
          takeaway: `${vSym} traz a sensível (${M7}) e a 7ª (${P4}) formando o trítono que exige pouso imediato em ${R}!`,
        },
      ],
      styleApplications: [
        { style: 'Rock & Metal', text: `Power chords (1–5) eliminam a 3ª para permitir distorção limpa enquanto o solo define ${M3} ou ${b3}.` },
        { style: 'Blues', text: `Entender o contraste 3ªm vs. 3ªM e o trítono do V7 (${vSym}) é a chave do fraseado Blues.` },
        { style: 'Jazz', text: `Leitura instantânea por funções (ii–V–I) facilita transpor qualquer standard na hora nos 12 tons.` },
        { style: 'Country', text: `Melodias em 3ªs e 6ªs sobre I–IV–V aproveitam exatamente as notas-alvo de cada tríade do campo harmônico.` },
      ],
      quiz: [
        {
          question: `Em ${R} Maior, qual acorde ocupa naturalmente o 6º grau (Relativa Menor)?`,
          options: [viSym, ivSym, vSym, viiSym],
          correctIndex: 0,
          explanation: `${viSym} compartilha exatamente as mesmas notas de ${R} Maior começando pela 6ª (${M6}).`,
        },
        {
          question: `Qual intervalo define instantaneamente se um acorde de ${R} é Maior (${M3}) ou Menor (${b3})?`,
          options: ['A 5ª Justa', 'A Terça (3ªM vs. 3ªm)', 'A Oitava', 'A 2ª Maior'],
          correctIndex: 1,
          explanation: 'Tônica e 5ª criam o power chord neutro; a Terça decide o caráter maior ou menor.',
        },
        {
          question: `Qual acorde contém o trítono natural que cria máxima atração para resolver em ${R}Maj7?`,
          options: [ivSym, viSym, vSym, iiSym],
          correctIndex: 2,
          explanation: `No V7 (${vSym}), o intervalo entre a 3ª (${M7}) e a b7 (${P4}) forma um trítono magnético!`,
        },
      ],
      etudeTitle: `Sobe & Desce Fundação ${R} Maior (1 Oitava)`,
      etudeBpm: 90,
      etudeTechniqueFamily: 'alternate_picking',
      etudeBeats,
    };
  }

  // ==========================================================================
  // MODULE 4: EMPRÉSTIMO MODAL & DOMINANTES SECUNDÁRIOS
  // ==========================================================================
  if (moduleId === 'modal_interchange_sec_dom') {
    const ivRoot = mod12(rootPc + 5) as PitchClass;
    const bVIRoot = mod12(rootPc + 8) as PitchClass;
    const bVIIRoot = mod12(rootPc + 10) as PitchClass;
    const vOfVRoot = mod12(rootPc + 2) as PitchClass;
    const vOfVIRoot = mod12(rootPc + 4) as PitchClass;
    const fBase = anchorOnString(4, rootPc, 2, 10);

    const etudeBeats: StudyBeat[] = [
      mkBeat(5, fBase, '8', '↓'),
      mkBeat(4, fBase + 2, '8', '↑'),
      mkBeat(3, fBase + 1, '8', '↓'),
      mkBeat(2, fBase + 2, '8', '↑'),
      mkBeat(5, fBase + 1, '8', '↓'),
      mkBeat(4, fBase, '8', '↑'),
      mkBeat(3, fBase, '8', '↓'),
      mkBeat(2, fBase, '8', '↑'),
      mkBeat(3, fBase + 1, '4', '~'),
    ];

    return {
      id: 'modal_interchange_sec_dom',
      badge: 'MÓDULO 4 • EMPRÉSTIMO MODAL & DOMINANTES SECUNDÁRIOS',
      title: `Empréstimo Modal & Dominantes Secundários em ${Rpt}`,
      subtitle: `Por que aparecem acordes "fora da escala" como ${formatChordSymbol(ivRoot, 'm6')}, ${formatChordSymbol(bVIRoot, 'Maj7')} e ${formatChordSymbol(vOfVIRoot, '7')} dentro de músicas em ${R}!`,
      scaleIdForFretboard: 'mixolydian_b6',
      moduleScales: [
        { scaleId: 'major', roleLabel: 'Jônio (Base I)' },
        { scaleId: 'minor', roleLabel: 'Eólio (Fonte de iv, bVI, bVII)' },
        { scaleId: 'dorian', roleLabel: 'Dórico (IV7 / iim7 paralelo)' },
        { scaleId: 'mixolydian_b6', roleLabel: 'Mixolídio b6 (V7/I e iv)' },
        { scaleId: 'phrygian_dom', roleLabel: 'Frígio Dom. (V7/vi e V7/ii)' },
        { scaleId: 'lydian_dom', roleLabel: 'Lídio Dom. (SubV7 / bVII7)' },
      ],
      sections: [
        {
          heading: `1. O que é Empréstimo Modal em ${R}?`,
          body: `Sem mudar a tônica ${R}, você pega acordes emprestados do modo Menor Paralelo (${R} Eólio ou Dórico). Os 3 mais famosos no Rock, Pop, Neo-Soul e Trilhas de Cinema são: iv (${formatChordSymbol(ivRoot, 'm')}), bVI (${formatChordSymbol(bVIRoot, 'Maj7')}) e bVII (${formatChordSymbol(bVIIRoot, '7')})!`,
        },
        {
          heading: `2. Dominantes Secundários (V7/ii, V7/V, V7/vi)`,
          body: `Qualquer acorde diatônico pode ganhar seu próprio V7 antes dele! Em ${R} Maior, transformar o III grau em dominante (${formatChordSymbol(vOfVIRoot, '7')}) cria atração imediata para o vi (${formatChordSymbol(mod12(rootPc + 9) as PitchClass, 'm')}), enquanto ${formatChordSymbol(vOfVRoot, '7')} (V7/V) empurra para o V!`,
        },
        {
          heading: `3. Como Adaptar sua Escala na Hora H`,
          body: `No instante em que soar ${formatChordSymbol(ivRoot, 'm6')} ou ${formatChordSymbol(bVIRoot, 'Maj7')}, abaixe sua 6ª e 3ª para b6 (${n(bVIRoot, true)}) e b3 (${n(rootPc + 3, true)}). Essa única nota alterada faz todo o solo soar "dentro do acorde" como Mateus Asato e John Mayer!`,
        },
      ],
      harmonicFieldTitle: `Acordes Emprestados & Dominantes Secundários mais usados em ${R}`,
      harmonicField: [
        { roman: 'iv / ivm6 (Eólio)', symbol: formatChordSymbol(ivRoot, 'm6'), role: `Empréstimo nostálgico (cai b6→5!)`, midis: [48 + ivRoot, 48 + ivRoot + 3, 48 + ivRoot + 7, 48 + ivRoot + 9] },
        { roman: 'bVIMaj7 (Eólio)', symbol: formatChordSymbol(bVIRoot, 'Maj7'), role: `Épico Rock/Metal (cadência bVI–bVII–I)`, midis: [48 + bVIRoot, 48 + bVIRoot + 4, 48 + bVIRoot + 7, 48 + bVIRoot + 11] },
        { roman: 'bVII7 (Backdoor)', symbol: `${n(bVIIRoot, true)}9`, role: `Resolve em ${R}Maj7 (Mixolídio b7/Lídio Dom)`, midis: [48 + bVIIRoot, 48 + bVIIRoot + 4, 48 + bVIIRoot + 10, 60 + bVIIRoot + 2] },
        { roman: 'V7/vi (III7)', symbol: formatChordSymbol(vOfVIRoot, '7'), role: `Puxa para o vi (Frígio Dominante)`, midis: [48 + vOfVIRoot, 48 + vOfVIRoot + 4, 48 + vOfVIRoot + 7, 48 + vOfVIRoot + 10] },
        { roman: 'V7/V (II7)', symbol: formatChordSymbol(vOfVRoot, '7'), role: `Puxa para o V (Lídio sobre ${vOfVRoot}!)`, midis: [48 + vOfVRoot, 48 + vOfVRoot + 4, 48 + vOfVRoot + 7, 48 + vOfVRoot + 10] },
      ],
      comparisons: [
        {
          title: `Comparador A vs. B: Cadência Diatônica (${formatChordSymbol(ivRoot, 'Maj7')}→${R}) vs. Empréstimo (${formatChordSymbol(ivRoot, 'm6')}→${R})`,
          labelA: `A: ${formatChordSymbol(ivRoot, 'Maj7')} → ${R}Maj7`,
          midisA: [48 + ivRoot, 48 + mod12(ivRoot + 4), 48 + mod12(ivRoot + 7), 48 + rootPc],
          labelB: `B: ${formatChordSymbol(ivRoot, 'm6')} → ${R}Maj7 (A 3ª menor ${n(bVIRoot, true)} derrete na 5ª!)`,
          midisB: [48 + ivRoot, 48 + mod12(ivRoot + 3), 48 + mod12(ivRoot + 7), 48 + rootPc],
          takeaway: `O movimento cromático 6M → b6 → 5 (${n(mod12(rootPc + 9))} → ${n(bVIRoot, true)} → ${n(rootPc + 7)}) é um dos recursos mais emocionais da guitarra!`,
        },
        {
          title: `Comparador A vs. B: III menor diatônico vs. V7/vi (${formatChordSymbol(vOfVIRoot, '7')})`,
          labelA: `A: ${formatChordSymbol(vOfVIRoot, 'm7')} → ${formatChordSymbol(mod12(rootPc + 9) as PitchClass, 'm')}`,
          midisA: [48 + vOfVIRoot, 48 + mod12(vOfVIRoot + 3), 48 + mod12(vOfVIRoot + 7), 48 + mod12(rootPc + 9)],
          labelB: `B: ${formatChordSymbol(vOfVIRoot, '7')} → ${formatChordSymbol(mod12(rootPc + 9) as PitchClass, 'm')} (Sensível!)`,
          midisB: [48 + vOfVIRoot, 48 + mod12(vOfVIRoot + 4), 48 + mod12(vOfVIRoot + 7), 48 + mod12(rootPc + 9)],
          takeaway: `Elevar a 3ª do iii grau em ½ tom cria a sensível que aponta direto para o acorde vi!`,
        },
      ],
      styleApplications: [
        { style: 'Rock & Metal', text: `Progressão Mario / Iron Maiden / Synyster Gates: bVI – bVII – I traz força heróica em final de solos.` },
        { style: 'Blues', text: `Dominantes secundários I7 → IV7 → II7 (V7/V) → V7 enriquecem turnarounds clássicos.` },
        { style: 'Jazz', text: `Dominantes secundários encadeados (III7 – VI7 – II7 – V7) são o motor de todo Rhythm Changes.` },
        { style: 'Country', text: `O II7 (V7/V) antes do acorde V é obrigatório em praticamente metade dos clássicos Country e Neo-Soul.` },
      ],
      quiz: [
        {
          question: `Em ${R} Maior, de qual modo vêm emprestados os acordes ${formatChordSymbol(ivRoot, 'm')}, ${formatChordSymbol(bVIRoot, 'Maj7')} e ${formatChordSymbol(bVIIRoot, '7')}?`,
          options: [`Do paralelo ${R} Menor (Eólio)`, 'Do modo Lídio', 'Da Pentatônica Maior', 'Do modo Jônio'],
          correctIndex: 0,
          explanation: `Todos esses acordes pertencem ao campo harmônico de ${R} Menor Natural (Eólio) e entram em ${R} Maior por Empréstimo Modal.`,
        },
        {
          question: `Qual é o acorde V7/vi em ${R} Maior (dominante que prepara o 6º grau)?`,
          options: [formatChordSymbol(vOfVIRoot, '7'), formatChordSymbol(ivRoot, 'Maj7'), formatChordSymbol(mod12(rootPc + 7) as PitchClass, '7'), formatChordSymbol(bVIRoot, 'Maj7')],
          correctIndex: 0,
          explanation: `${formatChordSymbol(vOfVIRoot, '7')} está uma 5ª acima do vi grau e usa 3ª Maior para criar sensível até o acorde vi!`,
        },
        {
          question: `Que nota da escala você altera para acompanhar perfeitamente o acorde emprestado ivm6 em ${R}?`,
          options: [`Abaixa a 6ª para b6 (${n(bVIRoot, true)})`, 'Eleva a 7ª', 'Elimina a 5ª', 'Usa 4ª aumentada'],
          correctIndex: 0,
          explanation: `A b6 (${n(bVIRoot, true)}) é exatamente a 3ª menor do acorde iv — enfatizá-la entrega a mudança harmônica na hora.`,
        },
      ],
      etudeTitle: `Frase Empréstimo Modal I → ivm6 em ${R}`,
      etudeBpm: 88,
      etudeTechniqueFamily: 'legato',
      etudeBeats,
    };
  }

  // ==========================================================================
  // MODULE 6: SUPERPOSIÇÃO PENTATÔNICA (SOANDO MODERNO COM 5 SHAPES)
  // ==========================================================================
  if (moduleId === 'pentatonic_superimposition') {
    const viRoot = mod12(rootPc + 9) as PitchClass;
    const iiiRoot = mod12(rootPc + 4) as PitchClass;
    const viiRoot = mod12(rootPc + 11) as PitchClass;
    const iiRoot = mod12(rootPc + 2) as PitchClass;
    const bviRoot = mod12(rootPc + 8) as PitchClass;
    const fBase = anchorOnString(5, iiiRoot, 3, 12);

    const etudeBeats: StudyBeat[] = [
      mkBeat(4, fBase, '16', '↓'),
      mkBeat(4, fBase + 3, '16', 'h'),
      mkBeat(3, fBase, '16', '↓'),
      mkBeat(3, fBase + 2, '16', 'h'),
      mkBeat(2, fBase, '16', '↓'),
      mkBeat(2, fBase + 3, '16', '↑'),
      mkBeat(1, fBase, '16', '↓'),
      mkBeat(1, fBase + 3, '16', '↑'),
      mkBeat(1, fBase, '4', '~'),
    ];

    return {
      id: 'pentatonic_superimposition',
      badge: 'MÓDULO 6 • SUPERPOSIÇÃO PENTATÔNICA (INSIDE & OUTSIDE)',
      title: `Superposição Pentatônica em ${Rpt}: Extrair Modos & Tensões com Shapes de 5 Notas`,
      subtitle: `Use os desenhos fáceis da Penta Menor em outras tônicas (${n(iiiRoot)}m, ${n(iiRoot)}m, ${n(viiRoot)}m) para soar como Greg Howe / Eric Johnson / Scott Henderson`,
      scaleIdForFretboard: 'pent_lydian',
      moduleScales: [
        { scaleId: 'penta_minor', roleLabel: 'Penta Menor Base (Box 1–5)' },
        { scaleId: 'pent_minor6', roleLabel: 'Penta Dórica (1–b3–4–5–6)' },
        { scaleId: 'pent_lydian', roleLabel: 'Penta Lídia (sobre Maj7#11)' },
        { scaleId: 'pent_dom', roleLabel: 'Penta Dominante (sobre V7)' },
        { scaleId: 'penta_major', roleLabel: 'Penta Maior' },
      ],
      sections: [
        {
          heading: `1. O Truque dos Mestres: Pensar "Em Cima" da Tônica Certa`,
          body: `Você já sabe os 5 desenhos da Pentatônica Menor. O segredo do Fusion moderno é DESLOCAR esse desenho para uma nova tônica calculada a partir do acorde de base (${R}):\n• Sobre ${R}Maj7: toque a Penta Menor do III grau (${n(iiiRoot)}m) → soa ${MName(rootPc)} com 7M e 9M sem tônica boba!\n• Sobre ${R}Maj7#11 (Lídio): toque a Penta Menor do VII grau (${n(viiRoot)}m) → destaca 7M, 9, #11 e 6!\n• Sobre ${R}m7 (Dórico): toque a Penta Menor do V grau (${n(mod12(rootPc + 7))}m) → entrega 5, b7, 1, 9 e 11 instantâneas!`,
        },
        {
          heading: `2. Penta Dominante & Penta Menor 6 (Sem Precisar de Modos Longos)`,
          body: `Trocando apenas uma nota no desenho clássico da Pentatônica, a Penta Menor 6 (1–b3–4–5–6) soa 100% Dórica sobre ${R}m7, enquanto a Penta Dominante (1–2–3–5–b7) define perfeitamente ${R}7/13 sem avoid notes.`,
        },
        {
          heading: `3. Side-Slipping (Entrar & Sair Meio Tom) sobre Vamp em ${R}m`,
          body: `Para soar moderno sem se perder: toque 1 compasso em ${R} Penta Menor, suba o MESMO shape 1 casa (${n(rootPc + 1, true)}m — tensão extrema "outside") nos tempos 3–4, e caia de volta resolvendo em ${R}m no tempo 1 seguinte!`,
        },
      ],
      harmonicFieldTitle: `Guia Rápido de Superposição sobre Acordes de ${R}`,
      harmonicField: [
        { roman: `Sobre ${R}Maj9`, symbol: `${n(iiiRoot)}m Penta`, role: `Gera 3–5–6–7M–9 de ${R}Maj7!`, midis: [48 + rootPc, 60 + iiiRoot, 60 + iiiRoot + 3, 60 + iiiRoot + 7, 60 + iiiRoot + 10] },
        { roman: `Sobre ${R}Maj7#11`, symbol: `${n(viiRoot)}m Penta`, role: `Gera 7M–9–3–#11–13 (Lídio!)`, midis: [48 + rootPc, 60 + viiRoot, 60 + viiRoot + 3, 60 + viiRoot + 7, 60 + viiRoot + 10] },
        { roman: `Sobre ${R}m11`, symbol: `${n(mod12(rootPc + 7))}m Penta`, role: `Gera 5–b7–1–9–11 (Fusion m11)`, midis: [48 + rootPc, 60 + mod12(rootPc + 7), 60 + mod12(rootPc + 10), 60 + mod12(rootPc + 2), 60 + mod12(rootPc + 5)] },
        { roman: `Sobre ${R}7alt`, symbol: `${n(bviRoot, true)}m Penta`, role: `Gera b13–1–b9–#9–#11 (7alt!)`, midis: [48 + rootPc, 60 + bviRoot, 60 + mod12(bviRoot + 3), 60 + mod12(bviRoot + 7), 60 + mod12(bviRoot + 10)] },
      ],
      comparisons: [
        {
          title: `Comparador A vs. B: Penta do I grau (${n(viRoot)}m) vs. Penta do VII grau (${n(viiRoot)}m) sobre ${R}Maj7`,
          labelA: `A: ${n(viRoot)}m Penta (Tradicional)`,
          midisA: [0, 3, 5, 7, 10, 12].map((iv) => 48 + viRoot + iv),
          labelB: `B: ${n(viiRoot)}m Penta (Lídio #11 Moderno ★)`,
          midisB: [0, 3, 5, 7, 10, 12].map((iv) => 48 + viiRoot + iv),
          takeaway: `Com o mesmo shape na mão, mover 2 casas acima transforma o acorde ${R}Maj7 em som etéreo de Eric Johnson!`,
        },
        {
          title: `Comparador A vs. B: Side-Slipping (${R}m → ${n(rootPc + 1, true)}m → ${R}m)`,
          labelA: `A: Inside Reto (${R}m Penta)`,
          midisA: [48 + rootPc, 48 + rootPc + 3, 48 + rootPc + 5, 48 + rootPc + 7],
          labelB: `B: Side-Slip +1 casa e Resolve!`,
          midisB: [48 + rootPc, 48 + rootPc + 4, 48 + rootPc + 6, 48 + rootPc + 7],
          takeaway: `O ouvinte aceita qualquer tensão "outside" se a frase tiver ritmo forte e resolver meio tom de volta no tempo 1!`,
        },
      ],
      styleApplications: [
        { style: 'Rock & Metal', text: `Andy Timmons, Guthrie Govan e John Petrucci constroem arpejos largos de 9 e #11 combinando 2 pentatônicas vizinhas.` },
        { style: 'Blues', text: `Sobre o IV7, alterne entre ${R} Penta Menor e ${n(mod12(rootPc + 5))} Penta Maior para enfatizar o contraste de cores.` },
        { style: 'Jazz', text: `Penta Menor meio tom acima ou b6 acima (${n(bviRoot, true)}m) sobre V7alt cria linhas angulares estilo Jerry Bergonzi / Sco.` },
        { style: 'Country', text: `Suba a Penta Maior ½ tom acima como preparação rápida nos 2 últimos tempos antes do acorde IV.` },
      ],
      quiz: [
        {
          question: `Para tirar som Lídio (#11, 7M, 9, 6) sobre ${R}Maj7#11 usando apenas o box 1 da Pentatônica Menor, qual tônica você usa?`,
          options: [`7º grau (${n(viiRoot)}m Penta)`, `${n(mod12(rootPc + 1), true)}m Penta`, `${R}m Penta`, `${n(mod12(rootPc + 5))}m Penta`],
          correctIndex: 0,
          explanation: `${n(viiRoot)}m Pentatônica contém ${n(viiRoot)} (7M), ${n(rootPc + 2)} (9), ${n(rootPc + 4)} (3), ${n(rootPc + 6)} (#11) e ${n(rootPc + 9)} (13)!`,
        },
        {
          question: `Sobre um acorde alterado ${R}7alt, qual Pentatônica Menor injeta b9, #9, #11 e b13 de uma só vez?`,
          options: [`bVI grau (${n(bviRoot, true)}m Penta — ou #V/bIII)`, `${R} Penta Maior`, `${n(rootPc + 7)} Penta Maior`, `${R} Lócrio`],
          correctIndex: 0,
          explanation: `${n(bviRoot, true)}m Penta traz apenas tensões coloridas (#11, b13, b9, #9) que resolvem perfeitamente na tônica seguinte.`,
        },
        {
          question: 'O que torna a técnica de Side-Slipping (+½ tom fora do tom) musical em vez de soar como "erro"?',
          options: [
            'Manter contorno rítmico firme e resolver de volta dentro do acorde alvo no tempo forte',
            'Tocar sem ritmo definido',
            'Parar de olhar para o acorde da música',
            'Nunca voltar para a tônica original',
          ],
          correctIndex: 0,
          explanation: 'A saída cromática gera suspense harmônico; o retorno para o shape original fecha a frase com autoridade!',
        },
      ],
      etudeTitle: `Superposição Lídia (${n(viiRoot)}m Penta sobre ${R}Maj7)`,
      etudeBpm: 92,
      etudeTechniqueFamily: 'legato',
      etudeBeats,
    };
  }

  // ==========================================================================
  // MODULE 2: MODOS GREGOS, NOTAS CARACTERÍSTICAS & AVOID NOTES
  // ==========================================================================
  if (moduleId === 'greek_modes') {
    const b2 = n(rootPc + 1, true);
    const b3 = n(rootPc + 3, flat);
    const M3 = n(rootPc + 4, false);
    const P4 = n(rootPc + 5, flat);
    const s4 = n(rootPc + 6, false);
    const M6 = n(rootPc + 9, false);
    const b6 = n(rootPc + 8, flat);
    const M7 = n(rootPc + 11, false);
    const b7 = n(rootPc + 10, true);

    const fE = anchorOnString(5, rootPc, 3, 10);
    const fA = anchorOnString(4, rootPc, 3, 10);
    const etudeBeats: StudyBeat[] = [
      mkBeat(6, fE, '8', '↓'),
      mkBeat(6, fE + 2, '8', '↑'),
      mkBeat(6, fE + 3, '8', 'h'),
      mkBeat(5, fE, '8', '↓'),
      mkBeat(5, fE + 2, '8', '↑'),
      mkBeat(5, fE + 4, '8', '6M'),
      mkBeat(4, fE, '8', '↓'),
      mkBeat(4, fE + 2, '4', '~'),
      mkBeat(4, fA + 2, '8', '↓'),
      mkBeat(3, fA, '8', '↑'),
      mkBeat(3, fA + 2, '8', '↓'),
      mkBeat(3, fA + 4, '8', '↑'),
      mkBeat(2, fA + 2, '4', '~'),
    ];

    return {
      id: 'greek_modes',
      badge: 'MÓDULO 2 • MODOS GREGOS & PENSAMENTO PARALELO',
      title: `Os 7 Modos Gregos em ${Rpt}: Brilho, Notas-Chave & Avoid Notes`,
      subtitle: `Espectro completo a partir de ${R}: Lídio (#4 ${s4}) → Jônio (${M7}) → Mixolídio (${b7}) → Dórico (${M6}) → Eólio (${b6}) → Frígio (${b2})`,
      scaleIdForFretboard: 'dorian',
      moduleScales: [
        { scaleId: 'major', roleLabel: 'Jônio (1 • +2)' },
        { scaleId: 'dorian', roleLabel: 'Dórico (6M • 0)' },
        { scaleId: 'phrygian', roleLabel: 'Frígio (b2 • -2)' },
        { scaleId: 'lydian', roleLabel: 'Lídio (#4 • +3)' },
        { scaleId: 'mixolydian', roleLabel: 'Mixolídio (b7 • +1)' },
        { scaleId: 'minor', roleLabel: 'Eólio (b6 • -1)' },
        { scaleId: 'locrian', roleLabel: 'Lócrio (b5 • -3)' },
      ],
      sections: [
        {
          heading: `1. Pensamento Paralelo em ${R} (Sem depender de "Qual Escala Maior é?")`,
          body: `Músicos de verdade comparam todos os modos saindo da MESMA tônica (${R}) e mudando apenas a nota característica:\n• Lídio = ${R} Maior com #4 (${s4}) — o modo mais luminoso e sem avoid notes!\n• Jônio = ${R} Maior padrão (cuidado com a 4ª justa ${P4} longa sobre ${R}Maj7).\n• Mixolídio = ${R} Maior com b7 (${b7}) — atitude dominante I7.\n• Dórico = ${R} Menor com 6ª Maior (${M6}) — sofisticado e solar (Santana / Fusion).\n• Eólio = ${R} Menor natural (b6 = ${b6}).\n• Frígio = ${R} Menor com b2 (${b2}) — flamenco e riffs pesados.`,
        },
        {
          heading: `2. O Mistério das "Avoid Notes" sobre Acordes Estáticos`,
          body: `Por que ${P4} às vezes "briga" quando você repousa sobre ${R}Maj7? Porque ${P4} está 1 semitom acima da 3ª Maior (${M3}), criando tensão b9 áspera. No Modo Lídio (${s4}) ou no Modo Dórico (${M6} em vez de ${b6}), você elimina esse choque e ganha uma nota de cor cristalina para segurar com vibrato!`,
        },
        {
          heading: `3. Cadências de Pedal para Ouvir o Modo no Contexto`,
          body: `Para o ouvido sentir ${R} Dórico de verdade, toque o vamp | ${R}m7 | ${n(rootPc + 5)}7 | (i7 → IV7). Para sentir ${R} Lídio, toque | ${R}Maj7 | ${n(rootPc + 2)}/${R} | (I → II/I). Para ${R} Frígio, alterne | ${R}m | ${n(rootPc + 1)}Maj7 | (i → bII)!`,
        },
      ],
      harmonicFieldTitle: `Os 7 Modos Partindo de ${R} (Clique para Ouvir a Cor do Acorde)`,
      harmonicField: [
        { roman: 'Lídio (#4)', symbol: `${R}Maj7#11`, role: `Brilho +3 • Nota-chave ${s4}`, midis: [48 + rootPc, 48 + rootPc + 4, 48 + rootPc + 11, 60 + rootPc + 6] },
        { roman: 'Jônio (1)', symbol: `${R}Maj7`, role: `Brilho +2 • Estável (${M3}, ${M7})`, midis: [48 + rootPc, 48 + rootPc + 4, 48 + rootPc + 7, 48 + rootPc + 11] },
        { roman: 'Mixolídio (b7)', symbol: `${R}13`, role: `Brilho +1 • Dominante (${M3}, ${b7})`, midis: [48 + rootPc, 48 + rootPc + 4, 48 + rootPc + 10, 60 + rootPc + 9] },
        { roman: 'Dórico (6M)', symbol: `${R}m6`, role: `Brilho 0 • Menor Solar (${M6})`, midis: [48 + rootPc, 48 + rootPc + 3, 48 + rootPc + 7, 48 + rootPc + 9] },
        { roman: 'Eólio (b6)', symbol: `${R}m7(b13)`, role: `Brilho -1 • Menor Épico (${b6})`, midis: [48 + rootPc, 48 + rootPc + 3, 48 + rootPc + 7, 48 + rootPc + 10] },
        { roman: 'Frígio (b2)', symbol: `${R}7sus4(b9)`, role: `Brilho -2 • Flamenco/Metal (${b2})`, midis: [48 + rootPc, 48 + rootPc + 5, 48 + rootPc + 7, 60 + rootPc + 1] },
        { roman: 'Lócrio (b5)', symbol: `${R}m7b5`, role: `Brilho -3 • Meio-diminuto (${n(rootPc + 6, true)})`, midis: [48 + rootPc, 48 + rootPc + 3, 48 + rootPc + 6, 48 + rootPc + 10] },
      ],
      comparisons: [
        {
          title: `Comparador A vs. B: ${R} Jônio vs. ${R} Lídio (#4 = ${s4})`,
          labelA: `A: ${R} Jônio (${P4})`,
          midisA: [0, 2, 4, 5, 7, 9, 11, 12].map((iv) => 48 + rootPc + iv),
          labelB: `B: ${R} Lídio (${s4} ★ Cinematográfico)`,
          midisB: [0, 2, 4, 6, 7, 9, 11, 12].map((iv) => 48 + rootPc + iv),
          takeaway: `A única mudança (${P4} → ${s4}) transforma instantaneamente uma escala escolar em trilha de Steve Vai / Satriani!`,
        },
        {
          title: `Comparador A vs. B: ${R} Eólio (b6) vs. ${R} Dórico (6M = ${M6})`,
          labelA: `A: ${R} Eólio (b6 = ${b6})`,
          midisA: [0, 2, 3, 5, 7, 8, 10, 12].map((iv) => 48 + rootPc + iv),
          labelB: `B: ${R} Dórico (6M = ${M6} ★ Groove/Fusion)`,
          midisB: [0, 2, 3, 5, 7, 9, 10, 12].map((iv) => 48 + rootPc + iv),
          takeaway: `Ouça como ${M6} ilumina o acorde menor sem perder o peso do ${b3}!`,
        },
      ],
      styleApplications: [
        { style: 'Rock & Metal', text: `Riffs sombrios em ${R} Frígio (${R} → ${b2}) e solos épicos/espaciais em ${R} Lídio (#4 = ${s4}).` },
        { style: 'Blues', text: `Use ${R} Mixolídio sobre I7/IV7 e adicione ${M6} (${R} Dórico) sobre o vamp menor para soar como Robben Ford.` },
        { style: 'Jazz', text: `${R} Dórico sobre iim7, ${R} Lídio sobre IMaj7 e ${R} Lócrio sobre iiø em progressões modais tipo "So What".` },
        { style: 'Country', text: `${R} Mixolídio misturado com a Penta Maior é a assinatura absoluta dos solos limpos e double-stops.` },
      ],
      quiz: [
        {
          question: `Em ${R}, qual é a nota característica que transforma ${R} Menor Natural em ${R} Dórico?`,
          options: [`6ª menor (${b6})`, `6ª Maior (${M6})`, `2ª menor (${b2})`, `4ª aumentada (${s4})`],
          correctIndex: 1,
          explanation: `A 6ª Maior (${M6}) dá o brilho sofisticado Dórico e origina o acorde IV7 característico!`,
        },
        {
          question: `Qual modo possui 0 "avoid notes" sobre um acorde ${R}Maj7#11 por substituir a 4ª justa pela #4 (${s4})?`,
          options: ['Jônio', 'Frígio', 'Lídio', 'Eólio'],
          correctIndex: 2,
          explanation: `No Lídio, a #4 (${s4}) forma 9ª Maior doce contra a 3ª (${M3}), soando 100% consonante.`,
        },
        {
          question: `Qual cadência em 2 acordes estabelece imediatamente a cor do modo ${R} Frígio?`,
          options: [`| ${R}m | ${b2}Maj7 | (i → bII)`, `| ${R} | ${n(rootPc + 5)} |`, `| ${R} | ${n(rootPc + 7)} |`, `| ${R}m | ${n(rootPc + 5)}7 |`],
          correctIndex: 0,
          explanation: `O movimento de ½ tom bII → i (${b2} → ${R}) é o DNA sonoro do Frígio.`,
        },
      ],
      etudeTitle: `Frase Modal ${R} Dórico (Destaque 6M = ${M6})`,
      etudeBpm: 92,
      etudeTechniqueFamily: 'alternate_picking',
      etudeBeats,
    };
  }

  // ==========================================================================
  // MODULE 2: BLUES PROFUNDO (HIBRIDIZAÇÃO, SUBSTITUTOS & TURNAROUNDS)
  // ==========================================================================
  if (moduleId === 'deep_blues') {
    const IV = n(mod12(rootPc + 5), flat);
    const V = n(mod12(rootPc + 7), flat);
    const b3 = n(rootPc + 3, flat);
    const M3 = n(rootPc + 4, false);
    const M6 = n(rootPc + 9, false);
    const b7 = n(rootPc + 10, true);
    const subM7b5 = `${M3}m7b5`;

    const f3 = anchorOnString(2, mod12(rootPc + 3) as PitchClass, 4, 11);
    const fB2 = anchorOnString(1, mod12(rootPc + 7) as PitchClass, 4, 11);
    const etudeBeats: StudyBeat[] = [
      mkBeat(3, f3, '8', 'h'),
      mkBeat(3, f3 + 1, '8', '↓'),
      mkBeat(2, fB2, '8', '↑'),
      mkBeat(2, fB2 + 2, '8', '6M'),
      mkBeat(2, fB2 + 3, '8', '↓'),
      mkBeat(2, fB2 + 2, '8', 'p'),
      mkBeat(2, fB2, '8', 'p'),
      mkBeat(3, f3 + 1, '8', '↓'),
      mkBeat(4, f3, '8', '↑'),
      mkBeat(4, f3 + 2, '4', '~'),
    ];

    return {
      id: 'deep_blues',
      badge: 'MÓDULO 5 • CONSERVATÓRIO BLUES PROFUNDO',
      title: `Blues Profundo em ${Rpt}: Hibridização, Substitutos (9, 13, m7b5) & Turnarounds`,
      subtitle: `Fusão ${R} Penta Menor (${b3}) + ${R} Penta Maior (${M3} & ${M6}) sobre ${R}7 – ${IV}7 – ${V}7`,
      scaleIdForFretboard: 'blues_minor',
      moduleScales: [
        { scaleId: 'blues_minor', roleLabel: 'Blues Menor (1–b3–4–b5–5–b7)' },
        { scaleId: 'blues_major', roleLabel: 'Blues Maior (1–2–b3–3–5–6)' },
        { scaleId: 'blues_composite', roleLabel: 'Blues Híbrida (9 notas)' },
        { scaleId: 'mixolydian', roleLabel: 'Mixolídio (Sobre I7 / V7)' },
        { scaleId: 'pent_dom', roleLabel: 'Penta Dominante (1–2–3–5–b7)' },
      ],
      sections: [
        {
          heading: `1. O Segredo dos Mestres: Hibridização b3 → 3 + 6ª Maior (${b3} → ${M3} & ${M6})`,
          body: `Iniciantes ficam presos apenas na Pentatônica Menor de ${R}. BB King, Stevie Ray Vaughan, Robben Ford e John Mayer fundem a Penta Menor e a Penta Maior no MESMO desenho: atacam a 3ª menor (${b3}) com micro-bend de ¼ tom ou hammer-on resolvendo na 3ª Maior (${M3}), e iluminam o acorde I7 (${R}7) usando a 6ª Maior (${M6}) — o famoso "BB Box"!`,
        },
        {
          heading: `2. Acordes Substitutos de Estúdio: ${R}9, ${R}13 e o Truque do ${subM7b5}`,
          body: `Troque o ${R}7 seco por voicings ricos: ${R}9 (adiciona ${n(rootPc + 2, flat)} — som Funk/Texas) e ${R}13 (adiciona ${M6} na ponta — som Robben Ford / Jazz-Blues). Truque secreto de conservatório: tocar o arpejo de ${subM7b5} (meio-diminuto a partir da 3ª Maior de ${R}!) gera exatamente 3 – 5 – b7 – 9 de ${R}9 sem a tônica!`,
        },
        {
          heading: `3. Turnarounds Reais (Compassos 11–12 em ${R})`,
          body: `O Turnaround fecha o ciclo de 12 compassos anunciando a volta para ${R}7 com linha cromática descendente (${R} → ${b7} → ${M6} → ${n(rootPc + 8, true)} → ${V}7) ou a cadência Jazz-Blues | ${R}7 ${n(rootPc + 9)}7 | ${n(rootPc + 2)}m7 ${V}7 | (I7 – VI7 – ii7 – V7).`,
        },
      ],
      harmonicFieldTitle: `Voicings & Substitutos do Blues em ${R} (Clique para Ouvir)`,
      harmonicField: [
        { roman: 'I9', symbol: `${R}9`, role: 'Tônica Blues Rica (1–3–b7–9)', midis: [48 + rootPc, 48 + rootPc + 4, 48 + rootPc + 10, 60 + rootPc + 2] },
        { roman: 'I13', symbol: `${R}13`, role: 'Tônica Jazz-Blues (1–3–b7–13)', midis: [48 + rootPc, 48 + rootPc + 4, 48 + rootPc + 10, 60 + rootPc + 9] },
        { roman: 'iiiø (=I9)', symbol: subM7b5, role: 'Arpejo Substituto de 9ª!', midis: [48 + mod12(rootPc + 4), 48 + mod12(rootPc + 7), 48 + mod12(rootPc + 10), 60 + mod12(rootPc + 2)] },
        { roman: 'IV9', symbol: `${IV}9`, role: 'Subdominante Blues (Comp. 5–6)', midis: [48 + mod12(rootPc + 5), 48 + mod12(rootPc + 9), 60 + mod12(rootPc + 3), 60 + mod12(rootPc + 7)] },
        { roman: 'V9 / V13', symbol: `${V}13`, role: 'Dominante (Comp. 9)', midis: [48 + mod12(rootPc + 7), 48 + mod12(rootPc + 11), 60 + mod12(rootPc + 5), 60 + mod12(rootPc + 4)] },
        { roman: 'bII7 (SubV)', symbol: `${n(rootPc + 1, true)}9`, role: 'Substituto Trítono no Comp. 12!', midis: [48 + mod12(rootPc + 1), 48 + mod12(rootPc + 5), 48 + mod12(rootPc + 11), 60 + mod12(rootPc + 3)] },
      ],
      comparisons: [
        {
          title: `Comparador A vs. B: Penta Menor Pura vs. Blues Híbrido (b3→3 + 6M) em ${R}`,
          labelA: `A: ${R} Penta Menor (${R}–${b3}–${IV}–${V}–${b7})`,
          midisA: [0, 3, 5, 7, 10, 12].map((iv) => 48 + rootPc + iv),
          labelB: `B: ${R} Híbrida (${R}–${n(rootPc + 2)}–${b3}–${M3}–${V}–${M6}–${b7} ★)`,
          midisB: [0, 2, 3, 4, 7, 9, 10, 12].map((iv) => 48 + rootPc + iv),
          takeaway: `A transição ${b3} → ${M3} combinada com a 6ª Maior (${M6}) transforma fraseado amador em vocabulário de palco!`,
        },
        {
          title: `Comparador A vs. B: Turnaround Tradicional (${V}7) vs. Substituto Trítono (${n(rootPc + 1, true)}9 → ${R}9)`,
          labelA: `A: ${V}7 → ${R}7`,
          midisA: [48 + mod12(rootPc + 7), 48 + mod12(rootPc + 11), 60 + mod12(rootPc + 5), 48 + rootPc],
          labelB: `B: ${n(rootPc + 1, true)}9 → ${R}9 (Desce ½ tom!)`,
          midisB: [48 + mod12(rootPc + 1), 48 + mod12(rootPc + 5), 48 + mod12(rootPc + 11), 48 + rootPc],
          takeaway: `Escorregar ${n(rootPc + 1, true)}9 meio tom abaixo até ${R}9 é o segredo do Blues moderno (Robben Ford / Scott Henderson)!`,
        },
      ],
      styleApplications: [
        { style: 'Rock & Metal', text: `Use a hibridização ${b3} → ${M3} em riffs de Hard Rock (AC/DC, Led Zeppelin, Slash) e solos melódicos de Rock Moderno.` },
        { style: 'Blues', text: `Mire ${M3} no acorde ${R}7 (compassos 1–4) e volte imediatamente para ${b3} quando entrar o acorde ${IV}7 (compasso 5 — porque ${b3} de ${R} é a b7 de ${IV}7!).` },
        { style: 'Jazz', text: `Aplique o arpejo ${subM7b5} sobre ${R}7 e feche o compasso 12 com ${n(rootPc + 1, true)}9 → ${R}9.` },
        { style: 'Country', text: `A Penta Maior com hammer-on cromático ${b3} → ${M3} + 6ª Maior (${M6}) é literalmente a base do *chicken pickin'* Country!` },
      ],
      quiz: [
        {
          question: `Sobre o acorde ${R}7, tocar o arpejo meio-diminuto a partir da 3ª Maior (${subM7b5}) gera quais graus de ${R}?`,
          options: ['Apenas Tônica e 5ª', `3ª, 5ª, b7 e 9ª (som de ${R}9 sem tônica!)`, 'Apenas notas fora do tom', `Escala Lócria de ${R}`],
          correctIndex: 1,
          explanation: `${subM7b5} contém ${M3} (3ª), ${V} (5ª), ${b7} (b7) e ${n(rootPc + 2, flat)} (9ª) — o voicing raizless perfeito de ${R}9!`,
        },
        {
          question: `No Blues em ${R}, por que a nota ${b3} (3ª menor de ${R}) soa tão poderosa exatamente quando a música muda para o acorde ${IV}7 (compasso 5)?`,
          options: ['Por pura coincidência', `Porque ${b3} é exatamente a b7 (7ª menor) do acorde ${IV}7!`, `Porque é a tônica de ${V}7`, 'Porque elimina a 5ª'],
          correctIndex: 1,
          explanation: `A nota ${b3} funciona como 3ª menor tensa no I7 e vira nota-guia (b7) cristalina no IV7!`,
        },
        {
          question: `Qual acorde realiza o Substituto Trítono descendo ½ tom para resolver em ${R}9 no final do Turnaround?`,
          options: [`${n(rootPc + 1, true)}9`, `${IV}9`, `${n(rootPc + 9)}m7`, `${n(rootPc + 2)}m7`],
          correctIndex: 0,
          explanation: `${n(rootPc + 1, true)}9 está a um trítono de ${V}7 e resolve meio tom abaixo direto em ${R}9!`,
        },
      ],
      etudeTitle: `Frase Blues Híbrida b3→3 + 6M em ${R}`,
      etudeBpm: 84,
      etudeTechniqueFamily: 'enclosures',
      etudeBeats,
    };
  }

  // ==========================================================================
  // MODULE 3: MENOR HARMÔNICA, FRÍGIO DOMINANTE & ESCALAS SIMÉTRICAS
  // ==========================================================================
  if (moduleId === 'harmonic_symmetric') {
    const b2 = n(rootPc + 1, true);
    const M2 = n(rootPc + 2, flat);
    const b3 = n(rootPc + 3, flat);
    const M3 = n(rootPc + 4, false);
    const P4 = n(rootPc + 5, flat);
    const P5 = n(rootPc + 7, flat);
    const b6 = n(rootPc + 8, flat);
    const M7 = n(rootPc + 11, false);
    const vRoot = mod12(rootPc + 7) as PitchClass;
    const Vsym = formatChordSymbol(vRoot, '7', flat);
    const dimChain = [0, 3, 6, 9].map((s) => `${n(rootPc + 11 + s, false)}°7`).join(' = ');

    const f1 = anchorOnString(2, rootPc, 4, 12);
    const etudeBeats: StudyBeat[] = [
      mkBeat(3, f1, '16', '↓'),
      mkBeat(3, f1 + 2, '16', 'h'),
      mkBeat(3, f1 + 3, '16', 'h'),
      mkBeat(2, f1, '16', '↓'),
      mkBeat(2, f1 + 1, '16', 'h'),
      mkBeat(2, f1 + 4, '16', '7M'),
      mkBeat(1, f1, '16', '↓'),
      mkBeat(1, f1 + 3, '16', 'h'),
      mkBeat(1, f1, '16', 'p'),
      mkBeat(2, f1 + 4, '16', '↑'),
      mkBeat(2, f1 + 1, '16', 'p'),
      mkBeat(2, f1, '16', '↑'),
      mkBeat(3, f1, '4', '~'),
    ];

    return {
      id: 'harmonic_symmetric',
      badge: 'MÓDULO 7 • CONSERVATÓRIO ROCK/METAL & SIMÉTRICAS',
      title: `Menor Harmônica, Frígio Dominante & Escalas Simétricas em ${Rpt}`,
      subtitle: `Transposto ao vivo em ${R}: ${R} – ${M2} – ${b3} – ${P4} – ${P5} – ${b6} – ${M7} (2ª aumentada ${b6} → ${M7}!)`,
      scaleIdForFretboard: 'harmonic_min',
      moduleScales: [
        { scaleId: 'harmonic_min', roleLabel: 'Menor Harmônica (7M)' },
        { scaleId: 'phrygian_dom', roleLabel: 'Frígio Dominante (5º grau)' },
        { scaleId: 'dorian_sharp4', roleLabel: 'Dórico #4 (4º grau)' },
        { scaleId: 'dim_hw', roleLabel: 'Dim Semitom-Tom (V7b9/#9)' },
        { scaleId: 'dim_wh', roleLabel: 'Dim Tom-Semitom (°7)' },
        { scaleId: 'whole_tone', roleLabel: 'Tons Inteiros (7#5)' },
      ],
      sections: [
        {
          heading: `1. O Salto Dramático da Menor Harmônica em ${R} (${b6} → ${M7})`,
          body: `Ao elevar a 7ª menor da escala menor natural em ½ tom (${n(rootPc + 10, true)} → ${M7}), nasce o acorde dominante ${Vsym} que resolve com força magnética em ${R}m! Esse intervalo de 3 semitons entre ${b6} e ${M7} é a assinatura de Bach, Yngwie Malmsteen, Marty Friedman e Avenged Sevenfold.`,
        },
        {
          heading: `2. Frígio Dominante (5º Modo — sobre ${Vsym})`,
          body: `Tocando exatamente as mesmas notas de ${R} Menor Harmônica começando a partir da 5ª (${P5}), você gera ${P5} Frígio Dominante (${P5} – ${b6} – ${M7} – ${R} – ${M2} – ${b3} – ${P4}): um modo dominante com 3ª Maior e b2 que explode sobre riffs de Metal, Flamenco e cadências V7 → i.`,
        },
        {
          heading: `3. Escalas Simétricas: Dom-Dim (H-W), Diminuta (W-H) & Hexafônica`,
          body: `• Arpejo Diminuto Simétrico (3 em 3 casas): ${dimChain} — um único desenho repetido a cada 3 casas funciona como V7(b9) sem tônica!\n• Dom-Dim (Half-Whole em ${R}7): ${R} – ${b2} – ${b3} – ${M3} – ${n(rootPc + 6)} – ${P5} – ${n(rootPc + 9)} – ${n(rootPc + 10, true)} (traz b9, #9, #11 e 13 sobre ${R}7!).\n• Hexafônica (Whole-Tone): 6 tons inteiros consecutivos (${R} – ${M2} – ${M3} – ${n(rootPc + 6)} – ${n(rootPc + 8)} – ${n(rootPc + 10, true)}) — som suspenso/onírico sobre acordes 7#5.`,
        },
      ],
      harmonicFieldTitle: `Campo Harmônico de ${R} Menor Harmônica (Clique para Ouvir)`,
      harmonicField: [
        { roman: 'i(mMaj7)', symbol: `${R}mMaj7`, role: 'Tônica Dramática', midis: [48 + rootPc, 48 + rootPc + 3, 48 + rootPc + 7, 48 + rootPc + 11] },
        { roman: 'iiø', symbol: `${M2}m7b5`, role: 'Subdominante Menor', midis: [48 + mod12(rootPc + 2), 48 + mod12(rootPc + 5), 48 + mod12(rootPc + 8), 48 + rootPc] },
        { roman: 'bIII+', symbol: `${b3}Maj7#5`, role: 'Mediante Aumentada', midis: [48 + mod12(rootPc + 3), 48 + mod12(rootPc + 7), 48 + mod12(rootPc + 11), 60 + mod12(rootPc + 2)] },
        { roman: 'iv7', symbol: `${P4}m7`, role: 'Subdominante', midis: [48 + mod12(rootPc + 5), 48 + mod12(rootPc + 8), 60 + rootPc, 60 + mod12(rootPc + 3)] },
        { roman: 'V7(b9)', symbol: `${Vsym}(b9)`, role: 'Dominante (Frígio Dom.)', midis: [48 + vRoot, 48 + mod12(vRoot + 4), 48 + mod12(vRoot + 7), 48 + mod12(vRoot + 10), 60 + mod12(vRoot + 1)] },
        { roman: 'bVIMaj7', symbol: `${b6}Maj7`, role: 'Submediante Épica', midis: [48 + mod12(rootPc + 8), 60 + rootPc, 60 + mod12(rootPc + 3), 60 + mod12(rootPc + 7)] },
        { roman: 'vii°7', symbol: `${M7}°7`, role: 'Sensível Diminuta (3 em 3 casas)', midis: [48 + mod12(rootPc + 11), 60 + mod12(rootPc + 2), 60 + mod12(rootPc + 5), 60 + mod12(rootPc + 8)] },
      ],
      comparisons: [
        {
          title: `Comparador A vs. B: ${R} Menor Natural vs. ${R} Menor Harmônica`,
          labelA: `A: ${R} Eólio (b7 = ${n(rootPc + 10, true)})`,
          midisA: [0, 2, 3, 5, 7, 8, 10, 12].map((iv) => 48 + rootPc + iv),
          labelB: `B: ${R} Menor Harmônica (7M = ${M7} ★)`,
          midisB: [0, 2, 3, 5, 7, 8, 11, 12].map((iv) => 48 + rootPc + iv),
          takeaway: `Ouça como a última nota (${M7}) puxa imediatamente para a resolução em ${R}!`,
        },
        {
          title: `Comparador A vs. B: ${R} Mixolídio vs. ${R} Dom-Dim (Half-Whole)`,
          labelA: `A: ${R} Mixolídio (Tradicional)`,
          midisA: [0, 2, 4, 5, 7, 9, 10, 12].map((iv) => 48 + rootPc + iv),
          labelB: `B: ${R} Dom-Dim H-W (Fusion/Jazz/Metal)`,
          midisB: [0, 1, 3, 4, 6, 7, 9, 10, 12].map((iv) => 48 + rootPc + iv),
          takeaway: `A Dom-Dim empilha b9 (${b2}), #9 (${b3}) e #11 sobre o dominante ${R}7 com simetria perfeita!`,
        },
      ],
      styleApplications: [
        { style: 'Rock & Metal', text: `Riffs em Pedal Point de ${R} Menor Harmônica + Sweep de ${M7}°7 subindo de 3 em 3 casas (Malmsteen, Petrucci, Synyster Gates).` },
        { style: 'Blues', text: `Use ${P5} Frígio Dominante ou ${M7}°7 apenas nos últimos 2 tempos do compasso V7 (turnaround) para tensão sofisticada antes de voltar ao ${R}m.` },
        { style: 'Jazz', text: `Sobre o V7 de um iiø–V7–i em ${R}m, alterne entre ${P5} Frígio Dominante, Dom-Dim (H-W) e Hexafônica para resolver na 3ª de ${R}m.` },
        { style: 'Country', text: `Empreste corridas diminutas simétricas (3 em 3 casas) como passagem cromática rápida entrando no acorde IV ou V.` },
      ],
      quiz: [
        {
          question: `Em ${R} Menor Harmônica, qual nota cria a sensível que transforma o 5º grau em Dominante (${Vsym})?`,
          options: [n(rootPc + 10, true), M7, P4, M2],
          correctIndex: 1,
          explanation: `A 7ª Maior (${M7}) está apenas ½ tom abaixo de ${R}, gerando a 3ª maior de ${Vsym}!`,
        },
        {
          question: `De quantas em quantas casas um arpejo Diminuto (${M7}°7) se repete exatamente com as MESMAS 4 notas no braço?`,
          options: ['De 2 em 2 casas', 'De 3 em 3 casas (terças menores)', 'De 4 em 4 casas', 'Apenas de 12 em 12 casas'],
          correctIndex: 1,
          explanation: `O acorde dim7 divide a oitava em 4 terças menores iguais (+3 semitons), repetindo o mesmo shape a cada 3 casas!`,
        },
        {
          question: `Qual escala simétrica contém simultaneamente b9, #9, #11 e 13 sobre um acorde Dominante (${R}7)?`,
          options: ['Pentatônica Menor', 'Dom-Dim (Half-Whole Diminished)', 'Escala Maior (Jônio)', 'Dórico'],
          correctIndex: 1,
          explanation: `A escala Dom-Dim (semitom-tom) combina todas as tensões alteradas clássicas sobre o acorde dominante.`,
        },
      ],
      etudeTitle: `Linha Neoclássica b6→7M (${R} Menor Harmônica)`,
      etudeBpm: 96,
      etudeTechniqueFamily: 'sweep_arpeggio',
      etudeBeats,
    };
  }

  // ==========================================================================
  // MODULE 4: MENOR MELÓDICA, LÍDIO DOMINANTE, LÓCRIO #2 & ALTERADA (7ALT)
  // ==========================================================================
  if (moduleId === 'melodic_minor') {
    const M2 = n(rootPc + 2, flat);
    const b3 = n(rootPc + 3, flat);
    const P4 = n(rootPc + 5, flat);
    const P5 = n(rootPc + 7, flat);
    const M6 = n(rootPc + 9, false);
    const M7 = n(rootPc + 11, false);
    const halfStepBelow = n(rootPc + 11, false);

    const f1 = anchorOnString(3, rootPc, 4, 12);
    const etudeBeats: StudyBeat[] = [
      mkBeat(4, f1, '8', '↓'),
      mkBeat(4, f1 + 2, '8', 'h'),
      mkBeat(4, f1 + 3, '8', 'b3'),
      mkBeat(3, f1, '8', '↓'),
      mkBeat(3, f1 + 2, '8', '↑'),
      mkBeat(2, f1 - 1 >= 1 ? f1 - 1 : f1 + 4, '8', '6M'),
      mkBeat(2, f1 + 2, '8', '7M'),
      mkBeat(2, f1 + 3, '4', '~'),
    ];

    return {
      id: 'melodic_minor',
      badge: 'MÓDULO 8 • CONSERVATÓRIO JAZZ / FUSION MODERNO',
      title: `Menor Melódica em ${Rpt}: Lídio Dominante, Lócrio #2 & Escala Alterada`,
      subtitle: `Matriz ${R} Jazz Minor: ${R} – ${M2} – ${b3} – ${P4} – ${P5} – ${M6} – ${M7} (Escala Maior com b3!)`,
      scaleIdForFretboard: 'melodic_min',
      moduleScales: [
        { scaleId: 'melodic_min', roleLabel: 'Menor Melódica (mMaj7)' },
        { scaleId: 'lydian_dom', roleLabel: 'Lídio Dominante (4º • 7#11)' },
        { scaleId: 'locrian_nat2', roleLabel: 'Lócrio #2 (6º • m7b5)' },
        { scaleId: 'altered', roleLabel: 'Alterada 7alt (7º grau)' },
        { scaleId: 'lydian_aug', roleLabel: 'Lídio Aumentado (3º grau)' },
        { scaleId: 'mixolydian_b6', roleLabel: 'Mixolídio b6 (5º grau)' },
      ],
      sections: [
        {
          heading: `1. Por que a Menor Melódica em ${R} é o Santo Graal do Jazz & Fusion?`,
          body: `Diferente da Menor Harmônica, ela NÃO tem salto árabe de 1,5 tom — e NÃO tem nenhuma "avoid note"! Com apenas 1 mudança na Escala Maior de ${R} (${n(rootPc + 4)} → ${b3}), ela gera as 3 escalas mais usadas da música moderna.`,
        },
        {
          heading: `2. O Atalho Genial para Solos: 3 Aplicações Diretas de ${R} Menor Melódica`,
          body: `• 1º Grau (${R}mMaj7 / ${R}m6): use direto ${R} Menor Melódica.\n• 4º Grau (${P4}7#11 — Lídio Dominante): use ${R} Menor Melódica sobre o dominante sem resolução ${P4}7#11 (ou SubV7!).\n• 6º Grau (${M6}m7b5 — Lócrio #2): escolha nº 1 para acordes meio-diminutos.\n• 7º Grau (${halfStepBelow}7alt — ESCALA ALTERADA): toque ${R} Menor Melódica sobre ${halfStepBelow}7alt — contém exatamente 1, b9, #9, 3, #11, b13 e b7!`,
        },
        {
          heading: `3. Regra Prática de Palco em 1 Segundo`,
          body: `Viu um acorde dominante alterado (V7alt)? Toque a Menor Melódica ½ tom ACIMA dele! Viu um dominante #11 / SubV7? Toque a Menor Melódica uma 5ª acima dele. Fácil de visualizar sobre os mesmos shapes do braço!`,
        },
      ],
      harmonicFieldTitle: `Os 7 Modos de ${R} Menor Melódica (Clique para Ouvir)`,
      harmonicField: [
        { roman: 'i(mMaj7)', symbol: `${R}mMaj7`, role: '1º Grau • Jazz Minor (m6/9)', midis: [48 + rootPc, 48 + rootPc + 3, 48 + rootPc + 7, 48 + rootPc + 11] },
        { roman: 'ii(sus b9)', symbol: `${M2}7sus4(b9)`, role: '2º Grau • Dórico b2', midis: [48 + mod12(rootPc + 2), 48 + mod12(rootPc + 7), 60 + rootPc, 60 + mod12(rootPc + 3)] },
        { roman: 'bIII+Maj7', symbol: `${b3}Maj7#5`, role: '3º Grau • Lídio Aumentado', midis: [48 + mod12(rootPc + 3), 48 + mod12(rootPc + 7), 48 + mod12(rootPc + 11), 60 + mod12(rootPc + 5)] },
        { roman: 'IV7#11', symbol: `${P4}7#11`, role: '4º Grau • Lídio Dominante ★', midis: [48 + mod12(rootPc + 5), 48 + mod12(rootPc + 9), 60 + mod12(rootPc + 3), 60 + mod12(rootPc + 11)] },
        { roman: 'V7(b13)', symbol: `${P5}7(b13)`, role: '5º Grau • Mixolídio b6', midis: [48 + mod12(rootPc + 7), 48 + mod12(rootPc + 11), 60 + mod12(rootPc + 5), 60 + mod12(rootPc + 3)] },
        { roman: 'viø9', symbol: `${M6}m9b5`, role: '6º Grau • Lócrio #2 ★', midis: [48 + mod12(rootPc + 9), 60 + rootPc, 60 + mod12(rootPc + 3), 60 + mod12(rootPc + 7)] },
        { roman: 'vii7alt', symbol: `${M7}7alt`, role: '7º Grau • Escala Alterada ★', midis: [48 + mod12(rootPc + 11), 60 + mod12(rootPc + 3), 60 + mod12(rootPc + 9), 60 + mod12(rootPc + 2)] },
      ],
      comparisons: [
        {
          title: `Comparador A vs. B: ${R} Mixolídio vs. ${R} Lídio Dominante (4º M. Melódica)`,
          labelA: `A: ${R} Mixolídio (P4 = ${P4})`,
          midisA: [0, 2, 4, 5, 7, 9, 10, 12].map((iv) => 48 + rootPc + iv),
          labelB: `B: ${R} Lídio Dominante (#4 = ${n(rootPc + 6)} ★)`,
          midisB: [0, 2, 4, 6, 7, 9, 10, 12].map((iv) => 48 + rootPc + iv),
          takeaway: `Elevar a 4ª para #11 elimina o choque com a 3ª e cria a sonoridade instantânea de Scott Henderson / Mike Stern!`,
        },
        {
          title: `Comparador A vs. B: ${R} Frígio Dominante vs. ${R} Escala Alterada (7alt)`,
          labelA: `A: ${R} Frígio Dom. (P5 = ${P5})`,
          midisA: [0, 1, 4, 5, 7, 8, 10, 12].map((iv) => 48 + rootPc + iv),
          labelB: `B: ${R} Alterada (7alt — b9, #9, b5/#11, b13)`,
          midisB: [0, 1, 3, 4, 6, 8, 10, 12].map((iv) => 48 + rootPc + iv),
          takeaway: `A Escala Alterada contém ambas as alterações de 9ª (b9 e #9) e de 5ª (#11 e b13) puxando com força total para o acorde I!`,
        },
      ],
      styleApplications: [
        { style: 'Rock & Metal', text: `Guthrie Govan, Greg Howe e Dream Theater usam Lídio Dominante e ${R} Menor Melódica sobre vamps modernos com #11.` },
        { style: 'Blues', text: `No compasso 4 do Blues (quando I7 vira dominante preparando o IV7), dispare 1 compasso de Escala Alterada!` },
        { style: 'Jazz', text: `Combo ouro do ii–V–I menor: iiø com Lócrio #2 → V7alt com Alterada → i com Menor Melódica.` },
        { style: 'Country', text: `Use a 6ª Maior + 7ª Maior dentro de arpejos m6/9 como coloração sofisticada em baladas Western Swing.` },
      ],
      quiz: [
        {
          question: `Qual única alteração transforma a Escala Maior de ${R} em ${R} Menor Melódica?`,
          options: [`Abaixar a 7ª para b7`, `Abaixar a 3ª Maior para 3ª menor (${b3})`, `Elevar a 4ª para #4`, `Abaixar a 6ª para b6`],
          correctIndex: 1,
          explanation: `Menor Melódica = Escala Maior com b3 (1–2–b3–4–5–6–7)!`,
        },
        {
          question: `Para solar sobre o acorde alterado ${halfStepBelow}7alt usando a Menor Melódica, qual tônica você usa (atalho ½ tom acima)?`,
          options: [`${R} Menor Melódica`, `${P4} Menor Melódica`, `${P5} Menor Melódica`, `${M2} Menor Melódica`],
          correctIndex: 0,
          explanation: `${R} está 1 semitom acima de ${halfStepBelow} — logo ${R} Menor Melódica é o 7º modo (Alterada) de ${halfStepBelow}!`,
        },
        {
          question: `Qual é a escala padrão para um acorde ${R}7#11 (ou Substituto Trítono SubV7)?`,
          options: ['Lídio Dominante (1–2–3–#4–5–6–b7)', 'Frígio', 'Pentatônica Menor', 'Eólio'],
          correctIndex: 0,
          explanation: `Lídio Dominante une o trítono dominante (3–b7) à 11ª aumentada (#4) sem nenhuma nota a evitar.`,
        },
      ],
      etudeTitle: `Estudo Fusion ${R} Menor Melódica (b3 + 6M + 7M)`,
      etudeBpm: 94,
      etudeTechniqueFamily: 'legato',
      etudeBeats,
    };
  }

  // ==========================================================================
  // MODULE 5: II-V-I, VOICE LEADING (GUIDE TONES 3 <-> 7) & SUBV7
  // ==========================================================================
  if (moduleId === 'ii_v_i_guide_tones') {
    const iiRoot = mod12(rootPc + 2) as PitchClass;
    const vRoot = mod12(rootPc + 7) as PitchClass;
    const subVRoot = mod12(rootPc + 1) as PitchClass;

    const iiSym = formatChordSymbol(iiRoot, 'm7', flat);
    const vSym = formatChordSymbol(vRoot, '7', flat);
    const iSym = formatChordSymbol(rootPc, 'Maj7', flat);
    const subVSym = `${n(subVRoot, true)}7`;

    const ii3 = n(iiRoot + 3, flat);
    const ii7 = n(iiRoot + 10, flat);
    const v3 = n(vRoot + 4, flat);
    const v7 = n(vRoot + 10, flat);
    const i3 = n(rootPc + 4, flat);
    const i7 = n(rootPc + 11, flat);

    const fV = anchorOnString(2, mod12(vRoot + 4) as PitchClass, 3, 12);
    const fII7 = Math.min(22, fV + 1);
    const fI3 = Math.max(1, fV - 2);
    const etudeBeats: StudyBeat[] = [
      mkBeat(3, fII7, '4', `b7`),
      mkBeat(3, fV, '4', `→3`),
      mkBeat(4, fII7 + 1, '8', '↓'),
      mkBeat(3, fV, '8', '↑'),
      mkBeat(2, fI3 + 2, '4', `b7`),
      mkBeat(2, fI3 + 1, '4', `→3`),
      mkBeat(1, fI3, '8', '↓'),
      mkBeat(2, fI3 + 1, '2', '~'),
    ];

    return {
      id: 'ii_v_i_guide_tones',
      badge: 'MÓDULO 9 • VOICE LEADING & CADÊNCIA II–V–I',
      title: `Cadência II–V–I em ${Rpt}: Notas-Guia (3ª ↔ 7ª) & Substituto Trítono`,
      subtitle: `${iiSym} → ${vSym} (ou ${subVSym}) → ${iSym} conectados por movimento mínimo de ½ tom`,
      scaleIdForFretboard: 'major',
      moduleScales: [
        { scaleId: 'major', roleLabel: 'Jônio (Sobre IMaj7)' },
        { scaleId: 'dorian', roleLabel: 'Dórico (Sobre iim7)' },
        { scaleId: 'mixolydian', roleLabel: 'Mixolídio (Sobre V7)' },
        { scaleId: 'bebop_dorian', roleLabel: 'Bebop Dórica (ii–V)' },
        { scaleId: 'bebop_dom', roleLabel: 'Bebop Dominante (V7)' },
        { scaleId: 'bebop_maj', roleLabel: 'Barry Harris 6ª Dim' },
        { scaleId: 'lydian_dom', roleLabel: 'Lídio Dom. (SubV7)' },
      ],
      guideToneChain: [
        {
          chordSymbol: iiSym,
          roman: 'iim7',
          thirdName: ii3,
          seventhName: ii7,
          resolutionHint: `b7 (${ii7}) cai ½ tom → ${v3}`,
          midis: [48 + iiRoot, 48 + iiRoot + 3, 48 + iiRoot + 7, 48 + iiRoot + 10],
        },
        {
          chordSymbol: vSym,
          roman: 'V7',
          thirdName: v3,
          seventhName: v7,
          resolutionHint: `b7 (${v7}) cai ½ tom → ${i3}!`,
          midis: [48 + vRoot, 48 + vRoot + 4, 48 + vRoot + 7, 48 + vRoot + 10],
        },
        {
          chordSymbol: iSym,
          roman: 'IMaj7',
          thirdName: i3,
          seventhName: i7,
          resolutionHint: `Pouso perfeito em ${i3} (3ª) / ${i7} (7M)`,
          midis: [48 + rootPc, 48 + rootPc + 4, 48 + rootPc + 7, 48 + rootPc + 11],
        },
      ],
      sections: [
        {
          heading: `1. O Magnetismo das Notas-Guia (3ª e 7ª) em ${iiSym} → ${vSym} → ${iSym}`,
          body: `Você não precisa correr 100 notas por segundo para soar como improvisador mestre! Apenas conecte a 3ª e a 7ª de cada acorde:\n• A 7ª de ${iiSym} (${ii7}) cai ½ tom e vira a 3ª de ${vSym} (${v3}).\n• A 7ª de ${vSym} (${v7}) cai ½ tom e vira a 3ª de ${iSym} (${i3}).\nEsses dois fios invisíveis desenham a harmonia inteira mesmo sem banda te acompanhando!`,
        },
        {
          heading: `2. O Substituto Trítono (${subVSym}) e o Mesmo Trítono`,
          body: `${vSym} e ${subVSym} compartilham EXATAMENTE as mesmas duas notas-guia invertidas (o trítono entre ${v3} e ${v7})! Ao substituir ${vSym} por ${subVSym}, o baixo passa a andar cromaticamente: ${n(iiRoot)} → ${n(subVRoot, true)} → ${R}!`,
        },
        {
          heading: `3. Como Praticar no Braço Hoje`,
          body: `Use o Modo Solo (na aba 4. Treino Plugado) mirando apenas 3ªs e 7ªs, ou treine o estudo de Voice Leading abaixo tocando as duas resoluções cromáticas (${ii7} → ${v3} e ${v7} → ${i3}) na mesma região!`,
        },
      ],
      harmonicFieldTitle: `Progressões II–V–I (Maior, Menor & SubV7) em ${R}`,
      harmonicField: [
        { roman: 'iim7', symbol: iiSym, role: `Subdominante (${ii3}, ${ii7})`, midis: [48 + iiRoot, 48 + iiRoot + 3, 48 + iiRoot + 7, 48 + iiRoot + 10] },
        { roman: 'V13', symbol: `${n(vRoot, flat)}13`, role: `Dominante Rico (${v3}, ${v7})`, midis: [48 + vRoot, 48 + vRoot + 4, 48 + vRoot + 10, 60 + vRoot + 9] },
        { roman: 'bII7 (SubV)', symbol: subVSym, role: `Mesmo Trítono (${v3}/${v7})`, midis: [48 + subVRoot, 48 + subVRoot + 4, 48 + subVRoot + 7, 48 + subVRoot + 10] },
        { roman: 'IMaj9', symbol: `${R}Maj9`, role: `Repouso (${i3}, ${i7})`, midis: [48 + rootPc, 48 + rootPc + 4, 48 + rootPc + 11, 60 + rootPc + 2] },
        { roman: 'iiø (Menor)', symbol: `${n(iiRoot, flat)}m7b5`, role: 'II–V–i Menor', midis: [48 + iiRoot, 48 + iiRoot + 3, 48 + iiRoot + 6, 48 + iiRoot + 10] },
        { roman: 'im6/9', symbol: `${R}m6/9`, role: 'Tônica Menor Elegante', midis: [48 + rootPc, 48 + rootPc + 3, 48 + rootPc + 9, 60 + rootPc + 2] },
      ],
      comparisons: [
        {
          title: `Comparador A vs. B: Cadência Clássica (${vSym} → ${iSym}) vs. Baixo Cromático (${subVSym} → ${iSym})`,
          labelA: `A: ${iiSym} → ${vSym} → ${iSym}`,
          midisA: [48 + iiRoot, 48 + vRoot, 48 + rootPc, 60 + rootPc],
          labelB: `B: ${iiSym} → ${subVSym} → ${iSym} (Desce ½ tom!)`,
          midisB: [48 + iiRoot, 48 + subVRoot, 48 + rootPc, 60 + rootPc],
          takeaway: `Ouça como ${subVSym} cria linha de baixo cromática elegante (${n(iiRoot)} → ${n(subVRoot, true)} → ${R}) preservando a mesma tensão de 3ª e 7ª!`,
        },
        {
          title: `Comparador A vs. B: Movimento de Notas-Guia (${ii7} → ${v3} vs. Salto de Tônicas)`,
          labelA: `A: Guia Suave ${ii7} → ${v3} (½ tom!)`,
          midisA: [48 + mod12(iiRoot + 10), 48 + mod12(vRoot + 4)],
          labelB: `B: Apenas Tônicas ${n(iiRoot)} → ${n(vRoot)}`,
          midisB: [48 + iiRoot, 48 + vRoot],
          takeaway: `A transição de 1 casa (${ii7} → ${v3}) faz o ouvinte sentir a troca do acorde instantaneamente!`,
        },
      ],
      styleApplications: [
        { style: 'Rock & Metal', text: `Baladas modernas e solos melódicos de Gary Moore / Andy Timmons brilham ao mirar a 3ª do acorde exatamente no tempo 1 da mudança.` },
        { style: 'Blues', text: `Nos compassos 9–10 de um Jazz-Blues, transforme o V–IV em ${iiSym} → ${vSym} para soar como Larry Carlton.` },
        { style: 'Jazz', text: `Base de 80% do repertório (Autumn Leaves, All The Things You Are, Blue Bossa) — estude nos 12 tons!` },
        { style: 'Country', text: `Movimentos internos de 6ªs descendo por meio tom entre os acordes I e V.` },
      ],
      quiz: [
        {
          question: `Em ${iiSym} → ${vSym} → ${iSym}, para onde resolve naturalmente por ½ tom a 7ª de ${iiSym} (${ii7})?`,
          options: [`Para a 3ª Maior de ${vSym} (${v3})`, `Para a 5ª de ${iiSym}`, `Para a 4ª aumentada`, `Para uma pausa obrigatória`],
          correctIndex: 0,
          explanation: `${ii7} desce exatamente 1 semitom para se tornar a 3ª Maior (${v3}) do acorde dominante ${vSym}!`,
        },
        {
          question: `Por que ${subVSym} substitui perfeitamente ${vSym} antes de resolver em ${iSym}?`,
          options: ['Porque compartilha o mesmo trítono de notas-guia (3ª e 7ª invertidas)', 'Porque tem a mesma tônica', 'Porque é uma tríade diminuta', 'Porque elimina a 3ª'],
          correctIndex: 0,
          explanation: `O trítono (${v3} ↔ ${v7}) é idêntico nos dois acordes dominantes separados por ½ oitava!`,
        },
        {
          question: `Qual movimento cria o baixo cromático descendente até ${iSym}?`,
          options: [`${iiSym} → ${subVSym} → ${iSym}`, `${iiSym} → ${n(rootPc + 5)}Maj7 → ${iSym}`, `${n(rootPc + 5)}m7 → ${iSym}`, `${vSym} → ${iiSym}`],
          correctIndex: 0,
          explanation: `${n(iiRoot)} → ${n(subVRoot, true)} → ${R} caminha em semitons contínuos até a tônica!`,
        },
      ],
      etudeTitle: `Guide-Tone Chain ${iiSym} → ${vSym} → ${iSym}`,
      etudeBpm: 88,
      etudeTechniqueFamily: 'enclosures',
      etudeBeats,
    };
  }

  // ==========================================================================
  // MODULE 7: TRÍADES, SPREAD TRIADS & CAGED AVANÇADO
  // ==========================================================================
  if (moduleId === 'triads_spread_caged') {
    const M3 = n(rootPc + 4, false);
    const P5 = n(rootPc + 7, false);
    const ivRoot = mod12(rootPc + 5) as PitchClass;
    const vRoot = mod12(rootPc + 7) as PitchClass;
    const viRoot = mod12(rootPc + 9) as PitchClass;
    const fBase = anchorOnString(3, rootPc, 2, 10);

    const etudeBeats: StudyBeat[] = [
      mkBeat(4, fBase, '8', '↓'),
      mkBeat(3, fBase + 2, '8', '↑'),
      mkBeat(1, fBase + 2, '8', 'hyb'),
      mkBeat(3, fBase + 2, '8', '↓'),
      mkBeat(4, fBase + 5, '8', '↓'),
      mkBeat(3, fBase + 7, '8', '↑'),
      mkBeat(1, fBase + 7, '8', 'hyb'),
      mkBeat(3, fBase + 7, '8', '↓'),
      mkBeat(4, fBase + 7, '8', '↓'),
      mkBeat(3, fBase + 9, '8', '↑'),
      mkBeat(1, fBase + 9, '8', 'hyb'),
      mkBeat(1, fBase + 2, '4', '~'),
    ];

    return {
      id: 'triads_spread_caged',
      badge: 'MÓDULO 3 • TRÍADES FECHADAS, SPREAD TRIADS & CAGED AVANÇADO',
      title: `Tríades, Spread Triads & CAGED em ${Rpt}: Arquitetura Vertical e Horizontal`,
      subtitle: `Conecte inversões 1–3–5, Tríades Abertas (1–5–3 em salto de corda) e os 5 desenhos CAGED sem pensar em shapes soltos`,
      scaleIdForFretboard: 'major',
      moduleScales: [
        { scaleId: 'major', roleLabel: 'Escala Maior (Tríades I–VII)' },
        { scaleId: 'minor', roleLabel: 'Menor Natural (Tríades Menores)' },
        { scaleId: 'penta_major', roleLabel: 'Penta Maior (Âncora CAGED)' },
        { scaleId: 'lydian', roleLabel: 'Lídio (Spread Triads #11)' },
      ],
      sections: [
        {
          heading: `1. Por que Tríades (1–3–5) Vencem Escalas em 90% das Mudanças de Acorde em ${R}`,
          body: `Quando você toca apenas a escala linear de ${R} Maior, todas as notas parecem iguais. Ao visualizar tríades fechadas nas cordas 1-2-3 e 2-3-4 (Fundamental: 1-3-5; 1ª Inversão: 3-5-1; 2ª Inversão: 5-1-3), você enxerga imediatamente onde pousar a 3ª (${M3}) e a 5ª (${P5}) sobre cada acorde da música.`,
        },
        {
          heading: `2. Spread Triads (1–5–3): O Segredo Orquestral de Eric Johnson e Mateus Asato`,
          body: `Pegue a tríade fechada de ${R} (${R}–${M3}–${P5}) e jogue a 3ª (${M3}) uma oitava acima. Em vez de 1–3–5 apertados, você obtém 1–5–3 aberto em cordas não adjacentes. Sobre progressões I–IV–V ou i–bVI–bVII, Spread Triads soam largas como arranjo de piano.`,
        },
        {
          heading: `3. CAGED Avançado sem "Caixas Presas"`,
          body: `As 5 formas CAGED (C–A–G–E–D) compartilham exatamente as mesmas tríades diagonais! Na mesma região do braço em ${R}, você move apenas 1 ou 2 dedos para transformar ${R} (I) em ${n(ivRoot, flat)} (IV) ou ${n(viRoot, flat)}m (vi) com condução de voz mínima.`,
        },
      ],
      harmonicFieldTitle: `Progressão I – V – vi – IV em Tríades e Spreads (${R})`,
      harmonicField: [
        { roman: 'I (Spread)', symbol: `${R}`, role: `Tríade Aberta ${R}–${P5}–${M3}`, midis: [48 + rootPc, 48 + rootPc + 7, 60 + rootPc + 4] },
        { roman: 'V/3 (1ª Inv)', symbol: `${formatChordSymbol(vRoot, 'Maj')}/${n(vRoot + 4)}`, role: 'Baixo na 3ª (voice leading)', midis: [48 + mod12(vRoot + 4), 48 + vRoot + 7, 60 + vRoot] },
        { roman: 'vi (Spread)', symbol: `${formatChordSymbol(viRoot, 'm')}`, role: `Tríade Menor Aberta (1–5–b3)`, midis: [48 + viRoot, 48 + viRoot + 7, 60 + viRoot + 3] },
        { roman: 'IV (Spread)', symbol: `${formatChordSymbol(ivRoot, 'Maj')}`, role: `Subdominante Aberto`, midis: [48 + ivRoot, 48 + ivRoot + 7, 60 + ivRoot + 4] },
      ],
      comparisons: [
        {
          title: `Comparador A vs. B: Tríade Fechada (${R} 1–3–5) vs. Spread Triad (${R} 1–5–3)`,
          labelA: `A: Tríade Fechada (${R}–${M3}–${P5})`,
          midisA: [48 + rootPc, 48 + rootPc + 4, 48 + rootPc + 7],
          labelB: `B: Spread Triad (${R}–${P5}–${M3} oitava)`,
          midisB: [48 + rootPc, 48 + rootPc + 7, 60 + rootPc + 4],
          takeaway: 'Perceba como elevar a 3ª uma oitava acima abre espaço entre graves e agudos com som cristalino!',
        },
        {
          title: `Comparador A vs. B: Salto de Acordes vs. Inversão por Proximidade em ${R}`,
          labelA: 'A: Tudo em Posição Fundamental',
          midisA: [48 + rootPc, 48 + rootPc + 4, 48 + rootPc + 7, 48 + ivRoot, 48 + ivRoot + 4, 48 + ivRoot + 7],
          labelB: 'B: Vozes Guias Próximas (CAGED)',
          midisB: [48 + rootPc, 48 + rootPc + 4, 48 + rootPc + 7, 48 + rootPc, 48 + ivRoot + 4, 48 + ivRoot + 5],
          takeaway: 'Manter a nota comum no mesmo dedo reduz deslocamento e faz a base soar coesa.',
        },
      ],
      styleApplications: [
        { style: 'Rock & Metal', text: `Riffs limpos estilo Andy Summers, John Petrucci e solos melódicos de Angra arpejando tríades com add9.` },
        { style: 'Blues', text: `Tríades maiores agudas (cordas 1-2-3) respondendo a frases pentatônicas em I7–IV7–V7.` },
        { style: 'Jazz', text: `Upper structures: tocar a tríade do II ou bVI em cima do baixo de um acorde dominante.` },
        { style: 'Country', text: `Inversões móveis de tríades com pedal de corda solta e palhetada híbrida estilo Brent Mason / Eric Johnson.` },
      ],
      quiz: [
        {
          question: `Como se constrói uma Spread Triad (tríade aberta) de ${R}?`,
          options: [`Tocando 1 – 5 – 3 (com a 3ª ${M3} uma oitava acima)`, `Tocando 1 – b2 – 5`, `Dobrando apenas a 5ª em 3 cordas`, `Eliminando a 3ª`],
          correctIndex: 0,
          explanation: `A fórmula 1–5–3 envia a 3ª (${M3}) para uma oitava superior, criando sonoridade aberta e cantável.`,
        },
        {
          question: `Na 1ª inversão de uma tríade Maior de ${R}, qual nota está no grave?`,
          options: [`A 3ª Maior (${M3})`, `A Tônica (${R})`, `A 5ª Justa (${P5})`, `A 7ª Menor`],
          correctIndex: 0,
          explanation: 'Fundamental = 1 no baixo; 1ª inversão = 3 no baixo; 2ª inversão = 5 no baixo.',
        },
        {
          question: 'Por que estudar tríades nas cordas agudas (1-2-3 e 2-3-4) melhora o improviso imediato?',
          options: [
            'Expõe os chord tones exatos (1, 3, 5) em cada região CAGED sem tocar escalas genéricas',
            'Impede o uso de bends',
            'Substitui a afinação padrão',
            'Elimina acordes menores',
          ],
          correctIndex: 0,
          explanation: 'Enxergar as 3 notas estruturais de cada acorde dentro da caixa CAGED garante solos conectados à harmonia.',
        },
      ],
      etudeTitle: `Spread Triads & CAGED (I – IV – V) em ${R}`,
      etudeBpm: 108,
      etudeTechniqueFamily: 'hybrid_picking',
      etudeBeats,
    };
  }

  // ==========================================================================
  // MODULE 8: JAZZ II-V-I & VOICINGS DROP 2 / DROP 3
  // ==========================================================================
  if (moduleId === 'jazz_251_drop23') {
    const iiRoot = mod12(rootPc + 2) as PitchClass;
    const vRoot = mod12(rootPc + 7) as PitchClass;
    const subVRoot = mod12(rootPc + 1) as PitchClass;
    const iiSym = formatChordSymbol(iiRoot, 'm7');
    const vSym = formatChordSymbol(vRoot, '7');
    const iSym = formatChordSymbol(rootPc, 'Maj7');
    const subVSym = formatChordSymbol(subVRoot, '7');

    const ii3 = n(iiRoot + 3, true);
    const ii7 = n(iiRoot + 10, true);
    const v3 = n(vRoot + 4, false);
    const v7 = n(vRoot + 10, true);
    const i3 = n(rootPc + 4, false);
    const i7 = n(rootPc + 11, false);

    const fBase = anchorOnString(4, iiRoot, 2, 10);
    const etudeBeats: StudyBeat[] = [
      mkBeat(5, fBase, '8', '↓'),
      mkBeat(4, fBase, '8', '↑'),
      mkBeat(3, fBase + 1, '8', '↓'),
      mkBeat(2, fBase + 1, '8', '↑'),
      mkBeat(5, fBase + 5, '8', '↓'),
      mkBeat(4, fBase + 4, '8', '↑'),
      mkBeat(3, fBase + 5, '8', '↓'),
      mkBeat(2, fBase + 5, '8', '↑'),
      mkBeat(5, fBase - 1, '4', '↓'),
      mkBeat(4, fBase, '4', '~'),
    ];

    return {
      id: 'jazz_251_drop23',
      badge: 'MÓDULO 10 • JAZZ II–V–I & VOICINGS DROP 2 / DROP 3',
      title: `Jazz ii–V–I, Comping & Voicings Drop 2 / Drop 3 em ${Rpt}`,
      subtitle: `Comping moderno (${iiSym} → ${vSym} → ${iSym}) com abertura Drop 2 (4-3-2-1) e Drop 3 (6-4-3-2) nos 12 tons`,
      scaleIdForFretboard: 'dorian',
      moduleScales: [
        { scaleId: 'dorian', roleLabel: 'Dórico (ii7)' },
        { scaleId: 'altered', roleLabel: 'Alterada (V7alt)' },
        { scaleId: 'lydian_dom', roleLabel: 'Lídio Dom. (SubV7)' },
        { scaleId: 'bebop_maj', roleLabel: 'Barry Harris 6ª Dim (Chord-Melody)' },
        { scaleId: 'melodic_min', roleLabel: 'Menor Melódica (i m6/9)' },
      ],
      guideToneChain: [
        {
          roman: 'ii7',
          chordSymbol: iiSym,
          thirdName: ii3,
          seventhName: ii7,
          resolutionHint: `${ii7} (b7) cai ½ tom → ${v3} (3ª de ${vSym})`,
          midis: [48 + iiRoot, 48 + mod12(iiRoot + 3), 48 + mod12(iiRoot + 10), 60 + mod12(iiRoot + 7)],
        },
        {
          roman: 'V7 / SubV7',
          chordSymbol: vSym,
          thirdName: v3,
          seventhName: v7,
          resolutionHint: `${v7} (b7) cai ½ tom → ${i3} (3ª de ${iSym})`,
          midis: [48 + vRoot, 48 + mod12(vRoot + 4), 48 + mod12(vRoot + 10), 60 + mod12(vRoot + 7)],
        },
        {
          roman: 'Imaj7',
          chordSymbol: iSym,
          thirdName: i3,
          seventhName: i7,
          resolutionHint: `Drop 2/3 pousa em ${iSym} com corda aguda cantando!`,
          midis: [48 + rootPc, 48 + mod12(rootPc + 4), 48 + mod12(rootPc + 7), 48 + mod12(rootPc + 11)],
        },
      ],
      sections: [
        {
          heading: `1. Mecânica Real de Drop 2 vs. Drop 3 em ${R}`,
          body: `Em um acorde fechado de 4 vozes (de baixo para cima: A–B–C–D): no Drop 2 pegamos a 2ª voz mais aguda (C) e descemos 1 oitava (vira C–A–B–D, tocado em 4 cordas seguidas 4-3-2-1 ou 5-4-3-2). No Drop 3 pegamos a 3ª voz mais aguda (B) e descemos 1 oitava (B–A–C–D), pulando 1 corda entre o baixo e o bloco agudo (cordas 6-4-3-2 ou 5-3-2-1) — perfeito para walking bass + acorde juntos!`,
        },
        {
          heading: `2. Condução de Notas-Guia no II–V–I (${iiSym} → ${vSym} → ${iSym})`,
          body: `Sem mover quase nenhum dedo no braço, a 7ª de ${iiSym} (${ii7}) vira a 3ª de ${vSym} (${v3}) descendo 1 casa, e a 7ª de ${vSym} (${v7}) vira a 3ª de ${iSym} (${i3}). Trocar apenas 2 notas mantém o comping elegante e deixa espaço livre para a voz aguda fazer melodia (Chord Melody).`,
        },
        {
          heading: `3. Substituição SubV7 (${subVSym}) e Aproximações de Comping`,
          body: `Substituir ${vSym} por ${subVSym} (mesmo trítono ${v3}–${v7}) cria um baixo cromático ${n(iiRoot)} → ${n(subVRoot, true)} → ${R} tanto em voicings Drop 2 quanto Drop 3.`,
        },
      ],
      harmonicFieldTitle: `Cadência Jazz ii–V–I & Dominantes Secundários (${R})`,
      harmonicField: [
        { roman: 'ii7 (Drop 2)', symbol: iiSym, role: `Dórico • Guias ${ii3} / ${ii7}`, midis: [48 + iiRoot, 48 + mod12(iiRoot + 7), 48 + mod12(iiRoot + 10), 60 + mod12(iiRoot + 3)] },
        { roman: 'V7 (Drop 3)', symbol: vSym, role: `Mixolídio / 7alt • Guias ${v3} / ${v7}`, midis: [48 + vRoot, 48 + mod12(vRoot + 10), 60 + mod12(vRoot + 4), 60 + mod12(vRoot + 7)] },
        { roman: 'SubV7', symbol: subVSym, role: `Baixo cromático até ${iSym}`, midis: [48 + subVRoot, 48 + mod12(subVRoot + 10), 60 + mod12(subVRoot + 4), 60 + mod12(subVRoot + 7)] },
        { roman: 'Imaj7 (Drop 2)', symbol: iSym, role: `Jônio / Lídio • Guias ${i3} / ${i7}`, midis: [48 + rootPc, 48 + mod12(rootPc + 7), 48 + mod12(rootPc + 11), 60 + mod12(rootPc + 4)] },
      ],
      comparisons: [
        {
          title: `Comparador A vs. B: Drop 2 (4 cordas seguidas) vs. Drop 3 (baixo isolado) em ${iSym}`,
          labelA: `A: ${iSym} Drop 2 (compacto)`,
          midisA: [48 + mod12(rootPc + 7), 48 + rootPc, 60 + mod12(rootPc + 4), 60 + mod12(rootPc + 11)],
          labelB: `B: ${iSym} Drop 3 (aberto 6-4-3-2)`,
          midisB: [48 + rootPc, 48 + mod12(rootPc + 11), 60 + mod12(rootPc + 4), 60 + mod12(rootPc + 7)],
          takeaway: 'Drop 3 separa o baixo das vozes agudas, soando quase como piano + contrabaixo no comping solo!',
        },
        {
          title: `Comparador A vs. B: V7 Tradicional (${vSym}) vs. SubV7 (${subVSym})`,
          labelA: `A: ${iiSym} → ${vSym} → ${iSym}`,
          midisA: [48 + iiRoot, 48 + vRoot, 48 + rootPc],
          labelB: `B: ${iiSym} → ${subVSym} → ${iSym}`,
          midisB: [48 + iiRoot, 48 + subVRoot, 48 + rootPc],
          takeaway: `Note o movimento suave de ½ tom no baixo (${n(subVRoot, true)} → ${R}) resolvendo em ${iSym}.`,
        },
      ],
      styleApplications: [
        { style: 'Rock & Metal', text: `Acordes Drop 2/3 limpos dão brilho cinematográfico em intros de Dream Theater, Plini e Avenged Sevenfold (Cosmic).` },
        { style: 'Blues', text: `Use Drop 3 de 9ª e 13ª nos 4 primeiros compassos para soar como Robben Ford ou Scott Henderson.` },
        { style: 'Jazz', text: `Essencial para Joe Pass, Wes Montgomery e Ted Greene em Chord Melody nos 12 tons.` },
        { style: 'Country', text: `Western Swing usa voicings Drop 2 móveis deslizando ½ tom abaixo do acorde alvo.` },
      ],
      quiz: [
        {
          question: `Como se obtém um voicing Drop 3 a partir de uma tétrade fechada (A–B–C–D da grave para a aguda)?`,
          options: ['Descendo a 3ª nota mais aguda (B) uma oitava', 'Descendo a nota mais aguda', 'Eliminando a tônica e a 5ª', 'Doblando a 7ª'],
          correctIndex: 0,
          explanation: 'Drop 3 derruba a 3ª voz a partir do topo em 1 oitava, criando um salto de corda entre o baixo e as 3 agudas!',
        },
        {
          question: `No ciclo ${iiSym} → ${vSym} → ${iSym}, qual nota de ${iiSym} vira a 3ª de ${vSym} (${v3})?`,
          options: [`A 7ª menor de ${iiSym} (${ii7}) descendo ½ tom`, `A tônica de ${iiSym}`, `A 5ª de ${iSym}`, `A 9ª aumentada`],
          correctIndex: 0,
          explanation: `${ii7} resolve suavemente 1 semitom abaixo para formar o trítono com ${v7}!`,
        },
        {
          question: 'Quais conjuntos de cordas hospedam tradicionalmente os shapes Drop 2 completos?',
          options: ['4-3-2-1 e 5-4-3-2 (e 6-5-4-3)', 'Apenas 6-3-2-1', 'Somente cordas soltas', 'Apenas 2 cordas'],
          correctIndex: 0,
          explanation: 'Drop 2 usa 4 cordas adjacentes (como 4-3-2-1 e 5-4-3-2), enquanto Drop 3 pula uma corda (6-4-3-2 e 5-3-2-1).',
        },
      ],
      etudeTitle: `Voice Leading ii–V–I & Drop 2/3 em ${R}`,
      etudeBpm: 92,
      etudeTechniqueFamily: 'sweep_arpeggio',
      etudeBeats,
    };
  }

  // ==========================================================================
  // MODULE 9: COUNTRY HYBRID PICKING & DOUBLE-STOPS (CHICKEN PICKIN')
  // ==========================================================================
  if (moduleId === 'country_hybrid_doublestops') {
    const IV = n(rootPc + 5, flat);
    const V = n(rootPc + 7, false);
    const M3 = n(rootPc + 4, false);
    const b3 = n(rootPc + 3, true);
    const M6 = n(rootPc + 9, false);
    const b7 = n(rootPc + 10, true);
    const fBase = anchorOnString(2, rootPc, 2, 10);

    const etudeBeats: StudyBeat[] = [
      mkBeat(4, fBase, '16', '↓'),
      mkBeat(2, fBase + 1, '16', 'hyb'),
      mkBeat(3, fBase - 1, '16', '↓'),
      mkBeat(3, fBase, '16', 'h'),
      mkBeat(2, fBase + 1, '8', 'hyb'),
      mkBeat(1, fBase, '8', 'anl'),
      mkBeat(3, fBase + 2, '16', '↓'),
      mkBeat(2, fBase + 3, '16', 'hyb'),
      mkBeat(1, fBase + 2, '16', 'b(1T)'),
      mkBeat(2, fBase + 3, '16', 'rel'),
      mkBeat(3, fBase, '8', '↓'),
      mkBeat(2, fBase + 1, '4', '~'),
    ];

    return {
      id: 'country_hybrid_doublestops',
      badge: 'MÓDULO 11 • COUNTRY HYBRID PICKING, DOUBLE-STOPS & 6ªs',
      title: `Country Hybrid Picking, Double-Stops & Pedal Steel Bends em ${Rpt}`,
      subtitle: `Ataque híbrido (Palheta + Dedos m/a), sextas paralelas, aproximação b3→3 e string skipping estilo Brent Mason & Albert Lee`,
      scaleIdForFretboard: 'mixolydian',
      moduleScales: [
        { scaleId: 'mixolydian', roleLabel: 'Mixolídio (Country/Rock)' },
        { scaleId: 'blues_major', roleLabel: 'Blues Maior (b3→3 + 6M)' },
        { scaleId: 'penta_major', roleLabel: 'Penta Maior (Shapes Country)' },
        { scaleId: 'dorian', roleLabel: 'Dórico (Turnarounds)' },
      ],
      sections: [
        {
          heading: `1. Mecânica da Palhetada Híbrida (P + m/a) com "Snap" Percussivo`,
          body: `No Country Moderno (e também em Eric Johnson / Guthrie Govan), a palheta ataca as cordas graves (6ª, 5ª ou 4ª) enquanto os dedos médio (m) e anelar (a) puxam as cordas agudas (3ª, 2ª e 1ª). Puxar levemente para fora da escala produz o estalo clássico do Chicken Pickin’.`,
        },
        {
          heading: `2. O Código Country em ${R}7: Hibridização b3 → 3 + 6ª Maior (${M6})`,
          body: `O som country autoral mistura a Pentatônica Maior (${R}–${n(rootPc + 2)}–${M3}–${n(rootPc + 7)}–${M6}) com hammer-ons cromáticos da 3ª menor (${b3}) para a 3ª Maior (${M3}), adicionando a b7 (${b7}) nos acordes dominantes I7, IV7 e V7.`,
        },
        {
          heading: `3. Double-Stops em 3ªs e 6ªs + Pedal Steel Bends`,
          body: `Tocar duas cordas simultâneas em intervalos de 6ªs (cordas 3 e 1 ou 4 e 2) ou segurar a nota aguda na 2ª corda enquanto faz bend de 1 Tom na 3ª corda simula exatamente uma guitarra Pedal Steel em ${R}!`,
        },
      ],
      harmonicFieldTitle: `Acordes & Double-Stops Country em ${R} (Clique para Ouvir)`,
      harmonicField: [
        { roman: 'I6 / I7', symbol: `${R}6`, role: `Estável Country (${M3} + ${M6})`, midis: [48 + rootPc, 48 + rootPc + 4, 48 + rootPc + 7, 48 + rootPc + 9] },
        { roman: 'IV7 (Double-Stop)', symbol: `${IV}9`, role: `Subdominante Chicken Pickin'`, midis: [48 + mod12(rootPc + 5), 48 + mod12(rootPc + 9), 48 + mod12(rootPc + 3), 60 + mod12(rootPc + 7)] },
        { roman: 'V13', symbol: `${V}13`, role: `Turnaround Brilhante`, midis: [48 + mod12(rootPc + 7), 48 + mod12(rootPc + 11), 48 + mod12(rootPc + 5), 60 + mod12(rootPc + 4)] },
        { roman: 'b3→3 Slur', symbol: `${R}(b3→3)`, role: `Liga azul/country (${b3} → ${M3})`, midis: [48 + rootPc, 48 + mod12(rootPc + 3), 48 + mod12(rootPc + 4), 48 + mod12(rootPc + 7)] },
      ],
      comparisons: [
        {
          title: `Comparador A vs. B: Penta Menor Pura vs. Country b3→3 + 6ª Maior (${M6}) em ${R}`,
          labelA: `A: Só Penta Menor (${R}–${b3}–${n(rootPc + 5)}–${n(rootPc + 7)}–${b7})`,
          midisA: [48 + rootPc, 48 + mod12(rootPc + 3), 48 + mod12(rootPc + 5), 48 + mod12(rootPc + 7), 48 + mod12(rootPc + 10)],
          labelB: `B: Country Híbrida (${R}–${b3}→${M3}–${n(rootPc + 7)}–${M6})`,
          midisB: [48 + rootPc, 48 + mod12(rootPc + 3), 48 + mod12(rootPc + 4), 48 + mod12(rootPc + 7), 48 + mod12(rootPc + 9)],
          takeaway: `Trocar o salto reto pelo ligado ${b3}→${M3} somado à 6ª (${M6}) cria o balanço alegre imediato do Country!`,
        },
        {
          title: `Comparador A vs. B: Nota Isolada vs. Double-Stop em 6ª Paralela (${R})`,
          labelA: `A: Nota Única (${R})`,
          midisA: [60 + rootPc, 62 + rootPc, 64 + rootPc],
          labelB: `B: Double-Stop em 6ª (${M3} + ${R})`,
          midisB: [48 + mod12(rootPc + 4), 60 + rootPc],
          takeaway: 'Sextas paralelas espessam o solo mesmo sem guitarra base atrás.',
        },
      ],
      styleApplications: [
        { style: 'Rock & Metal', text: `Zakk Wylde (banjo rolls), John 5 e Guthrie Govan injetam chicken pickin’ de alta velocidade em solos modernos.` },
        { style: 'Blues', text: `T-Bone Walker, Chuck Berry e Stevie Ray Vaughan usam double-stops na 1ª e 2ª cordas no turnaround.` },
        { style: 'Jazz', text: `Chet Atkins e Danny Gatton fundiram walking bass no polegar/palheta com acordes sincronizados nos dedos.` },
        { style: 'Country', text: `Vocabulário essencial de Albert Lee, Brad Paisley e Brent Mason nos 12 tons.` },
      ],
      quiz: [
        {
          question: 'O que caracteriza tecnicamente a Palhetada Híbrida (Hybrid Picking)?',
          options: [
            'Palheta nas notas graves + dedos médio/anelar puxando cordas agudas simultaneamente ou em salto',
            'Tocar usando apenas a mão esquerda (tap)',
            'Usar duas palhetas na mesma mão',
            'Desligar todos os captadores',
          ],
          correctIndex: 0,
          explanation: 'Combinar palheta + dedos m/a libera saltos de cordas rápidos e ataques percussivos limpos.',
        },
        {
          question: `Qual movimento cria a sonoridade Country mais imediata sobre o acorde ${R}7?`,
          options: [`Hammer-on ${b3} → ${M3} seguido de 6ª Maior (${M6})`, `Evitar a 3ª Maior`, `Tocar só tônicas em oitavas graves`, `Usar apenas modo Lócrio`],
          correctIndex: 0,
          explanation: `Resolver da 3ª menor (${b3}) para a 3ª Maior (${M3}) com a 6ª Maior (${M6}) sintetiza o DNA Country/Mixolídio.`,
        },
        {
          question: 'Como simular um bend de Pedal Steel na guitarra padrão?',
          options: [
            'Segurar uma nota fixa na 2ª corda enquanto faz bend de 1 Tom na 3ª corda logo abaixo',
            'Desafinar o instrumento ao vivo',
            'Usar apenas corda 6 solta',
            'Tocar harmônicos naturais em todas as casas',
          ],
          correctIndex: 0,
          explanation: 'A dissonância que se resolve em consonância uníssona/sexta no bend oblíquo imita perfeitamente a alavanca da Pedal Steel!',
        },
      ],
      etudeTitle: `Hybrid Picking & Double-Stops Country em ${R}`,
      etudeBpm: 116,
      etudeTechniqueFamily: 'hybrid_picking',
      etudeBeats,
    };
  }

  // ==========================================================================
  // MODULE 6: RÍTMICA AVANÇADA, COMPASSOS ÍMPARES (5/4, 7/8) & POLIRRITMIA
  // ==========================================================================
  const f6 = anchorOnString(5, rootPc, 0, 10);
  const etudeBeats: StudyBeat[] = [
    mkBeat(6, f6, '8', 'PM'),
    mkBeat(6, f6 + 7, '8', '↓'),
    mkBeat(6, f6, '8', 'PM'),
    mkBeat(6, f6 + 5, '8', '↓'),
    mkBeat(6, f6, '8', 'PM'),
    mkBeat(6, f6 + 3, '8', '↓'),
    mkBeat(6, f6 + 2, '8', '↑'),
    mkBeat(6, f6, '8', 'PM'),
    mkBeat(6, f6 + 7, '8', '↓'),
    mkBeat(6, f6, '8', 'PM'),
    mkBeat(6, f6 + 10, '8', '↓'),
    mkBeat(6, f6 + 8, '8', '↑'),
    mkBeat(6, f6 + 7, '8', '↓'),
    mkBeat(6, f6, '8', '~'),
  ];

  return {
    id: 'rhythm_polyrhythm',
    badge: 'MÓDULO 12 • POLIRRITMIA, HEMÍOLAS & ÍMPARES (5/4, 7/8)',
    title: `Rítmica Avançada em ${Rpt}: Polirritmia (3:2 / 4:3 / 5:4) & Compassos Ímpares`,
    subtitle: `Subgrupos 2+2+3, 3+2+2 e deslocamento métrico aplicados ao braço e ao metrônomo hardware`,
    scaleIdForFretboard: 'penta_minor',
    moduleScales: [
      { scaleId: 'penta_minor', roleLabel: 'Penta Menor (Grupos de 3/5/7)' },
      { scaleId: 'phrygian', roleLabel: 'Frígio (Riffs Ímpares)' },
      { scaleId: 'harmonic_min', roleLabel: 'Menor Harmônica (Sextinas Prog)' },
      { scaleId: 'dim_hw', roleLabel: 'Dim Semitom-Tom (Simetria 4:3)' },
    ],
    hasPolyrhythmLab: true,
    sections: [
      {
        heading: '1. O Segredo dos Compassos Ímpares: Agrupamento (2s e 3s)',
        body: `Ninguém conta "1-2-3-4-5-6-7" rápido no meio de um show — contamos células curtas de 2 ou 3 notas!\n• 5/4 = (1-2-3) + (1-2) como em "Take Five" ou (2+3).\n• 7/8 (2+2+3) = "TA-ka TA-ka TA-ka-ta" (Pink Floyd "Money", Dream Theater).\n• 7/8 (3+2+2) = "TA-ka-ta TA-ka TA-ka" (Megadeth, riffs balcânicos).`,
      },
      {
        heading: '2. Polirritmia (3:2, 4:3, 5:4) — Fraseando Além da Barra de Compasso',
        body: `Polirritmia acontece quando duas subdivisões independentes dividem o MESMO intervalo de tempo (ex.: 3 notas tocadas sobre 2 tempos = Hemíola). Na guitarra, tocar frases de 3 ou 5 notas em semicolcheias contínuas (4 notas/tempo) desloca os acentos a cada tempo e cria o som moderno de Guthrie Govan, Tool e Animals as Leaders.`,
      },
      {
        heading: '3. Prática no Laboratório Polirrítmico Interativo Abaixo',
        body: `Ligue a Voz A (Ciano) junto da Voz B (Âmbar) no Laboratório abaixo. Internalize o ritmo cantando antes de tocar o riff em 7/8 no tom ${R}!`,
      },
    ],
    harmonicFieldTitle: `Pedais & Riffs Rítmicos em ${R} (Clique para Ouvir)`,
    harmonicField: [
      { roman: '7/8 (2+2+3)', symbol: `${R}5 (Acento 1-3-5)`, role: 'Pulso Longo no Final', midis: [40 + rootPc, 47 + rootPc] },
      { roman: '5/4 (3+2)', symbol: `${R}m7(add11)`, role: 'Vamp Progressivo 5/4', midis: [48 + rootPc, 48 + rootPc + 3, 48 + rootPc + 7, 48 + rootPc + 10, 60 + rootPc + 5] },
      { roman: '3:2 Hemíola', symbol: `${R}7sus4`, role: 'Deslocamento Terciário', midis: [48 + rootPc, 48 + rootPc + 5, 48 + rootPc + 7, 48 + rootPc + 10] },
      { roman: '12/8 Blues', symbol: `${R}9`, role: 'Pulso Composto (4×3)', midis: [48 + rootPc, 48 + rootPc + 4, 48 + rootPc + 10, 60 + rootPc + 2] },
    ],
    comparisons: [
      {
        title: `Comparador A vs. B: Grupo Simétrico (4+4) vs. 7/8 Deslocado (2+2+3) em ${R}`,
        labelA: `A: Pulso Reto em ${R}`,
        midisA: [40 + rootPc, 47 + rootPc, 40 + rootPc, 45 + rootPc],
        labelB: `B: Riff 7/8 em ${R} (Faltando 1 colcheia!)`,
        midisB: [40 + rootPc, 47 + rootPc, 40 + rootPc, 45 + rootPc, 40 + rootPc, 43 + rootPc, 42 + rootPc],
        takeaway: `Ouça como o ciclo reinicia 1 colcheia antes na opção B, gerando energia contínua para frente!`,
      },
      {
        title: 'Comparador A vs. B: Síncope (Contratempo) vs. Downbeat Reto',
        labelA: 'A: No Tempo (1 - 2 - 3 - 4)',
        midisA: [48 + rootPc, 48 + rootPc + 7, 48 + rootPc, 48 + rootPc + 7],
        labelB: `B: Acento Antecipado em ${R}`,
        midisB: [48 + rootPc, 55 + rootPc, 58 + rootPc, 60 + rootPc],
        takeaway: `Acentuar subdivisões inesperadas transforma 3 notas da Pentatônica em frase profissional.`,
      },
    ],
    styleApplications: [
      { style: 'Rock & Metal', text: `Riffs em 7/8, 5/4 e polirritmias 5:4 são o núcleo de Tool, Dream Theater, Meshuggah e Rush.` },
      { style: 'Blues', text: `O Blues lento em 12/8 (4 tempos de 3 colcheias) usa hemíolas 3:2 para criar tensão dramática no turnaround.` },
      { style: 'Jazz', text: `"Over-the-barline phrasing" — agrupar ideias melódicas de 3 ou 5 colcheias ignorando a barra do 4/4.` },
      { style: 'Country', text: `Crosspicking de 3 notas em cordas alternadas sobre compasso 4/4 cria efeito cascata constante.` },
    ],
    quiz: [
      {
        question: 'Qual é a forma mais prática e musical de contar um riff em 7/8 com acento curto-curto-longo?',
        options: ['1-2 | 1-2 | 1-2-3 (agrupamento 2+2+3)', 'Contar até 14 rápido', 'Ignorar os acentos', 'Transformar em 4/4'],
        correctIndex: 0,
        explanation: 'Dividir compassos ímpares em blocos de 2 e 3 notas torna o groove natural como falar uma frase.',
      },
      {
        question: 'Em uma polirritmia 4:3 (4 contra 3), quantas subdivisões mínimas (MMC) formam um ciclo completo?',
        options: ['7 passos', '12 passos (Voz A a cada 3, Voz B a cada 4)', '6 passos', '20 passos'],
        correctIndex: 1,
        explanation: 'O mínimo múltiplo comum de 4 e 3 é 12: uma voz bate em 0-3-6-9 e a outra em 0-4-8!',
      },
      {
        question: 'Tocar continuamente um motivo de 5 semicolcheias dentro de um compasso 4/4 gera qual efeito?',
        options: [
          'O início do motivo desloca a cada tempo, criando tensão métrica sofisticada',
          'A guitarra muda de afinação',
          'Cada barra vira 5/4 obrigatoriamente',
          'Elimina todas as notas agudas',
        ],
        correctIndex: 0,
        explanation: 'Chamado de agrupamento polirrítmico / métrico deslocado, mantém o pulso de 4/4 firme enquanto a frase flutua por cima.',
      },
    ],
    etudeTitle: `Riff 7/8 (2+2+3) em ${R} (Palm Mute & Acentos)`,
    etudeBpm: 112,
    etudeTechniqueFamily: 'rhythm_riff',
    etudeBeats,
  };
}
