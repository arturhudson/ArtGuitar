// ============================================================================
// GUITAR ATELIER PRO — Dynamic Harmony Engine
// 1) Scale/Mode -> Compatible Chords (Triads, Tetrads, Tensions, Avoid Notes,
//    Characteristic Modal Chords — works for ALL modes, NOT hardcoded Major!)
// 2) Chord -> Compatible Scales (Chord-Scale Theory: Safe vs Modern/Fusion)
// 3) Reverse Chord Identifier
// 4) Progression Key, Mode & Modal-Interchange / Secondary-Dominant Analyzer
// ============================================================================

import {
  getRootSpec,
  mod12,
  parseNoteName,
  spellPitchClass,
  type PitchClass,
} from './notes';
import { SCALE_LIST, getScale, spellScale, type ScaleDef } from './scales';
import {
  CHORD_QUALITIES,
  CHORD_QUALITY_LIST,
  formatChordSymbol,
  type ChordQualityId,
} from './voicings';

export interface DiatonicChord {
  degreeIndex: number; // 0..6 (or rank for non-7-note scales)
  roman: string;
  rootPc: PitchClass;
  rootName: string;
  triadQuality: ChordQualityId;
  tetradQuality: ChordQualityId;
  triadSymbol: string;
  tetradSymbol: string;
  functionLabel: string;
  isCharacteristic: boolean;
  availableTensions: readonly string[];
  avoidNotes: readonly string[];
  midisTriad: readonly number[];
  midisTetrad: readonly number[];
}

export interface ScaleHarmonyReport {
  rootPc: PitchClass;
  scale: ScaleDef;
  isHeptatonic: boolean;
  chords: readonly DiatonicChord[];
}

const MAJOR_REF_SEMIS = [0, 2, 4, 5, 7, 9, 11] as const;
const ROMAN_UPPER = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'] as const;
const ROMAN_LOWER = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii'] as const;

function classifyTriad(i3: number, i5: number): ChordQualityId {
  if (i3 === 4 && i5 === 7) return 'Maj';
  if (i3 === 3 && i5 === 7) return 'm';
  if (i3 === 3 && i5 === 6) return 'dim';
  if (i3 === 4 && i5 === 8) return 'aug';
  if (i3 === 5 && i5 === 7) return 'sus4';
  if (i3 === 2 && i5 === 7) return 'sus2';
  return i3 === 3 ? 'm' : 'Maj';
}

function classifyTetrad(i3: number, i5: number, i7: number): ChordQualityId {
  if (i3 === 4 && i5 === 7 && i7 === 11) return 'Maj7';
  if (i3 === 3 && i5 === 7 && i7 === 10) return 'm7';
  if (i3 === 4 && i5 === 7 && i7 === 10) return '7';
  if (i3 === 3 && i5 === 6 && i7 === 10) return 'm7b5';
  if (i3 === 3 && i5 === 6 && i7 === 9)  return 'dim7';
  if (i3 === 3 && i5 === 7 && i7 === 11) return 'mMaj7';
  if (i3 === 4 && i5 === 8 && i7 === 11) return 'Maj7#5';
  if (i3 === 4 && i5 === 7 && i7 === 9)  return '6';
  if (i3 === 3 && i5 === 7 && i7 === 9)  return 'm6';
  return classifyTriad(i3, i5);
}

function buildRoman(degIdx: number, semiAboveTonic: number, triadQ: ChordQualityId): string {
  const diff = semiAboveTonic - MAJOR_REF_SEMIS[degIdx];
  const prefix = diff === -1 ? 'b' : diff === 1 ? '#' : diff === -2 ? 'bb' : '';
  const isLower = triadQ === 'm' || triadQ === 'dim';
  const base = isLower ? ROMAN_LOWER[degIdx] : ROMAN_UPPER[degIdx];
  const suffix = triadQ === 'dim' ? '°' : triadQ === 'aug' ? '+' : '';
  return `${prefix}${base}${suffix}`;
}

function harmonicFunction(degIdx: number, tetradQ: ChordQualityId): string {
  if (degIdx === 0) return 'Tônica (Centro)';
  if (tetradQ === '7' && (degIdx === 4 || degIdx === 6)) return 'Dominante (Tensão)';
  if (tetradQ === 'm7b5' || tetradQ === 'dim7') return 'Dominante / Sensível';
  if (degIdx === 1 || degIdx === 3) return 'Subdominante';
  if (degIdx === 4) return 'Dominante';
  return 'Mediante / Cor Modal';
}

function chordMidis(rootPc: PitchClass, quality: ChordQualityId): number[] {
  const q = CHORD_QUALITIES[quality];
  const base = 48 + rootPc; // C3..B3
  return q.intervals.map((iv) => base + iv);
}

/**
 * Dynamically computes ALL compatible chords for ANY scale or mode!
 * - For 7-note scales: stacks exact diatonic 3rds on each degree (1-3-5 & 1-3-5-7),
 *   identifies modal characteristic chords, tensions (9/11/13), and avoid notes.
 * - For non-7-note scales (Pentatonic, Blues, Symmetrical, Exotic 5/6/8-note):
 *   computes all chords whose tones are 100% subsets of the active scale.
 */
export function getCompatibleChordsForScale(rootPc: PitchClass, scaleId: string): ScaleHarmonyReport {
  const spelled = spellScale(rootPc, scaleId);
  const { scale, notes } = spelled;
  const charPcs = new Set(scale.characteristicSemis.map((s) => mod12(rootPc + s)));

  if (notes.length === 7) {
    const chords: DiatonicChord[] = notes.map((rootNote, idx) => {
      const n3 = notes[(idx + 2) % 7];
      const n5 = notes[(idx + 4) % 7];
      const n7 = notes[(idx + 6) % 7];
      const n9 = notes[(idx + 1) % 7];
      const n11 = notes[(idx + 3) % 7];
      const n13 = notes[(idx + 5) % 7];

      const i3 = mod12(n3.pc - rootNote.pc);
      const i5 = mod12(n5.pc - rootNote.pc);
      const i7 = mod12(n7.pc - rootNote.pc);
      const i9 = mod12(n9.pc - rootNote.pc);
      const i11 = mod12(n11.pc - rootNote.pc);
      const i13 = mod12(n13.pc - rootNote.pc);

      const triadQ = classifyTriad(i3, i5);
      const tetradQ = classifyTetrad(i3, i5, i7);
      const roman = buildRoman(idx, rootNote.degree.semi, triadQ);

      const chordPcs = [rootNote.pc, n3.pc, n5.pc, n7.pc];
      const isCharacteristic = idx !== 0 && chordPcs.some((pc) => charPcs.has(pc));

      const availableTensions: string[] = [];
      const avoidNotes: string[] = [];

      // 9th tension check
      if (i9 === 2) availableTensions.push(`9 (${n9.name})`);
      else if (i9 === 1) {
        if (tetradQ === '7') availableTensions.push(`b9 (${n9.name})`);
        else avoidNotes.push(`b9 (${n9.name})`);
      } else if (i9 === 3 && tetradQ === '7') {
        availableTensions.push(`#9 (${n9.name})`);
      }

      // 11th tension check
      if (i11 === 6) availableTensions.push(`#11 (${n11.name})`);
      else if (i11 === 5) {
        if (i3 === 3) availableTensions.push(`11 (${n11.name})`);
        else avoidNotes.push(`4J (${n11.name})`);
      }

      // 13th tension check
      if (i13 === 9) availableTensions.push(`13 (${n13.name})`);
      else if (i13 === 8) {
        if (tetradQ === '7') availableTensions.push(`b13 (${n13.name})`);
        else avoidNotes.push(`b6 (${n13.name})`);
      }

      return {
        degreeIndex: idx,
        roman,
        rootPc: rootNote.pc,
        rootName: rootNote.name,
        triadQuality: triadQ,
        tetradQuality: tetradQ,
        triadSymbol: `${rootNote.name}${CHORD_QUALITIES[triadQ].symbol}`,
        tetradSymbol: `${rootNote.name}${CHORD_QUALITIES[tetradQ].symbol}`,
        functionLabel: harmonicFunction(idx, tetradQ),
        isCharacteristic,
        availableTensions,
        avoidNotes,
        midisTriad: chordMidis(rootNote.pc, triadQ),
        midisTetrad: chordMidis(rootNote.pc, tetradQ),
      };
    });

    return { rootPc, scale, isHeptatonic: true, chords };
  }

  // Non-7-note scales (Pentatonics, Blues, Diminished, Whole Tone, Bebop, Japanese)
  const scalePcSet = new Set(notes.map((n) => n.pc));
  const candidateQualities: ChordQualityId[] = [
    'Maj7', 'm7', '7', 'm7b5', 'dim7', 'mMaj7', 'Maj7#5', '6', 'm6', 'Maj', 'm', 'dim', 'aug', 'sus2', 'sus4',
  ];
  const chords: DiatonicChord[] = [];

  notes.forEach((rootNote, idx) => {
    const matchedTetrads: ChordQualityId[] = [];
    const matchedTriads: ChordQualityId[] = [];
    for (const qId of candidateQualities) {
      const q = CHORD_QUALITIES[qId];
      const fits = q.intervals.every((iv) => scalePcSet.has(mod12(rootNote.pc + iv)));
      if (!fits) continue;
      if (q.category === 'tetrad') matchedTetrads.push(qId);
      else matchedTriads.push(qId);
    }

    const bestTriad = matchedTriads[0] ?? (matchedTetrads[0] ? (CHORD_QUALITIES[matchedTetrads[0]].isMinorType ? 'm' : 'Maj') : null);
    const bestTetrad = matchedTetrads[0] ?? bestTriad;
    if (!bestTriad || !bestTetrad) return;

    chords.push({
      degreeIndex: idx,
      roman: idx === 0 ? 'I' : `Grau ${rootNote.degree.label}`,
      rootPc: rootNote.pc,
      rootName: rootNote.name,
      triadQuality: bestTriad,
      tetradQuality: bestTetrad,
      triadSymbol: `${rootNote.name}${CHORD_QUALITIES[bestTriad].symbol}`,
      tetradSymbol: `${rootNote.name}${CHORD_QUALITIES[bestTetrad].symbol}`,
      functionLabel: idx === 0 ? 'Acorde Principal da Escala' : 'Acorde Compatível',
      isCharacteristic: idx === 0,
      availableTensions: [],
      avoidNotes: [],
      midisTriad: chordMidis(rootNote.pc, bestTriad),
      midisTetrad: chordMidis(rootNote.pc, bestTetrad),
    });
  });

  return { rootPc, scale, isHeptatonic: false, chords };
}

export interface ChordScaleMatch {
  scale: ScaleDef;
  tier: 'safe' | 'modern';
  notes: readonly string[];
  addedColors: readonly string[];
}

/**
 * Inverse Chord-Scale Theory: given a chord (root + quality), returns all compatible
 * scales/modes grouped into Safe/Diatonic vs Modern/Jazz-Fusion!
 */
export function getCompatibleScalesForChord(
  chordRootPc: PitchClass,
  qualityId: ChordQualityId
): ChordScaleMatch[] {
  const chordDef = CHORD_QUALITIES[qualityId] ?? CHORD_QUALITIES.Maj7;
  const chordSemis = new Set(chordDef.intervals);
  const matches: ChordScaleMatch[] = [];

  for (const sc of SCALE_LIST) {
    const scSet = new Set(sc.intervals);
    const fits = chordDef.intervals.every((iv) => scSet.has(iv));
    if (!fits) continue;

    const spelled = spellScale(chordRootPc, sc.id);
    const addedColors = spelled.notes
      .filter((n) => !chordSemis.has(n.degree.semi))
      .map((n) => `${n.degree.label} (${n.name})`);

    const tier: 'safe' | 'modern' =
      sc.category === 'greek' || sc.category === 'pentatonic' ? 'safe' : 'modern';

    matches.push({
      scale: sc,
      tier,
      notes: spelled.notes.map((n) => n.name),
      addedColors,
    });
  }

  return matches.sort((a, b) => (a.tier === b.tier ? 0 : a.tier === 'safe' ? -1 : 1));
}

/**
 * Reverse Chord Identifier: given a set of pitch classes clicked by the user,
 * identifies all matching chord names (including inversions/slash chords).
 */
export function identifyChordFromPitchClasses(pcs: readonly PitchClass[]): string[] {
  const unique = Array.from(new Set(pcs)).sort((a, b) => a - b);
  if (unique.length < 2) return [];

  const exact: string[] = [];
  for (const root of unique) {
    const rels = unique
      .map((p) => mod12(p - root))
      .sort((a, b) => a - b)
      .join(',');
    for (const q of CHORD_QUALITY_LIST) {
      if (q.intervals.join(',') === rels) {
        exact.push(`${formatChordSymbol(root, q.id)} (${q.name})`);
      }
    }
  }
  return exact;
}

export interface AnalyzedProgressionChord {
  raw: string;
  rootPc: PitchClass;
  quality: ChordQualityId;
  roman: string;
  status: 'diatonic' | 'borrowed' | 'secondary_dom' | 'sub_v' | 'chromatic';
  sourceDetail: string;
  recommendedScaleId: string;
}

export interface ProgressionAnalysis {
  keyRootPc: PitchClass;
  keyName: string;
  modeId: string;
  modeName: string;
  chords: readonly AnalyzedProgressionChord[];
}

function parseChordToken(token: string): { raw: string; rootPc: PitchClass; quality: ChordQualityId } | null {
  const m = token.trim().match(/^([A-Ga-g][#b]?)(.*)$/);
  if (!m) return null;
  const note = parseNoteName(m[1]);
  if (!note) return null;
  const rest = (m[2] || '').trim();
  const low = rest.toLowerCase();

  let quality: ChordQualityId = 'Maj';
  if (low === '' || low === 'maj') quality = 'Maj';
  else if (low.includes('m7b5') || low.includes('ø') || low === 'halfdim') quality = 'm7b5';
  else if (low.includes('dim7') || low.includes('°7')) quality = 'dim7';
  else if (low.includes('dim') || low === '°') quality = 'dim';
  else if (low.includes('aug') || low === '+') quality = 'aug';
  else if (low.includes('mmaj7') || low.includes('m(maj7)')) quality = 'mMaj7';
  else if (low.includes('maj7#11')) quality = 'Maj7#11';
  else if (low.includes('maj7#5')) quality = 'Maj7#5';
  else if (low.includes('maj9')) quality = 'Maj9';
  else if (low.includes('maj7') || rest === 'M7' || rest === 'Δ7') quality = 'Maj7';
  else if (low.includes('7#11')) quality = '7#11';
  else if (low.includes('7b9') || low.includes('7(b9)')) quality = '7b9';
  else if (low.includes('m9')) quality = 'm9';
  else if (low.includes('m7')) quality = 'm7';
  else if (low.includes('m6')) quality = 'm6';
  else if (low.startsWith('m') && !low.startsWith('maj')) quality = 'm';
  else if (low.includes('sus2')) quality = 'sus2';
  else if (low.includes('sus4') || low === 'sus') quality = 'sus4';
  else if (low.includes('add9')) quality = 'add9';
  else if (low.includes('9')) quality = '9';
  else if (low.includes('7')) quality = '7';
  else if (low.includes('6')) quality = '6';

  return { raw: token.trim(), rootPc: note.pc, quality };
}

/**
 * Analyzes a chord progression (e.g. "C G Am Fm" or "Dm7 Db7 Cmaj7"), detects the
 * best key & mode, AND flags Modal Interchange (borrowed chords), Secondary Dominants,
 * and Tritone Substitutions (SubV7)!
 */
export function analyzeProgression(input: string): ProgressionAnalysis | null {
  const tokens = input
    .replace(/[,|→–—-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const parsed = tokens.map(parseChordToken).filter((x): x is NonNullable<typeof x> => x !== null);
  if (!parsed.length) return null;

  const candidateModes = ['major', 'minor', 'dorian', 'mixolydian', 'lydian'] as const;
  let best = { root: 0 as PitchClass, modeId: 'major' as string, score: -999 };

  for (let r = 0; r < 12; r++) {
    const rpc = r as PitchClass;
    for (const modeId of candidateModes) {
      const report = getCompatibleChordsForScale(rpc, modeId);
      let score = 0;
      parsed.forEach((ch, idx) => {
        const match = report.chords.find((dc) => dc.rootPc === ch.rootPc);
        const chIsMinor = CHORD_QUALITIES[ch.quality].isMinorType;
        if (match) {
          const dcIsMinor = CHORD_QUALITIES[match.triadQuality].isMinorType;
          if (ch.quality === match.triadQuality || ch.quality === match.tetradQuality) score += 5;
          else if (chIsMinor === dcIsMinor) score += 3;
          else score += 0.5;
          if (idx === 0 && match.degreeIndex === 0) score += 2.0;
          if (idx === parsed.length - 1 && match.degreeIndex === 0) score += 2.6;
        }
        // Strong cadential gravity for V7 -> I or SubV7 -> I resolving to this key's tonic!
        const nextCh = parsed[idx + 1];
        if (
          nextCh &&
          nextCh.rootPc === rpc &&
          (ch.quality === '7' || ch.quality === '9' || ch.quality === '7b9' || ch.quality === '7#11')
        ) {
          const iv = mod12(ch.rootPc - rpc);
          if (iv === 7 || iv === 1) score += 4.0;
        }
      });
      // Slight preference for Major/Minor over rarer modes when tied
      if (modeId === 'major') score += 0.6;
      if (modeId === 'minor') score += 0.4;
      if (score > best.score) best = { root: rpc, modeId, score };
    }
  }

  const homeReport = getCompatibleChordsForScale(best.root, best.modeId);
  const parallelModes = ['minor', 'dorian', 'mixolydian', 'lydian', 'phrygian', 'harmonic_min'] as const;
  const parallelReports = parallelModes.map((m) => ({
    modeId: m,
    modeName: getScale(m).shortName,
    report: getCompatibleChordsForScale(best.root, m),
  }));

  const analyzed: AnalyzedProgressionChord[] = parsed.map((ch, idx) => {
    const chIsMinor = CHORD_QUALITIES[ch.quality].isMinorType;
    const homeHit = homeReport.chords.find(
      (dc) =>
        dc.rootPc === ch.rootPc &&
        (dc.triadQuality === ch.quality ||
          dc.tetradQuality === ch.quality ||
          CHORD_QUALITIES[dc.triadQuality].isMinorType === chIsMinor)
    );

    if (homeHit) {
      const modeScaleByDeg =
        best.modeId === 'major'
          ? (['major', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'minor', 'locrian'] as const)[homeHit.degreeIndex]
          : best.modeId;
      return {
        raw: ch.raw,
        rootPc: ch.rootPc,
        quality: ch.quality,
        roman: homeHit.roman,
        status: 'diatonic',
        sourceDetail: `Diatônico (${homeHit.functionLabel})`,
        recommendedScaleId: modeScaleByDeg,
      };
    }

    // Check Secondary Dominant (V7/X) or SubV7 resolving to next chord
    const nextCh = parsed[idx + 1];
    if (nextCh && (ch.quality === '7' || ch.quality === '9' || ch.quality === '7b9' || ch.quality === '7#11')) {
      const intervalToNext = mod12(ch.rootPc - nextCh.rootPc);
      if (intervalToNext === 7) {
        const targetHit = homeReport.chords.find((dc) => dc.rootPc === nextCh.rootPc);
        const targetLabel = targetHit ? targetHit.roman : spellPitchClass(nextCh.rootPc);
        return {
          raw: ch.raw,
          rootPc: ch.rootPc,
          quality: ch.quality,
          roman: `V7/${targetLabel}`,
          status: 'secondary_dom',
          sourceDetail: `Dominante Secundário resolvendo em ${nextCh.raw}`,
          recommendedScaleId: CHORD_QUALITIES[nextCh.quality].isMinorType ? 'phrygian_dom' : 'mixolydian',
        };
      }
      if (intervalToNext === 1) {
        const targetHit = homeReport.chords.find((dc) => dc.rootPc === nextCh.rootPc);
        const targetLabel = targetHit ? targetHit.roman : spellPitchClass(nextCh.rootPc);
        return {
          raw: ch.raw,
          rootPc: ch.rootPc,
          quality: ch.quality,
          roman: `SubV7/${targetLabel}`,
          status: 'sub_v',
          sourceDetail: `Substituição por Trítono (SubV7) → ${nextCh.raw}`,
          recommendedScaleId: 'lydian_dom',
        };
      }
    }

    // Check Modal Interchange from Parallel Modes
    for (const pr of parallelReports) {
      if (pr.modeId === best.modeId) continue;
      const hit = pr.report.chords.find(
        (dc) =>
          dc.rootPc === ch.rootPc &&
          (dc.triadQuality === ch.quality ||
            dc.tetradQuality === ch.quality ||
            CHORD_QUALITIES[dc.triadQuality].isMinorType === chIsMinor)
      );
      if (hit) {
        return {
          raw: ch.raw,
          rootPc: ch.rootPc,
          quality: ch.quality,
          roman: hit.roman,
          status: 'borrowed',
          sourceDetail: `Empréstimo Modal (${pr.modeName})`,
          recommendedScaleId: pr.modeId,
        };
      }
    }

    return {
      raw: ch.raw,
      rootPc: ch.rootPc,
      quality: ch.quality,
      roman: spellPitchClass(ch.rootPc),
      status: 'chromatic',
      sourceDetail: 'Acorde cromático / modulação',
      recommendedScaleId: chIsMinor ? 'dorian' : 'lydian',
    };
  });

  const scale = getScale(best.modeId);
  const rootSpec = getRootSpec(best.root, scale.isMinorType);
  return {
    keyRootPc: best.root,
    keyName: `${rootSpec.ptName} — ${scale.shortName}`,
    modeId: best.modeId,
    modeName: scale.shortName,
    chords: analyzed,
  };
}
