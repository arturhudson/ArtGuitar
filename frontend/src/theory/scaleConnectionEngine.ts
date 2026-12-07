// ============================================================================
// ARTGUITAR v5 — Scale A -> Scale B Connection Engine (Pivots & Voice-Leading)
// Teaches visually & practically on the fretboard HOW to connect any two
// scales/modes (common pivot tones + half-step ±1 semitone resolution arrows
// + playable 4-bar transition Etude across all 12 keys).
// ============================================================================

import { mod12, spellPitchClass, type PitchClass } from './notes';
import { getScale, spellScale } from './scales';
import { getFretMidi, MAX_FRET, TUNINGS, type TuningDef } from './tunings';
import { studyBeatsToAlphaTex } from './scaleMasteryEngine';
import type { StudyBeat } from './arpeggioMixer';
import type { FretboardArrow, FretboardDot } from '../components/Fretboard/InteractiveFretboard';

export interface ScaleConnectionPreset {
  id: string;
  label: string;
  musicalContextPt: string;
  offsetB: number; // relative semitone offset from rootA to rootB
  scaleA: string;
  scaleB: string;
  chordALabel: (rootAName: string, isMinA: boolean) => string;
  chordBLabel: (rootBName: string, isMinB: boolean) => string;
}

export const SCALE_CONNECTION_PRESETS: readonly ScaleConnectionPreset[] = [
  {
    id: 'nat_to_harm_min',
    label: 'Menor Natural → Menor Harmônica / Frígio Dom. (i → V7)',
    musicalContextPt: 'Na virada do acorde i para V7 (Angra / Yngwie / Bach), a 7ª menor sobe ½ tom para a Sensível (b7 → 7M).',
    offsetB: 0,
    scaleA: 'minor',
    scaleB: 'harmonic_min',
    chordALabel: (r) => `${r}m`,
    chordBLabel: (r) => `${r}dim / V7`,
  },
  {
    id: 'ii_to_v7_dorian_mixo',
    label: 'ii Dórico → V Mixolídio (Cadência ii–V)',
    musicalContextPt: 'Na transição Dm7 → G7 (Dórico de Ré para Mixolídio de Sol), as mesmas notas se reorganizam com resolução b7→3 do V7.',
    offsetB: 5,
    scaleA: 'dorian',
    scaleB: 'mixolydian',
    chordALabel: (r) => `${r}m7`,
    chordBLabel: (r) => `${r}7`,
  },
  {
    id: 'maj_to_parallel_min',
    label: 'Maior → Menor Paralela (Empréstimo Modal)',
    musicalContextPt: 'Assinatura Neo-Soul / Rock moderno: trocar E Maior por E Menor na troca Emaj7 → Em7M faz a 3ª cair ½ tom (G# → G).',
    offsetB: 0,
    scaleA: 'major',
    scaleB: 'minor',
    chordALabel: (r) => `${r}maj7`,
    chordBLabel: (r) => `${r}m7`,
  },
  {
    id: 'penta_to_dorian',
    label: 'Pentatônica Menor → Dórico (+9ª e +6ª)',
    musicalContextPt: 'Mantenha toda a Pentatônica como âncora segura e injete as 2 notas de cor do modo Dórico (2ª maior e 6ª maior).',
    offsetB: 0,
    scaleA: 'penta_minor',
    scaleB: 'dorian',
    chordALabel: (r) => `${r}m7`,
    chordBLabel: (r) => `${r}m13`,
  },
  {
    id: 'lydian_to_mixolydian',
    label: 'Lídio → Mixolídio (#4 → 4 & 7M → b7)',
    musicalContextPt: 'Transição fusion estilo Satriani/Guthrie Govan trocando o brilho Lídio pela cadência bluesy dominante.',
    offsetB: 0,
    scaleA: 'lydian',
    scaleB: 'mixolydian',
    chordALabel: (r) => `${r}maj7#11`,
    chordBLabel: (r) => `${r}9`,
  },
  {
    id: 'blues_min_to_maj',
    label: 'Blues Menor → Mixolídio (Hibridização Blues)',
    musicalContextPt: 'O ouro do Blues (B.B. King / Clapton / Eric Johnson): resolva a b3 em 3ª maior (+½ tom) e conecte à Pentatônica Maior.',
    offsetB: 0,
    scaleA: 'blues_minor',
    scaleB: 'mixolydian',
    chordALabel: (r) => `${r}7`,
    chordBLabel: (r) => `${r}13`,
  },
];

export interface HalfStepResolution {
  fromPc: PitchClass;
  toPc: PitchClass;
  fromName: string;
  toName: string;
  direction: 'up' | 'down';
  fretPairs: { s: number; fromFret: number; toFret: number }[];
}

export interface ScaleConnectionResult {
  rootA: PitchClass;
  scaleA: string;
  rootB: PitchClass;
  scaleB: string;
  nameA: string;
  nameB: string;
  commonPcs: PitchClass[];
  commonNoteNames: string[];
  onlyAPcs: PitchClass[];
  onlyANoteNames: string[];
  onlyBPcs: PitchClass[];
  onlyBNoteNames: string[];
  halfStepResolutions: HalfStepResolution[];
  dots: FretboardDot[];
  arrows: FretboardArrow[];
  highlightWindow: [number, number];
  takeawayPt: string;
  etudeBeats: StudyBeat[];
  etudeAlphaTex: string;
}

export function analyzeScaleConnection(opts: {
  rootA: PitchClass;
  scaleA: string;
  rootB: PitchClass;
  scaleB: string;
  fretRange?: [number, number];
  tuning?: TuningDef;
}): ScaleConnectionResult {
  const tuning = opts.tuning ?? TUNINGS.standard;
  const rootA = mod12(opts.rootA);
  const rootB = mod12(opts.rootB);
  const scA = getScale(opts.scaleA);
  const scB = getScale(opts.scaleB);
  const fretRange: [number, number] = opts.fretRange ?? [4, 10];

  const spA = spellScale(rootA, scA.id);
  const spB = spellScale(rootB, scB.id);

  const pcsA = new Set<PitchClass>(scA.degrees.map((d) => mod12(rootA + d.semi)));
  const pcsB = new Set<PitchClass>(scB.degrees.map((d) => mod12(rootB + d.semi)));

  const commonPcs: PitchClass[] = [];
  const onlyAPcs: PitchClass[] = [];
  const onlyBPcs: PitchClass[] = [];

  for (const pc of pcsA) {
    if (pcsB.has(pc)) commonPcs.push(pc);
    else onlyAPcs.push(pc);
  }
  for (const pc of pcsB) {
    if (!pcsA.has(pc)) onlyBPcs.push(pc);
  }

  const labelPc = (pc: PitchClass, preferB = false): string =>
    (preferB ? spB.byPc.get(pc)?.name : spA.byPc.get(pc)?.name) ??
    spB.byPc.get(pc)?.name ??
    spA.byPc.get(pc)?.name ??
    spellPitchClass(pc, scA.isMinorType || scB.isMinorType);

  // Build Half-Step (±1) Voice-Leading Resolutions from onlyA -> pcsB (preferring onlyB!)
  const halfStepResolutions: HalfStepResolution[] = [];
  const arrows: FretboardArrow[] = [];

  for (const pcA of onlyAPcs) {
    for (const step of [1, -1] as const) {
      const targetPc = mod12(pcA + step);
      if (!pcsB.has(targetPc)) continue;
      // Prefer targets that are new color tones in B, or allow landing on common pivot if no unique target exists
      if (!onlyBPcs.includes(targetPc) && onlyBPcs.some((b) => mod12(pcA - b) === 1 || mod12(b - pcA) === 1)) {
        continue;
      }
      const fretPairs: { s: number; fromFret: number; toFret: number }[] = [];
      for (let s = 0; s < 6; s++) {
        for (let f = fretRange[0]; f <= fretRange[1]; f++) {
          if (mod12(getFretMidi(tuning, s, f)) !== pcA) continue;
          const fTo = f + step;
          if (fTo >= 0 && fTo <= MAX_FRET) {
            fretPairs.push({ s, fromFret: f, toFret: fTo });
          }
        }
      }
      halfStepResolutions.push({
        fromPc: pcA,
        toPc: targetPc,
        fromName: labelPc(pcA, false),
        toName: labelPc(targetPc, true),
        direction: step === 1 ? 'up' : 'down',
        fretPairs,
      });
      if (fretPairs.length > 0) {
        const best = fretPairs[0];
        arrows.push({
          s: best.s,
          fromFret: best.fromFret,
          toFret: best.toFret,
          label: `${labelPc(pcA, false)}→${labelPc(targetPc, true)}`,
          color: '#fb7185',
        });
      }
    }
  }

  // Fallback arrow if scales only differ by a whole tone (e.g. Penta Minor -> Dorian where B adds 2/6)
  if (arrows.length === 0 && onlyBPcs.length > 0) {
    for (const pcB of onlyBPcs) {
      for (const pcA of commonPcs) {
        const diff = ((pcB - pcA + 18) % 12) - 6;
        if (Math.abs(diff) <= 2 && diff !== 0) {
          for (let s = 0; s <= 2; s++) {
            for (let f = fretRange[0]; f <= fretRange[1]; f++) {
              if (mod12(getFretMidi(tuning, s, f)) === pcA && f + diff >= 0 && f + diff <= MAX_FRET) {
                arrows.push({
                  s,
                  fromFret: f,
                  toFret: f + diff,
                  label: `+${labelPc(pcB, true)}`,
                  color: '#14d8a5',
                });
                break;
              }
            }
            if (arrows.length > 0) break;
          }
        }
        if (arrows.length >= 2) break;
      }
      if (arrows.length >= 2) break;
    }
  }

  // Fretboard dots across whole neck, emphasizing selected region
  const unionSet = new Set<PitchClass>([...pcsA, ...pcsB]);
  const dots: FretboardDot[] = [];
  for (let s = 0; s < 6; s++) {
    for (let f = 0; f <= MAX_FRET; f++) {
      const pc = mod12(getFretMidi(tuning, s, f));
      if (!unionSet.has(pc)) continue;
      const inA = pcsA.has(pc);
      const inB = pcsB.has(pc);
      const insideWin = f >= fretRange[0] && f <= fretRange[1];
      let role: FretboardDot['role'] = 'scale';
      if (inA && inB) role = pc === rootA || pc === rootB ? 'root' : 'pivot';
      else if (inB && !inA) role = 'modalAdded';
      else role = 'slotA';

      dots.push({
        s,
        f,
        label: labelPc(pc, inB && !inA),
        subLabel: inA && inB ? 'Pivô' : inB ? '+B' : 'Só A',
        role,
        dimmed: !insideWin,
      });
    }
  }

  const nameA = `${spellPitchClass(rootA, scA.isMinorType)} ${scA.shortName}`;
  const nameB = `${spellPitchClass(rootB, scB.isMinorType)} ${scB.shortName}`;

  const resStr = halfStepResolutions
    .slice(0, 3)
    .map((r) => `${r.fromName} → ${r.toName} (${r.direction === 'up' ? '↑½' : '↓½'})`)
    .join(' • ');
  const takeawayPt = resStr
    ? `${commonPcs.length} notas-pivô mantêm a âncora enquanto ${resStr} entregam a transição entre ${nameA} e ${nameB}.`
    : `${commonPcs.length} notas em comum conectam ${nameA} a ${nameB}, acrescentando ${onlyBPcs.map((p) => labelPc(p, true)).join(', ')} como novas cores.`;

  // Build 4-bar playable transition Etude inside fretRange:
  // Bar 1-2 in Scale A -> half-step pivot across barline -> Bar 3-4 in Scale B
  const collectInWin = (pcs: Set<PitchClass>) => {
    const out: { s: number; f: number; midi: number; pc: PitchClass }[] = [];
    const seen = new Set<number>();
    for (let s = 5; s >= 0; s--) {
      for (let f = fretRange[0]; f <= fretRange[1]; f++) {
        const midi = getFretMidi(tuning, s, f);
        const pc = mod12(midi);
        if (pcs.has(pc) && !seen.has(midi)) {
          seen.add(midi);
          out.push({ s, f, midi, pc });
        }
      }
    }
    return out.sort((a, b) => a.midi - b.midi);
  };

  const notesA = collectInWin(pcsA);
  const notesB = collectInWin(pcsB);
  const etudeBeats: StudyBeat[] = [];
  const barChords = new Map<number, string>([
    [1, nameA],
    [3, nameB],
  ]);

  // Bars 1 & 2 (Scale A, ending on leaving note if possible)
  const sliceA = notesA.slice(Math.max(0, Math.floor(notesA.length / 3)), Math.max(0, Math.floor(notesA.length / 3)) + 7);
  const res0 = halfStepResolutions[0];
  const anchorA = res0?.fretPairs[0]
    ? { s: res0.fretPairs[0].s, f: res0.fretPairs[0].fromFret }
    : sliceA[sliceA.length - 1] ?? notesA[0] ?? { s: 2, f: fretRange[0] };
  const barA = [...sliceA.slice(0, 7), anchorA];
  while (barA.length < 8 && notesA.length > 0) barA.unshift(notesA[barA.length % notesA.length]);
  barA.forEach((n, idx) => etudeBeats.push({ dur: '8', tech: idx % 2 === 0 ? '↓' : '↑', notes: [{ s: n.s + 1, f: n.f }] }));

  // Bars 3 & 4 (Resolve half-step into Scale B + highlight B color tones)
  const anchorB = res0?.fretPairs[0]
    ? { s: res0.fretPairs[0].s, f: res0.fretPairs[0].toFret }
    : notesB.find((n) => onlyBPcs.includes(n.pc)) ?? notesB[0] ?? { s: 2, f: fretRange[0] };
  const tailB = notesB.slice(0, 7);
  const barB = [anchorB, ...tailB.slice(0, 7)];
  while (barB.length < 8 && notesB.length > 0) barB.push(notesB[barB.length % notesB.length]);
  barB.forEach((n, idx) => etudeBeats.push({ dur: '8', tech: idx === 0 ? 's' : idx % 2 === 0 ? '↓' : '↑', notes: [{ s: n.s + 1, f: n.f }] }));

  const etudeAlphaTex = studyBeatsToAlphaTex(`Conexão ${nameA} → ${nameB}`, 88, etudeBeats, barChords);

  return {
    rootA,
    scaleA: scA.id,
    rootB,
    scaleB: scB.id,
    nameA,
    nameB,
    commonPcs,
    commonNoteNames: commonPcs.map((p) => labelPc(p, false)),
    onlyAPcs,
    onlyANoteNames: onlyAPcs.map((p) => labelPc(p, false)),
    onlyBPcs,
    onlyBNoteNames: onlyBPcs.map((p) => labelPc(p, true)),
    halfStepResolutions,
    dots,
    arrows,
    highlightWindow: fretRange,
    takeawayPt,
    etudeBeats,
    etudeAlphaTex,
  };
}
