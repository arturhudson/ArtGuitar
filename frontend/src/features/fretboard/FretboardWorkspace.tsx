// ============================================================================
// GUITAR ATELIER PRO — Pillar 1: Unified Fretboard & Harmony Laboratory
// 1 Authoritative SVG Fretboard always front-and-center + 5 Seamless Modes:
//   1. Escalas & Modos (All real transposed shapes: CAGED, 3-NPS, 4-NPS, 2-NPS, Unitar, Diagonal, Skip)
//   2. Arpejos Solo & Mixados (1–3 arpeggios inside ANY shape/scale/mode + Pivots + Voice Leading)
//   3. Acordes Compatíveis (Dynamic Harmonic Field + CAGED/Triad/Shell/Drop 2 Voicings + Reverse/Detector)
//   4. Empréstimo Modal (Parallel Modes Matrix + Context Cadence + Live Synced Progression Loop)
//   5. Círculo de Quintas (Synced interactive SVG)
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import {
  Play,
  Square,
  Repeat,
  FileMusic,
  Sparkles,
  Shuffle,
  Layers,
  Compass,
  Plus,
  Trash2,
  Save,
  ArrowRight,
  FlipHorizontal,
} from 'lucide-react';
import {
  ARPEGGIO_MIX_PRESETS,
  CHORD_QUALITIES,
  CHORD_QUALITY_LIST,
  MODAL_PROGRESSION_PRESETS,
  PT_NOTE_LABELS,
  SCALE_CATEGORIES,
  SCALE_LIST,
  SHAPE_SYSTEMS,
  TUNING_LIST,
  analyzeProgression,
  buildArpeggioMix,
  buildArpeggioStudyBeats,
  buildBorrowedContextCadence,
  buildFretboardShape,
  buildModalInterchangeMatrix,
  computeModalDelta,
  formatChordSymbol,
  generateChordVoicings,
  getCompatibleChordsForScale,
  getCompatibleScalesForChord,
  getFretMidi,
  getScale,
  getShapePositions,
  getTuning,
  identifyChordFromPitchClasses,
  mod12,
  realizeModalPreset,
  spellPitchClass,
  spellScale,
  type ArpeggioSlot,
  type ChordQualityId,
  type CycleMovementId,
  type CycleQualityId,
  type CycleStepMode,
  type DiatonicChord,
  type GuitarVoicing,
  type ModalInterchangeChord,
  type ModalProgressionChord,
  type PitchClass,
  type ShapeSystemId,
  type StudyBeat,
  type TuningId,
  type VoicingFamily,
} from '../../theory';
import {
  InteractiveFretboard,
  computeLiveDegreeLabel,
  type FretboardArrow,
  type FretboardDot,
  type FretDotRole,
} from '../../components/Fretboard/InteractiveFretboard';
import { ChordDiagramSvg } from '../../components/Fretboard/ChordDiagramSvg';
import { audioEngine } from '../../audio/karplusEngine';
import { apiClient, type StudioScorePayload } from '../../api/client';
import { CircleOfFifthsPanel } from './CircleOfFifthsPanel';
import { ArpeggioCyclesPanel } from './ArpeggioCyclesPanel';
import { ExtremeArpTappingPanel } from './ExtremeArpTappingPanel';
import { ScaleMastery12KeysPanel } from './ScaleMastery12KeysPanel';
import { ScaleConnectionPanel } from './ScaleConnectionPanel';
import { HarmonizeKeyPanel } from './HarmonizeKeyPanel';
import { ConservatoryTheoryView } from '../academy/ConservatoryTheoryView';
import { useOptionalPersistentAudio } from '../../context/PersistentAudioHost';
import { useStudioStore, type ArpSubMode, type FretboardSubTab, type HarmonySubMode } from '../../store/useStudioStore';
import type { EvaluateTargetPayload } from '../practice/PerformanceEvaluatorModal';

export type FretboardLabMode =
  | 'explore'
  | 'train12'
  | 'connect'
  | 'harmonize'
  | 'scales'
  | 'arpeggios'
  | 'chords'
  | 'modal'
  | 'circle'
  | 'backing'
  | 'harmony'
  | 'theory';
type DisplayMode = 'notes' | 'intervals' | 'fingers';

interface FretboardWorkspaceProps {
  initialRootPc?: PitchClass;
  initialScaleId?: string;
  initialSubTab?: FretboardLabMode;
  initialCycleMovement?: CycleMovementId;
  initialCycleQuality?: CycleQualityId;
  initialCycleStep?: CycleStepMode;
  initialNavNonce?: number;
  onSendToStudio: (score: StudioScorePayload) => void;
  onLaunchEvaluator?: (target: EvaluateTargetPayload) => void;
  onNotify: (msg: string) => void;
}

export const FretboardWorkspace: React.FC<FretboardWorkspaceProps> = ({
  initialRootPc = 0,
  initialScaleId = 'major',
  initialSubTab,
  initialCycleMovement,
  initialCycleQuality,
  initialCycleStep,
  initialNavNonce = 0,
  onSendToStudio,
  onLaunchEvaluator,
  onNotify,
}) => {
  // ---- Global Unified Neck State ----
  const storeRootPc = useStudioStore((s) => s.rootPc);
  const storeScaleId = useStudioStore((s) => s.scaleId);
  const storeTuningId = useStudioStore((s) => s.tuningId);
  const storeDisplayMode = useStudioStore((s) => s.displayMode);
  const storeMaxFret = useStudioStore((s) => s.maxFret);
  const storeLeftHanded = useStudioStore((s) => s.leftHanded);
  const storeSubTab = useStudioStore((s) => s.fretboardSubTab);
  const storeHarmonyMode = useStudioStore((s) => s.harmonyMode);
  const storeArpSubMode = useStudioStore((s) => s.arpSubMode);

  const mapInitialLab = (sub?: FretboardLabMode): FretboardSubTab => {
    if (sub === 'train12' || sub === 'connect' || sub === 'harmonize' || sub === 'arpeggios' || sub === 'theory') {
      return sub;
    }
    if (sub === 'chords' || sub === 'modal' || sub === 'circle' || sub === 'harmony') return 'harmony';
    return 'scales';
  };
  const mapInitialHarmony = (sub?: FretboardLabMode): HarmonySubMode => {
    if (sub === 'modal') return 'modal';
    if (sub === 'circle') return 'circle';
    return 'chords';
  };

  const [labTab, setLabTab] = useState<FretboardSubTab>(() =>
    initialSubTab ? mapInitialLab(initialSubTab) : storeSubTab === 'explore' ? 'scales' : storeSubTab
  );
  const [harmonyMode, setHarmonyMode] = useState<HarmonySubMode>(() =>
    initialSubTab ? mapInitialHarmony(initialSubTab) : storeHarmonyMode
  );
  const [arpSubMode, setArpSubMode] = useState<ArpSubMode>(storeArpSubMode);
  const [panelOverlay, setPanelOverlay] = useState<{
    dots: FretboardDot[];
    arrows: FretboardArrow[];
    highlightWindow: [number, number] | null;
  } | null>(null);

  // Effective virtual mode used by existing fretboard dot/legend logic
  const labMode: 'scales' | 'arpeggios' | 'chords' | 'modal' | 'circle' | 'theory' =
    labTab === 'harmony'
      ? harmonyMode
      : labTab === 'arpeggios'
      ? 'arpeggios'
      : labTab === 'theory'
      ? 'theory'
      : 'scales';
  const isExploreGroup =
    labTab === 'explore' || labTab === 'scales' || labTab === 'arpeggios' || labTab === 'harmony';
  const usesPanelOverlay = labTab === 'train12' || labTab === 'connect' || labTab === 'harmonize';

  const [rootPc, setRootPcState] = useState<PitchClass>(initialRootPc ?? storeRootPc);
  const [scaleId, setScaleIdState] = useState<string>(initialScaleId ?? storeScaleId);
  const [tuningId, setTuningIdState] = useState<TuningId>(storeTuningId);
  const [displayMode, setDisplayModeState] = useState<DisplayMode>(storeDisplayMode);
  const [maxFret, setMaxFretState] = useState<number>(storeMaxFret);
  const [leftHanded, setLeftHandedState] = useState<boolean>(storeLeftHanded);
  const [activeKeys, setActiveKeys] = useState<Set<string>>(new Set());
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const setRootPc = (pc: PitchClass) => {
    setRootPcState(pc);
    useStudioStore.getState().setRootPc(pc);
  };
  const setScaleId = (id: string) => {
    setScaleIdState(id);
    useStudioStore.getState().setScaleId(id);
  };
  const setTuningId = (id: TuningId) => {
    setTuningIdState(id);
    useStudioStore.getState().setTuningId(id);
  };
  const setDisplayMode = (m: DisplayMode) => {
    setDisplayModeState(m);
    useStudioStore.getState().setDisplayMode(m);
  };
  const setMaxFret = (f: number) => {
    setMaxFretState(f);
    useStudioStore.getState().setMaxFret(f);
  };
  const setLeftHanded = (v: boolean | ((p: boolean) => boolean)) => {
    setLeftHandedState((prev) => {
      const next = typeof v === 'function' ? v(prev) : v;
      useStudioStore.getState().setLeftHanded(next);
      return next;
    });
  };
  const switchLabTab = (t: FretboardSubTab) => {
    setLabTab(t);
    useStudioStore.getState().setFretboardSubTab(t);
  };
  const switchHarmonyMode = (m: HarmonySubMode) => {
    setHarmonyMode(m);
    useStudioStore.getState().setHarmonyMode(m);
  };
  const switchArpSubMode = (m: ArpSubMode) => {
    setArpSubMode(m);
    useStudioStore.getState().setArpSubMode(m);
  };

  useEffect(() => {
    setRootPcState(initialRootPc);
  }, [initialRootPc]);

  useEffect(() => {
    setScaleIdState(initialScaleId);
  }, [initialScaleId]);

  useEffect(() => {
    if (initialSubTab) {
      setLabTab(mapInitialLab(initialSubTab));
      if (initialSubTab === 'chords' || initialSubTab === 'modal' || initialSubTab === 'circle') {
        setHarmonyMode(initialSubTab);
      }
    } else {
      setLabTab(storeSubTab);
      setHarmonyMode(storeHarmonyMode);
      setArpSubMode(storeArpSubMode);
    }
  }, [initialSubTab, initialNavNonce, storeSubTab, storeHarmonyMode, storeArpSubMode]);

  const persistent = useOptionalPersistentAudio();
  const btTrack = persistent?.bt.track ?? null;
  const liveTrackChord = persistent?.liveTrackChord ?? { idx: -1, prev: null, current: null, next: null, progress: 0 };
  const pulseChordOnNeck = persistent?.pulseChordOnNeck ?? true;
  const setPulseChordOnNeck = persistent?.setPulseChordOnNeck ?? (() => {});
  const liveChordState = persistent?.liveChordState ?? { playing: false, current: null, next: null };

  // ---- Mode 1: Scales & Shapes State ----
  const [scaleShapeSystem, setScaleShapeSystem] = useState<ShapeSystemId>('full');
  const [scaleShapePos, setScaleShapePos] = useState<number>(0);
  const [scaleOctaveShift, setScaleOctaveShift] = useState<boolean>(false);
  const [showGhostScale, setShowGhostScale] = useState<boolean>(true);
  const [playBpm, setPlayBpm] = useState<number>(105);

  // ---- Mode 2: Solo & Mixed Arpeggios State ----
  const [arpMode, setArpMode] = useState<'solo' | 'mix'>('mix');
  const [arpSlots, setArpSlots] = useState<ArpeggioSlot[]>([
    { id: 'A', rootPc: 0, quality: 'Maj7', enabled: true, color: '#f59e0b' },
    { id: 'B', rootPc: 7, quality: '7', enabled: true, color: '#38bdf8' },
    { id: 'C', rootPc: 2, quality: 'm7', enabled: false, color: '#c084fc' },
  ]);
  const [arpShapeSystem, setArpShapeSystem] = useState<ShapeSystemId>('caged');
  const [arpShapePos, setArpShapePos] = useState<number>(3); // Forma E
  const [arpOctaveShift, setArpOctaveShift] = useState<boolean>(false);
  const [arpShowParent, setArpShowParent] = useState<boolean>(true);
  const [arpShowArrows, setArpShowArrows] = useState<boolean>(true);
  const [arpLoop, setArpLoop] = useState<boolean>(false);

  // ---- Mode 3: Compatible Chords & Reverse Finder State ----
  const [selectedDegIdx, setSelectedDegIdx] = useState<number>(0);
  const [chordTypeLevel, setChordTypeLevel] = useState<'tetrad' | 'triad'>('tetrad');
  const [voicingFilter, setVoicingFilter] = useState<'all' | VoicingFamily>('all');
  const [selectedVoicing, setSelectedVoicing] = useState<GuitarVoicing | null>(null);
  const [reversePcs, setReversePcs] = useState<PitchClass[]>([0, 4, 7, 11]);
  const [progInput, setProgInput] = useState<string>('Cmaj7 Am7 Dm7 Fm6 G7');

  // ---- Mode 4: Modal Interchange State ----
  const [miHomeMode, setMiHomeMode] = useState<'major' | 'minor'>('major');
  const [miSelectedChord, setMiSelectedChord] = useState<ModalInterchangeChord | null>(null);
  const [miProgression, setMiProgression] = useState<ModalProgressionChord[]>(() =>
    realizeModalPreset(0, MODAL_PROGRESSION_PRESETS[0])
  );
  const [miPlayingStep, setMiPlayingStep] = useState<number>(-1);
  const [miBpm, setMiBpm] = useState<number>(92);
  const [miLoop, setMiLoop] = useState<boolean>(true);

  const tuning = useMemo(() => getTuning(tuningId), [tuningId]);
  const spelledScale = useMemo(() => spellScale(rootPc, scaleId), [rootPc, scaleId]);
  const harmonyReport = useMemo(() => getCompatibleChordsForScale(rootPc, scaleId), [rootPc, scaleId]);

  // Keep modal interchange progression transposed when tonic changes if using preset
  const miMatrix = useMemo(() => buildModalInterchangeMatrix(rootPc, miHomeMode), [rootPc, miHomeMode]);

  // Default selected borrowed chord (iv m7 in Major, or IV7 in Minor)
  const activeMiChord: ModalInterchangeChord = useMemo(() => {
    if (miSelectedChord && miMatrix.some((r) => r.chords.some((c) => c.id === miSelectedChord.id))) {
      // Re-resolve for updated tonic
      for (const r of miMatrix) {
        const hit = r.chords.find((c) => c.id === miSelectedChord.id);
        if (hit) return hit;
      }
    }
    const targetMode = miHomeMode === 'major' ? 'minor' : 'dorian';
    const row = miMatrix.find((r) => r.modeId === targetMode) ?? miMatrix[0];
    return row.chords[3] ?? row.chords[0];
  }, [miMatrix, miSelectedChord, miHomeMode]);

  // Stop playback cleanly on unmount or mode change
  const stopAudio = () => {
    audioEngine.stopSequence();
    setIsPlaying(false);
    setActiveKeys(new Set());
    setMiPlayingStep(-1);
  };

  useEffect(() => {
    return () => audioEngine.stopSequence();
  }, []);

  // ---- Shape computations ----
  const scalePositions = useMemo(
    () => getShapePositions(scaleShapeSystem, spelledScale.scale.degrees.length, tuning),
    [scaleShapeSystem, spelledScale.scale.degrees.length, tuning]
  );

  const generatedScaleShape = useMemo(
    () =>
      buildFretboardShape({
        rootPc,
        degrees: spelledScale.scale.degrees,
        tuning,
        system: scaleShapeSystem,
        positionIndex: Math.min(scaleShapePos, scalePositions.length - 1),
        octaveShift: scaleOctaveShift,
        isArpeggio: false,
      }),
    [rootPc, spelledScale.scale.degrees, tuning, scaleShapeSystem, scaleShapePos, scalePositions.length, scaleOctaveShift]
  );

  const arpPositions = useMemo(() => {
    const degCount =
      arpShapeSystem === '3nps' || arpShapeSystem === '4nps'
        ? spelledScale.scale.degrees.length
        : CHORD_QUALITIES[arpSlots[0].quality].degrees.length;
    return getShapePositions(arpShapeSystem, degCount, tuning);
  }, [arpShapeSystem, spelledScale.scale.degrees.length, arpSlots, tuning]);

  const arpMix = useMemo(
    () =>
      buildArpeggioMix({
        mode: arpMode,
        slots: arpSlots,
        parentRootPc: rootPc,
        parentScaleId: scaleId,
        showParentScale: arpShowParent,
        shapeSystem: arpShapeSystem,
        shapePos: Math.min(arpShapePos, arpPositions.length - 1),
        octaveShift: arpOctaveShift,
        tuning,
      }),
    [arpMode, arpSlots, rootPc, scaleId, arpShowParent, arpShapeSystem, arpShapePos, arpPositions.length, arpOctaveShift, tuning]
  );

  // Selected diatonic chord in Chords mode
  const activeDiatonicChord: DiatonicChord =
    harmonyReport.chords[Math.min(selectedDegIdx, Math.max(0, harmonyReport.chords.length - 1))] ??
    harmonyReport.chords[0];

  const activeChordQuality: ChordQualityId =
    chordTypeLevel === 'tetrad' ? activeDiatonicChord.tetradQuality : activeDiatonicChord.triadQuality;

  const activeChordVoicings = useMemo(
    () => generateChordVoicings(activeDiatonicChord.rootPc, activeChordQuality, tuning),
    [activeDiatonicChord.rootPc, activeChordQuality, tuning]
  );

  const filteredVoicings = useMemo(
    () =>
      voicingFilter === 'all'
        ? activeChordVoicings
        : activeChordVoicings.filter((v) => v.family === voicingFilter),
    [activeChordVoicings, voicingFilter]
  );

  const inverseScales = useMemo(
    () => getCompatibleScalesForChord(activeDiatonicChord.rootPc, activeChordQuality),
    [activeDiatonicChord.rootPc, activeChordQuality]
  );

  const reverseMatches = useMemo(() => identifyChordFromPitchClasses(reversePcs), [reversePcs]);
  const progAnalysis = useMemo(() => analyzeProgression(progInput), [progInput]);

  // Modal Interchange Delta (either live step during playback OR selected borrowed chord)
  const liveMiTarget =
    miPlayingStep >= 0 && miProgression[miPlayingStep]
      ? {
          rootPc: miProgression[miPlayingStep].rootPc,
          quality: miProgression[miPlayingStep].quality,
          sourceModeId: miProgression[miPlayingStep].sourceModeId,
          symbol: miProgression[miPlayingStep].symbol,
          roman: miProgression[miPlayingStep].roman,
        }
      : {
          rootPc: activeMiChord.rootPc,
          quality: activeMiChord.tetradQuality,
          sourceModeId: activeMiChord.sourceModeId,
          symbol: activeMiChord.tetradSymbol,
          roman: activeMiChord.roman,
        };

  const miDelta = useMemo(
    () => computeModalDelta(rootPc, miHomeMode, liveMiTarget.sourceModeId),
    [rootPc, miHomeMode, liveMiTarget.sourceModeId]
  );

  // =========================================================================
  // BUILD UNIFIED FRETBOARD DOTS, ARROWS & HIGHLIGHT WINDOW FOR ACTIVE MODE!
  // =========================================================================
  const { dots, arrows, highlightWindow } = useMemo((): {
    dots: FretboardDot[];
    arrows: FretboardArrow[];
    highlightWindow: [number, number] | null;
  } => {
    const outDots: FretboardDot[] = [];
    const outArrows: FretboardArrow[] = [];
    let win: [number, number] | null = null;

    // Upgrade 4: Live Chord-Changes Fretboard Trainer overlay!
    // When running, dynamically illuminates 1-3-5-7 of the CURRENT chord + half-step arrows to the NEXT chord!
    if (labMode === 'arpeggios' && liveChordState.current) {
      const curCh = liveChordState.current;
      const curDef = CHORD_QUALITIES[curCh.quality] ?? CHORD_QUALITIES.Maj7;
      const curPcMap = new Map(curDef.degrees.map((d) => [mod12(curCh.rootPc + d.semi), d]));
      const nextPcSet = new Set<number>();
      if (liveChordState.next) {
        const nDef = CHORD_QUALITIES[liveChordState.next.quality] ?? CHORD_QUALITIES.Maj7;
        for (const d of nDef.degrees) {
          // Guide tones (3rd, 7th, root) of NEXT chord for magnetic half-step resolution arrows!
          if (d.semi === 0 || d.semi === 3 || d.semi === 4 || d.semi === 10 || d.semi === 11) {
            nextPcSet.add(mod12(liveChordState.next.rootPc + d.semi));
          }
        }
      }

      for (let s = 0; s < 6; s++) {
        let arrowCountOnString = 0;
        for (let f = 0; f <= maxFret; f++) {
          const midi = getFretMidi(tuning, s, f);
          const pc = mod12(midi);
          const deg = curPcMap.get(pc);
          const scNote = spelledScale.byPc.get(pc);
          if (!deg && !scNote) continue;
          const noteName = scNote?.name ?? spellPitchClass(pc, spelledScale.rootSpec.preferFlats);

          if (deg) {
            const role: FretDotRole =
              deg.semi === 0 ? 'root' : deg.semi === 3 || deg.semi === 4 ? 'third' : deg.semi === 7 ? 'fifth' : 'seventh';
            outDots.push({
              s,
              f,
              label: displayMode === 'intervals' ? deg.label : noteName,
              role,
              pulse: liveChordState.playing && deg.semi === 0,
              tooltip: `${noteName} (${deg.label}) — Alvo de ${formatChordSymbol(curCh.rootPc, curCh.quality)}`,
            });

            // Half-step voice-leading arrow toward next chord's guide tone!
            if (arrowCountOnString < 1 && f >= 3 && f <= 15 && !nextPcSet.has(pc)) {
              if (f > 0 && nextPcSet.has(mod12(pc - 1))) {
                outArrows.push({ s, fromFret: f, toFret: f - 1, color: '#2dd4bf' });
                arrowCountOnString++;
              } else if (f < maxFret && nextPcSet.has(mod12(pc + 1))) {
                outArrows.push({ s, fromFret: f, toFret: f + 1, color: '#2dd4bf' });
                arrowCountOnString++;
              }
            }
          } else if (scNote && arpShowParent) {
            outDots.push({
              s,
              f,
              label: scNote.name,
              role: 'ghost',
              dimmed: true,
              tooltip: `${scNote.name} — Escala pai`,
            });
          }
        }
      }
      return { dots: outDots, arrows: outArrows, highlightWindow: win };
    }

    if (labMode === 'scales' || labMode === 'circle' || labMode === 'theory') {
      const shapeMap = new Map(generatedScaleShape.notes.map((n) => [`${n.s}_${n.f}`, n]));
      if (scaleShapeSystem !== 'full' && scaleShapeSystem !== 'unitar') {
        win = generatedScaleShape.windowBounds;
      }

      // Optional live chord-tone pulse overlay from active Backing Track chord!
      const liveChordPcSet = new Set<number>();
      let liveChordRootPc = -1;
      if (pulseChordOnNeck && liveTrackChord.current) {
        const cr = mod12(liveTrackChord.current.root_pc);
        liveChordRootPc = cr;
        const ivs =
          liveTrackChord.current.quality === 'm'
            ? [0, 3, 7]
            : liveTrackChord.current.quality === '5'
            ? [0, 7]
            : [0, 4, 7];
        for (const iv of ivs) liveChordPcSet.add(mod12(cr + iv));
      }

      for (let s = 0; s < 6; s++) {
        for (let f = 0; f <= maxFret; f++) {
          const midi = getFretMidi(tuning, s, f);
          const pc = mod12(midi);
          const noteInfo = spelledScale.byPc.get(pc);
          const isLiveChordTone = liveChordPcSet.has(pc);
          if (!noteInfo && !isLiveChordTone) continue;

          const shapeNote = shapeMap.get(`${s}_${f}`);
          const inShape = scaleShapeSystem === 'full' || Boolean(shapeNote);
          if (!inShape && !showGhostScale) continue;

          let role: FretDotRole = 'scale';
          if (noteInfo) {
            if (noteInfo.isRoot) role = 'root';
            else if (noteInfo.isCharacteristic) role = 'characteristic';
            else if (noteInfo.degree.semi === 3 || noteInfo.degree.semi === 4) role = 'third';
            else if (noteInfo.degree.semi === 7) role = 'fifth';
            else if (noteInfo.degree.semi === 10 || noteInfo.degree.semi === 11) role = 'seventh';
          } else if (isLiveChordTone) {
            role = pc === liveChordRootPc ? 'modalAdded' : 'active';
          }

          const noteLabel = noteInfo
            ? displayMode === 'intervals'
              ? noteInfo.degree.label
              : displayMode === 'fingers' && shapeNote?.finger
              ? String(shapeNote.finger)
              : noteInfo.name
            : spellPitchClass(pc, spelledScale.rootSpec.preferFlats);

          outDots.push({
            s,
            f,
            label: noteLabel,
            role: inShape ? role : 'ghost',
            dimmed: !inShape,
            pulse: inShape && isLiveChordTone,
            tooltip: `${noteInfo?.name ?? noteLabel}${noteInfo ? ` (${noteInfo.degree.label})` : ''}${
              isLiveChordTone && liveTrackChord.current ? ` ★ NOTA DO ACORDE ATUAL (${liveTrackChord.current.chord})` : ''
            }${noteInfo?.isCharacteristic ? ' ★ NOTA CARACTERÍSTICA DO MODO' : ''}${
              shapeNote?.finger ? ` • Dedo ${shapeNote.finger}` : ''
            } • Corda ${s + 1}, Casa ${f}`,
          });
        }
      }
      return { dots: outDots, arrows: outArrows, highlightWindow: win };
    }

    if (labMode === 'arpeggios') {
      if (arpShapeSystem !== 'full' && arpShapeSystem !== 'unitar') {
        win = arpMix.windowBounds;
      }
      for (const n of arpMix.nodes) {
        if (n.f > maxFret) continue;
        const isArp = n.memberships.length > 0;
        let role: FretDotRole = 'ghost';
        if (isArp) {
          if (n.isPivot) role = 'pivot';
          else if (n.memberships[0] === 'A') role = 'slotA';
          else if (n.memberships[0] === 'B') role = 'slotB';
          else role = 'slotC';
        }
        const primaryDeg = n.degreesBySlot[n.memberships[0]] ?? spelledScale.byPc.get(n.pc)?.degree;
        const label = displayMode === 'intervals' && primaryDeg ? primaryDeg.label : n.noteName;
        const slotDesc = isArp
          ? n.isPivot
            ? `PIVÔ COMUM (${n.memberships.join(' ∩ ')})`
            : `Arpejo ${n.memberships[0]} (${primaryDeg?.label ?? ''})`
          : `Escala pai (${spelledScale.scale.shortName})`;

        outDots.push({
          s: n.s,
          f: n.f,
          label,
          role: n.inActiveShape ? role : isArp ? role : 'ghost',
          dimmed: !n.inActiveShape,
          tooltip: `${n.noteName} • ${slotDesc} • Corda ${n.s + 1}, Casa ${n.f}`,
        });
      }

      if (arpShowArrows && arpMode === 'mix') {
        for (const lk of arpMix.voiceLeadingLinks) {
          if (Math.abs(lk.semitones) === 1 && lk.exampleMove) {
            outArrows.push({
              s: lk.exampleMove.s,
              fromFret: lk.exampleMove.fromFret,
              toFret: lk.exampleMove.toFret,
              color: '#10b981',
            });
          }
        }
      }
      return { dots: outDots, arrows: outArrows, highlightWindow: win };
    }

    if (labMode === 'chords') {
      const chordDef = CHORD_QUALITIES[activeChordQuality];
      const chordPcDeg = new Map(chordDef.degrees.map((d) => [mod12(activeDiatonicChord.rootPc + d.semi), d]));
      const voicingKeys = new Set<string>();
      if (selectedVoicing) {
        selectedVoicing.frets.forEach((fr, lowIdx) => {
          if (fr >= 0) voicingKeys.add(`${5 - lowIdx}_${fr}`);
        });
        win = [Math.max(0, selectedVoicing.minFret - 1), Math.min(maxFret, selectedVoicing.maxFret + 1)];
      }

      for (let s = 0; s < 6; s++) {
        for (let f = 0; f <= maxFret; f++) {
          const midi = getFretMidi(tuning, s, f);
          const pc = mod12(midi);
          const chDeg = chordPcDeg.get(pc);
          const scNote = spelledScale.byPc.get(pc);
          const inVoicing = voicingKeys.has(`${s}_${f}`);

          if (!chDeg && !scNote) continue;
          const noteName = scNote?.name ?? spellPitchClass(pc, spelledScale.rootSpec.preferFlats);
          const label = displayMode === 'intervals' && chDeg ? chDeg.label : noteName;

          if (inVoicing) {
            outDots.push({
              s,
              f,
              label,
              role: chDeg?.semi === 0 ? 'root' : 'fifth',
              pulse: true,
              tooltip: `${noteName} (${chDeg?.label ?? ''}) — Voicing Selecionado`,
            });
          } else if (chDeg) {
            outDots.push({
              s,
              f,
              label,
              role: chDeg.semi === 0 ? 'root' : chDeg.semi === 3 || chDeg.semi === 4 ? 'third' : chDeg.semi === 7 ? 'fifth' : 'seventh',
              dimmed: Boolean(selectedVoicing),
              tooltip: `${noteName} (${chDeg.label}) — Nota do Acorde ${activeDiatonicChord.tetradSymbol}`,
            });
          } else if (scNote) {
            outDots.push({
              s,
              f,
              label: scNote.name,
              role: 'ghost',
              dimmed: Boolean(selectedVoicing),
              tooltip: `${scNote.name} — Nota da escala ${spelledScale.scale.shortName}`,
            });
          }
        }
      }
      return { dots: outDots, arrows: outArrows, highlightWindow: win };
    }

    // Mode 4: Modal Interchange!
    // Shows: Borrowed chord arpeggio (Amber/Blue) + Source Mode scale + PULSING ROSE/PINK for the exact notes that CHANGED from home mode!
    const srcSpelled = spellScale(rootPc, liveMiTarget.sourceModeId);
    const addedSet = new Set(miDelta.addedPcs);
    const chDef = CHORD_QUALITIES[liveMiTarget.quality];
    const chPcMap = new Map(chDef.degrees.map((d) => [mod12(liveMiTarget.rootPc + d.semi), d]));

    for (let s = 0; s < 6; s++) {
      for (let f = 0; f <= maxFret; f++) {
        const midi = getFretMidi(tuning, s, f);
        const pc = mod12(midi);
        const scNote = srcSpelled.byPc.get(pc);
        const chDeg = chPcMap.get(pc);
        if (!scNote && !chDeg) continue;

        const isAdded = addedSet.has(pc);
        const isChordTone = Boolean(chDeg);
        let role: FretDotRole = 'ghost';
        if (isAdded) role = 'modalAdded';
        else if (chDeg?.semi === 0) role = 'root';
        else if (isChordTone) role = 'slotB';

        const noteName = scNote?.name ?? spellPitchClass(pc, srcSpelled.rootSpec.preferFlats);
        const label = displayMode === 'intervals' && scNote ? scNote.degree.label : noteName;

        outDots.push({
          s,
          f,
          label,
          role,
          pulse: isAdded && isChordTone,
          tooltip: `${noteName}${isAdded ? ' ★ NOTA ALTERADA DO EMPRÉSTIMO MODAL!' : ''}${
            isChordTone ? ` • Nota do acorde ${liveMiTarget.symbol}` : ` • Escala ${srcSpelled.scale.shortName}`
          }`,
        });
      }
    }
    return { dots: outDots, arrows: outArrows, highlightWindow: null };
  }, [
    labMode,
    generatedScaleShape,
    scaleShapeSystem,
    maxFret,
    tuning,
    spelledScale,
    showGhostScale,
    displayMode,
    arpShapeSystem,
    arpMix,
    arpShowArrows,
    arpMode,
    activeChordQuality,
    activeDiatonicChord,
    selectedVoicing,
    rootPc,
    liveMiTarget,
    miDelta,
    liveChordState,
    arpShowParent,
    pulseChordOnNeck,
    liveTrackChord.current,
  ]);

  // =========================================================================
  // PLAYBACK & EXPORT HANDLERS
  // =========================================================================
  const playCurrentScaleShape = () => {
    stopAudio();
    const shapeNotes =
      scaleShapeSystem === 'full'
        ? buildFretboardShape({
            rootPc,
            degrees: spelledScale.scale.degrees,
            tuning,
            system: 'caged',
            positionIndex: 3,
          }).notes
        : generatedScaleShape.notes;
    if (!shapeNotes.length) return;
    const seq = [...shapeNotes, ...[...shapeNotes].reverse().slice(1)];
    setIsPlaying(true);
    audioEngine.playNoteList(
      seq,
      playBpm,
      (idx) => {
        const n = seq[idx];
        if (n) setActiveKeys(new Set([`${n.s}_${n.f}`]));
      },
      () => {
        setIsPlaying(false);
        setActiveKeys(new Set());
      }
    );
  };

  const sendScaleToTabStudio = () => {
    const shapeNotes =
      scaleShapeSystem === 'full'
        ? buildFretboardShape({
            rootPc,
            degrees: spelledScale.scale.degrees,
            tuning,
            system: '3nps',
            positionIndex: 0,
          }).notes
        : generatedScaleShape.notes;
    const seq = [...shapeNotes, ...[...shapeNotes].reverse().slice(1)];
    const beats: StudyBeat[] = seq.map((n, idx) => ({
      dur: '8',
      tech: idx % 2 === 0 ? '↓' : '↑',
      notes: [{ s: n.s + 1, f: n.f }],
    }));
    onSendToStudio({
      title: `${spelledScale.rootSpec.name} ${spelledScale.scale.shortName} — ${generatedScaleShape.label}`,
      bpm: playBpm,
      rootPc,
      beats,
      tuningMidis: tuning.midi,
    });
  };

  const playArpeggioStudy = () => {
    stopAudio();
    const study = buildArpeggioStudyBeats(arpMix);
    if (!study.beats.length) return;
    setIsPlaying(true);
    const run = () => {
      audioEngine.playBeats(
        study.beats,
        playBpm,
        0,
        tuning.midi,
        (idx) => {
          const b = study.beats[idx];
          if (b?.notes?.length) {
            setActiveKeys(new Set(b.notes.map((n) => `${n.s - 1}_${n.f}`)));
          }
        },
        () => {
          if (arpLoop) run();
          else {
            setIsPlaying(false);
            setActiveKeys(new Set());
          }
        }
      );
    };
    run();
  };

  const sendArpToTabStudio = () => {
    const study = buildArpeggioStudyBeats(arpMix);
    onSendToStudio({
      title: study.title,
      bpm: playBpm,
      rootPc: arpSlots[0].rootPc,
      beats: study.beats,
      tuningMidis: tuning.midi,
    });
  };

  const sendChordToTabStudio = () => {
    const v = selectedVoicing ?? activeChordVoicings[0];
    if (!v) return;
    const chordNotes = v.frets
      .map((f: number | null, lowIdx: number) => (f !== null ? { s: 6 - lowIdx, f } : null))
      .filter((x): x is { s: number; f: number } => x !== null);
    if (!chordNotes.length) return;
    const arpBeats: StudyBeat[] = [
      ...chordNotes.map((n) => ({ dur: '8' as const, tech: '↓', notes: [n] })),
      { dur: '2' as const, tech: '', notes: chordNotes },
    ];
    onSendToStudio({
      title: `Acorde ${v.label} (Arpejado + Cheio)`,
      bpm: playBpm,
      rootPc: activeDiatonicChord.rootPc,
      beats: arpBeats,
      tuningMidis: tuning.midi,
    });
    onNotify(`Voicing ${v.label} enviado para o Estúdio TAB / GP8!`);
  };

  const assignDiatonicToArpSlot = (slotIdx: 0 | 1 | 2, dc: DiatonicChord) => {
    setArpSlots((prev) =>
      prev.map((s, i) =>
        i === slotIdx ? { ...s, rootPc: dc.rootPc, quality: dc.tetradQuality, enabled: true } : s
      )
    );
    if (slotIdx > 0) setArpMode('mix');
  };

  const applyMixPreset = (presetId: string) => {
    const p = ARPEGGIO_MIX_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    setArpMode('mix');
    setArpSlots([
      { id: 'A', rootPc: mod12(rootPc + p.slots[0].offset), quality: p.slots[0].quality, enabled: true, color: '#f59e0b' },
      {
        id: 'B',
        rootPc: mod12(rootPc + (p.slots[1]?.offset ?? 7)),
        quality: p.slots[1]?.quality ?? '7',
        enabled: true,
        color: '#38bdf8',
      },
      {
        id: 'C',
        rootPc: mod12(rootPc + (p.slots[2]?.offset ?? 0)),
        quality: p.slots[2]?.quality ?? 'Maj7',
        enabled: Boolean(p.slots[2]),
        color: '#c084fc',
      },
    ]);
    onNotify(`Preset aplicado: ${p.label}`);
  };

  const playBorrowedCadence = (chord: ModalInterchangeChord) => {
    stopAudio();
    setMiSelectedChord(chord);
    const cad = buildBorrowedContextCadence(rootPc, miHomeMode, chord);
    setMiProgression(cad);
    setIsPlaying(true);
    audioEngine.playChordProgression(
      cad,
      miBpm,
      2,
      false,
      (idx) => setMiPlayingStep(idx),
      () => {
        setIsPlaying(false);
        setMiPlayingStep(-1);
      }
    );
  };

  const playModalProgressionLoop = () => {
    if (!miProgression.length) return;
    stopAudio();
    setIsPlaying(true);
    audioEngine.playChordProgression(
      miProgression,
      miBpm,
      4,
      miLoop,
      (idx) => setMiPlayingStep(idx),
      () => {
        setIsPlaying(false);
        setMiPlayingStep(-1);
      }
    );
  };

  const saveModalProgression = async () => {
    const title = `${spelledScale.rootSpec.name} (${miHomeMode === 'major' ? 'Maior' : 'Menor'}): ${miProgression
      .map((c) => c.symbol)
      .join(' – ')}`;
    const res = await apiClient.saveProgression({
      title,
      tonic_pc: rootPc,
      home_mode: miHomeMode,
      chords_json: JSON.stringify(miProgression),
    });
    if (res?.ok) onNotify('Progressão modal salva no banco local!');
    else {
      localStorage.setItem('gap_last_modal_prog', JSON.stringify({ title, chords: miProgression }));
      onNotify('Progressão salva localmente no navegador!');
    }
  };

  // Group scales cleanly by family for the dropdown
  const groupedScales = useMemo(() => {
    return SCALE_CATEGORIES.map((cat) => ({
      cat,
      items: SCALE_LIST.filter((s) => s.category === cat.id),
    }));
  }, []);

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: '10px 14px', gap: 10 }}>
      {/* ================================================================= */}
      {/* 1. UNIFIED FRETBOARD HERO CARD (ALWAYS PINNED AT TOP OF PILLAR 2) */}
      {/* ================================================================= */}
      <div className="card" style={{ flexShrink: 0, padding: '10px 14px' }}>
        {/* Global Music Controls Bar */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 12,
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', flex: 1 }}>
            <select
              className="select mono"
              value={rootPc}
              onChange={(e) => {
                const next = Number(e.target.value) as PitchClass;
                setRootPc(next);
                setSelectedVoicing(null);
              }}
              aria-label="Tônica"
            >
              {PT_NOTE_LABELS.map((lbl, i) => (
                <option key={i} value={i}>
                  Tom: {lbl}
                </option>
              ))}
            </select>

            <select
              className="select"
              style={{ minWidth: 250, flex: '1 1 240px', maxWidth: 380 }}
              value={scaleId}
              onChange={(e) => {
                setScaleId(e.target.value);
                setSelectedDegIdx(0);
                setSelectedVoicing(null);
              }}
              aria-label="Escala ou Modo"
            >
              {groupedScales.map(({ cat, items }) => (
                <optgroup key={cat.id} label={cat.label}>
                  {items.map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {sc.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>

            <select
              className="select"
              value={tuningId}
              onChange={(e) => {
                setTuningId(e.target.value as TuningId);
                setSelectedVoicing(null);
              }}
              aria-label="Afinação"
            >
              {TUNING_LIST.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <div style={{ display: 'inline-flex', background: 'var(--bg-subtle)', borderRadius: 9, padding: 2, border: '1px solid var(--border)' }}>
              {([
                ['notes', 'Notas'],
                ['intervals', 'Intervalos'],
                ['fingers', 'Dedos'],
              ] as const).map(([m, lbl]) => (
                <button
                  key={m}
                  className={`btn btn-sm ${displayMode === m ? 'btn-primary' : ''}`}
                  style={{ border: 'none', padding: '4px 9px' }}
                  onClick={() => setDisplayMode(m)}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <select
              className="select mono"
              value={maxFret}
              onChange={(e) => setMaxFret(Number(e.target.value))}
              title="Extensão de casas visíveis"
            >
              <option value={15}>15 casas</option>
              <option value={22}>22 casas</option>
              <option value={24}>24 casas</option>
            </select>

            <button
              className={`btn btn-sm ${leftHanded ? 'btn-blue' : ''}`}
              onClick={() => setLeftHanded((v) => !v)}
              title="Inverter para Canhoto"
            >
              <FlipHorizontal size={14} /> {leftHanded ? 'Canhoto' : 'Destro'}
            </button>

            {isPlaying && (
              <button className="btn btn-sm btn-rose" onClick={stopAudio}>
                <Square size={13} /> Parar
              </button>
            )}
          </div>
        </div>

        {/* Context Banner above the Neck */}
        <div
          className="card-subtle"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            marginBottom: 10,
            padding: '9px 12px',
          }}
        >
          <div style={{ minWidth: 0 }}>
            {labMode === 'scales' || labMode === 'circle' || labMode === 'theory' ? (
              <>
                <div style={{ fontSize: 13.5, fontWeight: 800 }}>
                  {spelledScale.rootSpec.ptName} — {spelledScale.scale.name}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                  Notas:{' '}
                  <strong className="mono" style={{ color: 'var(--accent)' }}>
                    {spelledScale.notes.map((n) => n.name).join(' – ')}
                  </strong>{' '}
                  • Fórmula: <code className="mono">{spelledScale.scale.formula}</code> • {spelledScale.scale.parentInfo}
                </div>
              </>
            ) : labMode === 'arpeggios' ? (
              <>
                <div style={{ fontSize: 13.5, fontWeight: 800 }}>
                  {arpMode === 'solo'
                    ? `Arpejo Solo: ${formatChordSymbol(arpSlots[0].rootPc, arpSlots[0].quality)} (${CHORD_QUALITIES[arpSlots[0].quality].name})`
                    : `Arpejos Mixados: ${arpMix.activeSlots
                        .map((s) => formatChordSymbol(s.rootPc, s.quality))
                        .join(' + ')}`}
                  <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}> • {arpMix.primaryShape.label}</span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                  {arpMode === 'mix'
                    ? `Pivôs comuns (verde): ${arpMix.pivotNoteNames.length ? arpMix.pivotNoteNames.join(', ') : 'nenhum'} • Resoluções de ½ tom: ${
                        arpMix.voiceLeadingLinks.filter((l) => Math.abs(l.semitones) === 1).length
                      }`
                    : `Fórmula: ${CHORD_QUALITIES[arpSlots[0].quality].formula} • Escala pai ao fundo: ${spelledScale.rootSpec.name} ${spelledScale.scale.shortName}`}
                </div>
              </>
            ) : labMode === 'chords' ? (
              <>
                <div style={{ fontSize: 13.5, fontWeight: 800 }}>
                  Acordes Compatíveis com {spelledScale.rootSpec.name} {spelledScale.scale.shortName} — Foco:{' '}
                  <span style={{ color: 'var(--accent)' }}>
                    {activeDiatonicChord.roman}{' '}
                    {chordTypeLevel === 'tetrad' ? activeDiatonicChord.tetradSymbol : activeDiatonicChord.triadSymbol}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                  {selectedVoicing
                    ? `Voicing projetado no braço: ${selectedVoicing.label} (clique em outro diagrama ou limpe para ver o acorde no braço inteiro)`
                    : 'Clique em qualquer diagrama de voicing abaixo para ouvir e destacar as casas exatas no braço.'}
                </div>
              </>
            ) : (
              <>
                <div style={{ fontSize: 13.5, fontWeight: 800 }}>
                  Empréstimo Modal em {spelledScale.rootSpec.ptName} ({miHomeMode === 'major' ? 'Base Maior' : 'Base Menor'}) — Projetando:{' '}
                  <span style={{ color: 'var(--rose)' }}>
                    {liveMiTarget.roman} ({liveMiTarget.symbol})
                  </span>{' '}
                  <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>
                    via {getScale(liveMiTarget.sourceModeId).shortName}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                  Notas que mudam no braço (pulsando em rosa):{' '}
                  <strong className="mono" style={{ color: 'var(--rose)' }}>
                    {miDelta.addedNoteNames.length ? miDelta.addedNoteNames.join(' • ') : 'Nenhuma (acorde diatônico do modo base)'}
                  </strong>
                </div>
              </>
            )}
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {/* LIVE [ANT — ATUAL — PRÓX] CHORD & NOTES HUD (RIGHT ABOVE THE NECK!) */}
            {liveTrackChord.current ? (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '5px 8px',
                  borderRadius: 11,
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-strong)',
                }}
                aria-label="Notas e Acordes ao Vivo: Anterior, Atual e Próximo"
              >
                <div style={{ textAlign: 'center', minWidth: 54, opacity: 0.65 }}>
                  <div style={{ fontSize: 8.5, fontWeight: 800, color: 'var(--text-muted)', letterSpacing: '0.05em' }}>ANT</div>
                  <div className="mono" style={{ fontSize: 12.5, fontWeight: 800 }}>
                    {liveTrackChord.prev ? liveTrackChord.prev.chord : '—'}
                  </div>
                  <div className="mono" style={{ fontSize: 8.5, color: 'var(--text-muted)' }}>
                    {liveTrackChord.prev ? liveTrackChord.prev.notes.join('·') : ''}
                  </div>
                </div>

                <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>→</div>

                <div
                  style={{
                    textAlign: 'center',
                    minWidth: 96,
                    padding: '3px 9px',
                    borderRadius: 8,
                    background: 'color-mix(in srgb, var(--accent) 16%, var(--bg-subtle))',
                    border: '1px solid var(--accent)',
                  }}
                >
                  <div className="mono" style={{ fontSize: 8.5, fontWeight: 800, color: 'var(--accent)', letterSpacing: '0.05em' }}>
                    ATUAL • {liveTrackChord.current.roman}
                  </div>
                  <div className="mono" style={{ fontSize: 16, fontWeight: 900, lineHeight: 1.1 }}>
                    {liveTrackChord.current.chord}
                  </div>
                  <div className="mono" style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--emerald)' }}>
                    {liveTrackChord.current.notes.join(' · ')}
                  </div>
                  <div style={{ height: 3, background: 'rgba(255,255,255,0.12)', borderRadius: 99, marginTop: 3, overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${Math.round(liveTrackChord.progress * 100)}%`, background: 'var(--accent)' }} />
                  </div>
                </div>

                <div style={{ color: 'var(--emerald)', fontSize: 11, fontWeight: 800 }}>→</div>

                <div style={{ textAlign: 'center', minWidth: 56 }}>
                  <div style={{ fontSize: 8.5, fontWeight: 800, color: 'var(--emerald)', letterSpacing: '0.05em' }}>PRÓX</div>
                  <div className="mono" style={{ fontSize: 12.5, fontWeight: 800 }}>
                    {liveTrackChord.next ? liveTrackChord.next.chord : '—'}
                  </div>
                  <div className="mono" style={{ fontSize: 8.5, color: 'var(--text-muted)' }}>
                    {liveTrackChord.next ? liveTrackChord.next.notes.join('·') : ''}
                  </div>
                </div>

                <button
                  type="button"
                  className={`btn btn-sm ${pulseChordOnNeck ? 'btn-emerald' : ''}`}
                  style={{ padding: '4px 7px', fontSize: 10.5 }}
                  onClick={() => setPulseChordOnNeck(!pulseChordOnNeck)}
                  title="Pulsar no braço de 24 casas as notas (1-3-5) do acorde atual enquanto a música toca"
                >
                  ★ Braço
                </button>
              </div>
            ) : persistent?.bt.track && !persistent.bt.track.is_drum_loop ? (
              <button
                className="btn btn-sm btn-blue"
                disabled={persistent.bt.analyzing}
                onClick={() => persistent.bt.analyzeCurrentTrack(true)}
                title="Analisar a faixa para exibir acordes Anterior → Atual → Próximo em tempo real"
              >
                <Sparkles size={13} /> {persistent.bt.analyzing ? 'Analisando Acordes...' : 'Detectar Acordes [Ant·Atual·Próx]'}
              </button>
            ) : null}

            {labMode === 'scales' && (
              <>
                <button className="btn btn-primary btn-sm" onClick={playCurrentScaleShape}>
                  <Play size={13} /> Ouvir Shape
                </button>
                <button className="btn btn-blue btn-sm" onClick={sendScaleToTabStudio}>
                  <FileMusic size={13} /> Estúdio TAB / GP8
                </button>
              </>
            )}
            {labMode === 'arpeggios' && (
              <>
                <button className="btn btn-primary btn-sm" onClick={playArpeggioStudy}>
                  <Play size={13} /> Ouvir {arpMode === 'solo' ? 'Arpejo' : 'Conexão A→B'}
                </button>
                <button className={`btn btn-sm ${arpLoop ? 'btn-emerald' : ''}`} onClick={() => setArpLoop((v) => !v)}>
                  <Repeat size={13} /> Loop
                </button>
                <button className="btn btn-blue btn-sm" onClick={sendArpToTabStudio}>
                  <FileMusic size={13} /> TAB / GP8
                </button>
              </>
            )}
            {labMode === 'chords' && (
              <>
                <button className="btn btn-blue btn-sm" onClick={sendChordToTabStudio}>
                  <FileMusic size={13} /> Estúdio TAB / GP8
                </button>
                {selectedVoicing && (
                  <button className="btn btn-sm" onClick={() => setSelectedVoicing(null)}>
                    Limpar Filtro de Voicing
                  </button>
                )}
              </>
            )}
            {labMode === 'modal' && (
              <button className="btn btn-primary btn-sm" onClick={playModalProgressionLoop}>
                <Play size={13} /> Tocar Progressão no Braço
              </button>
            )}
          </div>
        </div>

        {/* THE SINGLE UNIFIED SVG FRETBOARD */}
        <InteractiveFretboard
          tuning={tuning}
          dots={usesPanelOverlay && panelOverlay ? panelOverlay.dots : dots}
          arrows={usesPanelOverlay && panelOverlay ? panelOverlay.arrows : arrows}
          maxFret={maxFret}
          highlightWindow={usesPanelOverlay && panelOverlay ? panelOverlay.highlightWindow : highlightWindow}
          activeKeys={activeKeys}
          leftHanded={leftHanded}
          liveMidi={persistent?.liveInputEnabled ? (persistent.livePitch?.midi ?? null) : null}
          liveCents={persistent?.liveInputEnabled ? (persistent.livePitch?.cents ?? null) : null}
          liveDegreeLabel={
            persistent?.liveInputEnabled
              ? computeLiveDegreeLabel(persistent.livePitch?.midi, rootPc)
              : null
          }
        />

        {/* Crisp Dynamic Legend */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 12,
            alignItems: 'center',
            marginTop: 10,
            fontSize: 11.5,
            fontWeight: 700,
          }}
        >
          {labMode === 'arpeggios' ? (
            <>
              <span style={{ color: '#f59e0b' }}>
                ● Arpejo A ({formatChordSymbol(arpSlots[0].rootPc, arpSlots[0].quality)})
              </span>
              {arpMode === 'mix' && arpSlots[1]?.enabled && (
                <span style={{ color: '#38bdf8' }}>
                  ● Arpejo B ({formatChordSymbol(arpSlots[1].rootPc, arpSlots[1].quality)})
                </span>
              )}
              {arpMode === 'mix' && arpSlots[2]?.enabled && (
                <span style={{ color: '#c084fc' }}>
                  ● Arpejo C ({formatChordSymbol(arpSlots[2].rootPc, arpSlots[2].quality)})
                </span>
              )}
              {arpMode === 'mix' && <span style={{ color: '#10b981' }}>● Pivô Comum (A ∩ B)</span>}
              {arpShowParent && <span style={{ color: 'var(--text-muted)' }}>● Escala Pai (passagem)</span>}
            </>
          ) : labMode === 'modal' ? (
            <>
              <span style={{ color: '#f43f5e' }}>● Nota Alterada do Empréstimo Modal (cor do modo!)</span>
              <span style={{ color: '#f59e0b' }}>● Tônica do Acorde ({liveMiTarget.symbol})</span>
              <span style={{ color: '#38bdf8' }}>● Demais notas do Acorde</span>
              <span style={{ color: 'var(--text-muted)' }}>● Escala do Modo de Origem</span>
            </>
          ) : (
            <>
              <span style={{ color: '#f59e0b' }}>● Tônica (1)</span>
              <span style={{ color: '#ec4899' }}>● Nota Característica do Modo</span>
              <span style={{ color: '#10b981' }}>● Terça (3 / b3)</span>
              <span style={{ color: '#38bdf8' }}>● Quinta (5)</span>
              <span style={{ color: '#a855f7' }}>● Sétima (7 / b7)</span>
              <span style={{ color: 'var(--text-muted)' }}>● Clique em qualquer casa para ouvir a nota</span>
            </>
          )}
        </div>
      </div>

      {/* ================================================================= */}
      {/* 2. PILLAR 2 TABS (EXPLORE, 12-KEY TRAINER, CONNECT A->B, HARMONY) */}
      {/* ================================================================= */}
      <div className="mode-tabs" role="tablist" style={{ flexShrink: 0 }}>
        <button
          className={`mode-tab ${isExploreGroup ? 'active' : ''}`}
          onClick={() => {
            stopAudio();
            if (!isExploreGroup) switchLabTab('scales');
          }}
        >
          <Compass size={15} /> Explorar &amp; Campo Harmônico
        </button>
        <button
          className={`mode-tab ${labTab === 'train12' ? 'active' : ''}`}
          onClick={() => {
            stopAudio();
            switchLabTab('train12');
          }}
        >
          <Sparkles size={15} /> Treinar 12 Tons (Braço Inteiro)
        </button>
        <button
          className={`mode-tab ${labTab === 'connect' ? 'active' : ''}`}
          onClick={() => {
            stopAudio();
            switchLabTab('connect');
          }}
        >
          <Shuffle size={15} /> Conectar Escalas (A → B)
        </button>
        <button
          className={`mode-tab ${labTab === 'harmonize' || labTab === 'theory' ? 'active' : ''}`}
          onClick={() => {
            stopAudio();
            switchLabTab('harmonize');
          }}
        >
          <Layers size={15} /> Harmonizar em Qualquer Tom
        </button>
      </div>

      {/* SCROLLABLE LAB WORKAREA BELOW PINNED FRETBOARD */}
      <div className="ws-pane-scroll" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* Sub-mode switcher inside Explorar */}
        {isExploreGroup && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button
              type="button"
              className={`btn btn-sm ${labTab === 'scales' || labTab === 'explore' ? 'btn-primary' : ''}`}
              onClick={() => { stopAudio(); switchLabTab('scales'); }}
            >
              Escalas &amp; Shapes (CAGED / 3-NPS)
            </button>
            <button
              type="button"
              className={`btn btn-sm ${labTab === 'arpeggios' ? 'btn-primary' : ''}`}
              onClick={() => { stopAudio(); switchLabTab('arpeggios'); }}
            >
              Arpejos, Ciclos &amp; Tapping
            </button>
            <button
              type="button"
              className={`btn btn-sm ${labTab === 'harmony' && harmonyMode === 'chords' ? 'btn-primary' : ''}`}
              onClick={() => { stopAudio(); switchLabTab('harmony'); switchHarmonyMode('chords'); }}
            >
              Campo Harmônico &amp; Voicings
            </button>
            <button
              type="button"
              className={`btn btn-sm ${labTab === 'harmony' && harmonyMode === 'modal' ? 'btn-primary' : ''}`}
              onClick={() => { stopAudio(); switchLabTab('harmony'); switchHarmonyMode('modal'); }}
            >
              Empréstimo Modal
            </button>
            <button
              type="button"
              className={`btn btn-sm ${labTab === 'harmony' && harmonyMode === 'circle' ? 'btn-primary' : ''}`}
              onClick={() => { stopAudio(); switchLabTab('harmony'); switchHarmonyMode('circle'); }}
            >
              Círculo de Quintas Vivo
            </button>
          </div>
        )}

        {/* Quick-link banner from Harmonizar -> dedicated 4th Tab Teoria Viva */}
        {labTab === 'harmonize' && (
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-sm btn-emerald"
              onClick={() => useStudioStore.getState().openTheory({ rootPc })}
            >
              Estudar Escalas Sobe &amp; Desce + Teoria Viva (4ª Aba) →
            </button>
          </div>
        )}

        {/* NEW PILLAR 2 PANELS */}
        {labTab === 'train12' && (
          <ScaleMastery12KeysPanel
            rootPc={rootPc}
            scaleId={scaleId}
            tuning={tuning}
            onOverlayChange={setPanelOverlay}
            onLaunchEvaluator={onLaunchEvaluator}
            onNotify={onNotify}
          />
        )}

        {labTab === 'connect' && (
          <ScaleConnectionPanel
            rootPc={rootPc}
            tuning={tuning}
            onOverlayChange={setPanelOverlay}
            onNotify={onNotify}
          />
        )}

        {labTab === 'harmonize' && (
          <HarmonizeKeyPanel
            rootPc={rootPc}
            scaleId={scaleId}
            tuning={tuning}
            onChangeRoot={(pc) => setRootPc(pc)}
            onChangeScale={(scId) => setScaleId(scId)}
            onOverlayChange={setPanelOverlay}
          />
        )}

      {/* ================================================================= */}
      {/* 3. ACTIVE PANEL BODY                                              */}
      {/* ================================================================= */}

      {/* ----- PANEL 1: SCALES, MODES & REAL SHAPES ----- */}
      {isExploreGroup && labMode === 'scales' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <div>
                <span className="pill pill-accent">SISTEMAS DE SHAPES ALGORÍTMICOS (TRANSPÕEM EM 12 TONS & 12 AFINAÇÕES)</span>
                <h3 style={{ margin: '6px 0 0', fontSize: 16 }}>
                  {SHAPE_SYSTEMS.find((s) => s.id === scaleShapeSystem)?.label} —{' '}
                  <span style={{ color: 'var(--accent)' }}>{generatedScaleShape.label}</span>
                </h3>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <label style={{ fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                  <input type="checkbox" checked={showGhostScale} onChange={(e) => setShowGhostScale(e.target.checked)} />
                  Escala fantasma ao fundo
                </label>
                {scaleShapeSystem !== 'full' && scaleShapeSystem !== 'unitar' && (
                  <label style={{ fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                    <input type="checkbox" checked={scaleOctaveShift} onChange={(e) => setScaleOctaveShift(e.target.checked)} />
                    Oitava +12
                  </label>
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }} className="mono">
                  <span>BPM:</span>
                  <input
                    type="range"
                    min={60}
                    max={180}
                    value={playBpm}
                    onChange={(e) => setPlayBpm(Number(e.target.value))}
                    style={{ width: 90 }}
                  />
                  <strong>{playBpm}</strong>
                </div>
              </div>
            </div>

            {/* Shape System Buttons */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
              {SHAPE_SYSTEMS.filter((s) => s.forScales).map((sys) => (
                <button
                  key={sys.id}
                  className={`btn btn-sm ${scaleShapeSystem === sys.id ? 'btn-primary' : ''}`}
                  onClick={() => {
                    setScaleShapeSystem(sys.id);
                    setScaleShapePos(0);
                  }}
                >
                  {sys.shortLabel}
                </button>
              ))}
            </div>

            {/* Position Chips */}
            {scalePositions.length > 1 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                {scalePositions.map((pos) => (
                  <button
                    key={pos.index}
                    className={`btn btn-sm mono ${scaleShapePos === pos.index ? 'btn-blue' : ''}`}
                    onClick={() => setScaleShapePos(pos.index)}
                    title={pos.hint}
                  >
                    {pos.label}
                  </button>
                ))}
              </div>
            )}

            <div className="grid-2">
              <div className="card-subtle" style={{ fontSize: 12.5, lineHeight: 1.55 }}>
                <strong style={{ color: 'var(--accent)' }}>DNA da Escala & Aplicação</strong>
                <div style={{ marginTop: 4 }}>{spelledScale.scale.mood}</div>
                <div style={{ marginTop: 6, color: 'var(--text-muted)' }}>
                  Acordes indicados:{' '}
                  <strong className="mono" style={{ color: 'var(--text-main)' }}>
                    {spelledScale.scale.recommendedChords.join(' • ')}
                  </strong>
                </div>
              </div>
              <div className="card-subtle" style={{ fontSize: 12.5, lineHeight: 1.55 }}>
                <strong style={{ color: 'var(--blue)' }}>Dica do Shape Atual</strong>
                <div style={{ marginTop: 4, color: 'var(--text-muted)' }}>
                  {SHAPE_SYSTEMS.find((s) => s.id === scaleShapeSystem)?.desc}
                </div>
                <div className="mono" style={{ marginTop: 6, fontSize: 11.5, color: 'var(--emerald)' }}>
                  Casas do shape: {generatedScaleShape.minFret}ª até {generatedScaleShape.maxFret}ª • {generatedScaleShape.notes.length} notas mapeadas
                </div>
              </div>
            </div>
          </div>

          {/* Dynamic Harmonic Field Preview for the ACTIVE Scale/Mode */}
          <div className="card">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <div>
                <span className="pill pill-emerald">ACORDES COMPATÍVEIS COM {spelledScale.rootSpec.name} {spelledScale.scale.shortName.toUpperCase()}</span>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                  Clique para ouvir o acorde • Use o botão direito para ver todos os voicings ou mixar arpejos.
                </div>
              </div>
              <button className="btn btn-sm btn-blue" onClick={() => { switchLabTab('harmony'); switchHarmonyMode('chords'); }}>
                Ver Todos os Voicings & Tensões <ArrowRight size={13} />
              </button>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
              {harmonyReport.chords.map((ch) => (
                <button
                  key={`${ch.degreeIndex}_${ch.tetradSymbol}`}
                  className={`btn btn-sm ${ch.isCharacteristic ? 'btn-blue' : ''}`}
                  onClick={() => audioEngine.playChord(ch.midisTetrad, false)}
                  title={`${ch.functionLabel}${ch.isCharacteristic ? ' • Acorde Característico do Modo!' : ''}`}
                >
                  <strong style={{ color: 'var(--accent)' }}>{ch.roman}</strong>
                  <span className="mono">{ch.tetradSymbol}</span>
                  {ch.isCharacteristic && <span style={{ color: 'var(--pink)', fontSize: 10 }}>★</span>}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ----- PANEL 2: ARPEGGIOS (CLEAN 3-MODE SWITCHER: MIX / CYCLES / EXTREME TAPPING) ----- */}
      {labMode === 'arpeggios' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button type="button" className={`btn btn-sm ${arpSubMode === 'mix' ? 'btn-primary' : ''}`} onClick={() => switchArpSubMode('mix')}>
              Arpejos Solo &amp; Mixados (Sobre Shapes)
            </button>
            <button type="button" className={`btn btn-sm ${arpSubMode === 'cycles' ? 'btn-primary' : ''}`} onClick={() => switchArpSubMode('cycles')}>
              Ciclos Simétricos (b3rds, M3rds, 2M, 4J)
            </button>
            <button type="button" className={`btn btn-sm ${arpSubMode === 'extreme' ? 'btn-primary' : ''}`} onClick={() => switchArpSubMode('extreme')}>
              String Skipping &amp; Tapping 2 Mãos
            </button>
          </div>

          {arpSubMode === 'cycles' && (
            <ArpeggioCyclesPanel
              rootPc={rootPc}
              onChangeRootPc={(pc) => setRootPc(pc)}
              tuning={tuning}
              initialMovement={initialCycleMovement}
              initialQuality={initialCycleQuality}
              initialStep={initialCycleStep}
              onSendToStudio={onSendToStudio}
              onLaunchEvaluator={onLaunchEvaluator}
              onNotify={onNotify}
            />
          )}

          {arpSubMode === 'extreme' && (
            <ExtremeArpTappingPanel
              rootPc={rootPc}
              tuning={tuning}
              onSendToStudio={onSendToStudio}
              onLaunchEvaluator={onLaunchEvaluator}
              onNotify={onNotify}
            />
          )}

          {arpSubMode === 'mix' && (
          <div className="card">
            {/* Solo vs Mix Toggle + Shape System Bar */}
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ display: 'inline-flex', background: 'var(--bg-subtle)', padding: 3, borderRadius: 10, border: '1px solid var(--border)' }}>
                  <button
                    className={`btn btn-sm ${arpMode === 'solo' ? 'btn-primary' : ''}`}
                    style={{ border: 'none' }}
                    onClick={() => setArpMode('solo')}
                  >
                    Arpejo Solo
                  </button>
                  <button
                    className={`btn btn-sm ${arpMode === 'mix' ? 'btn-primary' : ''}`}
                    style={{ border: 'none' }}
                    onClick={() => setArpMode('mix')}
                  >
                    Arpejos Mixados (2–3)
                  </button>
                </div>

                <label style={{ fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                  <input type="checkbox" checked={arpShowParent} onChange={(e) => setArpShowParent(e.target.checked)} />
                  Escala Pai ({spelledScale.scale.shortName}) ao fundo
                </label>

                {arpMode === 'mix' && (
                  <label style={{ fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                    <input type="checkbox" checked={arpShowArrows} onChange={(e) => setArpShowArrows(e.target.checked)} />
                    Setas de ½ tom no braço
                  </label>
                )}

                <label style={{ fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                  <input type="checkbox" checked={arpOctaveShift} onChange={(e) => setArpOctaveShift(e.target.checked)} />
                  Oitava +12
                </label>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }} className="mono">
                <span>BPM:</span>
                <input
                  type="range"
                  min={60}
                  max={180}
                  value={playBpm}
                  onChange={(e) => setPlayBpm(Number(e.target.value))}
                  style={{ width: 90 }}
                />
                <strong>{playBpm}</strong>
              </div>
            </div>

            {/* Shape System Selector for Arpeggios (CAGED, 3-NPS, Sweep 3, Sweep 5, Boxes, Unitar, Diagonal, Skip!) */}
            <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-muted)', marginBottom: 6 }}>
              SHAPE / REGIÃO DO BRAÇO ONDE O(S) ARPEJO(S) APARECEM:
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
              {SHAPE_SYSTEMS.filter((s) => s.forArpeggios || s.id === '3nps' || s.id === '4nps').map((sys) => (
                <button
                  key={sys.id}
                  className={`btn btn-sm ${arpShapeSystem === sys.id ? 'btn-primary' : ''}`}
                  onClick={() => {
                    setArpShapeSystem(sys.id);
                    setArpShapePos(0);
                  }}
                >
                  {sys.shortLabel}
                </button>
              ))}
            </div>

            {arpPositions.length > 1 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 14 }}>
                {arpPositions.map((pos) => (
                  <button
                    key={pos.index}
                    className={`btn btn-sm mono ${arpShapePos === pos.index ? 'btn-blue' : ''}`}
                    onClick={() => setArpShapePos(pos.index)}
                    title={pos.hint}
                  >
                    {pos.shortLabel}
                  </button>
                ))}
              </div>
            )}

            {/* Dynamic Diatonic Shortcuts from the ACTIVE Mode! */}
            <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-muted)', marginBottom: 6 }}>
              ATALHOS DIATÔNICOS DE {spelledScale.rootSpec.name} {spelledScale.scale.shortName.toUpperCase()} (CLIQUE EM A, B OU C):
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
              {arpMix.diatonicShortcuts.map((dc) => (
                <div
                  key={`${dc.degreeIndex}_${dc.tetradSymbol}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '4px 7px',
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border)',
                    borderRadius: 9,
                  }}
                >
                  <span style={{ fontSize: 11.5, fontWeight: 800 }}>
                    <span style={{ color: 'var(--accent)' }}>{dc.roman}</span> {dc.tetradSymbol}
                  </span>
                  <button
                    className="btn btn-sm"
                    style={{ padding: '1px 6px', background: '#f59e0b', color: '#090b10', borderColor: '#f59e0b' }}
                    onClick={() => assignDiatonicToArpSlot(0, dc)}
                  >
                    A
                  </button>
                  {arpMode === 'mix' && (
                    <>
                      <button
                        className="btn btn-sm"
                        style={{ padding: '1px 6px', background: '#38bdf8', color: '#041322', borderColor: '#38bdf8' }}
                        onClick={() => assignDiatonicToArpSlot(1, dc)}
                      >
                        B
                      </button>
                      <button
                        className="btn btn-sm"
                        style={{ padding: '1px 6px', background: '#c084fc', color: '#0c0416', borderColor: '#c084fc' }}
                        onClick={() => assignDiatonicToArpSlot(2, dc)}
                      >
                        C
                      </button>
                    </>
                  )}
                </div>
              ))}
            </div>

            {/* Arpeggio Slot Pickers */}
            <div className={arpMode === 'solo' ? '' : 'grid-3'} style={{ marginBottom: 14 }}>
              {arpSlots.slice(0, arpMode === 'solo' ? 1 : 3).map((slot, idx) => (
                <div
                  key={slot.id}
                  className="card-subtle"
                  style={{
                    borderLeft: `4px solid ${slot.color}`,
                    opacity: idx === 2 && !slot.enabled ? 0.55 : 1,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <strong style={{ fontSize: 12.5, color: slot.color }}>
                      ● Arpejo {slot.id}: {formatChordSymbol(slot.rootPc, slot.quality)}
                    </strong>
                    {idx === 2 && (
                      <label style={{ fontSize: 11, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <input
                          type="checkbox"
                          checked={slot.enabled}
                          onChange={(e) =>
                            setArpSlots((prev) =>
                              prev.map((s, i) => (i === 2 ? { ...s, enabled: e.target.checked } : s))
                            )
                          }
                        />
                        Ativar 3º
                      </label>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <select
                      className="select mono"
                      style={{ width: 118 }}
                      value={slot.rootPc}
                      onChange={(e) =>
                        setArpSlots((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, rootPc: Number(e.target.value) as PitchClass } : s))
                        )
                      }
                    >
                      {PT_NOTE_LABELS.map((lbl, r) => (
                        <option key={r} value={r}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                    <select
                      className="select"
                      style={{ flex: 1, minWidth: 0 }}
                      value={slot.quality}
                      onChange={(e) =>
                        setArpSlots((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, quality: e.target.value as ChordQualityId } : s))
                        )
                      }
                    >
                      {CHORD_QUALITY_LIST.map((q) => (
                        <option key={q.id} value={q.id}>
                          {q.id} — {q.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>

            {/* Curated TrueFire / Fusion / Modal Presets */}
            {arpMode === 'mix' && (
              <div>
                <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--accent)', marginBottom: 6 }}>
                  PRESETS DE SOBREPOSIÇÃO & VOICE-LEADING (TRANSPÕEM PARA O TOM ATIVO {spelledScale.rootSpec.name}):
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {ARPEGGIO_MIX_PRESETS.map((p) => (
                    <button key={p.id} className="btn btn-sm" onClick={() => applyMixPreset(p.id)} title={p.desc}>
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          )}

          {/* Voice-Leading & Pivot Analysis Cards (in Mix mode) */}
          {arpSubMode === 'mix' && (
            <>
              {arpMode === 'mix' && (
            <div className="grid-2">
              <div className="card">
                <span className="pill pill-emerald">NOTAS-PIVÔ EM COMUM ({arpMix.pivotNoteNames.length})</span>
                <h3 style={{ margin: '8px 0 6px', fontSize: 15 }}>Ponte Invisível Entre os Arpejos</h3>
                <div className="mono" style={{ fontSize: 17, fontWeight: 800, color: 'var(--emerald)', marginBottom: 6 }}>
                  {arpMix.pivotNoteNames.length
                    ? arpMix.pivotNoteNames.join('  •  ')
                    : 'Nenhuma nota comum — use as resoluções magnéticas ao lado!'}
                </div>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.55 }}>
                  Sustente qualquer nota verde na virada do acorde: ela pertence simultaneamente a ambos os arpejos, costurando a frase sem saltos bruscos.
                </p>
              </div>

              <div className="card">
                <span className="pill pill-blue">VOICE-LEADING DENTRO DO SHAPE (RESOLUÇÕES DE ½ E 1 TOM)</span>
                <h3 style={{ margin: '8px 0 8px', fontSize: 15 }}>Notas-Alvo a 1–2 Casas de Distância</h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                  {arpMix.voiceLeadingLinks.length ? (
                    arpMix.voiceLeadingLinks.map((lk, idx) => (
                      <span
                        key={idx}
                        className={`pill mono ${Math.abs(lk.semitones) === 1 ? 'pill-accent' : ''}`}
                      >
                        {lk.fromNote} → {lk.toNote} ({lk.semitones > 0 ? `+${lk.semitones}` : lk.semitones} st)
                        {lk.exampleMove ? ` [C${lk.exampleMove.s + 1}: ${lk.exampleMove.fromFret}→${lk.exampleMove.toFret}]` : ''}
                      </span>
                    ))
                  ) : (
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      Conecte diretamente pelas notas-pivô comuns.
                    </span>
                  )}
                </div>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.55 }}>
                  As setas verdes desenhadas no braço acima mostram exatamente onde resolver ½ tom na mesma corda dentro do shape atual!
                </p>
              </div>
            </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ----- PANEL 3: COMPATIBLE CHORDS, VOICINGS & REVERSE / DETECTOR ----- */}
      {labMode === 'chords' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Dynamic Harmonic Field Grid */}
          <div className="card">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <div>
                <span className="pill pill-accent">
                  CAMPO HARMÔNICO DINÂMICO — {spelledScale.rootSpec.name} {spelledScale.scale.shortName.toUpperCase()}
                </span>
                <h3 style={{ margin: '6px 0 0', fontSize: 16 }}>
                  {harmonyReport.isHeptatonic
                    ? 'Os 7 Graus Compatíveis (Empilhamento Diatônico Real)'
                    : `Acordes Compatíveis Contidos em ${spelledScale.scale.shortName}`}
                </h3>
              </div>
              <div style={{ display: 'inline-flex', background: 'var(--bg-subtle)', padding: 3, borderRadius: 9, border: '1px solid var(--border)' }}>
                <button
                  className={`btn btn-sm ${chordTypeLevel === 'tetrad' ? 'btn-primary' : ''}`}
                  style={{ border: 'none' }}
                  onClick={() => {
                    setChordTypeLevel('tetrad');
                    setSelectedVoicing(null);
                  }}
                >
                  Tétrades (7ª)
                </button>
                <button
                  className={`btn btn-sm ${chordTypeLevel === 'triad' ? 'btn-primary' : ''}`}
                  style={{ border: 'none' }}
                  onClick={() => {
                    setChordTypeLevel('triad');
                    setSelectedVoicing(null);
                  }}
                >
                  Tríades (3 notas)
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 }}>
              {harmonyReport.chords.map((ch, idx) => {
                const isSel = idx === selectedDegIdx;
                const sym = chordTypeLevel === 'tetrad' ? ch.tetradSymbol : ch.triadSymbol;
                const midis = chordTypeLevel === 'tetrad' ? ch.midisTetrad : ch.midisTriad;
                return (
                  <div
                    key={`${ch.degreeIndex}_${sym}`}
                    className="card-subtle"
                    style={{
                      cursor: 'pointer',
                      borderColor: isSel ? 'var(--accent)' : ch.isCharacteristic ? 'rgba(236,72,153,0.4)' : 'var(--border)',
                      background: isSel ? 'rgba(245,158,11,0.12)' : undefined,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 5,
                    }}
                    onClick={() => {
                      setSelectedDegIdx(idx);
                      setSelectedVoicing(null);
                      audioEngine.playChord(midis, false);
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span className="mono" style={{ fontSize: 12, fontWeight: 800, color: 'var(--accent)' }}>
                        {ch.roman}
                      </span>
                      {ch.isCharacteristic && <span className="pill pill-pink" style={{ padding: '1px 6px', fontSize: 9.5 }}>★ Modal</span>}
                    </div>
                    <div className="mono" style={{ fontSize: 18, fontWeight: 800 }}>
                      {sym}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{ch.functionLabel}</div>
                    {ch.availableTensions.length > 0 && (
                      <div style={{ fontSize: 10.5, color: 'var(--emerald)' }}>
                        Tens.: {ch.availableTensions.slice(0, 2).join(', ')}
                      </div>
                    )}
                    {ch.avoidNotes.length > 0 && (
                      <div style={{ fontSize: 10.5, color: 'var(--rose)' }}>Evitar: {ch.avoidNotes[0]}</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Real Playable Guitar Voicings + Inverse Chord-Scale Theory */}
          <div className="grid-2">
            <div className="card">
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <div>
                  <span className="pill pill-blue">VOICINGS REAIS NA GUITARRA</span>
                  <h3 style={{ margin: '5px 0 0', fontSize: 15 }}>
                    {chordTypeLevel === 'tetrad' ? activeDiatonicChord.tetradSymbol : activeDiatonicChord.triadSymbol} — Clique para Ouvir & Projetar
                  </h3>
                </div>
                <button
                  className="btn btn-sm btn-primary"
                  onClick={() => {
                    setArpSlots((prev) => [
                      { ...prev[0], rootPc: activeDiatonicChord.rootPc, quality: activeChordQuality, enabled: true },
                      ...prev.slice(1),
                    ]);
                    setArpMode('solo');
                    switchLabTab('arpeggios');
                  }}
                >
                  <Shuffle size={13} /> Abrir no Lab de Arpejos
                </button>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 12 }}>
                {([
                  ['all', 'Todos'],
                  ['caged', 'CAGED'],
                  ['triad', 'Tríades'],
                  ['shell', 'Shell (1-3-7)'],
                  ['drop2', 'Drop 2'],
                ] as const).map(([f, lbl]) => (
                  <button
                    key={f}
                    className={`btn btn-sm ${voicingFilter === f ? 'btn-blue' : ''}`}
                    onClick={() => setVoicingFilter(f)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(136px, 1fr))', gap: 8, maxHeight: 330, overflowY: 'auto' }}>
                {filteredVoicings.map((v) => (
                  <ChordDiagramSvg
                    key={v.id}
                    voicing={v}
                    selected={selectedVoicing?.id === v.id}
                    onSelect={(picked) => setSelectedVoicing(picked)}
                  />
                ))}
              </div>
            </div>

            <div className="card">
              <span className="pill pill-purple">CHORD-SCALE THEORY (ACORDE → ESCALAS COMPATÍVEIS)</span>
              <h3 style={{ margin: '6px 0 8px', fontSize: 15 }}>
                Quais Escalas Funcionam Sobre{' '}
                {chordTypeLevel === 'tetrad' ? activeDiatonicChord.tetradSymbol : activeDiatonicChord.triadSymbol}?
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7, maxHeight: 330, overflowY: 'auto' }}>
                {inverseScales.slice(0, 14).map((m) => (
                  <div
                    key={m.scale.id}
                    className="card-subtle"
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '8px 11px' }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 12.5 }}>{m.scale.shortName}</strong>
                        <span className={`pill ${m.tier === 'safe' ? 'pill-emerald' : 'pill-purple'}`} style={{ fontSize: 9.5, padding: '1px 6px' }}>
                          {m.tier === 'safe' ? 'Segura' : 'Moderna / Fusion'}
                        </span>
                      </div>
                      <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                        {m.notes.join(' – ')}
                      </div>
                    </div>
                    <button
                      className="btn btn-sm"
                      onClick={() => {
                        setRootPc(activeDiatonicChord.rootPc);
                        setScaleId(m.scale.id);
                        switchLabTab('scales');
                      }}
                    >
                      Abrir
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Progression Analyzer + Reverse Chord Finder */}
          <div className="grid-2">
            <div className="card">
              <span className="pill pill-emerald">ANALISADOR DE PROGRESSÕES & EMPRÉSTIMO MODAL</span>
              <h3 style={{ margin: '6px 0 8px', fontSize: 15 }}>Digite os Acordes da Música</h3>
              <input
                className="input mono"
                style={{ width: '100%', marginBottom: 10 }}
                value={progInput}
                onChange={(e) => setProgInput(e.target.value)}
                placeholder="Ex: Cmaj7 Am7 Dm7 Fm6 G7 ou Dm7 Db7 Cmaj7"
              />
              {progAnalysis && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <div>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>TONALIDADE DETECTADA: </span>
                      <strong style={{ color: 'var(--accent)', fontSize: 14 }}>{progAnalysis.keyName}</strong>
                    </div>
                    <button
                      className="btn btn-sm btn-primary"
                      onClick={() => {
                        setRootPc(progAnalysis.keyRootPc);
                        setScaleId(progAnalysis.modeId);
                        switchLabTab('scales');
                      }}
                    >
                      Abrir no Braço
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {progAnalysis.chords.map((c, idx) => (
                      <div
                        key={idx}
                        className="card-subtle"
                        style={{
                          padding: '6px 9px',
                          borderColor:
                            c.status === 'borrowed'
                              ? 'rgba(244,63,94,0.45)'
                              : c.status === 'sub_v' || c.status === 'secondary_dom'
                              ? 'rgba(168,85,247,0.45)'
                              : 'var(--border)',
                        }}
                      >
                        <div className="mono" style={{ fontSize: 13, fontWeight: 800 }}>
                          {c.raw} <span style={{ color: 'var(--accent)' }}>({c.roman})</span>
                        </div>
                        <div style={{ fontSize: 10.5, color: c.status === 'borrowed' ? 'var(--rose)' : 'var(--text-muted)' }}>
                          {c.sourceDetail}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="card">
              <span className="pill pill-blue">IDENTIFICADOR REVERSO DE ACORDES</span>
              <h3 style={{ margin: '6px 0 8px', fontSize: 15 }}>Clique nas Notas para Descobrir o Acorde</h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 10 }}>
                {Array.from({ length: 12 }, (_, i) => i as PitchClass).map((pc) => {
                  const active = reversePcs.includes(pc);
                  return (
                    <button
                      key={pc}
                      className={`btn btn-sm mono ${active ? 'btn-primary' : ''}`}
                      onClick={() => {
                        setReversePcs((prev) => (prev.includes(pc) ? prev.filter((x) => x !== pc) : [...prev, pc]));
                        audioEngine.playNote(48 + pc, 0.7, 0.23, '');
                      }}
                    >
                      {spellPitchClass(pc, false)}
                    </button>
                  );
                })}
              </div>
              <div className="card-subtle" style={{ marginBottom: 8 }}>
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)', fontWeight: 700 }}>RESULTADO:</div>
                <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--emerald)', marginTop: 3 }}>
                  {reverseMatches.length ? reverseMatches.join('  •  ') : 'Selecione 3 ou 4 notas acima'}
                </div>
              </div>
              <button
                className="btn btn-sm"
                onClick={() => audioEngine.playChord(reversePcs.map((p) => 48 + p), false)}
              >
                <Play size={13} /> Ouvir Notas Selecionadas
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ----- PANEL 4: INTERACTIVE MODAL INTERCHANGE (EMPRÉSTIMO MODAL) ----- */}
      {labMode === 'modal' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Selected Borrowed Chord Inspector + Live Modal Progression Player */}
          <div className="grid-2">
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <span className="pill pill-rose">ACORDE EMPRESTADO SELECIONADO</span>
                <div style={{ display: 'inline-flex', background: 'var(--bg-subtle)', padding: 2, borderRadius: 8, border: '1px solid var(--border)' }}>
                  <button
                    className={`btn btn-sm ${miHomeMode === 'major' ? 'btn-primary' : ''}`}
                    style={{ border: 'none', padding: '3px 9px' }}
                    onClick={() => {
                      setMiHomeMode('major');
                      setMiSelectedChord(null);
                    }}
                  >
                    Base Maior (Jônio)
                  </button>
                  <button
                    className={`btn btn-sm ${miHomeMode === 'minor' ? 'btn-primary' : ''}`}
                    style={{ border: 'none', padding: '3px 9px' }}
                    onClick={() => {
                      setMiHomeMode('minor');
                      setMiSelectedChord(null);
                    }}
                  >
                    Base Menor (Eólio)
                  </button>
                </div>
              </div>

              <h3 style={{ margin: '4px 0 4px', fontSize: 20 }}>
                <span style={{ color: 'var(--accent)' }}>{activeMiChord.roman}</span>{' '}
                <span className="mono">{activeMiChord.tetradSymbol}</span>{' '}
                <span style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 600 }}>
                  (emprestado de {spelledScale.rootSpec.name} {activeMiChord.sourceModeName})
                </span>
              </h3>
              <div style={{ marginBottom: 8 }}>
                <span className="pill pill-pink">{activeMiChord.flavorTag}</span>
              </div>
              <p style={{ margin: '0 0 10px', fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.55 }}>
                {activeMiChord.usageTip}
              </p>

              <div className="card-subtle" style={{ marginBottom: 12, fontSize: 12 }}>
                <strong style={{ color: 'var(--rose)' }}>O que muda no braço para solar neste compasso:</strong>
                <div className="mono" style={{ marginTop: 4 }}>
                  <span style={{ color: 'var(--rose)', fontWeight: 800 }}>
                    + Entram: {miDelta.addedNoteNames.length ? miDelta.addedNoteNames.join(', ') : 'Nenhuma (diatônico)'}
                  </span>
                  {miDelta.removedNoteNames.length > 0 && (
                    <span style={{ color: 'var(--text-muted)', marginLeft: 10 }}>
                      (saem: {miDelta.removedNoteNames.join(', ')})
                    </span>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <button className="btn btn-primary btn-sm" onClick={() => playBorrowedCadence(activeMiChord)}>
                  <Play size={13} /> Ouvir Cadência (I → IV → {activeMiChord.tetradSymbol} → I)
                </button>
                <button
                  className="btn btn-blue btn-sm"
                  onClick={() => {
                    setArpMode('mix');
                    setArpSlots([
                      { id: 'A', rootPc, quality: miHomeMode === 'major' ? 'Maj7' : 'm7', enabled: true, color: '#f59e0b' },
                      { id: 'B', rootPc: activeMiChord.rootPc, quality: activeMiChord.tetradQuality, enabled: true, color: '#38bdf8' },
                      { id: 'C', rootPc, quality: 'Maj7', enabled: false, color: '#c084fc' },
                    ]);
                    switchLabTab('arpeggios');
                    onNotify(`Mixando Tônica + ${activeMiChord.tetradSymbol} no Lab de Arpejos!`);
                  }}
                >
                  <Shuffle size={13} /> Mixar com Tônica
                </button>
                <button
                  className="btn btn-sm"
                  onClick={() =>
                    setMiProgression((prev) => [
                      ...prev,
                      {
                        symbol: activeMiChord.tetradSymbol,
                        roman: activeMiChord.roman,
                        rootPc: activeMiChord.rootPc,
                        quality: activeMiChord.tetradQuality,
                        sourceModeId: activeMiChord.sourceModeId,
                        sourceModeName: activeMiChord.sourceModeName,
                        isBorrowed: !activeMiChord.isDiatonicToHome,
                        midis: activeMiChord.midisTetrad,
                      },
                    ])
                  }
                >
                  <Plus size={13} /> Adicionar à Progressão
                </button>
              </div>
            </div>

            {/* Live Modal Progression Builder & Synced Neck Player */}
            <div className="card">
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <div>
                  <span className="pill pill-emerald">PROGRESSÃO MODAL AO VIVO (BRAÇO MUDA POR COMPASSO)</span>
                  <h3 style={{ margin: '5px 0 0', fontSize: 15 }}>Pratique Improviso Sobre Trocas Modais</h3>
                </div>
                <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                  <button className="btn btn-primary btn-sm" onClick={playModalProgressionLoop}>
                    <Play size={13} /> Play
                  </button>
                  <button className={`btn btn-sm ${miLoop ? 'btn-emerald' : ''}`} onClick={() => setMiLoop((v) => !v)}>
                    <Repeat size={13} />
                  </button>
                  <button className="btn btn-sm" onClick={saveModalProgression} title="Salvar progressão">
                    <Save size={13} />
                  </button>
                  <button className="btn btn-sm btn-rose" onClick={() => setMiProgression([])} title="Limpar">
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, fontSize: 12 }} className="mono">
                <span>Andamento:</span>
                <input
                  type="range"
                  min={56}
                  max={140}
                  value={miBpm}
                  onChange={(e) => setMiBpm(Number(e.target.value))}
                  style={{ flex: 1 }}
                />
                <strong>{miBpm} BPM</strong>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))', gap: 7, marginBottom: 12 }}>
                {miProgression.map((st, idx) => (
                  <div
                    key={idx}
                    className="card-subtle"
                    style={{
                      padding: '8px 9px',
                      borderColor:
                        miPlayingStep === idx
                          ? 'var(--accent)'
                          : st.isBorrowed
                          ? 'rgba(244,63,94,0.45)'
                          : 'var(--border)',
                      background: miPlayingStep === idx ? 'rgba(245,158,11,0.18)' : undefined,
                      cursor: 'pointer',
                    }}
                    onClick={() => {
                      audioEngine.playChord(st.midis, false);
                      setMiPlayingStep(idx);
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span className="mono" style={{ fontSize: 10.5, fontWeight: 800, color: st.isBorrowed ? 'var(--rose)' : 'var(--accent)' }}>
                        {st.roman}
                      </span>
                      <button
                        style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setMiProgression((prev) => prev.filter((_, i) => i !== idx));
                        }}
                      >
                        ×
                      </button>
                    </div>
                    <div className="mono" style={{ fontSize: 15, fontWeight: 800 }}>
                      {st.symbol}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{st.sourceModeName}</div>
                  </div>
                ))}
              </div>

              <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-muted)', marginBottom: 6 }}>
                CADÊNCIAS CLÁSSICAS DE EMPRÉSTIMO MODAL (1 CLIQUE):
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {MODAL_PROGRESSION_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    className="btn btn-sm"
                    onClick={() => {
                      setMiHomeMode(p.homeMode);
                      const realized = realizeModalPreset(rootPc, p);
                      setMiProgression(realized);
                      onNotify(`Progressão carregada: ${p.title}`);
                    }}
                    title={p.desc}
                  >
                    {p.title}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Complete Parallel Modes Matrix Table */}
          <div className="card">
            <div style={{ marginBottom: 10 }}>
              <span className="pill pill-accent">
                MATRIZ COMPLETA DE MODOS PARALELOS EM {spelledScale.rootSpec.ptName.toUpperCase()} (BRILHANTE → SOMBRIO)
              </span>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                Acordes com borda <strong style={{ color: 'var(--rose)' }}>rosa</strong> são acordes de Empréstimo Modal (fora do seu modo base). Clique em qualquer acorde para ouvir e projetar a mudança exata de notas no braço acima!
              </div>
            </div>

            <div className="mi-table-wrap">
              <table className="mi-table">
                <thead>
                  <tr>
                    <th>Modo Paralelo</th>
                    <th>1º Grau</th>
                    <th>2º Grau</th>
                    <th>3º Grau</th>
                    <th>4º Grau</th>
                    <th>5º Grau</th>
                    <th>6º Grau</th>
                    <th>7º Grau</th>
                  </tr>
                </thead>
                <tbody>
                  {miMatrix.map((row) => (
                    <tr key={row.modeId} style={{ background: row.isHome ? 'rgba(16,185,129,0.06)' : undefined }}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                          <span style={{ width: 8, height: 8, borderRadius: '50%', background: row.accentColor, display: 'inline-block' }} />
                          <div>
                            <div style={{ fontWeight: 800, fontSize: 12 }}>
                              {row.modeName} {row.isHome && <span className="pill pill-emerald" style={{ fontSize: 9, padding: '1px 5px' }}>BASE</span>}
                            </div>
                            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{row.brightnessLabel}</div>
                          </div>
                        </div>
                      </td>
                      {row.chords.map((ch) => {
                        const isSel = activeMiChord.id === ch.id;
                        return (
                          <td key={ch.id}>
                            <button
                              type="button"
                              className={`mi-chord-btn ${!ch.isDiatonicToHome ? 'borrowed' : ''} ${isSel ? 'selected' : ''}`}
                              onClick={() => {
                                setMiPlayingStep(-1);
                                setMiSelectedChord(ch);
                                audioEngine.playChord(ch.midisTetrad, false);
                              }}
                              title={`${ch.tetradSymbol} (${ch.roman}) • ${ch.flavorTag}`}
                            >
                              <span className="mono" style={{ fontSize: 10, color: ch.isDiatonicToHome ? 'var(--text-muted)' : 'var(--rose)', fontWeight: 800 }}>
                                {ch.roman}
                              </span>
                              <span className="mono" style={{ fontSize: 12.5, fontWeight: 800 }}>
                                {ch.tetradSymbol}
                              </span>
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ----- PANEL 5: LIVE ANIMATED CIRCLE OF FIFTHS ----- */}
      {labMode === 'circle' && (
        <CircleOfFifthsPanel
          rootPc={rootPc}
          onSelectRoot={(pc) => setRootPc(pc)}
          onGoToScales={() => switchLabTab('scales')}
          trackTitle={btTrack?.title}
          chords={btTrack?.chords ?? []}
          activeChordIdx={liveTrackChord.idx}
          prevChord={liveTrackChord.prev}
          currentChord={liveTrackChord.current}
          nextChord={liveTrackChord.next}
          progressions={btTrack?.progressions ?? []}
          chordStats={btTrack?.chord_stats ?? []}
          onSeekTo={(sec) => {
            if (!persistent || !btTrack) return;
            persistent.bt.seek(sec);
            if (!persistent.bt.playing) persistent.bt.togglePlay();
          }}
          onLoopRange={(startSec, endSec) => {
            if (!persistent || !btTrack) return;
            persistent.bt.setLoopA(startSec);
            persistent.bt.setLoopB(endSec);
            persistent.bt.setLoopEnabled(true);
            persistent.bt.seek(startSec);
            if (!persistent.bt.playing) persistent.bt.togglePlay();
            onNotify(`Loop A–B ativado na progressão (${Math.floor(startSec)}s → ${Math.floor(endSec)}s)!`);
          }}
          onEditChord={persistent?.editTrackChord}
        />
      )}

      {/* ----- PANEL 6: TEORIA VIVA NOS 12 TONS ----- */}
      {labMode === 'theory' && (
        <ConservatoryTheoryView
          onOpenInFretboard={(rpc, scId) => {
            setRootPc(rpc);
            setScaleId(scId);
            switchLabTab('scales');
          }}
          onLaunchEvaluator={onLaunchEvaluator}
          onSendToStudio={onSendToStudio}
          onNotify={onNotify}
        />
      )}
      </div>
    </div>
  );
};
