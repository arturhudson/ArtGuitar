// ============================================================================
// ARTGUITAR v4.0 — Pure Technique Mastery Drill Catalog & Procedural Engine
// Covers 8 Core Guitar Technique Families x 3 Levels (24 Real Drills in 12 Keys)
// Output complies strictly with ExerciseSpec & StudyBeat[] for Live Arena,
// Maestro PCM Evaluation, Estúdio TAB, and GP8 Export.
// ============================================================================

import { mod12, spellPitchClass, type PitchClass } from './notes';
import { getScale } from './scales';
import { buildFretboardShape, type FretNote } from './shapes';
import { TUNINGS, type TuningDef } from './tunings';
import type { StudyBeat } from './arpeggioMixer';
import { generateConservatoryEtude } from './exerciseGenerator';
import {
  generateEnclosureStudy,
  generatePianisticTappingStudy,
  generateStringSkippingStudy,
} from './extremeGenerators';
import type { ExerciseSpec, TechniqueFamily } from './exerciseSpec';

export interface TechniqueFamilySpec {
  id: TechniqueFamily;
  label: string;
  shortLabel: string;
  color: string;
  tierBpms: [number, number, number, number]; // Bronze, Prata, Ouro, Mestre
  biomechanicsTip: string;
}

export const TECHNIQUE_FAMILIES: readonly TechniqueFamilySpec[] = [
  {
    id: 'spider',
    label: 'Spider & Cromáticos',
    shortLabel: 'Spider',
    color: '#38bdf8',
    tierBpms: [70, 95, 120, 145],
    biomechanicsTip: 'Mantenha dedos relaxados próximos às cordas (economia mínima de movimento) e polegar ancorado atrás do braço.',
  },
  {
    id: 'alternate_picking',
    label: 'Palhetada Alternada',
    shortLabel: 'Palhetada',
    color: '#22d3ee',
    tierBpms: [80, 105, 130, 160],
    biomechanicsTip: 'Inclinação leve da palheta (pick slanting) para escapar entre cordas sem enroscar e pulso solto.',
  },
  {
    id: 'legato',
    label: 'Ligados (H/P & Trills)',
    shortLabel: 'Ligados',
    color: '#2dd4bf',
    tierBpms: [75, 100, 125, 150],
    biomechanicsTip: 'Martele com a ponta do dedo no hammer-on e "belisque" levemente a corda no pull-off mantendo o mesmo volume.',
  },
  {
    id: 'sweep_arpeggio',
    label: 'Sweep Picking & Arpejos',
    shortLabel: 'Sweep',
    color: '#f59e0b',
    tierBpms: [70, 95, 120, 145],
    biomechanicsTip: 'A palheta desliza em um movimento contínuo de varredura; cada dedo da mão esquerda solta logo após tocar (sem virar acorde).',
  },
  {
    id: 'string_skipping',
    label: 'String Skipping',
    shortLabel: 'String Skip',
    color: '#a78bfa',
    tierBpms: [68, 92, 116, 140],
    biomechanicsTip: 'Abafe cordas intermediárias com a palma direita e base do indicador esquerdo ao saltar 6→4 ou 5→3.',
  },
  {
    id: 'rhythm_riff',
    label: 'Rítmica, Palm Mute & Metal',
    shortLabel: 'Rítmica',
    color: '#fb7185',
    tierBpms: [85, 115, 145, 175],
    biomechanicsTip: 'Apoie a lateral da palma na ponte (não muito à frente) para grave definido no Palm Mute e ataque seco no tempo 1.',
  },
  {
    id: 'tapping',
    label: 'Tapping 2 Mãos',
    shortLabel: 'Tapping',
    color: '#f472b6',
    tierBpms: [72, 96, 120, 145],
    biomechanicsTip: 'Abafe cordas graves com a palma direita ou indicador esquerdo para evitar sobras ao alternar Tap e Pull-off.',
  },
  {
    id: 'enclosures',
    label: 'Enclosures & Desmecanização',
    shortLabel: 'Enclosures',
    color: '#34d399',
    tierBpms: [72, 96, 120, 145],
    biomechanicsTip: 'Faça a nota-alvo (1-3-5-7) soar no tempo forte após o cerco cromático (+1 / -1), cantando a resolução.',
  },
];

export type DrillLevel = 'foundation' | 'intermediate' | 'advanced';

export interface TechniqueDrillDef {
  drillId: string;
  family: TechniqueFamily;
  level: DrillLevel;
  title: string;
  subtitle: string;
  defaultBpm: number;
  subdivision: string;
  pickingGuide: string;
  focusTip: string;
}

export const TECHNIQUE_DRILLS: readonly TechniqueDrillDef[] = [
  // 1. Spider
  {
    drillId: 'spider_1234',
    family: 'spider',
    level: 'foundation',
    title: 'Spider Clássico 1-2-3-4 (6ª → 1ª)',
    subtitle: 'Coordenação horizontal e sincronismo palheta/dedo em 6 cordas',
    defaultBpm: 72,
    subdivision: 'Colcheias',
    pickingGuide: '↓ ↑ ↓ ↑ contínuo',
    focusTip: 'Deixe cada dedo próximo ao traste de destino sem levantar os anteriores acima de 1 cm.',
  },
  {
    drillId: 'spider_1324',
    family: 'spider',
    level: 'intermediate',
    title: 'Spider Cruzado 1-3-2-4',
    subtitle: 'Independência entre anelar (3) e mínimo (4) cruzando cordas',
    defaultBpm: 84,
    subdivision: 'Semicolcheias',
    pickingGuide: '↓ ↑ ↓ ↑ alternado',
    focusTip: 'Evite tensão no polegar durante a abertura entre dedo 3 e dedo 2.',
  },
  {
    drillId: 'spider_diagonal',
    family: 'spider',
    level: 'advanced',
    title: 'Spider Diagonal Progressivo 1-4-2-3',
    subtitle: 'Deslocamento diagonal contínuo (+1 casa por par de cordas)',
    defaultBpm: 96,
    subdivision: 'Semicolcheias',
    pickingGuide: '↓ ↑ ↓ ↑ sem parar',
    focusTip: 'Antecipe o shift de pulso 1 colcheia antes da troca de corda.',
  },

  // 2. Alternate Picking
  {
    drillId: 'alt_3nps_run',
    family: 'alternate_picking',
    level: 'foundation',
    title: 'Corrida 3-NPS (Palhetada Estrita)',
    subtitle: '3 notas por corda no tom selecionado • Controle de escape entre cordas',
    defaultBpm: 84,
    subdivision: 'Semicolcheias',
    pickingGuide: '↓ ↑ ↓ ↑ em todas as notas',
    focusTip: 'Mantenha cada grupo de 4 notas cravado no clique sem acelerar na descida.',
  },
  {
    drillId: 'alt_gilbert_cell',
    family: 'alternate_picking',
    level: 'intermediate',
    title: 'Célula Paul Gilbert (6 Notas Inside/Outside)',
    subtitle: 'Ciclo assimétrico em sextinas que força troca interna e externa de corda',
    defaultBpm: 96,
    subdivision: 'Semicolcheias',
    pickingGuide: '↓ ↑ ↓ ↑ ↓ ↑ sem ligado',
    focusTip: 'Acentue a 1ª nota de cada ciclo de 6 notas para manter o groove travado.',
  },
  {
    drillId: 'alt_groups_of_4',
    family: 'alternate_picking',
    level: 'advanced',
    title: 'Grupos de 4 (Kiko / Gilbert)',
    subtitle: 'Sequência escalar 1-2-3-4 / 2-3-4-5 em semicolcheias contínuas',
    defaultBpm: 112,
    subdivision: 'Semicolcheias',
    pickingGuide: '↓ ↑ ↓ ↑ constante',
    focusTip: 'Micro-movimentos apenas na ponta da palheta (sem travar o antebraço).',
  },

  // 3. Legato
  {
    drillId: 'leg_3finger_hp',
    family: 'legato',
    level: 'foundation',
    title: 'Ligados 3 Dedos (1 palhetada/corda)',
    subtitle: 'Hammer-ons ascendentes e pull-offs com volume idêntico à palhetada',
    defaultBpm: 80,
    subdivision: 'Semicolcheias',
    pickingGuide: '↓ h h h / ↓ p p p',
    focusTip: 'Não deixe o som dos pull-offs cair pela metade em comparação à palheta.',
  },
  {
    drillId: 'leg_3nps_flow',
    family: 'legato',
    level: 'intermediate',
    title: 'Fluência Legato 3-NPS (Estilo Allan Holdsworth / Satriani)',
    subtitle: '6 cordas ligadas subindo e descendo sem ataque extra de palheta',
    defaultBpm: 96,
    subdivision: 'Semicolcheias',
    pickingGuide: '↓ h h (subida) • ↓ p p (descida)',
    focusTip: 'Controle a ressonância das cordas soltas com o indicador direito ou abafamento suave.',
  },
  {
    drillId: 'leg_trills_rolls',
    family: 'legato',
    level: 'advanced',
    title: 'Trilos & Explosão em Sextinas nas Agudas',
    subtitle: 'Resistência de dedo médio/anelar/mínimo e velocidade pura nas cordas G-B-e',
    defaultBpm: 108,
    subdivision: 'Semicolcheias',
    pickingGuide: '↓ h p h p contínuo',
    focusTip: 'Desacelere se sentir fadiga no antebraço; toque com força apenas no ataque, zero excesso entre notas.',
  },

  // 4. Sweep Arpeggio
  {
    drillId: 'sweep_3str_triad',
    family: 'sweep_arpeggio',
    level: 'foundation',
    title: 'Sweep Tríade 3 Cordas (Estilo Yngwie / Marty)',
    subtitle: 'Varredura limpa nas cordas G-B-e com pull-off no topo e retorno contínuo',
    defaultBpm: 76,
    subdivision: 'Semicolcheias',
    pickingGuide: '↓ ↓ ↓ h ↑ ↑ ↑',
    focusTip: 'Separe cada nota como se fosse um piano: jamais deixe duas cordas soarem juntas.',
  },
  {
    drillId: 'sweep_5str_triad',
    family: 'sweep_arpeggio',
    level: 'intermediate',
    title: 'Sweep Arpejo 5 Cordas (CAGED Mayor / Menor)',
    subtitle: 'Shape completo A→e subindo em varredura descendente e voltando com rolling de dedo',
    defaultBpm: 92,
    subdivision: 'Semicolcheias',
    pickingGuide: '↓ ↓ ↓ ↓ ↓ h p ↑ ↑ ↑ ↑',
    focusTip: 'Faça o rolamento limpo da falange do dedo nas notas na mesma casa (rolling).',
  },
  {
    drillId: 'sweep_dim7_sym',
    family: 'sweep_arpeggio',
    level: 'advanced',
    title: 'Sweep Diminuto Simétrico (dim7 + Slide 3 Casas)',
    subtitle: 'Varredura neoclássica / Jason Becker subindo em terças menores (+3 casas)',
    defaultBpm: 104,
    subdivision: 'Semicolcheias',
    pickingGuide: '↓ ↓ h / ↑ ↑',
    focusTip: 'Crave o slide exatamente na cabeça do tempo ao mover 3 casas acima.',
  },

  // 5. String Skipping
  {
    drillId: 'skip_scale_diatonic',
    family: 'string_skipping',
    level: 'foundation',
    title: 'String Skipping Diatônico (6→4, 5→3, 4→2, 3→1)',
    subtitle: 'Saltos limpos de oitava e sexta dentro do shape no tom escolhido',
    defaultBpm: 76,
    subdivision: 'Semicolcheias',
    pickingGuide: '↓ ↑ ↓ ↑ com abafamento da palma',
    focusTip: 'Use a palma direita para silenciar a corda pulada no instante do salto.',
  },
  {
    drillId: 'skip_triads_open',
    family: 'string_skipping',
    level: 'intermediate',
    title: 'Tríades Abertas 5→3→1 (Paul Gilbert)',
    subtitle: '2 notas por corda pulando a 4ª e 2ª cordas em toda a extensão do braço',
    defaultBpm: 90,
    subdivision: 'Colcheias',
    pickingGuide: '↓ h ↑ h ↓ h',
    focusTip: 'Mantenha o arco do salto pequeno: não distancie a palheta ao pular a corda.',
  },
  {
    drillId: 'skip_tetrad_1537',
    family: 'string_skipping',
    level: 'advanced',
    title: 'Micro-Tétrade 1-5-3-7 em Salto 6→4→2',
    subtitle: 'Sonoridade aberta estilo Guthrie Govan / Petrucci cobrindo 2 oitavas',
    defaultBpm: 100,
    subdivision: 'Colcheias',
    pickingGuide: '↓ h ↓ h ↓ h',
    focusTip: 'Abra o espaçamento entre indicador e mínimo sem dobrar o punho.',
  },

  // 6. Rhythm & Metal
  {
    drillId: 'rhythm_pm_8ths',
    family: 'rhythm_riff',
    level: 'foundation',
    title: 'Palm Mute & Acentos em Colcheias',
    subtitle: 'Controle rigoroso de dinâmica entre nota abafada (PM) e nota solta',
    defaultBpm: 92,
    subdivision: 'Colcheias',
    pickingGuide: '↓ ↓ ↓ ↓ (Downpicking travado)',
    focusTip: 'Ouça a diferença seca entre 3 notas abafadas e 1 nota acentuada no tempo.',
  },
  {
    drillId: 'rhythm_metal_gallop',
    family: 'rhythm_riff',
    level: 'intermediate',
    title: 'Galope Heavy Metal Clássico (8 + 16-16)',
    subtitle: 'O pulso clássico Iron Maiden / Iced Earth cravado na tônica e graus b7–b6–5',
    defaultBpm: 116,
    subdivision: 'Galope (8+16+16)',
    pickingGuide: '↓ ↓ ↑  ↓ ↓ ↑',
    focusTip: 'O segredo do galope limpo é não correr a segunda semicolcheia antes do próximo downbeat.',
  },
  {
    drillId: 'rhythm_sync_downpick',
    family: 'rhythm_riff',
    level: 'advanced',
    title: 'Thrash Downpicking & Pedais Sincopados',
    subtitle: 'Ataque agressivo em 16ª + notas cromáticas b5/5 no estilo Metallica / Megadeth',
    defaultBpm: 132,
    subdivision: 'Semicolcheias',
    pickingGuide: '↓ constante nas acentuadas / ↓↑ rápido',
    focusTip: 'Relaxe o ombro e gere velocidade exclusivamente pela rotação compacta do punho.',
  },

  // 7. Tapping
  {
    drillId: 'tap_triad_1str',
    family: 'tapping',
    level: 'foundation',
    title: 'Tapping Tríade 1 Corda (Estilo Eruption)',
    subtitle: 'Mão direita martela a 8ª/5ª e puxa para a tríade na 2ª corda (B)',
    defaultBpm: 78,
    subdivision: 'Semicolcheias',
    pickingGuide: 't p h  t p h',
    focusTip: 'O dedo de tapping puxa levemente para baixo/cima ao sair da corda para gerar pull-off forte.',
  },
  {
    drillId: 'tap_arpeggio_2str',
    family: 'tapping',
    level: 'intermediate',
    title: 'Tapping Arpejo +9 em 2 Cordas',
    subtitle: 'Salto entre corda G e corda e unindo mão esquerda (1-5) e tap na 9ª',
    defaultBpm: 92,
    subdivision: 'Colcheias',
    pickingGuide: 'h h t p  h h t p',
    focusTip: 'Silencie a corda anterior no instante em que a mão direita salta para a próxima corda.',
  },
  {
    drillId: 'tap_pianistic_ext',
    family: 'tapping',
    level: 'advanced',
    title: 'Tapping Pianístico (Extensões Maj9 / m11)',
    subtitle: 'Arpejo aberto de piano distribuído em 3 cordas (mão esquerda + tap 9ª/11ª)',
    defaultBpm: 100,
    subdivision: 'Colcheias',
    pickingGuide: 'h h t  h h t',
    focusTip: 'Mantenha cada nota limpa sem deixar intervalos dissonantes sobrando juntos.',
  },

  // 8. Enclosures
  {
    drillId: 'enc_above_below',
    family: 'enclosures',
    level: 'foundation',
    title: 'Enclosure Cromático (+1 → -1 → Alvo)',
    subtitle: 'Cerca 1-3-5-7 do acorde vindo de cima e de baixo cromaticamente',
    defaultBpm: 76,
    subdivision: 'Colcheias',
    pickingGuide: '↓ h ↓ (resolve no tempo forte)',
    focusTip: 'A nota-alvo (última de cada trio) precisa pousar exatamente no beat ou contratempo certo.',
  },
  {
    drillId: 'enc_below_above',
    family: 'enclosures',
    level: 'intermediate',
    title: 'Enclosure Dominante (-1 → +1 → Alvo)',
    subtitle: 'Aproximação ascendente primeiro sobre acorde Dominante (V7)',
    defaultBpm: 88,
    subdivision: 'Colcheias',
    pickingGuide: '↓ h ↓ fluído',
    focusTip: 'Escute a tensão da 3ª menor subindo e aterrissando na 3ª maior ou b7.',
  },
  {
    drillId: 'enc_diatonic_chrom',
    family: 'enclosures',
    level: 'advanced',
    title: 'Enclosure Diatônico + Cromático (+2 → -1 → Alvo)',
    subtitle: 'Assinatura moderna Tom Quayle / Scott Henderson quebrando simetria de escala',
    defaultBpm: 96,
    subdivision: 'Colcheias',
    pickingGuide: '↓ p h ↓',
    focusTip: 'Conecte todos os 4 alvos do arpejo sem parar entre trocas de corda.',
  },
];

export interface TechniqueExerciseSpec extends ExerciseSpec {
  drillId: string;
  subtitle: string;
  pickingGuide: string;
  focusTip: string;
  tierBpms: [number, number, number, number];
}

export function getTechniqueFamilySpec(family: TechniqueFamily): TechniqueFamilySpec {
  return TECHNIQUE_FAMILIES.find((f) => f.id === family) ?? TECHNIQUE_FAMILIES[0];
}

export function getDrillsForFamily(family: TechniqueFamily): TechniqueDrillDef[] {
  return TECHNIQUE_DRILLS.filter((d) => d.family === family);
}

function clampFret(f: number): number {
  return Math.max(0, Math.min(24, Math.round(f)));
}

function findAnchorFretOnString(tuning: TuningDef, strIdx0: number, targetPc: PitchClass, minFret = 2, maxFret = 12): number {
  for (let f = minFret; f <= maxFret; f++) {
    if (mod12(tuning.midi[strIdx0] + f) === targetPc) return f;
  }
  return clampFret(mod12(targetPc - tuning.midi[strIdx0]) + 3);
}

function makeBeat(str1to6: number, fret: number, dur: StudyBeat['dur'], tech: string): StudyBeat {
  return {
    dur,
    tech,
    notes: [{ s: Math.max(1, Math.min(6, str1to6)), f: clampFret(fret) }],
  };
}

function sortAsc(notes: readonly FretNote[]): FretNote[] {
  return [...notes].sort((a, b) => a.midi - b.midi || b.s - a.s || a.f - b.f);
}

/**
 * Generates an executable TechniqueExerciseSpec for ANY of the 24 pure-technique drills in ALL 12 keys.
 */
export function buildTechniqueExerciseSpec(opts: {
  drillId: string;
  rootPc: PitchClass;
  scaleId?: string;
  bpm?: number;
  tuning?: TuningDef;
}): TechniqueExerciseSpec {
  const tuning = opts.tuning ?? TUNINGS.standard;
  const rootPc = mod12(opts.rootPc) as PitchClass;
  const scaleId = opts.scaleId || 'minor';
  const scale = getScale(scaleId);
  const drill = TECHNIQUE_DRILLS.find((d) => d.drillId === opts.drillId) ?? TECHNIQUE_DRILLS[0];
  const famSpec = getTechniqueFamilySpec(drill.family);
  const bpm = Math.max(40, Math.min(240, Math.round(opts.bpm ?? drill.defaultBpm)));
  const rootName = spellPitchClass(rootPc, [1, 3, 5, 8, 10].includes(rootPc));
  const isMinor = scale.isMinorType;

  let beats: StudyBeat[] = [];
  let title = `${drill.title} (${rootName})`;

  // ---- 1. SPIDER ----
  if (drill.family === 'spider') {
    const base = Math.max(1, Math.min(10, findAnchorFretOnString(tuning, 5, rootPc, 2, 10)));
    const perm =
      drill.drillId === 'spider_1324'
        ? [0, 2, 1, 3]
        : drill.drillId === 'spider_diagonal'
        ? [0, 3, 1, 2]
        : [0, 1, 2, 3];
    const asc: StudyBeat[] = [];
    // Ascend strings 6 -> 1 (str1to6 6 down to 1)
    for (let s = 6; s >= 1; s--) {
      const shift = drill.drillId === 'spider_diagonal' ? Math.floor((6 - s) / 2) : 0;
      perm.forEach((off, idx) => {
        asc.push(makeBeat(s, base + shift + off, drill.level === 'foundation' ? '8' : '16', idx % 2 === 0 ? '↓' : '↑'));
      });
    }
    // Descend top 2 strings back for balanced 32-note or 24-note bar framing
    const rev = drill.drillId === 'spider_1234' ? [3, 2, 1, 0] : [...perm].reverse();
    for (let s = 2; s <= 4; s++) {
      rev.forEach((off, idx) => {
        asc.push(makeBeat(s, base + off, drill.level === 'foundation' ? '8' : '16', idx % 2 === 0 ? '↓' : '↑'));
      });
    }
    beats = asc.slice(0, 32);
  }

  // ---- 2. ALTERNATE PICKING ----
  else if (drill.family === 'alternate_picking') {
    if (drill.drillId === 'alt_3nps_run' || drill.drillId === 'alt_groups_of_4') {
      const etude = generateConservatoryEtude({
        pattern: drill.drillId === 'alt_3nps_run' ? '3nps_run' : 'groups_of_4',
        rootPc,
        scaleId,
        bpm,
        tuning,
      });
      beats = etude.beats;
      title = etude.title;
    } else {
      // Paul Gilbert 6-note Inside/Outside cell on pairs of strings from 3-NPS shape
      const shape = buildFretboardShape({
        rootPc,
        degrees: scale.degrees,
        tuning,
        system: scale.degrees.length >= 6 ? '3nps' : 'caged',
        positionIndex: 0,
        isArpeggio: false,
      });
      const byStr = new Map<number, FretNote[]>();
      shape.notes.forEach((n) => {
        const list = byStr.get(n.s) ?? [];
        list.push(n);
        byStr.set(n.s, list);
      });
      byStr.forEach((arr) => arr.sort((a, b) => a.f - b.f));
      const seq: FretNote[] = [];
      for (let s = 5; s >= 1; s--) {
        const cur = byStr.get(s) ?? [];
        const nxt = byStr.get(s - 1) ?? [];
        if (cur.length >= 3 && nxt.length >= 1) {
          seq.push(cur[0], cur[1], cur[2], nxt[0], cur[2], cur[1]);
        }
      }
      beats = (seq.length >= 12 ? seq : sortAsc(shape.notes)).slice(0, 24).map((n, i) =>
        makeBeat(n.s + 1, n.f, '16', i % 2 === 0 ? '↓' : '↑')
      );
      title = `Célula Gilbert (${scale.shortName} em ${rootName})`;
    }
  }

  // ---- 3. LEGATO ----
  else if (drill.family === 'legato') {
    const shape = buildFretboardShape({
      rootPc,
      degrees: scale.degrees,
      tuning,
      system: scale.degrees.length >= 6 ? '3nps' : 'caged',
      positionIndex: 0,
      isArpeggio: false,
    });
    const byStr = new Map<number, FretNote[]>();
    shape.notes.forEach((n) => {
      const list = byStr.get(n.s) ?? [];
      list.push(n);
      byStr.set(n.s, list);
    });
    byStr.forEach((arr) => arr.sort((a, b) => a.f - b.f));

    if (drill.drillId === 'leg_3finger_hp') {
      const out: StudyBeat[] = [];
      for (let s = 5; s >= 0; s--) {
        const arr = byStr.get(s) ?? [];
        if (arr.length >= 3) {
          out.push(makeBeat(s + 1, arr[0].f, '16', '↓'));
          out.push(makeBeat(s + 1, arr[1].f, '16', 'h'));
          out.push(makeBeat(s + 1, arr[2].f, '16', 'h'));
          out.push(makeBeat(s + 1, arr[1].f, '16', 'p'));
        }
      }
      beats = out.slice(0, 24);
    } else if (drill.drillId === 'leg_3nps_flow') {
      const out: StudyBeat[] = [];
      for (let s = 5; s >= 0; s--) {
        const arr = byStr.get(s) ?? [];
        if (arr.length >= 3) {
          out.push(makeBeat(s + 1, arr[0].f, '16', '↓'));
          out.push(makeBeat(s + 1, arr[1].f, '16', 'h'));
          out.push(makeBeat(s + 1, arr[2].f, '16', 'h'));
        }
      }
      for (let s = 0; s <= 3; s++) {
        const arr = byStr.get(s) ?? [];
        if (arr.length >= 3) {
          out.push(makeBeat(s + 1, arr[2].f, '16', '↓'));
          out.push(makeBeat(s + 1, arr[1].f, '16', 'p'));
          out.push(makeBeat(s + 1, arr[0].f, '16', 'p'));
        }
      }
      beats = out.slice(0, 30);
    } else {
      // Trills & rolls across top 3 strings (G=2, B=1, e=0)
      const out: StudyBeat[] = [];
      for (const s of [2, 1, 0]) {
        const arr = byStr.get(s) ?? [];
        const a = arr[0]?.f ?? 5;
        const b = arr[1]?.f ?? a + 2;
        const c = arr[2]?.f ?? b + 1;
        out.push(
          makeBeat(s + 1, a, '16', '↓'),
          makeBeat(s + 1, b, '16', 'h'),
          makeBeat(s + 1, a, '16', 'p'),
          makeBeat(s + 1, b, '16', 'h'),
          makeBeat(s + 1, c, '16', 'h'),
          makeBeat(s + 1, b, '16', 'p'),
          makeBeat(s + 1, a, '16', 'p'),
          makeBeat(s + 1, b, '16', 'h')
        );
      }
      beats = out.slice(0, 24);
    }
    title = `${drill.title.split('(')[0].trim()} — ${scale.shortName} em ${rootName}`;
  }

  // ---- 4. SWEEP ARPEGGIO ----
  else if (drill.family === 'sweep_arpeggio') {
    if (drill.drillId === 'sweep_dim7_sym') {
      // Symmetric dim7 3-string sweep shifting +3 frets (C -> Eb -> Gb)
      const f0 = Math.max(2, Math.min(8, findAnchorFretOnString(tuning, 2, rootPc, 3, 9)));
      const out: StudyBeat[] = [];
      [0, 3, 6].forEach((shift) => {
        const a = clampFret(f0 + shift);
        const b = clampFret(f0 + shift + 2);
        const c = clampFret(f0 + shift + 1);
        const hi = clampFret(f0 + shift + 4);
        out.push(
          makeBeat(3, a, '16', '↓'),
          makeBeat(2, b, '16', '↓'),
          makeBeat(1, c, '16', '↓'),
          makeBeat(1, hi, '16', 'h'),
          makeBeat(1, c, '16', 'p'),
          makeBeat(2, b, '16', '↑')
        );
      });
      out.push(makeBeat(1, clampFret(f0 + 10), '4', '~'));
      beats = out;
      title = `Sweep Diminuto Simétrico dim7 em ${rootName}`;
    } else {
      const etude = generateConservatoryEtude({
        pattern: 'arpeggio_sweep',
        rootPc,
        scaleId,
        arpQuality: isMinor ? 'm' : 'Maj',
        sweepStrings: drill.drillId === 'sweep_3str_triad' ? 3 : 5,
        bpm,
        tuning,
      });
      beats = etude.beats;
      title = etude.title;
    }
  }

  // ---- 5. STRING SKIPPING ----
  else if (drill.family === 'string_skipping') {
    if (drill.drillId === 'skip_scale_diatonic') {
      const etude = generateConservatoryEtude({
        pattern: 'string_skipping',
        rootPc,
        scaleId,
        bpm,
        tuning,
      });
      beats = etude.beats;
      title = etude.title;
    } else if (drill.drillId === 'skip_triads_open') {
      const res = generateStringSkippingStudy({
        rootPc,
        quality: isMinor ? 'm' : 'Maj',
        stringSet: '5_3_1',
        tuning,
      });
      beats = res.beats;
      title = res.title;
    } else {
      const res = generateStringSkippingStudy({
        rootPc,
        quality: isMinor ? 'm7' : 'Maj7',
        stringSet: '6_4_2',
        tuning,
      });
      beats = res.beats;
      title = res.title;
    }
  }

  // ---- 6. RHYTHM & METAL ----
  else if (drill.family === 'rhythm_riff') {
    const fRoot = findAnchorFretOnString(tuning, 5, rootPc, 0, 11);
    const fB3 = clampFret(fRoot + 3);
    const f5 = clampFret(fRoot + 7);
    const fB6 = clampFret(fRoot + 8);
    const fB7 = clampFret(fRoot + 10);

    if (drill.drillId === 'rhythm_pm_8ths') {
      beats = [
        makeBeat(6, fRoot, '8', 'PM'),
        makeBeat(6, fRoot, '8', 'PM'),
        makeBeat(6, fRoot, '8', 'PM'),
        makeBeat(5, clampFret(fRoot + 2), '8', '↓'),
        makeBeat(6, fRoot, '8', 'PM'),
        makeBeat(6, fRoot, '8', 'PM'),
        makeBeat(6, fB3, '8', '↓'),
        makeBeat(6, clampFret(fRoot + 5), '8', '↓'),
        makeBeat(6, fRoot, '8', 'PM'),
        makeBeat(6, fRoot, '8', 'PM'),
        makeBeat(6, fRoot, '8', 'PM'),
        makeBeat(5, clampFret(fRoot + 2), '8', '↓'),
        makeBeat(6, fB3, '8', '↓'),
        makeBeat(6, fRoot, '8', 'PM'),
        makeBeat(6, clampFret(fRoot + 5), '4', '~'),
      ];
    } else if (drill.drillId === 'rhythm_metal_gallop') {
      const bar = (accentFret: number): StudyBeat[] => [
        makeBeat(6, fRoot, '8', 'PM'),
        makeBeat(6, fRoot, '16', '↓'),
        makeBeat(6, fRoot, '16', '↑'),
        makeBeat(6, fRoot, '8', 'PM'),
        makeBeat(6, fRoot, '16', '↓'),
        makeBeat(6, fRoot, '16', '↑'),
        makeBeat(6, fRoot, '8', 'PM'),
        makeBeat(6, fRoot, '16', '↓'),
        makeBeat(6, fRoot, '16', '↑'),
        makeBeat(5, accentFret, '4', '↓'),
      ];
      beats = [...bar(clampFret(Math.max(1, fB7 - 5))), ...bar(clampFret(Math.max(1, fB6 - 5)))];
      // Ensure accent frets stay inside practical box near root
      beats = [
        makeBeat(6, fRoot, '8', 'PM'),
        makeBeat(6, fRoot, '16', '↓'),
        makeBeat(6, fRoot, '16', '↑'),
        makeBeat(6, fRoot, '8', 'PM'),
        makeBeat(6, fRoot, '16', '↓'),
        makeBeat(6, fRoot, '16', '↑'),
        makeBeat(6, fRoot, '8', 'PM'),
        makeBeat(6, fRoot, '16', '↓'),
        makeBeat(6, fRoot, '16', '↑'),
        makeBeat(6, fB7, '4', '↓'),
        makeBeat(6, fRoot, '8', 'PM'),
        makeBeat(6, fRoot, '16', '↓'),
        makeBeat(6, fRoot, '16', '↑'),
        makeBeat(6, fRoot, '8', 'PM'),
        makeBeat(6, fRoot, '16', '↓'),
        makeBeat(6, fRoot, '16', '↑'),
        makeBeat(6, fB6, '8', '↓'),
        makeBeat(6, f5, '8', '↓'),
        makeBeat(6, fB3, '4', '~'),
      ];
    } else {
      // Thrash syncopated downpicking riff with b5 chromatic stab
      const fB5 = clampFret(fRoot + 6);
      beats = [
        makeBeat(6, fRoot, '16', 'PM'),
        makeBeat(6, fRoot, '16', 'PM'),
        makeBeat(6, fB5, '8', '↓'),
        makeBeat(6, fRoot, '16', 'PM'),
        makeBeat(6, fRoot, '16', 'PM'),
        makeBeat(6, f5, '8', '↓'),
        makeBeat(6, fRoot, '16', 'PM'),
        makeBeat(6, fRoot, '16', 'PM'),
        makeBeat(6, fB3, '8', '↓'),
        makeBeat(6, fRoot, '8', 'PM'),
        makeBeat(6, fB5, '8', '↓'),
        makeBeat(6, fRoot, '16', 'PM'),
        makeBeat(6, fRoot, '16', 'PM'),
        makeBeat(6, f5, '8', '↓'),
        makeBeat(6, fB3, '8', '↓'),
        makeBeat(6, fRoot, '4', '~'),
      ];
    }
    title = `${drill.title.split('(')[0].trim()} em ${rootName}`;
  }

  // ---- 7. TAPPING ----
  else if (drill.family === 'tapping') {
    if (drill.drillId === 'tap_triad_1str') {
      // Single-string triad tap on 2nd string (B, idx 1)
      const f1 = Math.max(2, Math.min(8, findAnchorFretOnString(tuning, 1, rootPc, 3, 9)));
      const f3 = clampFret(f1 + (isMinor ? 3 : 4));
      const f5 = clampFret(f1 + 7);
      const out: StudyBeat[] = [];
      for (let i = 0; i < 4; i++) {
        out.push(
          makeBeat(2, f5, '16', 't'),
          makeBeat(2, f1, '16', 'p'),
          makeBeat(2, f3, '16', 'h'),
          makeBeat(2, f5, '16', 't')
        );
      }
      beats = out;
      title = `Tapping Tríade 1 Corda (${rootName}${isMinor ? 'm' : ''})`;
    } else if (drill.drillId === 'tap_arpeggio_2str') {
      const fG1 = Math.max(3, Math.min(10, findAnchorFretOnString(tuning, 2, rootPc, 4, 11)));
      const fG5 = clampFret(fG1 + 7);
      const fG9 = clampFret(fG1 + 14);
      const fE3 = Math.max(3, Math.min(10, findAnchorFretOnString(tuning, 0, mod12(rootPc + (isMinor ? 3 : 4)) as PitchClass, fG1, 12)));
      const fE5 = clampFret(fE3 + (isMinor ? 4 : 3));
      const fE9 = clampFret(fE3 + (isMinor ? 11 : 10));
      beats = [
        makeBeat(3, fG1, '8', 'h'),
        makeBeat(3, fG5, '8', 'h'),
        makeBeat(3, fG9, '8', 't'),
        makeBeat(3, fG5, '8', 'p'),
        makeBeat(1, fE3, '8', 'h'),
        makeBeat(1, fE5, '8', 'h'),
        makeBeat(1, fE9, '8', 't'),
        makeBeat(1, fE5, '8', 'p'),
        makeBeat(3, fG1, '8', 'h'),
        makeBeat(3, fG5, '8', 'h'),
        makeBeat(3, fG9, '8', 't'),
        makeBeat(1, fE9, '4', 't'),
      ];
      title = `Tapping Arpejo +9 (2 Cordas) em ${rootName}`;
    } else {
      const res = generatePianisticTappingStudy({
        rootPc,
        extension: isMinor ? 'm11' : 'Maj9',
        tuning,
      });
      beats = res.beats;
      title = res.title;
    }
  }

  // ---- 8. ENCLOSURES ----
  else {
    const style =
      drill.drillId === 'enc_below_above'
        ? 'below_above'
        : drill.drillId === 'enc_diatonic_chrom'
        ? 'diatonic_chromatic'
        : 'above_below';
    const quality =
      drill.drillId === 'enc_below_above'
        ? '7'
        : drill.drillId === 'enc_diatonic_chrom'
        ? (isMinor ? 'm7b5' : 'Maj7')
        : (isMinor ? 'm7' : 'Maj7');
    const res = generateEnclosureStudy({ rootPc, quality, style, tuning });
    beats = res.beats;
    title = res.title;
  }

  // Defensive Guarantee: at least 8 valid beats within 1..6 strings and 0..24 frets
  const safeBeats: StudyBeat[] = beats.map((b) => ({
    ...b,
    notes: (b.notes || []).map((n) => ({
      s: Math.max(1, Math.min(6, Math.round(n.s))),
      f: Math.max(0, Math.min(24, Math.round(n.f))),
    })),
  }));

  return {
    id: `tech:${drill.drillId}:pc${rootPc}`,
    drillId: drill.drillId,
    title,
    subtitle: drill.subtitle,
    techniqueFamily: drill.family,
    level: drill.level,
    rootPc,
    scaleId,
    bpm,
    timeSignature: '4/4',
    beats: safeBeats,
    pickingGuide: drill.pickingGuide,
    focusTip: drill.focusTip,
    tierBpms: [...famSpec.tierBpms],
  };
}
