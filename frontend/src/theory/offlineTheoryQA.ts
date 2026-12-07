// ============================================================================
// ARTGUITAR 3.0 — Phase B: "Pergunte à Teoria" (100% Offline Portuguese Theory Q&A)
// Integrated into Ctrl+K Command Palette with FULL Deep-Link actions:
//   - rootPc, scaleId, subTab ('scales' | 'arpeggios' | 'chords' | 'modal')
//   - cycleMovement, cycleQuality, cycleStep (for b3rds / M3rds / Triad Pairs!)
//   - optional audio preview MIDIs (chord / scale / cycle)
// ============================================================================

import { mod12, spellPitchClass, PT_NOTE_LABELS, type PitchClass } from './notes';
import { getScale, spellScale } from './scales';
import { CHORD_QUALITIES, formatChordSymbol, type ChordQualityId } from './voicings';
import { getCompatibleChordsForScale } from './harmony';
import {
  buildCycleChords,
  type CycleMovementId,
  type CycleQualityId,
  type CycleStepMode,
} from './arpeggioCycles';

export interface TheoryDeepLinkAction {
  label: string;
  rootPc: PitchClass;
  scaleId: string;
  subTab: 'scales' | 'arpeggios' | 'chords' | 'modal';
  cycleMovement?: CycleMovementId;
  cycleQuality?: CycleQualityId;
  cycleStep?: CycleStepMode;
}

export interface OfflineTheoryAnswer {
  title: string;
  summary: string;
  bullets: string[];
  playMidis?: number[];
  playLabel?: string;
  actions: TheoryDeepLinkAction[];
}

const NOTE_TOKEN_MAP: Record<string, PitchClass> = {
  c: 0, 'do': 0, 'dó': 0,
  'c#': 1, 'db': 1, 'do#': 1, 'dó#': 1, 'reb': 1, 'réb': 1,
  d: 2, 're': 2, 'ré': 2,
  'd#': 3, 'eb': 3, 're#': 3, 'ré#': 3, 'mib': 3,
  e: 4, 'mi': 4,
  f: 5, 'fa': 5, 'fá': 5,
  'f#': 6, 'gb': 6, 'fa#': 6, 'fá#': 6, 'solb': 6,
  g: 7, 'sol': 7,
  'g#': 8, 'ab': 8, 'sol#': 8, 'lab': 8, 'láb': 8,
  a: 9, 'la': 9, 'lá': 9,
  'a#': 10, 'bb': 10, 'la#': 10, 'lá#': 10, 'sib': 10,
  b: 11, 'si': 11,
};

function normalize(q: string): string {
  return q
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/** Extracts root pitch class & optional chord quality from natural PT/EN query. */
function extractRootAndChord(raw: string): { rootPc: PitchClass; quality?: ChordQualityId; hasMinorWord: boolean } {
  const clean = raw.trim();
  // 1) Look for explicit chord token like Am7, F#m, D7b9, Bm7b5, Gmaj7, C7
  // Require uppercase A-G so Portuguese words like "em", "a", "e", "da", "de" are NEVER mistaken for chords!
  const chordRx = /\b([A-G])([#b])?(maj7|m7b5|dim7|m7|m|7b9|7#11|7|dim|aug|sus4|sus2)?(?![a-zA-Z0-9#])/g;
  let bestRoot: PitchClass | null = null;
  let bestQual: ChordQualityId | undefined;
  let m: RegExpExecArray | null;
  while ((m = chordRx.exec(clean)) !== null) {
    const letter = m[1].toLowerCase();
    const acc = m[2] || '';
    const qRaw = m[3] || '';
    const key = `${letter}${acc}`;
    if (key in NOTE_TOKEN_MAP) {
      bestRoot = NOTE_TOKEN_MAP[key];
      if (qRaw) {
        const ql = qRaw.toLowerCase();
        if (ql === 'maj7') bestQual = 'Maj7';
        else if (ql === 'm7b5') bestQual = 'm7b5';
        else if (ql === 'dim7') bestQual = 'dim7';
        else if (ql === 'm7') bestQual = 'm7';
        else if (ql === 'm') bestQual = 'm';
        else if (ql === '7b9') bestQual = '7b9';
        else if (ql === '7#11') bestQual = '7#11';
        else if (ql === '7') bestQual = '7';
        else if (ql === 'dim') bestQual = 'dim';
        else if (ql === 'aug') bestQual = 'aug';
        else if (ql === 'sus4') bestQual = 'sus4';
        else if (ql === 'sus2') bestQual = 'sus2';
      }
      break;
    }
  }

  // 2) Fallback: Portuguese note names (dó, ré, mi, fá, sol, lá, si)
  const norm = normalize(raw);
  if (bestRoot === null) {
    for (const [tok, pc] of Object.entries(NOTE_TOKEN_MAP)) {
      if (tok.length >= 2 && new RegExp(`\\b${tok.replace('#', '#')}\\b`, 'i').test(norm)) {
        bestRoot = pc;
        break;
      }
    }
  }

  const hasMinorWord = /\b(menor|minor|eolio|dorico|frigio)\b/.test(norm);
  return { rootPc: bestRoot ?? 9, quality: bestQual, hasMinorWord };
}

/**
 * Answers Portuguese music theory questions 100% offline with concrete musical data,
 * Karplus-Strong playback notes, and deep-link navigation buttons.
 */
export function answerOfflineTheoryQuestion(query: string): OfflineTheoryAnswer | null {
  const trimmed = query.trim();
  if (trimmed.length < 3) return null;
  const norm = normalize(trimmed);

  // Only trigger on theory/harmony/cycle/scale/chord/substitution keywords
  const isTheoryQuery =
    /(campo harmonico|acordes de|acorde|notas de|ciclo|b3rd|m3rd|terca menor|terca maior|triad pair|par de triade|escala|modo|dorico|lidio|mixolidio|frigio|locrio|menor harmonica|menor melodica|emprestimo modal|substitut|tritono|dominante|relativa|ii-v-i|2-5-1|qual escala|como usar|o que e)/.test(
      norm
    );
  if (!isTheoryQuery) return null;

  const { rootPc, quality, hasMinorWord } = extractRootAndChord(trimmed);
  const rootName = spellPitchClass(rootPc, [1, 3, 5, 8, 10].includes(rootPc));
  const rootPt = PT_NOTE_LABELS[rootPc];

  // 1) SYMMETRIC CYCLES (b3rds, M3rds, 2M, 4J, Triad Pairs)
  if (/(ciclo|b3rd|m3rd|terca menor|terca maior|triad pair|par de triade|outside|coltrane)/.test(norm)) {
    let move: CycleMovementId = 'minor_thirds';
    if (/(m3rd|terca maior|coltrane)/.test(norm)) move = 'major_thirds';
    else if (/(triad pair|par de triade)/.test(norm)) move = 'triad_pairs';
    else if (/(quarta|4j)/.test(norm)) move = 'fourths';
    else if (/(tom inteiro|tons inteiros|2m)/.test(norm)) move = 'whole_tones';

    const cycQual: CycleQualityId =
      quality === 'Maj7' || quality === '7' || quality === 'm7b5' || quality === 'm' || quality === 'm7'
        ? quality
        : hasMinorWord
        ? 'm7'
        : 'm7';

    const chords = buildCycleChords(rootPc, cycQual, move);
    const chain = chords.map((c) => c.symbol).join(' → ');
    const playMidis = chords.flatMap((c) => c.pitchClasses.map((pc) => 48 + pc));

    return {
      title: `Ciclo Simétrico em ${rootPt}: ${chain}`,
      summary:
        move === 'minor_thirds'
          ? `O ciclo em Terças Menores (b3rds) empilha 4 arpejos ${cycQual} simétricos (+3 semitons) gerando tensão Outside/Diminuta que resolve com impacto na tônica ${rootName}.`
          : move === 'major_thirds'
          ? `O ciclo em Terças Maiores (M3rds — Coltrane) divide a oitava em 3 partes iguais (+4 semitons): ${chain}.`
          : move === 'triad_pairs'
          ? `Triad Pairs alternam 2 tríades adjacentes sem notas em comum (${chain}), criando fraseado Fusion/Shred moderno sem soar como escala linear.`
          : `Ciclo simétrico encadeado (${chain}) pronto para tocar na mesma região do braço sem deslocar a mão!`,
      bullets: chords.map((c) => `${c.symbol}: ${c.noteNames.join(' · ')}`),
      playMidis: playMidis.slice(0, 8),
      playLabel: `Ouvir ${chords[0].symbol} → ${chords[1]?.symbol ?? ''}`,
      actions: [
        {
          label: `Abrir Ciclo ${chain} (Passo 3 • Mesma Região)`,
          rootPc,
          scaleId: cycQual === 'm7' || cycQual === 'm' ? 'dorian' : 'major',
          subTab: 'arpeggios',
          cycleMovement: move,
          cycleQuality: cycQual,
          cycleStep: 3,
        },
        {
          label: `Ver Passo 1 (${chords[0].symbol} Base)`,
          rootPc,
          scaleId: 'dorian',
          subTab: 'arpeggios',
          cycleMovement: move,
          cycleQuality: cycQual,
          cycleStep: 1,
        },
      ],
    };
  }

  // 2) MODAL INTERCHANGE / EMPRÉSTIMO MODAL
  if (/(emprestimo modal|modal interchange|acordes emprestados)/.test(norm)) {
    const bVI = formatChordSymbol(mod12(rootPc + 8) as PitchClass, 'Maj7');
    const bVII = formatChordSymbol(mod12(rootPc + 10) as PitchClass, 'Maj');
    const iv = formatChordSymbol(mod12(rootPc + 5) as PitchClass, 'm7');
    const bIII = formatChordSymbol(mod12(rootPc + 3) as PitchClass, 'Maj7');
    return {
      title: `Empréstimo Modal em ${rootPt} Maior`,
      summary: `Você pode emprestar acordes dos modos paralelos de ${rootName} (especialmente ${rootName} Eólio/Menor Natural) mantendo o mesmo centro tonal para dar cor cinematográfica e peso Rock/Fusion.`,
      bullets: [
        `iv (${iv}) — melancolia clássica (Beatles, Radiohead, baladas de Rock)`,
        `bVI (${bVI}) e bVII (${bVII}) — cadência épica bVI → bVII → I (Iron Maiden, Metal & Hard Rock)`,
        `bIII (${bIII}) — brilho dramático vindo do paralelo menor`,
      ],
      playMidis: [48 + rootPc, 48 + mod12(rootPc + 8), 48 + mod12(rootPc + 10), 60 + rootPc],
      playLabel: `Ouvir bVI → bVII → I em ${rootName}`,
      actions: [
        {
          label: `Abrir Empréstimo Modal em ${rootName}`,
          rootPc,
          scaleId: 'major',
          subTab: 'modal',
        },
      ],
    };
  }

  // 3) TRITONE SUBSTITUTION / SUBSTITUTO TRÍTONO
  if (/(substitut|tritono|subv7)/.test(norm)) {
    const subRoot = mod12(rootPc + 6) as PitchClass;
    const domSym = formatChordSymbol(rootPc, '7');
    const subSym = formatChordSymbol(subRoot, '7');
    const targetSym = formatChordSymbol(mod12(rootPc + 5) as PitchClass, 'Maj7');
    return {
      title: `Substituto Trítono de ${domSym} → ${subSym}`,
      summary: `${domSym} e ${subSym} estão a exatamente 1 trítono (6 semitons) de distância e compartilham as MESMAS duas notas-guia (3ª e b7 invertidas!), criando um baixo cromático descendente até ${targetSym}.`,
      bullets: [
        `Resolução original: ${domSym} → ${targetSym}`,
        `Com Substituto Trítono: ${subSym} → ${targetSym} (baixo desce ½ tom!)`,
        `Escala recomendada sobre ${subSym}: Lídio Dominante (${spellPitchClass(subRoot)} Lydian Dominant)`,
      ],
      playMidis: [48 + subRoot, 48 + mod12(subRoot + 4), 48 + mod12(subRoot + 7), 48 + mod12(subRoot + 10)],
      playLabel: `Ouvir ${subSym}`,
      actions: [
        {
          label: `Abrir ${spellPitchClass(subRoot)} Lídio Dominante no Braço`,
          rootPc: subRoot,
          scaleId: 'lydian_dominant',
          subTab: 'scales',
        },
      ],
    };
  }

  // 4) HARMONIC FIELD / CAMPO HARMÔNICO
  if (/(campo harmonico|acordes de|acordes do tom|graus de)/.test(norm)) {
    const scaleId = norm.includes('harmonica')
      ? 'harmonic_minor'
      : norm.includes('dorico')
      ? 'dorian'
      : hasMinorWord
      ? 'minor'
      : 'major';
    const sc = getScale(scaleId);
    const compat = getCompatibleChordsForScale(rootPc, scaleId);
    const diatonic = compat.chords ?? [];
    return {
      title: `Campo Harmônico de ${rootName} ${sc.shortName}`,
      summary: `Os 7 acordes formados exclusivamente pelas notas de ${rootName} ${sc.name} (${spellScale(rootPc, scaleId).notes.map((n) => n.name).join(' – ')}):`,
      bullets: diatonic.slice(0, 7).map((dc) => `${dc.roman}: ${dc.triadSymbol} / ${dc.tetradSymbol} — ${dc.functionLabel}`),
      playMidis: [48 + rootPc, 48 + mod12(rootPc + (hasMinorWord ? 3 : 4)), 48 + mod12(rootPc + 7)],
      playLabel: `Ouvir Tônica de ${rootName}`,
      actions: [
        {
          label: `Abrir Acordes de ${rootName} ${sc.shortName}`,
          rootPc,
          scaleId,
          subTab: 'chords',
        },
        {
          label: `Ver Escala ${rootName} ${sc.shortName} no Braço`,
          rootPc,
          scaleId,
          subTab: 'scales',
        },
      ],
    };
  }

  // 5) SPECIFIC MODE OR SCALE QUESTION (Dórico, Lídio, Mixolídio, Frígio Dominante, Menor Harmônica, etc.)
  const modeMap: [RegExp, string, string][] = [
    [/frigio dominante|phrygian dominant/, 'phrygian_dominant', 'Som árabe/Neo-Clássico/Metal (5º modo da Menor Harmônica). Nota-chave: 3ª Maior + b2!'],
    [/menor harmonica|harmonic minor/, 'harmonic_minor', 'A escala do Metal Neoclássico (Yngwie, Marty Friedman, A7X). Nota-chave: 7ª Maior sobre acorde menor!'],
    [/menor melodica|melodic minor/, 'melodic_minor', 'Base do Jazz/Fusion moderno (6M + 7M sobre acorde menor).'],
    [/dorico|dorian/, 'dorian', 'Menor com 6ª Maior — o modo favorito de Santana, Pink Floyd, Fusion e Metal melódico.'],
    [/lidio|lydian/, 'lydian', 'Maior com #4 — som espacial/cinematográfico (Steve Vai, Joe Satriani, Dream Theater).'],
    [/mixolidio|mixolydian/, 'mixolydian', 'Maior com b7 — coração do Rock Clássico (AC/DC), Blues Maior e Country!'],
    [/frigio|phrygian/, 'phrygian', 'Menor com b2 — riffs sombrios de Thrash/Metal (Metallica, Megadeth) e Flamenco.'],
    [/locrio|locrian/, 'locrian', 'Menor com b2 e b5 — aplica-se sobre acordes meio-diminutos (m7b5).'],
    [/pentatonica|blues/, 'blues_minor', 'Pentatônica Menor + Blue Note (b5) — essência de Rock, Blues e Hard Rock.'],
  ];
  for (const [rx, scId, desc] of modeMap) {
    if (rx.test(norm)) {
      const sp = spellScale(rootPc, scId);
      const notesStr = sp.notes.map((n) => `${n.name} (${n.degree.label})`).join(' · ');
      return {
        title: `${rootName} ${sp.scale.name}`,
        summary: desc,
        bullets: [
          `Notas em ${rootName}: ${notesStr}`,
          `Fórmula: ${sp.scale.degrees.map((d) => d.label).join(' – ')}`,
        ],
        playMidis: sp.notes.map((n) => 48 + n.pc),
        playLabel: `Ouvir ${rootName} ${sp.scale.shortName}`,
        actions: [
          {
            label: `Abrir ${rootName} ${sp.scale.shortName} no Braço`,
            rootPc,
            scaleId: scId,
            subTab: 'scales',
          },
          {
            label: `Ver Acordes Compatíveis`,
            rootPc,
            scaleId: scId,
            subTab: 'chords',
          },
        ],
      };
    }
  }

  // 6) CHORD CONSTRUCTION OR "QUAL ESCALA TOCAR SOBRE [ACORDE]"
  const effQual: ChordQualityId = quality ?? (hasMinorWord ? 'm7' : 'Maj7');
  const qDef = CHORD_QUALITIES[effQual] ?? CHORD_QUALITIES.m7;
  const chordSym = formatChordSymbol(rootPc, effQual);
  const chordPcs = qDef.intervals.map((iv) => mod12(rootPc + iv) as PitchClass);
  const chordNotes = chordPcs.map((pc) => spellPitchClass(pc, chordSym.includes('b')));
  const recScale =
    effQual === '7' || effQual === '7b9'
      ? 'mixolydian'
      : effQual === 'm7b5'
      ? 'locrian'
      : effQual === 'm' || effQual === 'm7'
      ? 'dorian'
      : 'major';

  return {
    title: `Acorde ${chordSym} — Fórmula, Notas & Escalas`,
    summary: `O acorde ${chordSym} (${qDef.name}) é formado por ${chordNotes.join(' – ')}.`,
    bullets: [
      `Notas: ${chordNotes.join(' · ')}`,
      `Escala recomendada: ${rootName} ${getScale(recScale).name}`,
      effQual === '7'
        ? `Opções avançadas sobre ${chordSym}: Mixolídio (Rock/Country), Blues Menor (Blues) ou Frígio Dominante / Alterada (Metal/Jazz).`
        : `Dica prática: pratique o arpejo de ${chordSym} + ciclo em b3rds na mesma região para soar moderno!`,
    ],
    playMidis: chordPcs.map((pc) => 48 + pc),
    playLabel: `Ouvir Acorde ${chordSym}`,
    actions: [
      {
        label: `Abrir Voicings de ${chordSym} no Braço`,
        rootPc,
        scaleId: recScale,
        subTab: 'chords',
      },
      {
        label: `Abrir Escala ${rootName} ${getScale(recScale).shortName}`,
        rootPc,
        scaleId: recScale,
        subTab: 'scales',
      },
      {
        label: `Ciclo b3rds a partir de ${chordSym}`,
        rootPc,
        scaleId: recScale,
        subTab: 'arpeggios',
        cycleMovement: 'minor_thirds',
        cycleQuality: effQual === 'Maj7' || effQual === '7' || effQual === 'm7b5' || effQual === 'm' || effQual === 'm7' ? effQual : 'm7',
        cycleStep: 3,
      },
    ],
  };
}
