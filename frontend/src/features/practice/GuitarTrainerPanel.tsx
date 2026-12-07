// ============================================================================
// ARTGUITAR 2.4 — Conservatory Guitar-Plugged Trainer (Fretboard & Ear)
//   - Zero hardcoded A# bug! Uses session root or non-repeating 12-tone shuffle
//   - Deep-link aware: receives { trainerMode, rootPc, scaleId, arpQualities, difficulty }
//   - Powered by ALL 12 keys, ALL scales/modes (SCALE_LIST), & ALL arpeggios
//     (Maj, m, dim, dim7, m7b5, Maj7, m7, 7, aug) from the Braço & Harmonia engine
//   - 1-click "Avaliar no Maestro (ms)" launches a generated multi-bar conservatory etude!
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  SkipForward,
  Eye,
  EyeOff,
  Timer,
  Infinity as InfinityIcon,
  Trophy,
  Sparkles,
} from 'lucide-react';
import {
  TUNINGS,
  SHARP_NAMES,
  PT_NOTE_LABELS,
  SCALE_LIST,
  CHORD_QUALITIES,
  getScale,
  mod12,
  spellPitchClass,
  generateConservatoryEtude,
  type ChordQualityId,
  type PitchClass,
} from '../../theory';
import {
  InteractiveFretboard,
  computeLiveDegreeLabel,
  type FretboardDot,
} from '../../components/Fretboard/InteractiveFretboard';
import { audioEngine } from '../../audio/karplusEngine';
import { useOptionalPersistentAudio } from '../../context/PersistentAudioHost';
import type { EvaluateTargetPayload } from './PerformanceEvaluatorModal';

export type DrillMode = 'find_note' | 'ear_interval' | 'ear_phrase' | 'arpeggio_play';

export interface GuitarTrainerTarget {
  trainerMode?: DrillMode;
  rootPc?: PitchClass;
  scaleId?: string;
  arpQualities?: ChordQualityId[];
  difficulty?: 'foundation' | 'intermediate' | 'advanced';
  nonce?: number;
}

interface FindNoteChallenge {
  targetPc: PitchClass;
  targetName: string;
  targets: { sIdx: number; fret: number; midi: number; found: boolean }[];
  currentStep: number;
}

interface EarIntervalChallenge {
  refMidi: number;
  targetMidi: number;
  intervalName: string;
  refNoteName: string;
  targetNoteName: string;
}

interface EarPhraseChallenge {
  scaleLabel: string;
  scaleId: string;
  rootPc: PitchClass;
  midis: number[];
  noteNames: string[];
  currentStep: number;
}

interface ArpeggioChallenge {
  rootPc: PitchClass;
  quality: ChordQualityId;
  chordName: string;
  targetPcs: PitchClass[];
  targetNames: string[];
  midisRef: number[];
  currentStep: number;
}

const INTERVAL_POOL = [
  { semi: 1, name: '2ª Menor (b2)' },
  { semi: 2, name: '2ª Maior (2)' },
  { semi: 3, name: '3ª Menor (b3)' },
  { semi: 4, name: '3ª Maior (3)' },
  { semi: 5, name: '4ª Justa (4)' },
  { semi: 6, name: 'Trítono (#4/b5)' },
  { semi: 7, name: '5ª Justa (5)' },
  { semi: 8, name: '6ª Menor (b6)' },
  { semi: 9, name: '6ª Maior (6)' },
  { semi: 10, name: '7ª Menor (b7)' },
  { semi: 11, name: '7ª Maior (7M)' },
  { semi: 12, name: 'Oitava (8ª)' },
] as const;

export const ALL_TRAINER_ARP_QUALITIES: readonly { quality: ChordQualityId; label: string }[] = [
  { quality: 'Maj',  label: 'Maj' },
  { quality: 'm',    label: 'm' },
  { quality: 'dim',  label: 'dim' },
  { quality: 'dim7', label: 'dim7' },
  { quality: 'm7b5', label: 'm7b5' },
  { quality: 'Maj7', label: 'Maj7' },
  { quality: 'm7',   label: 'm7' },
  { quality: '7',    label: '7' },
  { quality: 'aug',  label: 'aug' },
];

function pickNonRepeatingPc(excludePc: number | null, bag: PitchClass[]): PitchClass {
  if (bag.length === 0) {
    const all: PitchClass[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
    bag.push(...all);
  }
  let next = bag.pop()!;
  if (excludePc !== null && next === excludePc && bag.length > 0) {
    const alt = bag.pop()!;
    bag.unshift(next);
    next = alt;
  }
  return next;
}

function createFindNoteChallenge(pc: PitchClass): FindNoteChallenge {
  const targets = [5, 4, 3, 2, 1, 0].map((sIdx) => {
    const open = TUNINGS.standard.midi[sIdx];
    const fret = mod12(pc - open);
    return { sIdx, fret, midi: open + fret, found: false };
  });
  return {
    targetPc: pc,
    targetName: SHARP_NAMES[pc],
    targets,
    currentStep: 0,
  };
}

function createEarIntervalChallenge(rootPc: PitchClass | 'random'): EarIntervalChallenge {
  const rpc = rootPc === 'random' ? Math.floor(Math.random() * 12) : mod12(rootPc);
  const refMidi = 48 + rpc; // C3..B3 middle neck
  const iv = INTERVAL_POOL[Math.floor(Math.random() * INTERVAL_POOL.length)];
  const targetMidi = refMidi + iv.semi;
  return {
    refMidi,
    targetMidi,
    intervalName: iv.name,
    refNoteName: spellPitchClass(mod12(refMidi), false),
    targetNoteName: spellPitchClass(mod12(targetMidi), false),
  };
}

function createEarPhraseChallenge(
  rootPc: PitchClass,
  scaleId: string,
  difficulty: 'foundation' | 'intermediate' | 'advanced'
): EarPhraseChallenge {
  const sc = getScale(scaleId || 'minor');
  const baseMidi = 48 + mod12(rootPc); // C3..B3
  const pool = [...sc.intervals, 12];
  const len = difficulty === 'advanced' ? 6 : difficulty === 'intermediate' ? 5 : 4;
  const midis: number[] = [baseMidi];
  for (let i = 1; i < len; i++) {
    let next = baseMidi + pool[Math.floor(Math.random() * pool.length)];
    if (next === midis[i - 1]) {
      next = baseMidi + pool[(i * 2 + 1) % pool.length];
    }
    midis.push(next);
  }
  const flatBias = [1, 3, 5, 8, 10].includes(mod12(rootPc));
  const rootName = spellPitchClass(mod12(rootPc), flatBias);
  return {
    scaleLabel: `${rootName} ${sc.shortName}`,
    scaleId: sc.id,
    rootPc: mod12(rootPc),
    midis,
    noteNames: midis.map((m) => spellPitchClass(mod12(m), flatBias)),
    currentStep: 0,
  };
}

function createArpeggioChallenge(
  rootMode: PitchClass | 'random',
  qualities: readonly ChordQualityId[],
  bag: PitchClass[],
  lastRoot: number | null,
  lastQuality: ChordQualityId | null
): ArpeggioChallenge {
  const pool: ChordQualityId[] = qualities.length ? [...qualities] : ['m', 'dim', 'dim7', 'Maj'];
  const root: PitchClass = rootMode === 'random' ? pickNonRepeatingPc(lastRoot, bag) : mod12(rootMode);
  let chosenQ = pool[Math.floor(Math.random() * pool.length)];
  if (pool.length > 1 && chosenQ === lastQuality) {
    const others = pool.filter((q) => q !== lastQuality);
    chosenQ = others[Math.floor(Math.random() * others.length)];
  }
  const def = CHORD_QUALITIES[chosenQ] ?? CHORD_QUALITIES.m;
  const flatBias = [1, 3, 5, 8, 10].includes(root);
  const pcs = def.intervals.map((iv) => mod12(root + iv));
  return {
    rootPc: root,
    quality: chosenQ,
    chordName: `${spellPitchClass(root, flatBias)}${def.symbol}`,
    targetPcs: pcs,
    targetNames: pcs.map((p) => spellPitchClass(p, flatBias)),
    midisRef: [...def.intervals.map((iv) => 48 + root + iv), 60 + root],
    currentStep: 0,
  };
}

export interface GuitarTrainerPanelProps {
  onNotify: (msg: string) => void;
  onLaunchEvaluator?: (target: EvaluateTargetPayload) => void;
  initialTarget?: GuitarTrainerTarget | null;
}

export const GuitarTrainerPanel: React.FC<GuitarTrainerPanelProps> = ({
  onNotify,
  onLaunchEvaluator,
  initialTarget = null,
}) => {
  const shuffleBagRef = useRef<PitchClass[]>([]);

  const [drillMode, setDrillMode] = useState<DrillMode>(initialTarget?.trainerMode ?? 'find_note');
  const [activeRoot, setActiveRoot] = useState<PitchClass | 'random'>(
    initialTarget?.rootPc !== undefined ? mod12(initialTarget.rootPc) : 'random'
  );
  const [activeScaleId, setActiveScaleId] = useState<string>(initialTarget?.scaleId ?? 'minor');
  const [activeArpQualities, setActiveArpQualities] = useState<ChordQualityId[]>(
    initialTarget?.arpQualities?.length ? [...initialTarget.arpQualities] : ['m', 'dim', 'dim7', 'Maj7', 'm7', '7']
  );
  const [difficulty, setDifficulty] = useState<'foundation' | 'intermediate' | 'advanced'>(
    initialTarget?.difficulty ?? 'intermediate'
  );

  const [timedMode, setTimedMode] = useState<boolean>(false);
  const [timeLimitSec, setTimeLimitSec] = useState<number>(20);
  const [timeLeft, setTimeLeft] = useState<number>(20);
  const [showHint, setShowHint] = useState<boolean>(false);

  // Global Persistent Audio Input & Live Pitch Detection (R3.1)
  const persistent = useOptionalPersistentAudio();
  const devices = persistent?.inputDevices ?? [];
  const selectedDeviceId = persistent?.inputDeviceId ?? '';
  const setSelectedDeviceId = persistent?.setInputDeviceId ?? (() => {});
  const micActive = persistent?.liveInputEnabled ?? false;
  const gateThreshold = persistent?.noiseGate ?? 0.014;
  const setGateThreshold = persistent?.setNoiseGate ?? (() => {});
  const livePitch = persistent?.livePitch ?? null;
  const liveRms = persistent?.inputMeter.rms ?? 0;

  // Scores & Challenges (NO hardcoded A#!)
  const [score, setScore] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [feedback, setFeedback] = useState<string>(
    'Conecte sua guitarra (Interface USB ou Microfone) e reproduza o desafio no braço!'
  );

  const [findChal, setFindChal] = useState<FindNoteChallenge>(() =>
    createFindNoteChallenge(
      initialTarget?.rootPc !== undefined
        ? mod12(initialTarget.rootPc)
        : pickNonRepeatingPc(null, shuffleBagRef.current)
    )
  );
  const [earIvChal, setEarIvChal] = useState<EarIntervalChallenge>(() =>
    createEarIntervalChallenge(initialTarget?.rootPc ?? 'random')
  );
  const [phraseChal, setPhraseChal] = useState<EarPhraseChallenge>(() =>
    createEarPhraseChallenge(
      initialTarget?.rootPc !== undefined ? mod12(initialTarget.rootPc) : 9,
      initialTarget?.scaleId ?? 'minor',
      initialTarget?.difficulty ?? 'intermediate'
    )
  );
  const [arpChal, setArpChal] = useState<ArpeggioChallenge>(() =>
    createArpeggioChallenge(
      initialTarget?.rootPc !== undefined ? mod12(initialTarget.rootPc) : 'random',
      initialTarget?.arpQualities?.length ? initialTarget.arpQualities : ['m', 'dim', 'dim7', 'Maj7', 'm7', '7'],
      shuffleBagRef.current,
      null,
      null
    )
  );

  // Apply deep-link target whenever Block 3 launches GuitarTrainerPanel!
  useEffect(() => {
    if (!initialTarget) return;
    const mode = initialTarget.trainerMode ?? 'find_note';
    const root: PitchClass | 'random' =
      initialTarget.rootPc !== undefined ? mod12(initialTarget.rootPc) : 'random';
    const scId = initialTarget.scaleId ?? 'minor';
    const arps: ChordQualityId[] =
      initialTarget.arpQualities?.length
        ? [...initialTarget.arpQualities]
        : ['m', 'dim', 'dim7', 'Maj7', 'm7', '7'];
    const diff = initialTarget.difficulty ?? 'intermediate';

    setDrillMode(mode);
    setActiveRoot(root);
    setActiveScaleId(scId);
    setActiveArpQualities(arps);
    setDifficulty(diff);
    setShowHint(false);

    if (mode === 'find_note') {
      const pc = root === 'random' ? pickNonRepeatingPc(null, shuffleBagRef.current) : root;
      const next = createFindNoteChallenge(pc);
      setFindChal(next);
      setFeedback(`Toque a nota ${next.targetName} em todas as 6 cordas (6ª → 1ª)!`);
    } else if (mode === 'ear_interval') {
      const next = createEarIntervalChallenge(root);
      setEarIvChal(next);
      setFeedback(`Ouça o intervalo partindo de ${next.refNoteName} e reproduza a nota-alvo na guitarra!`);
    } else if (mode === 'ear_phrase') {
      const pc = root === 'random' ? pickNonRepeatingPc(null, shuffleBagRef.current) : root;
      const next = createEarPhraseChallenge(pc, scId, diff);
      setPhraseChal(next);
      setFeedback(`Ouça a frase de ${next.midis.length} notas (${next.scaleLabel}) e toque de volta na guitarra!`);
    } else {
      const next = createArpeggioChallenge(root, arps, shuffleBagRef.current, null, null);
      setArpChal(next);
      setFeedback(`Arpeje ${next.chordName} (${next.targetNames.join(' – ')}) na guitarra!`);
    }
  }, [
    initialTarget?.trainerMode,
    initialTarget?.rootPc,
    initialTarget?.scaleId,
    initialTarget?.difficulty,
    initialTarget?.nonce,
  ]);

  // Refs for real-time audio loop without stale closures
  const stableMidiRef = useRef<{ midi: number; frames: number }>({ midi: -1, frames: 0 });
  const lastAcceptedAtRef = useRef<number>(0);
  const lastAcceptedMidiRef = useRef<number>(-1);
  const sawSilenceSinceHitRef = useRef<boolean>(true);
  const gateRef = useRef<number>(gateThreshold);
  gateRef.current = gateThreshold;

  const stateRef = useRef({
    drillMode,
    findChal,
    earIvChal,
    phraseChal,
    arpChal,
    activeRoot,
    activeScaleId,
    activeArpQualities,
    difficulty,
    timeLimitSec,
  });
  stateRef.current = {
    drillMode,
    findChal,
    earIvChal,
    phraseChal,
    arpChal,
    activeRoot,
    activeScaleId,
    activeArpQualities,
    difficulty,
    timeLimitSec,
  };

  useEffect(() => {
    if (!micActive) {
      stableMidiRef.current = { midi: -1, frames: 0 };
      sawSilenceSinceHitRef.current = true;
      return;
    }
    if (liveRms < gateRef.current * 0.7 || !livePitch) {
      sawSilenceSinceHitRef.current = true;
      stableMidiRef.current = { midi: -1, frames: 0 };
      return;
    }
    if (livePitch.midi === stableMidiRef.current.midi) {
      stableMidiRef.current.frames++;
      if (stableMidiRef.current.frames === 2 || stableMidiRef.current.frames === 4) {
        handleDetectedStableMidi(livePitch.midi);
      }
    } else {
      stableMidiRef.current = { midi: livePitch.midi, frames: 1 };
    }
  }, [micActive, livePitch, liveRms]);

  useEffect(() => {
    if (!timedMode || !micActive) return;
    setTimeLeft(timeLimitSec);
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          setStreak(0);
          setFeedback('Tempo esgotado! Novo desafio gerado — tente novamente!');
          nextChallenge(false);
          return stateRef.current.timeLimitSec;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timedMode, micActive, drillMode, timeLimitSec]);

  const resetHitGuard = () => {
    lastAcceptedAtRef.current = performance.now();
    sawSilenceSinceHitRef.current = false;
    stableMidiRef.current = { midi: -1, frames: 0 };
  };

  const nextChallenge = (playAudio = true, modeOverride?: DrillMode) => {
    const st = stateRef.current;
    const m = modeOverride ?? st.drillMode;
    setTimeLeft(st.timeLimitSec);
    setShowHint(false);
    resetHitGuard();

    if (m === 'find_note') {
      const pc =
        st.activeRoot === 'random'
          ? pickNonRepeatingPc(st.findChal.targetPc, shuffleBagRef.current)
          : mod12(st.activeRoot);
      const next = createFindNoteChallenge(pc);
      setFindChal(next);
      setFeedback(`Toque a nota ${next.targetName} em todas as 6 cordas (começando pela 6ª corda E)!`);
    } else if (m === 'ear_interval') {
      const next = createEarIntervalChallenge(st.activeRoot);
      setEarIvChal(next);
      setFeedback(`Ouça o intervalo partindo de ${next.refNoteName} e reproduza a nota-alvo na guitarra!`);
      if (playAudio) audioEngine.playChord([next.refMidi, next.targetMidi], true);
    } else if (m === 'ear_phrase') {
      const pc =
        st.activeRoot === 'random'
          ? pickNonRepeatingPc(st.phraseChal.rootPc, shuffleBagRef.current)
          : mod12(st.activeRoot);
      const next = createEarPhraseChallenge(pc, st.activeScaleId, st.difficulty);
      setPhraseChal(next);
      setFeedback(`Ouça a frase de ${next.midis.length} notas (${next.scaleLabel}) e toque de volta na guitarra!`);
      if (playAudio) audioEngine.playChord(next.midis, true);
    } else {
      const next = createArpeggioChallenge(
        st.activeRoot,
        st.activeArpQualities,
        shuffleBagRef.current,
        st.arpChal.rootPc,
        st.arpChal.quality
      );
      setArpChal(next);
      setFeedback(`Arpeje o acorde ${next.chordName} (${next.targetNames.join(' – ')}) na sua guitarra!`);
      if (playAudio) audioEngine.playChord(next.midisRef, true);
    }
  };

  const handleLaunchInMaestro = () => {
    if (!onLaunchEvaluator) return;
    if (drillMode === 'arpeggio_play') {
      const etude = generateConservatoryEtude({
        pattern: 'arpeggio_sweep',
        rootPc: arpChal.rootPc,
        arpQuality: arpChal.quality,
        bpm: difficulty === 'advanced' ? 112 : difficulty === 'intermediate' ? 96 : 80,
        sweepStrings: difficulty === 'advanced' ? 5 : 3,
      });
      onLaunchEvaluator({
        itemKey: etude.itemKey,
        title: etude.title,
        category: 'custom',
        bpm: etude.bpm,
        beats: etude.beats,
      });
      return;
    }
    const rpc =
      drillMode === 'ear_phrase'
        ? phraseChal.rootPc
        : activeRoot === 'random'
        ? findChal.targetPc
        : mod12(activeRoot);
    const etude = generateConservatoryEtude({
      pattern: drillMode === 'find_note' ? 'horizontal_1string' : '3nps_run',
      rootPc: rpc,
      scaleId: activeScaleId,
      bpm: difficulty === 'advanced' ? 110 : difficulty === 'intermediate' ? 95 : 80,
    });
    onLaunchEvaluator({
      itemKey: etude.itemKey,
      title: etude.title,
      category: 'custom',
      bpm: etude.bpm,
      beats: etude.beats,
    });
  };

  const handleDetectedStableMidi = (midi: number) => {
    const now = performance.now();
    const { drillMode: mode } = stateRef.current;

    if (midi === lastAcceptedMidiRef.current && !sawSilenceSinceHitRef.current && now - lastAcceptedAtRef.current < 850) {
      return;
    }

    if (mode === 'find_note') {
      const chal = stateRef.current.findChal;
      const curTarget = chal.targets[chal.currentStep];
      if (!curTarget) return;
      if (midi === curTarget.midi) {
        audioEngine.playSuccessBlip();
        lastAcceptedMidiRef.current = midi;
        resetHitGuard();
        const updatedTargets = chal.targets.map((t, i) => (i === chal.currentStep ? { ...t, found: true } : t));
        const nextStep = chal.currentStep + 1;
        setScore((s) => s + 10);

        if (nextStep >= updatedTargets.length) {
          setStreak((st) => st + 1);
          setFeedback(`Perfeito! Você achou ${chal.targetName} em todas as 6 cordas! Próxima nota...`);
          setFindChal({ ...chal, targets: updatedTargets, currentStep: nextStep });
          window.setTimeout(() => nextChallenge(false), 950);
        } else {
          const nextStrNum = updatedTargets[nextStep].sIdx + 1;
          setFindChal({ ...chal, targets: updatedTargets, currentStep: nextStep });
          setFeedback(
            `Acertou ${chal.targetName} na ${curTarget.sIdx + 1}ª corda (casa ${curTarget.fret})! Agora toque na ${nextStrNum}ª corda (${TUNINGS.standard.labels[updatedTargets[nextStep].sIdx]}).`
          );
        }
      }
      return;
    }

    if (mode === 'ear_interval') {
      const chal = stateRef.current.earIvChal;
      if (midi === chal.targetMidi || mod12(midi) === mod12(chal.targetMidi)) {
        audioEngine.playSuccessBlip();
        lastAcceptedMidiRef.current = midi;
        resetHitGuard();
        setScore((s) => s + 20);
        setStreak((st) => st + 1);
        setFeedback(`Exato! Era ${chal.intervalName} (${chal.refNoteName} → ${chal.targetNoteName})! Próximo intervalo...`);
        window.setTimeout(() => nextChallenge(true), 1000);
      }
      return;
    }

    if (mode === 'ear_phrase') {
      const chal = stateRef.current.phraseChal;
      const expectedMidi = chal.midis[chal.currentStep];
      if (expectedMidi !== undefined && (midi === expectedMidi || mod12(midi) === mod12(expectedMidi))) {
        audioEngine.playSuccessBlip();
        lastAcceptedMidiRef.current = midi;
        resetHitGuard();
        const nextStep = chal.currentStep + 1;
        if (nextStep >= chal.midis.length) {
          setScore((s) => s + 35);
          setStreak((st) => st + 1);
          setPhraseChal({ ...chal, currentStep: nextStep });
          setFeedback(`Frase completa reproduzida de ouvido (${chal.noteNames.join(' – ')})! Próxima frase...`);
          window.setTimeout(() => nextChallenge(true), 1100);
        } else {
          setPhraseChal({ ...chal, currentStep: nextStep });
          setFeedback(`Nota ${nextStep}/${chal.midis.length} correta (${chal.noteNames[chal.currentStep]})! Continue...`);
        }
      }
      return;
    }

    if (mode === 'arpeggio_play') {
      const chal = stateRef.current.arpChal;
      const expectedPc = chal.targetPcs[chal.currentStep];
      if (expectedPc !== undefined && mod12(midi) === expectedPc) {
        audioEngine.playSuccessBlip();
        lastAcceptedMidiRef.current = midi;
        resetHitGuard();
        const nextStep = chal.currentStep + 1;
        if (nextStep >= chal.targetPcs.length) {
          setScore((s) => s + 30);
          setStreak((st) => st + 1);
          setArpChal({ ...chal, currentStep: nextStep });
          setFeedback(`Arpejo ${chal.chordName} concluído! Próximo arpejo...`);
          window.setTimeout(() => nextChallenge(true), 1000);
        } else {
          setArpChal({ ...chal, currentStep: nextStep });
          setFeedback(`Boa! Falta tocar: ${chal.targetNames.slice(nextStep).join(' → ')}`);
        }
      }
    }
  };

  const toggleMic = async () => {
    if (!persistent) {
      onNotify('Host de áudio global indisponível.');
      return;
    }
    await persistent.toggleLiveInput();
  };

  const toggleArpQuality = (q: ChordQualityId) => {
    setActiveArpQualities((prev) => {
      if (prev.includes(q)) {
        if (prev.length <= 1) return prev;
        return prev.filter((x) => x !== q);
      }
      return [...prev, q];
    });
  };

  // Fretboard visualization for Find Note & Arpeggio Hint
  const neckDots = useMemo<FretboardDot[]>(() => {
    const out: FretboardDot[] = [];
    if (drillMode === 'find_note') {
      findChal.targets.forEach((t, idx) => {
        if (t.found) {
          out.push({ s: t.sIdx, f: t.fret, label: findChal.targetName, role: 'pivot' });
        } else if (showHint && idx === findChal.currentStep) {
          out.push({ s: t.sIdx, f: t.fret, label: '?', role: 'root', pulse: true });
        }
      });
    } else if (drillMode === 'arpeggio_play' && showHint) {
      for (let s = 0; s < 6; s++) {
        for (let f = 0; f <= 15; f++) {
          const pc = mod12(TUNINGS.standard.midi[s] + f);
          const idx = arpChal.targetPcs.indexOf(pc);
          if (idx >= 0) {
            out.push({
              s,
              f,
              label: arpChal.targetNames[idx],
              role: idx === 0 ? 'root' : idx === 1 ? 'third' : idx === 2 ? 'fifth' : 'seventh',
            });
          }
        }
      }
    }
    if (livePitch && micActive) {
      for (let s = 0; s < 6; s++) {
        const f = livePitch.midi - TUNINGS.standard.midi[s];
        if (f >= 0 && f <= 15 && !out.some((d) => d.s === s && d.f === f)) {
          out.push({ s, f, label: livePitch.noteName, role: 'ghost' });
          break;
        }
      }
    }
    return out;
  }, [drillMode, findChal, arpChal, showHint, livePitch, micActive]);

  const replayReferenceAudio = () => {
    if (drillMode === 'find_note') {
      const t = findChal.targets[findChal.currentStep];
      if (t) audioEngine.playNote(t.midi, 1.2, 0.28, '');
    } else if (drillMode === 'ear_interval') {
      audioEngine.playChord([earIvChal.refMidi, earIvChal.targetMidi], true);
    } else if (drillMode === 'ear_phrase') {
      audioEngine.playChord(phraseChal.midis, true);
    } else {
      audioEngine.playChord(arpChal.midisRef, true);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Connection & Mode Control Card */}
      <div className="card">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <div>
            <span className="pill pill-emerald">TREINO COM GUITARRA PLUGADA (MOTOR BRAÇO &amp; HARMONIA)</span>
            <h2 style={{ margin: '6px 0 2px', fontSize: 18 }}>Conecte sua Guitarra e Reproduza os Desafios nos 12 Tons</h2>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="pill pill-accent mono"><Trophy size={12} /> {score} pts • Seq: {streak}</span>
            {onLaunchEvaluator && (
              <button className="btn btn-sm btn-emerald" onClick={handleLaunchInMaestro} title="Gerar estudo completo em StudyBeat[] e avaliar precisão em ms no Maestro">
                <Sparkles size={13} /> Avaliar no Maestro (ms)
              </button>
            )}
            <button className={`btn btn-sm ${micActive ? 'btn-rose' : 'btn-primary'}`} onClick={toggleMic}>
              {micActive ? <MicOff size={14} /> : <Mic size={14} />} {micActive ? 'Desconectar Guitarra' : 'Conectar Guitarra'}
            </button>
          </div>
        </div>

        {/* Audio Device, Gate & Timer Mode Row */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 12 }}>
          <select
            className="select"
            style={{ minWidth: 200, flex: '1 1 200px' }}
            value={selectedDeviceId}
            onChange={(e) => setSelectedDeviceId(e.target.value)}
            disabled={micActive}
          >
            <option value="">Entrada Padrão (Microfone / Interface USB)</option>
            {devices.map((d, i) => (
              <option key={d.deviceId || i} value={d.deviceId}>
                {d.label || `Entrada de Áudio ${i + 1}`}
              </option>
            ))}
          </select>

          <div style={{ display: 'inline-flex', background: 'var(--bg-subtle)', padding: 2, borderRadius: 9, border: '1px solid var(--border)' }}>
            <button
              className={`btn btn-sm ${!timedMode ? 'btn-primary' : ''}`}
              style={{ border: 'none' }}
              onClick={() => setTimedMode(false)}
            >
              <InfinityIcon size={13} /> Sem Tempo (Livre)
            </button>
            <button
              className={`btn btn-sm ${timedMode ? 'btn-primary' : ''}`}
              style={{ border: 'none' }}
              onClick={() => {
                setTimedMode(true);
                setTimeLeft(timeLimitSec);
              }}
            >
              <Timer size={13} /> Com Tempo
            </button>
          </div>

          {timedMode && (
            <select
              className="select mono"
              value={timeLimitSec}
              onChange={(e) => {
                const v = Number(e.target.value);
                setTimeLimitSec(v);
                setTimeLeft(v);
              }}
            >
              {[5, 10, 15, 20, 30, 45, 60].map((s) => (
                <option key={s} value={s}>{s}s / desafio</option>
              ))}
            </select>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5 }} className="mono">
            <span style={{ color: 'var(--text-muted)' }}>Gate:</span>
            <input
              type="range"
              min={0.005}
              max={0.05}
              step={0.002}
              value={gateThreshold}
              onChange={(e) => setGateThreshold(Number(e.target.value))}
              style={{ width: 78 }}
            />
          </div>
        </div>

        {/* Live Signal Meter + Detected Pitch */}
        <div className="dark-console" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div className="mono" style={{ fontSize: 26, fontWeight: 800, color: micActive ? '#10b981' : '#64748b', minWidth: 72 }}>
              {livePitch ? `${livePitch.noteName}${livePitch.octave}` : '--'}
            </div>
            <div>
              <div style={{ fontSize: 10.5, color: '#94a3b8', fontWeight: 700 }}>
                {micActive ? 'ESCUTANDO GUITARRA AO VIVO' : 'DESCONECTADO'}
              </div>
              <div style={{ width: 160, height: 6, background: '#1e293b', borderRadius: 99, overflow: 'hidden', marginTop: 4 }}>
                <div
                  style={{
                    height: '100%',
                    width: `${Math.min(100, Math.round(liveRms * 700))}%`,
                    background: liveRms >= gateThreshold ? '#10b981' : '#f59e0b',
                    transition: 'width 60ms linear',
                  }}
                />
              </div>
            </div>
          </div>

          {timedMode && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 130, height: 7, background: '#1e293b', borderRadius: 99, overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${Math.round((timeLeft / timeLimitSec) * 100)}%`,
                    background: timeLeft <= 5 ? '#f43f5e' : '#f59e0b',
                    transition: 'width 0.3s linear',
                  }}
                />
              </div>
              <span className="mono" style={{ fontSize: 18, fontWeight: 800, color: timeLeft <= 5 ? '#f43f5e' : '#fbbf24' }}>
                {timeLeft}s
              </span>
            </div>
          )}
        </div>

        {/* 4 Drill Modes Selector */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
          {([
            ['find_note', '1. Achar Nota em Todo o Braço (12 Tons)'],
            ['ear_interval', '2. Ouvido: Reproduzir Intervalo'],
            ['ear_phrase', '3. Ouvido: Call & Response (Todas Escalas)'],
            ['arpeggio_play', '4. Arpejos & Acordes (m, dim, dim7, Tétrades)'],
          ] as const).map(([m, lbl]) => (
            <button
              key={m}
              className={`btn btn-sm ${drillMode === m ? 'btn-primary' : ''}`}
              onClick={() => {
                setDrillMode(m);
                stateRef.current.drillMode = m;
                nextChallenge(m !== 'find_note', m);
              }}
            >
              {lbl}
            </button>
          ))}
        </div>

        {/* Unified Key / Scale / Difficulty / Arpeggio Filter Bar (connected to Braço & Harmonia!) */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', paddingTop: 10, borderTop: '1px solid var(--border)' }}>
          <select
            className="select mono"
            value={String(activeRoot)}
            onChange={(e) => {
              const val: PitchClass | 'random' = e.target.value === 'random' ? 'random' : (Number(e.target.value) as PitchClass);
              setActiveRoot(val);
              stateRef.current.activeRoot = val;
              nextChallenge(drillMode !== 'find_note');
            }}
            title="Tom do treino (ou rotação aleatória nos 12 tons sem repetir)"
          >
            <option value="random">Tom: Rotação 12 Tons (Sem Repetir)</option>
            {PT_NOTE_LABELS.map((lbl, i) => (
              <option key={i} value={String(i)}>Tom: {lbl}</option>
            ))}
          </select>

          {drillMode === 'ear_phrase' && (
            <>
              <select
                className="select"
                value={activeScaleId}
                onChange={(e) => {
                  setActiveScaleId(e.target.value);
                  stateRef.current.activeScaleId = e.target.value;
                  nextChallenge(true);
                }}
              >
                {SCALE_LIST.map((sc) => (
                  <option key={sc.id} value={sc.id}>{sc.name}</option>
                ))}
              </select>
              <select
                className="select"
                value={difficulty}
                onChange={(e) => {
                  const d = e.target.value as 'foundation' | 'intermediate' | 'advanced';
                  setDifficulty(d);
                  stateRef.current.difficulty = d;
                  nextChallenge(true);
                }}
              >
                <option value="foundation">Nível: Base (4 notas)</option>
                <option value="intermediate">Nível: Intermediário (5 notas)</option>
                <option value="advanced">Nível: Avançado (6 notas)</option>
              </select>
            </>
          )}

          {drillMode === 'arpeggio_play' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>Qualidades:</span>
              {ALL_TRAINER_ARP_QUALITIES.map((aq) => {
                const on = activeArpQualities.includes(aq.quality);
                return (
                  <button
                    key={aq.quality}
                    type="button"
                    className={`btn btn-sm mono ${on ? 'btn-emerald' : ''}`}
                    style={{ padding: '2px 7px', fontSize: 11 }}
                    onClick={() => toggleArpQuality(aq.quality)}
                  >
                    {aq.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Active Challenge Stage */}
      <div className="card">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <div>
            {drillMode === 'find_note' && (
              <>
                <span className="pill pill-accent">MAPEAMENTO TOTAL DO BRAÇO (6ª → 1ª CORDA)</span>
                <h2 style={{ margin: '6px 0 2px', fontSize: 22 }}>
                  Encontre a nota <span className="mono" style={{ color: 'var(--accent)' }}>{findChal.targetName}</span> em todo o braço!
                </h2>
              </>
            )}
            {drillMode === 'ear_interval' && (
              <>
                <span className="pill pill-blue">TREINO AUDITIVO NA GUITARRA</span>
                <h2 style={{ margin: '6px 0 2px', fontSize: 20 }}>
                  Partindo de <span className="mono" style={{ color: 'var(--accent)' }}>{earIvChal.refNoteName}</span>, ache a 2ª nota de ouvido!
                </h2>
              </>
            )}
            {drillMode === 'ear_phrase' && (
              <>
                <span className="pill pill-purple">CALL &amp; RESPONSE ({phraseChal.scaleLabel.toUpperCase()})</span>
                <h2 style={{ margin: '6px 0 2px', fontSize: 20 }}>
                  Ouça a frase de {phraseChal.midis.length} notas e reproduza na guitarra
                </h2>
              </>
            )}
            {drillMode === 'arpeggio_play' && (
              <>
                <span className="pill pill-emerald">ARPEJO AO VIVO ({activeArpQualities.join(' · ')})</span>
                <h2 style={{ margin: '6px 0 2px', fontSize: 22 }}>
                  Toque o arpejo <span className="mono" style={{ color: 'var(--accent)' }}>{arpChal.chordName}</span> na guitarra
                </h2>
              </>
            )}
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <button className="btn btn-sm btn-blue" onClick={replayReferenceAudio}>
              <Volume2 size={14} /> Ouvir Referência
            </button>
            <button className="btn btn-sm" onClick={() => setShowHint((v) => !v)}>
              {showHint ? <EyeOff size={14} /> : <Eye size={14} />} {showHint ? 'Ocultar Dica' : 'Dica no Braço'}
            </button>
            <button className="btn btn-sm" onClick={() => nextChallenge(drillMode !== 'find_note')}>
              <SkipForward size={14} /> Próximo
            </button>
          </div>
        </div>

        <div className="card-subtle" style={{ marginBottom: 12, fontSize: 13, fontWeight: 700, color: 'var(--emerald)' }}>
          {feedback}
        </div>

        {drillMode === 'find_note' && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 8, marginBottom: 14 }}>
              {findChal.targets.map((t, idx) => {
                const isCur = idx === findChal.currentStep;
                return (
                  <div
                    key={t.sIdx}
                    className="card-subtle"
                    style={{
                      textAlign: 'center',
                      borderColor: t.found ? 'var(--emerald)' : isCur ? 'var(--accent)' : 'var(--border)',
                      background: t.found
                        ? 'rgba(16,185,129,0.16)'
                        : isCur
                        ? 'rgba(245,158,11,0.14)'
                        : undefined,
                    }}
                  >
                    <div style={{ fontSize: 11, fontWeight: 800, color: isCur ? 'var(--accent)' : 'var(--text-muted)' }}>
                      {t.sIdx + 1}ª Corda ({TUNINGS.standard.labels[t.sIdx]})
                    </div>
                    <div className="mono" style={{ fontSize: 16, fontWeight: 800, marginTop: 4 }}>
                      {t.found ? `✓ Casa ${t.fret}` : showHint && isCur ? `Casa ${t.fret}` : isCur ? 'Toque!' : '—'}
                    </div>
                  </div>
                );
              })}
            </div>
            <InteractiveFretboard
              tuning={TUNINGS.standard}
              dots={neckDots}
              maxFret={15}
              liveMidi={micActive ? (livePitch?.midi ?? null) : null}
              liveCents={micActive ? (livePitch?.cents ?? null) : null}
              liveDegreeLabel={
                micActive ? computeLiveDegreeLabel(livePitch?.midi, findChal.targetPc) : null
              }
              compact
            />
          </>
        )}

        {drillMode === 'ear_interval' && (
          <div className="card-subtle" style={{ fontSize: 13, lineHeight: 1.6 }}>
            <div>
              Nota de partida: <strong className="mono" style={{ color: 'var(--accent)' }}>{earIvChal.refNoteName}</strong>
              {showHint && (
                <span style={{ marginLeft: 14, color: 'var(--blue)' }}>
                  Dica: <strong>{earIvChal.intervalName}</strong> → Nota alvo: <strong className="mono">{earIvChal.targetNoteName}</strong>
                </span>
              )}
            </div>
          </div>
        )}

        {drillMode === 'ear_phrase' && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {phraseChal.noteNames.map((nm, idx) => {
              const done = idx < phraseChal.currentStep;
              const isCur = idx === phraseChal.currentStep;
              return (
                <div
                  key={idx}
                  className="card-subtle mono"
                  style={{
                    minWidth: 74,
                    textAlign: 'center',
                    fontWeight: 800,
                    borderColor: done ? 'var(--emerald)' : isCur ? 'var(--accent)' : 'var(--border)',
                    background: done ? 'rgba(16,185,129,0.16)' : undefined,
                  }}
                >
                  {done ? `✓ ${nm}` : showHint ? nm : `Nota ${idx + 1}`}
                </div>
              );
            })}
          </div>
        )}

        {drillMode === 'arpeggio_play' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {arpChal.targetNames.map((nm, idx) => {
                const done = idx < arpChal.currentStep;
                const isCur = idx === arpChal.currentStep;
                return (
                  <div
                    key={idx}
                    className="card-subtle mono"
                    style={{
                      minWidth: 82,
                      textAlign: 'center',
                      fontWeight: 800,
                      fontSize: 16,
                      borderColor: done ? 'var(--emerald)' : isCur ? 'var(--accent)' : 'var(--border)',
                      background: done ? 'rgba(16,185,129,0.16)' : isCur ? 'rgba(245,158,11,0.14)' : undefined,
                    }}
                  >
                    {done ? `✓ ${nm}` : nm}
                  </div>
                );
              })}
            </div>
            {showHint && (
              <InteractiveFretboard
                tuning={TUNINGS.standard}
                dots={neckDots}
                maxFret={15}
                liveMidi={micActive ? (livePitch?.midi ?? null) : null}
                liveCents={micActive ? (livePitch?.cents ?? null) : null}
                liveDegreeLabel={
                  micActive ? computeLiveDegreeLabel(livePitch?.midi, arpChal.rootPc) : null
                }
                compact
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};
