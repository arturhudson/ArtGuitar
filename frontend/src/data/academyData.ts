// ============================================================================
// GUITAR ATELIER PRO — Typed Academy Data (Synner/TrueFire Courses, Masters Licks
// & Interactive Theory Treatise linked live to the Fretboard Lab)
// ============================================================================

import synnerCoursesRaw from './synnerCourses.json';
import mastersLicksRaw from './mastersLicks.json';
import type { PitchClass, StudyBeat } from '../theory';

export interface SynnerLesson {
  id: string;
  num: number;
  dur: string;
  bpm: [number, number, number];
  root: number;
  scale: string;
  title: string;
  goal: string;
  theory: string;
  tips: string[];
  exerciseTitle: string;
  beats: StudyBeat[];
}

export interface SynnerUnit {
  id: string;
  num: number;
  title: string;
  keywords?: string[];
  summary: string;
  lessons: SynnerLesson[];
}

export interface SynnerCourse {
  id: string;
  badge: string;
  level: string;
  title: string;
  subtitle: string;
  instructor: string;
  color: string;
  accentGradient: string;
  description: string;
  units: SynnerUnit[];
}

export interface MasterLick {
  id: string;
  cat: string;
  artist: string;
  level: string;
  bpm: number;
  bpmTarget: string;
  baseRoot: number;
  title: string;
  scaleTag: string;
  focus: string;
  beats: StudyBeat[];
}

export interface TheoryChapter {
  num: string;
  tag: string;
  title: string;
  summary: string;
  demoLabel: string;
  demoNotes: number[];
  demoArp?: boolean;
  fretboardLink?: { rootPc: PitchClass; scaleId: string; label: string };
  sections: { heading: string; body: string; code?: string }[];
}

const EXTRA_ENGINEERING_LICKS: MasterLick[] = [
  {
    id: 'eng_asato_neosoul',
    cat: 'Neo-Soul',
    artist: 'Mateus Asato (Estilo)',
    level: 'Intermediário → Avançado',
    bpm: 84,
    bpmTarget: '72 / 84 / 96 BPM',
    baseRoot: 9,
    title: 'Double-Stops Melódicos & Tríades Deslizantes em Am9',
    scaleTag: 'A Eólio / Dórico • Double-Stops & Slides',
    focus: 'Conectar sextas e terças simultâneas com toque dinâmico de dedos/palheta híbrida e slides suaves.',
    beats: [
      { dur: '8', tech: '/', notes: [{ s: 4, f: 5 }, { s: 2, f: 5 }] },
      { dur: '8', tech: '↓', notes: [{ s: 4, f: 7 }, { s: 2, f: 7 }] },
      { dur: '8', tech: 'h', notes: [{ s: 3, f: 5 }, { s: 2, f: 8 }] },
      { dur: '8', tech: 'p', notes: [{ s: 3, f: 5 }, { s: 2, f: 7 }] },
      { dur: '8', tech: '↓', notes: [{ s: 3, f: 5 }, { s: 2, f: 5 }] },
      { dur: '8', tech: 'h', notes: [{ s: 3, f: 7 }] },
      { dur: '8', tech: '↓', notes: [{ s: 2, f: 5 }] },
      { dur: '4', tech: '~', notes: [{ s: 3, f: 5 }, { s: 2, f: 5 }] },
    ],
  },
  {
    id: 'eng_govan_dorian',
    cat: 'Fusion',
    artist: 'Guthrie Govan (Estilo)',
    level: 'Avançado',
    bpm: 112,
    bpmTarget: '85 / 112 / 132 BPM',
    baseRoot: 2,
    title: 'Fraseado Dórico com Enclosures Cromáticos & Saltos',
    scaleTag: 'D Dórico • Cromatismo + 6ª Maior',
    focus: 'Alternar notas-alvo da tétrade Dm9 com aproximações cromáticas e saltos melódicos sem soar escalar.',
    beats: [
      { dur: '16', tech: '↓', notes: [{ s: 3, f: 10 }] },
      { dur: '16', tech: 'h', notes: [{ s: 3, f: 11 }] },
      { dur: '16', tech: 'h', notes: [{ s: 3, f: 12 }] },
      { dur: '16', tech: '↓', notes: [{ s: 2, f: 10 }] },
      { dur: '16', tech: 'h', notes: [{ s: 2, f: 12 }] },
      { dur: '16', tech: '↓', notes: [{ s: 1, f: 10 }] },
      { dur: '16', tech: 'h', notes: [{ s: 1, f: 13 }] },
      { dur: '16', tech: 'p', notes: [{ s: 1, f: 12 }] },
      { dur: '8', tech: '↓', notes: [{ s: 2, f: 13 }] },
      { dur: '8', tech: '/', notes: [{ s: 2, f: 15 }] },
      { dur: '8', tech: '↓', notes: [{ s: 1, f: 12 }] },
      { dur: '4', tech: '~', notes: [{ s: 2, f: 10 }] },
    ],
  },
  {
    id: 'eng_quayle_legato',
    cat: 'Legato',
    artist: 'Tom Quayle (Estilo)',
    level: 'Avançado',
    bpm: 116,
    bpmTarget: '88 / 116 / 140 BPM',
    baseRoot: 9,
    title: 'Legato Fluido em Quartas & Arpejo Am11',
    scaleTag: 'A Dórico • Legato Moderno (Hammer-From-Nowhere)',
    focus: 'Equalizar o volume entre notas palhetadas e ligadas usando mínimo esforço na mão esquerda.',
    beats: [
      { dur: '16', tech: '↓', notes: [{ s: 4, f: 7 }] },
      { dur: '16', tech: 'h', notes: [{ s: 4, f: 10 }] },
      { dur: '16', tech: 'h', notes: [{ s: 4, f: 12 }] },
      { dur: '16', tech: 'h', notes: [{ s: 3, f: 9 }] },
      { dur: '16', tech: 'h', notes: [{ s: 3, f: 12 }] },
      { dur: '16', tech: 'h', notes: [{ s: 2, f: 10 }] },
      { dur: '16', tech: 'h', notes: [{ s: 2, f: 13 }] },
      { dur: '16', tech: 'h', notes: [{ s: 1, f: 10 }] },
      { dur: '8', tech: 'h', notes: [{ s: 1, f: 12 }] },
      { dur: '8', tech: 'p', notes: [{ s: 1, f: 10 }] },
      { dur: '8', tech: 'p', notes: [{ s: 2, f: 13 }] },
      { dur: '4', tech: '~', notes: [{ s: 2, f: 10 }] },
    ],
  },
  {
    id: 'eng_robben_altered',
    cat: 'Blues Fusion',
    artist: 'Robben Ford (Estilo)',
    level: 'Intermediário → Avançado',
    bpm: 92,
    bpmTarget: '76 / 92 / 108 BPM',
    baseRoot: 7,
    title: 'Linha Alterada sobre G7#9 Resolvendo em C9',
    scaleTag: 'G Alterada (7º Modo Ab Menor Melódica)',
    focus: 'Criar tensão máxima no V7 usando #9, b9 e #5 antes de resolver docemente na 3ª de C9.',
    beats: [
      { dur: '8', tech: '↓', notes: [{ s: 2, f: 11 }] },
      { dur: '8', tech: 'p', notes: [{ s: 2, f: 9 }] },
      { dur: '8', tech: '↓', notes: [{ s: 3, f: 10 }] },
      { dur: '8', tech: 'p', notes: [{ s: 3, f: 8 }] },
      { dur: '8', tech: '↓', notes: [{ s: 4, f: 11 }] },
      { dur: '8', tech: '↑', notes: [{ s: 4, f: 9 }] },
      { dur: '8', tech: '/', notes: [{ s: 3, f: 9 }] },
      { dur: '4', tech: '~', notes: [{ s: 2, f: 8 }] },
    ],
  },
  {
    id: 'eng_kiko_skipping',
    cat: 'Shred / Fusion',
    artist: 'Kiko Loureiro (Estilo)',
    level: 'Avançado',
    bpm: 124,
    bpmTarget: '90 / 124 / 150 BPM',
    baseRoot: 4,
    title: 'String Skipping Em9 (Tríades Expandidas)',
    scaleTag: 'E Eólio • String Skipping',
    focus: 'Precisão da mão direita ao pular a corda intermediária mantendo o som limpo sem cordas vazando.',
    beats: [
      { dur: '16', tech: '↓', notes: [{ s: 5, f: 7 }] },
      { dur: '16', tech: 'h', notes: [{ s: 5, f: 10 }] },
      { dur: '16', tech: '↑', notes: [{ s: 3, f: 9 }] },
      { dur: '16', tech: 'h', notes: [{ s: 3, f: 12 }] },
      { dur: '16', tech: '↓', notes: [{ s: 4, f: 9 }] },
      { dur: '16', tech: 'h', notes: [{ s: 4, f: 12 }] },
      { dur: '16', tech: '↑', notes: [{ s: 2, f: 12 }] },
      { dur: '16', tech: 'h', notes: [{ s: 2, f: 15 }] },
      { dur: '8', tech: '↓', notes: [{ s: 1, f: 12 }] },
      { dur: '8', tech: '↑', notes: [{ s: 1, f: 14 }] },
      { dur: '4', tech: '~', notes: [{ s: 1, f: 15 }] },
    ],
  },
  {
    id: 'eng_ardanuy_arpmix',
    cat: 'Arpejos Mixados',
    artist: 'Edu Ardanuy (Estilo)',
    level: 'Avançado',
    bpm: 120,
    bpmTarget: '90 / 120 / 145 BPM',
    baseRoot: 9,
    title: 'Sobreposição de Arpejos Am7 + Cmaj7 + Em7',
    scaleTag: 'A Menor • Upper Structures em Sweep',
    focus: 'Conectar 3 arpejos vizinhos dentro da mesma região do braço revelando sonoridade de Am11.',
    beats: [
      { dur: '16', tech: '↓', notes: [{ s: 5, f: 12 }] },
      { dur: '16', tech: '↓', notes: [{ s: 4, f: 10 }] },
      { dur: '16', tech: '↓', notes: [{ s: 3, f: 9 }] },
      { dur: '16', tech: '↓', notes: [{ s: 2, f: 10 }] },
      { dur: '16', tech: '↑', notes: [{ s: 1, f: 12 }] },
      { dur: '16', tech: 'p', notes: [{ s: 1, f: 8 }] },
      { dur: '16', tech: '↑', notes: [{ s: 2, f: 8 }] },
      { dur: '16', tech: '↑', notes: [{ s: 3, f: 9 }] },
      { dur: '8', tech: '↓', notes: [{ s: 2, f: 12 }] },
      { dur: '8', tech: '↑', notes: [{ s: 1, f: 12 }] },
      { dur: '4', tech: '~', notes: [{ s: 1, f: 15 }] },
    ],
  },
  {
    id: 'eng_srv_turnaround',
    cat: 'Blues',
    artist: 'Stevie Ray Vaughan (Estilo)',
    level: 'Intermediário',
    bpm: 108,
    bpmTarget: '85 / 108 / 128 BPM',
    baseRoot: 4,
    title: 'Texas Shuffle Turnaround com Corda Solta & Bend',
    scaleTag: 'E Blues • Turnaround Clássico',
    focus: 'Ataque firme com palhetada enérgica, swing de colcheia e abafamento limpo das cordas graves.',
    beats: [
      { dur: '8', tech: '↓', notes: [{ s: 1, f: 0 }] },
      { dur: '8', tech: '↑', notes: [{ s: 2, f: 3 }] },
      { dur: '8', tech: '↓', notes: [{ s: 1, f: 0 }] },
      { dur: '8', tech: '↑', notes: [{ s: 2, f: 2 }] },
      { dur: '8', tech: '↓', notes: [{ s: 1, f: 0 }] },
      { dur: '8', tech: '↑', notes: [{ s: 2, f: 1 }] },
      { dur: '8', tech: '↓', notes: [{ s: 2, f: 0 }] },
      { dur: '8', tech: '↓', notes: [{ s: 5, f: 2 }] },
    ],
  },
  {
    id: 'eng_ej_cascade',
    cat: 'Pentatônica',
    artist: 'Eric Johnson (Estilo)',
    level: 'Avançado',
    bpm: 128,
    bpmTarget: '95 / 128 / 155 BPM',
    baseRoot: 4,
    title: 'Cascata Pentatônica em Grupos de 5 Notas',
    scaleTag: 'E Pentatônica Menor • Grupos de 5',
    focus: 'Deslocar a acentuação criando efeito hipnótico "violin-like" sobre a pentatônica tradicional.',
    beats: [
      { dur: '16', tech: '↓', notes: [{ s: 1, f: 15 }] },
      { dur: '16', tech: 'p', notes: [{ s: 1, f: 12 }] },
      { dur: '16', tech: '↓', notes: [{ s: 2, f: 15 }] },
      { dur: '16', tech: 'p', notes: [{ s: 2, f: 12 }] },
      { dur: '16', tech: '↓', notes: [{ s: 3, f: 14 }] },
      { dur: '16', tech: '↑', notes: [{ s: 2, f: 12 }] },
      { dur: '16', tech: '↓', notes: [{ s: 3, f: 14 }] },
      { dur: '16', tech: 'p', notes: [{ s: 3, f: 12 }] },
      { dur: '8', tech: '↓', notes: [{ s: 4, f: 14 }] },
      { dur: '8', tech: '↑', notes: [{ s: 3, f: 12 }] },
      { dur: '4', tech: '~', notes: [{ s: 4, f: 14 }] },
    ],
  },
  {
    id: 'eng_plini_lydian',
    cat: 'Moderno / Prog',
    artist: 'Plini (Estilo)',
    level: 'Intermediário → Avançado',
    bpm: 104,
    bpmTarget: '82 / 104 / 120 BPM',
    baseRoot: 0,
    title: 'Motivo Lídio Espacial (#4 + 9ª + Slides)',
    scaleTag: 'C Lídio • Fraseado Melódico Moderno',
    focus: 'Cantar a #4 (F#) e a 9ª (D) com slides longos horizontais e dinâmica suave.',
    beats: [
      { dur: '8', tech: '/', notes: [{ s: 2, f: 8 }] },
      { dur: '8', tech: '↓', notes: [{ s: 2, f: 10 }] },
      { dur: '8', tech: 'h', notes: [{ s: 2, f: 12 }] },
      { dur: '8', tech: '↓', notes: [{ s: 1, f: 12 }] },
      { dur: '8', tech: 'h', notes: [{ s: 1, f: 14 }] },
      { dur: '8', tech: 'p', notes: [{ s: 1, f: 12 }] },
      { dur: '8', tech: '/', notes: [{ s: 1, f: 10 }] },
      { dur: '4', tech: '~', notes: [{ s: 1, f: 8 }] },
    ],
  },
  {
    id: 'eng_lage_triads',
    cat: 'Jazz / Moderno',
    artist: 'Julian Lage (Estilo)',
    level: 'Intermediário → Avançado',
    bpm: 100,
    bpmTarget: '80 / 100 / 118 BPM',
    baseRoot: 0,
    title: 'Pares de Tríades C + D sobre Cmaj7(#11)',
    scaleTag: 'C Lídio • Triad Pairs',
    focus: 'Alternar inversões das tríades de Dó Maior e Ré Maior com articulação cristalina.',
    beats: [
      { dur: '8', tech: '↓', notes: [{ s: 3, f: 5 }] },
      { dur: '8', tech: '↑', notes: [{ s: 2, f: 5 }] },
      { dur: '8', tech: '↓', notes: [{ s: 1, f: 3 }] },
      { dur: '8', tech: '↑', notes: [{ s: 1, f: 5 }] },
      { dur: '8', tech: '↓', notes: [{ s: 2, f: 7 }] },
      { dur: '8', tech: '↑', notes: [{ s: 3, f: 7 }] },
      { dur: '8', tech: '↓', notes: [{ s: 2, f: 8 }] },
      { dur: '4', tech: '~', notes: [{ s: 1, f: 7 }] },
    ],
  },
  {
    id: 'eng_henderson_chrom',
    cat: 'Blues Fusion',
    artist: 'Scott Henderson (Estilo)',
    level: 'Avançado',
    bpm: 98,
    bpmTarget: '78 / 98 / 116 BPM',
    baseRoot: 9,
    title: 'Blues Cromático com Mixolídio b6 & Micro-Bends',
    scaleTag: 'A7 • Cromatismo + 3ª Maior / Menor',
    focus: 'Misturar 3ª menor e 3ª maior com passagens cromáticas rápidas mantendo o balanço do blues.',
    beats: [
      { dur: '8', tech: '↓', notes: [{ s: 3, f: 5 }] },
      { dur: '8', tech: 'h', notes: [{ s: 3, f: 6 }] },
      { dur: '8', tech: '↓', notes: [{ s: 2, f: 5 }] },
      { dur: '8', tech: 'h', notes: [{ s: 2, f: 7 }] },
      { dur: '8', tech: '↓', notes: [{ s: 2, f: 8 }] },
      { dur: '8', tech: 'p', notes: [{ s: 2, f: 7 }] },
      { dur: '8', tech: 'p', notes: [{ s: 2, f: 5 }] },
      { dur: '4', tech: '~', notes: [{ s: 3, f: 6 }] },
    ],
  },
  {
    id: 'eng_howe_hammer',
    cat: 'Fusion',
    artist: 'Greg Howe (Estilo)',
    level: 'Avançado',
    bpm: 118,
    bpmTarget: '90 / 118 / 138 BPM',
    baseRoot: 9,
    title: 'Sincopação Funk-Fusion & Hammer-From-Nowhere',
    scaleTag: 'A Dórico • Ritmo Sincopado & Legato',
    focus: 'Criar acentos rítmicos fora do tempo forte usando notas mortas e ataques de mão esquerda.',
    beats: [
      { dur: '16', tech: '↓', notes: [{ s: 3, f: 7 }] },
      { dur: '16', tech: 'h', notes: [{ s: 3, f: 9 }] },
      { dur: '16', tech: '↓', notes: [{ s: 2, f: 7 }] },
      { dur: '16', tech: 'h', notes: [{ s: 2, f: 10 }] },
      { dur: '16', tech: 'p', notes: [{ s: 2, f: 7 }] },
      { dur: '16', tech: '↓', notes: [{ s: 3, f: 9 }] },
      { dur: '8', tech: '/', notes: [{ s: 2, f: 8 }] },
      { dur: '8', tech: '↓', notes: [{ s: 1, f: 7 }] },
      { dur: '4', tech: '~', notes: [{ s: 1, f: 10 }] },
    ],
  },
  {
    id: 'eng_modal_borrowing',
    cat: 'Empréstimo Modal',
    artist: 'ArtGuitar Lab',
    level: 'Intermediário → Avançado',
    bpm: 90,
    bpmTarget: '74 / 90 / 106 BPM',
    baseRoot: 0,
    title: 'Frase sobre Empréstimo Modal: Cmaj7 → Fm6 → Cmaj7',
    scaleTag: 'C Jônio → C Eólio (Ab) → C Jônio',
    focus: 'Ouvir a mudança exata de 1 nota (A → Ab) no instante do acorde emprestado Fm6.',
    beats: [
      { dur: '8', tech: '↓', notes: [{ s: 2, f: 5 }] },
      { dur: '8', tech: '↑', notes: [{ s: 2, f: 8 }] },
      { dur: '8', tech: '↓', notes: [{ s: 1, f: 7 }] },
      { dur: '8', tech: '↑', notes: [{ s: 1, f: 5 }] },
      { dur: '8', tech: '↓', notes: [{ s: 1, f: 4 }] },
      { dur: '8', tech: '↑', notes: [{ s: 2, f: 6 }] },
      { dur: '8', tech: '↓', notes: [{ s: 3, f: 5 }] },
      { dur: '4', tech: '~', notes: [{ s: 2, f: 5 }] },
    ],
  },
  {
    id: 'eng_gilmour_bends',
    cat: 'Expressão',
    artist: 'David Gilmour (Estilo)',
    level: 'Intermediário',
    bpm: 74,
    bpmTarget: '64 / 74 / 82 BPM',
    baseRoot: 11,
    title: 'Sustentação Melódica: Bend 1T, Meio-Tom & Vibrato Vocal',
    scaleTag: 'B Menor Natural • Controle de Afinação em Bends',
    focus: 'Cravar a afinação exata no pico de cada bend (use o Avaliador de Desempenho para medir em cents!).',
    beats: [
      { dur: '4', tech: 'full', notes: [{ s: 2, f: 10 }] },
      { dur: '8', tech: '↓', notes: [{ s: 2, f: 10 }] },
      { dur: '8', tech: 'p', notes: [{ s: 2, f: 7 }] },
      { dur: '4', tech: '~', notes: [{ s: 3, f: 9 }] },
      { dur: '8', tech: '↓', notes: [{ s: 3, f: 7 }] },
      { dur: '4', tech: '~', notes: [{ s: 4, f: 9 }] },
    ],
  },
];

export const SYNNER_COURSES = synnerCoursesRaw as unknown as SynnerCourse[];
export const MASTERS_LICKS: MasterLick[] = [
  ...(mastersLicksRaw as unknown as MasterLick[]),
  ...EXTRA_ENGINEERING_LICKS,
];

export const THEORY_CHAPTERS: readonly TheoryChapter[] = [
  {
    num: '01',
    tag: 'FUNDAÇÃO',
    title: 'As 12 Notas, Grafia Enarmônica & Geometria da Corda Si (G → B)',
    summary: 'Por que existem Mi#/Sib, a regra de 1 letra por grau e a compensação de +1 casa ao cruzar da 3ª para a 2ª corda.',
    demoLabel: 'Ouvir 6 Cordas Soltas + Oitava',
    demoNotes: [40, 45, 50, 55, 59, 64, 76],
    demoArp: true,
    fretboardLink: { rootPc: 0, scaleId: 'major', label: 'Ver Dó Maior no Braço' },
    sections: [
      {
        heading: 'Regra de 1 Letra por Grau',
        body: 'Toda escala heptatônica precisa usar as 7 letras (A, B, C, D, E, F, G) uma única vez. Em Fá Maior o 4º grau é Sib (Bb) — nunca Lá# — para não repetir a letra A. Nosso motor calcula a grafia exata em todos os 12 tons.',
        code: 'F Maior: F – G – A – Bb – C – D – E   |   A Menor Harmônica: A – B – C – D – E – F – G#',
      },
      {
        heading: 'Por que todo Shape desloca +1 casa na 2ª Corda (Si)?',
        body: 'Entre E→A, A→D, D→G e B→e há uma 4ª Justa (5 semitons). Apenas entre G→B há uma 3ª Maior (4 semitons). Por isso, sempre que um arpejo, escala ou oitava cruza da 3ª para a 2ª corda, o desenho desloca +1 casa para a direita.',
      },
    ],
  },
  {
    num: '02',
    tag: 'INTERVALOS',
    title: 'Os 12 Intervalos, Compostos (9ª, 11ª, 13ª) & Regra do 9',
    summary: 'A distância em semitons, cor emocional, tensões estendidas e inversão instantânea de qualquer intervalo.',
    demoLabel: 'Ouvir Trítono Resolvendo na 3ª Maior',
    demoNotes: [47, 53, 48, 52],
    demoArp: true,
    fretboardLink: { rootPc: 0, scaleId: 'major', label: 'Ver Intervalos no Braço' },
    sections: [
      {
        heading: 'Mapa dos Intervalos Essenciais',
        body: '1 (Tônica), b2/b9 (Frígio), 2/9 (Abertura), b3/#9 (Menor), 3 (Maior), 4/11 (Suspensão), #4/b5 (Trítono / Lídio / Blue Note), 5 (Power), b6/b13 (Eólio/Dramático), 6/13 (Dórico/Solar), b7 (Dominante/Blues), 7M (Sensível/Jazz).',
      },
      {
        heading: 'Regra do 9 (Inversão)',
        body: 'Ao inverter um intervalo jogando a nota grave uma oitava acima, a soma dos números dá sempre 9 e a qualidade inverte (Maior ↔ Menor, Aumentado ↔ Diminuto, Justo ↔ Justo). Ex.: 3ª Maior (C→E) invertida vira 6ª Menor (E→C).',
      },
    ],
  },
  {
    num: '03',
    tag: 'ESCALAS MENORES',
    title: 'As 3 Escalas Menores: Natural (Eólio), Harmônica & Melódica',
    summary: 'Por que existem 3 escalas menores e quais acordes e modos virtuosos nascem de cada uma delas.',
    demoLabel: 'Ouvir Lá Menor Harmônica (Salto b6 → 7M)',
    demoNotes: [57, 59, 60, 62, 64, 65, 68, 69],
    demoArp: true,
    fretboardLink: { rootPc: 9, scaleId: 'harmonic_min', label: 'Abrir Lá Menor Harmônica' },
    sections: [
      {
        heading: '1. Menor Natural (1 2 b3 4 5 b6 b7)',
        body: 'Relativa da Maior. Seu V grau é menor (Em7 em Lá menor), gerando cadências abertas de Rock e Pop (Am–F–C–G).',
      },
      {
        heading: '2. Menor Harmônica (1 2 b3 4 5 b6 7)',
        body: 'Eleva a 7ª para criar o acorde dominante V7 (E7 → Am) e o arpejo diminuto simétrico vii°7 (G#°7). Seu 5º modo é o lendário Frígio Dominante.',
      },
      {
        heading: '3. Menor Melódica (1 2 b3 4 5 6 7)',
        body: 'Eleva também a 6ª! É uma Escala Maior com apenas b3. Gera os pilares do Jazz e Fusion: Lídio Dominante (4º), Lócrio #2 (6º) e Escala Alterada (7º).',
      },
    ],
  },
  {
    num: '04',
    tag: 'VOICINGS & DROP 2',
    title: 'Construção de Acordes, Guide Tones, Shell Chords & Drop 2',
    summary: 'Como empilhar terças, eliminar notas redundantes e conduzir vozes (Voice Leading) movendo apenas 1 dedo.',
    demoLabel: 'Ouvir Condução Suave Dm7 → G7 → Cmaj7',
    demoNotes: [50, 53, 57, 60, 43, 53, 59, 64, 48, 52, 59, 62],
    demoArp: true,
    fretboardLink: { rootPc: 0, scaleId: 'major', label: 'Ver Voicings & Drop 2 no Braço' },
    sections: [
      {
        heading: 'Shell Chords (1 – 3 – 7) & Guide Tones',
        body: 'A 3ª define Maior/Menor e a 7ª define estabilidade ou tensão dominante. Com apenas 3 notas (1, 3, 7) você carrega 100% da harmonia sem brigar com o baixo.',
      },
      {
        heading: 'Drop 2 (4 Inversões no Braço)',
        body: 'Pegue uma tétrade fechada e desça a 2ª nota mais aguda uma oitava: o acorde encaixa confortavelmente em 4 cordas vizinhas (4-3-2-1 ou 5-4-3-2) com abertura de no máximo 4–5 casas!',
        code: 'Dm7 (D–F–A–C) → G7 (D–F–G–B): apenas C desce ½ tom para B! → Cmaj7 (C–E–G–B): apenas F desce ½ tom para E!',
      },
    ],
  },
  {
    num: '05',
    tag: 'MODOS GREGOS',
    title: 'Os 7 Modos Gregos: Espectro de Brilho & Nota Característica',
    summary: 'Abandone a visão de "shapes da escala maior": ouça cada modo em paralelo pela sua nota característica única.',
    demoLabel: 'Ouvir Contraste Dórico (6M) vs Lídio (#4)',
    demoNotes: [57, 60, 64, 66, 60, 64, 66, 71],
    demoArp: true,
    fretboardLink: { rootPc: 9, scaleId: 'dorian', label: 'Explorar Lá Dórico no Braço' },
    sections: [
      {
        heading: 'Do Mais Brilhante ao Mais Sombrio (Mesma Tônica)',
        body: 'Lídio (+1#: #4) → Jônio (base) → Mixolídio (b7) → Dórico (b3, b7, com 6M solar!) → Eólio (b3, b6, b7) → Frígio (b2) → Lócrio (b2, b5).',
      },
      {
        heading: 'Acordes Característicos de Cada Modo',
        body: 'Use os acordes que contêm a nota-chave do modo: Dórico = i m7 + IV7 (Am7–D7); Lídio = I Maj7 + II (Cmaj7–D); Mixolídio = I7 + bVII (G7–F); Frígio = i m + bII Maj7 (Em–Fmaj7).',
      },
    ],
  },
  {
    num: '06',
    tag: 'EMPRÉSTIMO MODAL',
    title: 'Empréstimo Modal, Dominantes Secundários & SubV7 (Berklee)',
    summary: 'Os recursos harmônicos que explicam 95% dos acordes "fora do tom" em Beatles, Queen, Tom Jobim, Metal Épico e Jazz.',
    demoLabel: 'Ouvir Empréstimo Modal: Cmaj7 → Fm6 → Cmaj7',
    demoNotes: [48, 52, 55, 59, 53, 56, 60, 62, 48, 52, 55, 59],
    demoArp: true,
    fretboardLink: { rootPc: 0, scaleId: 'major', label: 'Abrir Laboratório de Empréstimo Modal' },
    sections: [
      {
        heading: 'Empréstimo Modal (Modos Paralelos na Mesma Tônica)',
        body: 'Estando em Dó Maior, você pode emprestar acordes de Dó Eólio (Fm7, Abmaj7, Bb7, Eb), Dó Lídio (D7) ou Dó Frígio (Dbmaj7). No instante do acorde emprestado, basta ajustar 1 ou 2 notas na sua frase de improviso!',
        code: 'Nostálgico: C → F → Fm6 → C   |   Épico: C → Ab → Bb → C   |   Backdoor Jazz: Cmaj7 → Fm7 → Bb7 → Cmaj9',
      },
      {
        heading: 'Dominantes Secundários (V7/X) & SubV7',
        body: 'Qualquer acorde diatônico pode ser preparado pelo seu V7 (ex: A7 → Dm7, E7 → Am7). O SubV7 substitui o V7 pelo dominante a um trítono de distância (G7 ↔ Db7), mantendo exatamente o mesmo trítono (Si–Fá) com baixo cromático!',
      },
    ],
  },
  {
    num: '07',
    tag: 'MIXING ARPEGGIOS',
    title: 'Chord-Tone Soloing, Arpejos Mixados & Triad Pairs (TrueFire)',
    summary: 'Pare de subir e descer escalas: conecte notas-pivô e resoluções de ½ tom entre acordes dentro do mesmo shape.',
    demoLabel: 'Ouvir Upper Structure: Cmaj7 + Em7 (= Cmaj9)',
    demoNotes: [48, 52, 55, 59, 52, 55, 59, 62],
    demoArp: true,
    fretboardLink: { rootPc: 0, scaleId: 'major', label: 'Abrir Lab de Arpejos Mixados' },
    sections: [
      {
        heading: 'Notas-Pivô & Resoluções Magnéticas',
        body: 'Quando a base muda de Dm7 para G7 na mesma região do braço, as notas D e F são comuns (pivôs verdes), enquanto o C (b7 de Dm7) cai apenas 1 casa (½ tom) para o B (3ª Maior de G7). Mirar essa troca faz a harmonia inteira cantar no seu solo.',
      },
      {
        heading: 'Upper Structures & Pares de Tríades',
        body: 'Tocar o arpejo de Em7 sobre Cmaj7 revela instantaneamente 3ª–5ª–7M–9ª (Cmaj9). Alternar duas tríades vizinhas (ex: C + D sobre C Lídio ou A Dórico) cria linhas modernas sem soar como exercício mecânico.',
      },
    ],
  },
  {
    num: '08',
    tag: 'RITMO & GROOVE',
    title: 'Subdivisão Rítmica, Síncope Brasileira, Swing & Polirritmia',
    summary: 'Pirâmide rítmica, compassos compostos (6/8, 12/8), ímpares (5/4, 7/8) e domínio de tempo com metrônomo.',
    demoLabel: 'Ouvir Groove Sincopado',
    demoNotes: [40, 52, 55, 52, 57, 55, 52, 40],
    demoArp: true,
    sections: [
      {
        heading: 'Pirâmide Rítmica',
        body: 'Pratique no mesmo clique alternando semínimas (1/tempo) → colcheias (2) → tercinas (3) → semicolcheias (4) → sextinas (6). A clareza rítmica separa instantaneamente um solo amador de um profissional.',
      },
      {
        heading: 'Síncope, Swing & Compassos Ímpares',
        body: 'Na síncope (Bossa, Samba, Funk), o ataque antecipa o tempo forte. Em compassos ímpares como 7/8, agrupe mentalmente em 2+2+3 ou 3+2+2.',
      },
    ],
  },
  {
    num: '09',
    tag: 'ENGENHARIA DE LICKS',
    title: 'Anatomia de Fraseado: Enclosures, Motivos & Pergunta-Resposta',
    summary: 'Como guitarristas profissionais constroem licks memoráveis em vez de apenas subir e descer desenhos de escala.',
    demoLabel: 'Ouvir Enclosure Cromático → Nota-Alvo',
    demoNotes: [62, 59, 60, 64, 67, 65, 64],
    demoArp: true,
    fretboardLink: { rootPc: 9, scaleId: 'dorian', label: 'Aplicar em Lá Dórico no Braço' },
    sections: [
      {
        heading: 'A Regra do Alvo (Target Notes + Enclosures)',
        body: 'Escolha uma nota forte do acorde (3ª ou 7ª) para cair no tempo 1 ou 3, e cerque essa nota usando 1 grau acima + ½ tom abaixo (Enclosure). Mesmo uma frase curta de 4 notas ganha cara instantânea de estúdio.',
        code: 'Alvo = C (3ªm de Am7)  →  D (diatônico acima) → B (½ tom abaixo) → C (pouso firme!)',
      },
      {
        heading: 'Desenvolvimento Motívico (4 Mutações)',
        body: 'Um único motivo de 4 notas vira um solo inteiro quando você aplica: (1) Transposição na escala, (2) Inversão melódica, (3) Deslocamento rítmico e (4) Adaptação modal. Teste todas no nosso Lick Lab!',
      },
    ],
  },
  {
    num: '10',
    tag: 'BIOMECÂNICA',
    title: 'Pickslanting, Economia de Movimento & Muting Profissional',
    summary: 'O segredo físico para tocar rápido, relaxado e com zero sobra de cordas (DWPS, UWPS e abafamento das duas mãos).',
    demoLabel: 'Ouvir Padrão 3-NPS Limpo',
    demoNotes: [57, 59, 60, 62, 64, 65, 67, 69],
    demoArp: true,
    fretboardLink: { rootPc: 9, scaleId: 'aeolian', label: 'Treinar 3-NPS no Braço' },
    sections: [
      {
        heading: 'Escape da Palheta (Pickslanting)',
        body: 'Com a palheta levemente inclinada (Downward ou Upward Pickslanting), o movimento de saída escapa naturalmente por cima das cordas na hora de trocar de corda — eliminando o "enrosco" acima de 130 BPM.',
      },
      {
        heading: 'Muting em Camadas (Duas Mãos)',
        body: 'A palma da mão direita abafa todas as cordas mais graves que a nota tocada; a ponta/barriga do dedo 1 da mão esquerda encosta levemente nas cordas mais agudas. Resultado: distorção alta com silêncio absoluto entre notas.',
      },
    ],
  },
  {
    num: '11',
    tag: 'PLAYING THE CHANGES',
    title: 'Improvisação Sobre Mudanças de Acorde & Cadência II–V–I',
    summary: 'Como conectar escalas e guide-tones quando a harmonia muda de acorde a cada compasso sem perder a melodia.',
    demoLabel: 'Ouvir Linha Guide-Tone II–V–I (Dm7 → G7 → Cmaj7)',
    demoNotes: [60, 59, 59, 57, 55, 53, 52],
    demoArp: true,
    fretboardLink: { rootPc: 0, scaleId: 'major', label: 'Conectar Arpejos no Braço' },
    sections: [
      {
        heading: 'A Conexão Mágica 7ª → 3ª (½ Tom)',
        body: 'Em qualquer progressão em ciclo de quartas (Dm7 → G7 → Cmaj7), a 7ª de um acorde cai exatamente ½ tom (1 casa) para a 3ª do próximo acorde: C (7ª de Dm7) → B (3ª de G7); F (7ª de G7) → E (3ª de Cmaj7).',
        code: 'Dm7 [C] ──(−½ tom)──► G7 [B / F] ──(−½ tom)──► Cmaj7 [E]',
      },
      {
        heading: 'Sobreposição de Modos no V7',
        body: 'No acorde dominante (G7), você pode escolher o nível de tensão: Mixolídio (clássico), Lídio Dominante (#11 moderno), Diminuta Dom (b9/#9/13) ou Escala Alterada (tensão máxima resolvendo no I).',
      },
    ],
  },
  {
    num: '12',
    tag: 'EXPRESSÃO',
    title: 'Afinação Cirúrgica em Bends, Micro-Bends & Controle de Vibrato',
    summary: 'Por que 2 notas com afinação impecável e vibrato maduro emocionam mais que 100 notas corridas.',
    demoLabel: 'Ouvir Resolução de Bend (Alvo exato)',
    demoNotes: [62, 64, 67, 69],
    demoArp: true,
    sections: [
      {
        heading: 'Treino de Referência para Bends (0 cents de erro)',
        body: 'Toque primeiro a nota-alvo duas casas acima, memorize a altura, volte e empurre o bend com 2 ou 3 dedos juntos usando rotação do antebraço (nunca apenas força isolada dos dedos). Use o Afinador e o Avaliador de Desempenho para conferir em cents!',
      },
      {
        heading: 'Vibrato Musical (Amplitude & Velocidade)',
        body: 'Espere a nota estabilizar por uma fração de segundo antes de abrir o vibrato, e sincronize a oscilação com a subdivisão da música (colcheia ou tercina).',
      },
    ],
  },
];
