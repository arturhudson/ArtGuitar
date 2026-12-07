// ============================================================================
// GUITAR ATELIER PRO — Curated Scales & Modes Catalog (6 Clean Families)
// Every scale carries parsed degrees, characteristic modal intervals, avoid
// notes, brightness ranking, and proper enharmonic spelling.
// ============================================================================

import {
  getRootSpec,
  mod12,
  parseFormula,
  spellDegree,
  type DegreeDef,
  type PitchClass,
  type RootSpec,
} from './notes';

export type ScaleCategoryId =
  | 'greek'
  | 'pentatonic'
  | 'harmonic_minor'
  | 'melodic_minor'
  | 'symmetrical'
  | 'exotic';

export interface ScaleCategoryMeta {
  id: ScaleCategoryId;
  label: string;
  shortLabel: string;
}

export const SCALE_CATEGORIES: readonly ScaleCategoryMeta[] = [
  { id: 'greek',          label: '1. Modos Gregos (Escala Maior — 7 Modos)', shortLabel: 'Modos Gregos' },
  { id: 'pentatonic',     label: '2. Pentatônicas & Blues (8)',              shortLabel: 'Pentatônicas & Blues' },
  { id: 'harmonic_minor', label: '3. Menor Harmônica & 7 Modos',             shortLabel: 'Menor Harmônica' },
  { id: 'melodic_minor',  label: '4. Menor Melódica & 7 Modos (Jazz/Fusion)',shortLabel: 'Menor Melódica' },
  { id: 'symmetrical',    label: '5. Simétricas, Bebop & Barry Harris',      shortLabel: 'Simétricas & Bebop' },
  { id: 'exotic',         label: '6. Exóticas, Maior Harmônica & Japonesas', shortLabel: 'Exóticas' },
];

export interface ScaleRawDef {
  id: string;
  name: string;
  shortName: string;
  category: ScaleCategoryId;
  formula: string;
  characteristicSemis: readonly number[];
  avoidSemis: readonly number[];
  brightnessRank?: number;
  isMinorType: boolean;
  parentInfo: string;
  mood: string;
  recommendedChords: readonly string[];
}

export interface ScaleDef extends ScaleRawDef {
  degrees: readonly DegreeDef[];
  intervals: readonly number[];
}

const RAW_SCALES: readonly ScaleRawDef[] = [
  // ---- 1. Modos Gregos (7) ----
  {
    id: 'major',
    name: 'Escala Maior (Modo Jônio)',
    shortName: 'Jônio (Maior)',
    category: 'greek',
    formula: '1 2 3 4 5 6 7',
    characteristicSemis: [4, 11],
    avoidSemis: [5],
    brightnessRank: 2,
    isMinorType: false,
    parentInfo: '1º grau da Escala Maior (Base Diatônica)',
    mood: 'Brilhante, estável e luminoso — fundação da música ocidental',
    recommendedChords: ['Maj7', 'Maj9', '6', 'add9'],
  },
  {
    id: 'dorian',
    name: 'Modo Dórico (Menor Jazz, Fusion & Funk)',
    shortName: 'Dórico',
    category: 'greek',
    formula: '1 2 b3 4 5 6 b7',
    characteristicSemis: [9],
    avoidSemis: [],
    brightnessRank: 0,
    isMinorType: true,
    parentInfo: '2º grau da Escala Maior • Nota-chave: 6ª Maior (6)',
    mood: 'Menor sofisticado e solar graças à 6ª Maior (Santana, Miles Davis, Guthrie Govan)',
    recommendedChords: ['m7', 'm9', 'm6', 'm11', 'm13'],
  },
  {
    id: 'phrygian',
    name: 'Modo Frígio (Flamenco & Metal Sombrio)',
    shortName: 'Frígio',
    category: 'greek',
    formula: '1 b2 b3 4 5 b6 b7',
    characteristicSemis: [1],
    avoidSemis: [1, 8],
    brightnessRank: -2,
    isMinorType: true,
    parentInfo: '3º grau da Escala Maior • Nota-chave: 2ª menor (b2)',
    mood: 'Exótico, tenso e sombrio — assinatura do Metal e do Flamenco tradicional',
    recommendedChords: ['m7', 'm', 'sus4(b9)'],
  },
  {
    id: 'lydian',
    name: 'Modo Lídio (Cinematográfico — Vai / Satriani)',
    shortName: 'Lídio',
    category: 'greek',
    formula: '1 2 3 #4 5 6 7',
    characteristicSemis: [6],
    avoidSemis: [],
    brightnessRank: 3,
    isMinorType: false,
    parentInfo: '4º grau da Escala Maior • Nota-chave: 4ª aumentada (#4 / #11)',
    mood: 'Sonhador, espacial e flutuante — zero notas a evitar sobre Maj7#11',
    recommendedChords: ['Maj7#11', 'Maj9#11', 'Maj7', 'II/I'],
  },
  {
    id: 'mixolydian',
    name: 'Modo Mixolídio (Blues, Rock Clássico & Baião)',
    shortName: 'Mixolídio',
    category: 'greek',
    formula: '1 2 3 4 5 6 b7',
    characteristicSemis: [10],
    avoidSemis: [5],
    brightnessRank: 1,
    isMinorType: false,
    parentInfo: '5º grau da Escala Maior • Nota-chave: 7ª menor (b7)',
    mood: 'Maior com atitude dominante — essência do Blues-Rock, Country e Baião',
    recommendedChords: ['7', '9', '13', '7sus4'],
  },
  {
    id: 'minor',
    name: 'Escala Menor Natural (Modo Eólio)',
    shortName: 'Eólio (Menor)',
    category: 'greek',
    formula: '1 2 b3 4 5 b6 b7',
    characteristicSemis: [8],
    avoidSemis: [8],
    brightnessRank: -1,
    isMinorType: true,
    parentInfo: '6º grau da Escala Maior • Nota-chave: 6ª menor (b6)',
    mood: 'Melancólico, épico e expressivo — base do Rock e Pop em tonalidade menor',
    recommendedChords: ['m', 'm7', 'm9', 'mb6'],
  },
  {
    id: 'locrian',
    name: 'Modo Lócrio (Meio-Diminuto Ø)',
    shortName: 'Lócrio',
    category: 'greek',
    formula: '1 b2 b3 4 b5 b6 b7',
    characteristicSemis: [6, 1],
    avoidSemis: [1],
    brightnessRank: -3,
    isMinorType: true,
    parentInfo: '7º grau da Escala Maior • Nota-chave: 5ª diminuta (b5) + b2',
    mood: 'Instável e denso — utilizado sobre o acorde ii° (m7b5) em cadências menores',
    recommendedChords: ['m7b5'],
  },

  // ---- 2. Pentatônicas & Blues (8) ----
  {
    id: 'penta_minor',
    name: 'Pentatônica Menor (5 Notas)',
    shortName: 'Penta Menor',
    category: 'pentatonic',
    formula: '1 b3 4 5 b7',
    characteristicSemis: [3, 10],
    avoidSemis: [],
    isMinorType: true,
    parentInfo: 'Subconjunto de Eólio, Dórico e Frígio (sem semitons)',
    mood: 'Universal no Rock, Blues, Pop, Fusion e Metal',
    recommendedChords: ['m7', 'm', '7'],
  },
  {
    id: 'penta_major',
    name: 'Pentatônica Maior (5 Notas)',
    shortName: 'Penta Maior',
    category: 'pentatonic',
    formula: '1 2 3 5 6',
    characteristicSemis: [4, 9],
    avoidSemis: [],
    isMinorType: false,
    parentInfo: 'Subconjunto de Jônio, Lídio e Mixolídio (sem semitons)',
    mood: 'Luminosa e cantável — Country, Southern Rock, Soul e Pop',
    recommendedChords: ['Maj', 'Maj7', '6', 'add9'],
  },
  {
    id: 'blues_minor',
    name: 'Escala Blues Menor (Hexatônica b5)',
    shortName: 'Blues Menor',
    category: 'pentatonic',
    formula: '1 b3 4 b5 5 b7',
    characteristicSemis: [6],
    avoidSemis: [],
    isMinorType: true,
    parentInfo: 'Pentatônica Menor + Blue Note (b5)',
    mood: 'Agressiva e vocal — base do Blues elétrico (SRV, Hendrix, Gary Moore)',
    recommendedChords: ['7', 'm7', '9'],
  },
  {
    id: 'blues_major',
    name: 'Escala Blues Maior (Country / B.B. King)',
    shortName: 'Blues Maior',
    category: 'pentatonic',
    formula: '1 2 b3 3 5 6',
    characteristicSemis: [3, 4],
    avoidSemis: [],
    isMinorType: false,
    parentInfo: 'Pentatônica Maior + passagem cromática b3 → 3',
    mood: 'Alegre com malícia bluesy (B.B. King, Allman Brothers)',
    recommendedChords: ['7', '6', '9', 'Maj'],
  },
  {
    id: 'pent_dom',
    name: 'Pentatônica Dominante (1–2–3–5–b7)',
    shortName: 'Penta Dominante',
    category: 'pentatonic',
    formula: '1 2 3 5 b7',
    characteristicSemis: [4, 10],
    avoidSemis: [],
    isMinorType: false,
    parentInfo: 'Mixolídio enxuto destacando o trítono 3–b7',
    mood: 'Fusão Blues/Jazz cirúrgica sobre V7 (Robben Ford, Scott Henderson)',
    recommendedChords: ['7', '9', '13'],
  },
  {
    id: 'pent_minor6',
    name: 'Pentatônica Menor 6 (Dórica — 1–b3–4–5–6)',
    shortName: 'Penta Menor 6',
    category: 'pentatonic',
    formula: '1 b3 4 5 6',
    characteristicSemis: [9],
    avoidSemis: [],
    isMinorType: true,
    parentInfo: 'Pentatônica com a 6ª Maior Dórica no lugar da b7',
    mood: 'Sofisticação Dórica instantânea (Larry Carlton, Robben Ford)',
    recommendedChords: ['m6', 'm7', 'm13', '7'],
  },
  {
    id: 'pent_lydian',
    name: 'Pentatônica Lídia (1–3–#4–5–7)',
    shortName: 'Penta Lídia',
    category: 'pentatonic',
    formula: '1 3 #4 5 7',
    characteristicSemis: [6],
    avoidSemis: [],
    isMinorType: false,
    parentInfo: 'Extrato moderno do Modo Lídio',
    mood: 'Etérea e cinematográfica sobre Maj7#11 (Eric Johnson, Pat Metheny)',
    recommendedChords: ['Maj7#11', 'Maj7'],
  },
  {
    id: 'blues_composite',
    name: 'Blues Híbrida Composta (9 Notas)',
    shortName: 'Blues Híbrida',
    category: 'pentatonic',
    formula: '1 2 b3 3 4 b5 5 6 b7',
    characteristicSemis: [3, 4, 6],
    avoidSemis: [],
    isMinorType: false,
    parentInfo: 'Fusão da Blues Maior + Blues Menor sobre acordes Dominantes',
    mood: 'Vocabulário completo de Blues moderno e Jazz-Blues',
    recommendedChords: ['7', '9', '13'],
  },

  // ---- 3. Menor Harmônica & 7 Modos ----
  {
    id: 'harmonic_min',
    name: 'Menor Harmônica (Neoclássica — 1º Grau)',
    shortName: 'Menor Harmônica',
    category: 'harmonic_minor',
    formula: '1 2 b3 4 5 b6 7',
    characteristicSemis: [8, 11],
    avoidSemis: [],
    isMinorType: true,
    parentInfo: '1º grau da Menor Harmônica • Salto dramático de 1,5 tom (b6 → 7)',
    mood: 'Dramática, barroca e neoclássica (Bach, Malmsteen, Synyster Gates)',
    recommendedChords: ['m(maj7)', 'm', 'V7 → i'],
  },
  {
    id: 'locrian_6',
    name: 'Lócrio 6 Natural (2º Menor Harmônica)',
    shortName: 'Lócrio 6',
    category: 'harmonic_minor',
    formula: '1 b2 b3 4 b5 6 b7',
    characteristicSemis: [6, 9],
    avoidSemis: [1],
    isMinorType: true,
    parentInfo: '2º grau da Menor Harmônica',
    mood: 'Meio-diminuto com brilho exótico da 6ª Maior (13ª)',
    recommendedChords: ['m7b5(13)', 'm7b5'],
  },
  {
    id: 'ionian_aug',
    name: 'Jônio #5 / Maior Aumentada (3º Menor Harm.)',
    shortName: 'Jônio #5',
    category: 'harmonic_minor',
    formula: '1 2 3 4 #5 6 7',
    characteristicSemis: [8],
    avoidSemis: [5],
    isMinorType: false,
    parentInfo: '3º grau da Menor Harmônica',
    mood: 'Acorde maior com 5ª aumentada cinematográfico e tenso',
    recommendedChords: ['Maj7#5', 'aug'],
  },
  {
    id: 'dorian_sharp4',
    name: 'Dórico #4 / Menor Romena (4º Menor Harm.)',
    shortName: 'Dórico #4',
    category: 'harmonic_minor',
    formula: '1 2 b3 #4 5 6 b7',
    characteristicSemis: [6, 9],
    avoidSemis: [],
    isMinorType: true,
    parentInfo: '4º grau da Menor Harmônica • Dórico com 4ª aumentada',
    mood: 'Fusão Klezmer, cigana e Fusion moderno sobre m7 / m6',
    recommendedChords: ['m7(#11)', 'm6', 'm7'],
  },
  {
    id: 'phrygian_dom',
    name: 'Frígio Dominante / Espanhola (5º Menor Harm.)',
    shortName: 'Frígio Dominante',
    category: 'harmonic_minor',
    formula: '1 b2 3 4 5 b6 b7',
    characteristicSemis: [1, 4],
    avoidSemis: [],
    isMinorType: false,
    parentInfo: '5º grau da Menor Harmônica • Assinatura b2 + 3ª Maior',
    mood: 'Flamenco, Oriente Médio, Metal Neoclássico e V7(b9,b13) → i',
    recommendedChords: ['7(b9)', '7(b9,b13)', '7', 'Maj'],
  },
  {
    id: 'lydian_sharp2',
    name: 'Lídio #2 (6º Menor Harmônica)',
    shortName: 'Lídio #2',
    category: 'harmonic_minor',
    formula: '1 #2 3 #4 5 6 7',
    characteristicSemis: [3, 6],
    avoidSemis: [],
    isMinorType: false,
    parentInfo: '6º grau da Menor Harmônica',
    mood: 'Lídio hiper-exótico com salto de 2ª aumentada (#9)',
    recommendedChords: ['Maj7#11', 'Maj7'],
  },
  {
    id: 'ultralocrian',
    name: 'Ultralócrio / Diminuta Alterada (7º M. Harm.)',
    shortName: 'Ultralócrio',
    category: 'harmonic_minor',
    formula: '1 b2 b3 b4 b5 b6 bb7',
    characteristicSemis: [6, 9],
    avoidSemis: [],
    isMinorType: true,
    parentInfo: '7º grau da Menor Harmônica • Sobre o acorde vii°7',
    mood: 'Tensão máxima sobre acordes diminutos de passagem (°7)',
    recommendedChords: ['dim7'],
  },

  // ---- 4. Menor Melódica & 7 Modos (Jazz / Fusion) ----
  {
    id: 'melodic_min',
    name: 'Menor Melódica (Jazz Minor — 1º Grau)',
    shortName: 'Menor Melódica',
    category: 'melodic_minor',
    formula: '1 2 b3 4 5 6 7',
    characteristicSemis: [3, 9, 11],
    avoidSemis: [],
    isMinorType: true,
    parentInfo: '1º grau da Menor Melódica (Escala Maior com b3)',
    mood: 'Elegante, moderna e misteriosa — pilar do Jazz e Fusion contemporâneo',
    recommendedChords: ['m(maj7)', 'm6', 'm6/9'],
  },
  {
    id: 'dorian_b2',
    name: 'Dórico b2 / Frígio #6 (2º Menor Melódica)',
    shortName: 'Dórico b2',
    category: 'melodic_minor',
    formula: '1 b2 b3 4 5 6 b7',
    characteristicSemis: [1, 9],
    avoidSemis: [],
    isMinorType: true,
    parentInfo: '2º grau da Menor Melódica',
    mood: 'Combina a escuridão da b2 com a elegância da 6ª Maior',
    recommendedChords: ['7sus4(b9)', 'm7(b9)'],
  },
  {
    id: 'lydian_aug',
    name: 'Lídio Aumentado (3º Menor Melódica)',
    shortName: 'Lídio Aumentado',
    category: 'melodic_minor',
    formula: '1 2 3 #4 #5 6 7',
    characteristicSemis: [6, 8],
    avoidSemis: [],
    isMinorType: false,
    parentInfo: '3º grau da Menor Melódica',
    mood: 'Sonoridade futurista e aberta sobre Maj7#5 / Maj7#11',
    recommendedChords: ['Maj7#5', 'Maj7#11'],
  },
  {
    id: 'lydian_dom',
    name: 'Lídio Dominante / Acústica (4º Menor Melódica)',
    shortName: 'Lídio Dominante',
    category: 'melodic_minor',
    formula: '1 2 3 #4 5 6 b7',
    characteristicSemis: [6, 10],
    avoidSemis: [],
    isMinorType: false,
    parentInfo: '4º grau da Menor Melódica • Escala padrão para SubV7 e IV7',
    mood: 'Dominante brilhante sem avoid notes (7#11, Bossa Nova, Jazz, Fusion)',
    recommendedChords: ['7#11', '9#11', '13#11', '7'],
  },
  {
    id: 'mixolydian_b6',
    name: 'Mixolídio b6 / Melódica Maior (5º M. Mel.)',
    shortName: 'Mixolídio b6',
    category: 'melodic_minor',
    formula: '1 2 3 4 5 b6 b7',
    characteristicSemis: [8, 10],
    avoidSemis: [5],
    isMinorType: false,
    parentInfo: '5º grau da Menor Melódica',
    mood: 'Maior na base e menor no topo — dominante melancólico e cinematográfico',
    recommendedChords: ['7(b13)', '9(b13)', '7'],
  },
  {
    id: 'locrian_nat2',
    name: 'Lócrio #2 / Meio-Diminuto 9M (6º M. Mel.)',
    shortName: 'Lócrio #2',
    category: 'melodic_minor',
    formula: '1 2 b3 4 b5 b6 b7',
    characteristicSemis: [2, 6],
    avoidSemis: [],
    isMinorType: true,
    parentInfo: '6º grau da Menor Melódica • Escolha nº 1 do Jazz para m7b5',
    mood: 'Substitui a b2 áspera do Lócrio pela 9ª Maior doce',
    recommendedChords: ['m7b5', 'm9b5'],
  },
  {
    id: 'altered',
    name: 'Escala Alterada / Superlócria (7º M. Mel.)',
    shortName: 'Alterada (7alt)',
    category: 'melodic_minor',
    formula: '1 b2 #2 3 #4 b6 b7',
    characteristicSemis: [1, 3, 6, 8],
    avoidSemis: [],
    isMinorType: false,
    parentInfo: '7º grau da Menor Melódica • Contém b9, #9, #11 e b13',
    mood: 'Tensão máxima de Jazz/Fusion em V7alt resolvendo com força na tônica',
    recommendedChords: ['7alt', '7#9', '7b9', '7#5'],
  },

  // ---- 5. Simétricas, Bebop & Barry Harris ----
  {
    id: 'bebop_dom',
    name: 'Bebop Dominante (8 Notas)',
    shortName: 'Bebop Dominante',
    category: 'symmetrical',
    formula: '1 2 3 4 5 6 b7 7',
    characteristicSemis: [10, 11],
    avoidSemis: [],
    isMinorType: false,
    parentInfo: 'Mixolídio + passagem cromática 7M (alinhamento rítmico Charlie Parker)',
    mood: 'Faz notas do acorde caírem exatamente nas cabeças de tempo em colcheias',
    recommendedChords: ['7', '9', '13'],
  },
  {
    id: 'bebop_maj',
    name: 'Bebop Maior / 6ª Diminuta (Barry Harris)',
    shortName: 'Barry Harris 6ª Dim',
    category: 'symmetrical',
    formula: '1 2 3 4 5 #5 6 7',
    characteristicSemis: [8, 9],
    avoidSemis: [],
    isMinorType: false,
    parentInfo: 'Alterna harmonias de C6 e D°7 (método Barry Harris)',
    mood: 'Movimento harmônico suave em Chord-Melody e improvisação Bebop',
    recommendedChords: ['6', 'Maj7', 'Maj6/9'],
  },
  {
    id: 'bebop_dorian',
    name: 'Bebop Dórica Menor (8 Notas)',
    shortName: 'Bebop Dórica',
    category: 'symmetrical',
    formula: '1 2 b3 3 4 5 6 b7',
    characteristicSemis: [3, 4, 9],
    avoidSemis: [],
    isMinorType: true,
    parentInfo: 'Dórico + passagem cromática entre b3 e 4 (cadência ii–V)',
    mood: 'Fluidez imediata em ii–V–I ligando m7 ao V7',
    recommendedChords: ['m7', '7'],
  },
  {
    id: 'dim_hw',
    name: 'Diminuta Semitom-Tom (Dominante Dim — 8 Notas)',
    shortName: 'Dim Semitom-Tom',
    category: 'symmetrical',
    formula: '1 b2 #2 3 #4 5 6 b7',
    characteristicSemis: [1, 3, 6],
    avoidSemis: [],
    isMinorType: false,
    parentInfo: 'Simétrica (repete a cada 3 casas) • 1 b9 #9 3 #11 5 13 b7',
    mood: 'Brilho fusion e jazz moderno sobre 13(b9) e V7(#9,#11)',
    recommendedChords: ['7b9', '13b9', '7#9'],
  },
  {
    id: 'dim_wh',
    name: 'Diminuta Tom-Semitom (Simétrica °7 — 8 Notas)',
    shortName: 'Dim Tom-Semitom',
    category: 'symmetrical',
    formula: '1 2 b3 4 b5 b6 6 7',
    characteristicSemis: [6, 9],
    avoidSemis: [],
    isMinorType: true,
    parentInfo: 'Simétrica de 8 notas para acordes diminutos (°7)',
    mood: 'Mistério simétrico — qualquer frase desloca 3 casas (terça menor)',
    recommendedChords: ['dim7'],
  },
  {
    id: 'whole_tone',
    name: 'Escala de Tons Inteiros (6 Notas)',
    shortName: 'Tons Inteiros',
    category: 'symmetrical',
    formula: '1 2 3 #4 #5 b7',
    characteristicSemis: [6, 8],
    avoidSemis: [],
    isMinorType: false,
    parentInfo: 'Divide a oitava em 6 tons iguais (Debussy / Thelonious Monk)',
    mood: 'Onírica e suspensa — ideal sobre 7#5 e 9#5',
    recommendedChords: ['7#5', 'aug', '9#5'],
  },
  {
    id: 'augmented',
    name: 'Aumentada Simétrica (Coltrane — 6 Notas)',
    shortName: 'Aumentada Simétrica',
    category: 'symmetrical',
    formula: '1 #2 3 5 #5 7',
    characteristicSemis: [3, 8],
    avoidSemis: [],
    isMinorType: false,
    parentInfo: 'Duas tríades aumentadas entrelaçadas (Giant Steps)',
    mood: 'Angular e moderna — repete a cada 4 casas',
    recommendedChords: ['Maj7#5', 'aug'],
  },

  // ---- 6. Exóticas & Maior Harmônica ----
  {
    id: 'harm_major',
    name: 'Maior Harmônica (Escala Maior com b6)',
    shortName: 'Maior Harmônica',
    category: 'exotic',
    formula: '1 2 3 4 5 b6 7',
    characteristicSemis: [4, 8],
    avoidSemis: [5],
    isMinorType: false,
    parentInfo: 'Escala Maior com 6º grau abaixado (gera iv menor diatônico!)',
    mood: 'Agridoce e cinematográfica — ponte natural para Empréstimo Modal (Holdsworth)',
    recommendedChords: ['Maj7', 'Maj7(b13)', 'iv m(maj7)'],
  },
  {
    id: 'double_harmonic',
    name: 'Dupla Harmônica Maior (Bizantina / Árabe)',
    shortName: 'Bizantina',
    category: 'exotic',
    formula: '1 b2 3 4 5 b6 7',
    characteristicSemis: [1, 4, 8, 11],
    avoidSemis: [],
    isMinorType: false,
    parentInfo: 'Dois saltos de 1,5 tom (b2→3 e b6→7)',
    mood: 'Tema clássico do Oriente Médio e surf rock (Misirlou)',
    recommendedChords: ['Maj', 'Maj7(b9)'],
  },
  {
    id: 'hungarian_min',
    name: 'Menor Húngara / Cigana (Gypsy Minor)',
    shortName: 'Menor Húngara',
    category: 'exotic',
    formula: '1 2 b3 #4 5 b6 7',
    characteristicSemis: [6, 8, 11],
    avoidSemis: [],
    isMinorType: true,
    parentInfo: 'Menor Harmônica com #4',
    mood: 'Dramática e virtuosa (Marty Friedman, Jason Becker)',
    recommendedChords: ['m(maj7)#11', 'm'],
  },
  {
    id: 'jp_hirajoshi',
    name: 'Japonesa: Hirajoshi (Koto — 5 Notas)',
    shortName: 'Hirajoshi',
    category: 'exotic',
    formula: '1 2 b3 5 b6',
    characteristicSemis: [3, 8],
    avoidSemis: [],
    isMinorType: true,
    parentInfo: 'Pentatônica tradicional japonesa',
    mood: 'Contemplativa e cortante (Marty Friedman, Cacophony)',
    recommendedChords: ['m', 'm(add9)', 'mb6'],
  },
  {
    id: 'jp_in_sen',
    name: 'Japonesa: In Sen (Shakuhachi — 5 Notas)',
    shortName: 'In Sen',
    category: 'exotic',
    formula: '1 b2 4 5 b7',
    characteristicSemis: [1, 5],
    avoidSemis: [],
    isMinorType: true,
    parentInfo: 'Pentatônica japonesa de caráter Frígio',
    mood: 'Meditativa e misteriosa sobre pedais menores ou sus4(b9)',
    recommendedChords: ['sus4(b9)', 'm7'],
  },
];

export const SCALES: Record<string, ScaleDef> = Object.fromEntries(
  RAW_SCALES.map((raw) => {
    const degrees = parseFormula(raw.formula);
    return [
      raw.id,
      {
        ...raw,
        degrees,
        intervals: degrees.map((d) => d.semi),
      },
    ];
  })
);

export const SCALE_LIST: readonly ScaleDef[] = Object.values(SCALES);

const SCALE_ID_ALIASES: Record<string, string> = {
  pentatonic_minor: 'penta_minor',
  pentatonic_major: 'penta_major',
  harmonic_minor: 'harmonic_min',
  melodic_minor: 'melodic_min',
  phrygian_dominant: 'phrygian_dom',
  lydian_dominant: 'lydian_dom',
};

export function getScale(scaleId: string): ScaleDef {
  const resolved = SCALE_ID_ALIASES[scaleId] ?? scaleId;
  return SCALES[resolved] ?? SCALES.major;
}

export interface SpelledScaleNote {
  pc: PitchClass;
  name: string;
  degree: DegreeDef;
  isRoot: boolean;
  isCharacteristic: boolean;
  isAvoid: boolean;
}

export interface SpelledScale {
  rootSpec: RootSpec;
  scale: ScaleDef;
  notes: readonly SpelledScaleNote[];
  byPc: ReadonlyMap<PitchClass, SpelledScaleNote>;
}

export function spellScale(rootPc: number, scaleId: string): SpelledScale {
  const scale = getScale(scaleId);
  const rootSpec = getRootSpec(rootPc, scale.isMinorType);
  const charSet = new Set(scale.characteristicSemis);
  const avoidSet = new Set(scale.avoidSemis);

  const notes: SpelledScaleNote[] = scale.degrees.map((degree) => {
    const pc = mod12(rootSpec.pc + degree.semi);
    return {
      pc,
      name: spellDegree(rootSpec, degree),
      degree,
      isRoot: degree.semi === 0,
      isCharacteristic: charSet.has(degree.semi),
      isAvoid: avoidSet.has(degree.semi),
    };
  });

  const byPc = new Map<PitchClass, SpelledScaleNote>();
  for (const n of notes) byPc.set(n.pc, n);

  return { rootSpec, scale, notes, byPc };
}
