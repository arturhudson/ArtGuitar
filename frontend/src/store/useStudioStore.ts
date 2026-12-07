// ============================================================================
// ARTGUITAR v4.0 — Global Zustand Studio Store
// Unified 5-Space Navigation + Shared Musical Context + Appearance Preferences
// ============================================================================

import { useSyncExternalStore } from 'react';
import { createStore, type StoreApi } from 'zustand/vanilla';
import {
  type CycleMovementId,
  type CycleQualityId,
  type CycleStepMode,
  type PitchClass,
  type TechniqueFamily,
  type TuningId,
  mod12,
} from '../theory';
import type {
  FretboardWoodId,
  MainTabId as ApiMainTabId,
  StudioScorePayload,
  ThemeId,
} from '../api/client';

export type MainTabId = ApiMainTabId | 'dissector';
import type { DroneFlavor } from '../audio/droneEngine';
import { audioEngine, type PreviewVoiceId } from '../audio/karplusEngine';
import type { GuitarTrainerTarget } from '../features/practice/GuitarTrainerPanel';
import type { EvaluateTargetPayload } from '../features/practice/PerformanceEvaluatorModal';
import type { LiveTheoryModuleId } from '../data/liveTheoryModules';

export type TodaySubTab = 'session' | 'exam' | 'diary';
export type FretboardSubTab =
  | 'explore'
  | 'train12'
  | 'connect'
  | 'harmonize'
  | 'scales'
  | 'arpeggios'
  | 'harmony'
  | 'theory';
export type HarmonySubMode = 'chords' | 'modal' | 'circle';
export type ArpSubMode = 'mix' | 'cycles' | 'extreme';
export type StudioBandSubTab = 'backing' | 'drums' | 'looper' | 'repertoire' | 'tab';
export type PluggedSubTab = 'arena' | 'metrics' | 'solo' | 'reflex' | 'bends' | 'maestro' | 'tuner';
export type SchoolSubTab = 'academy' | 'licklab' | 'library';
export type LibrarySectionId = 'courses' | 'band' | 'repertoire' | 'plugged' | 'academy';

export interface PendingDissectorMedia {
  mediaId: number;
  filename: string;
  title: string;
  nonce: number;
}

export interface PendingTrackRequest {
  trackKey: string;
  loopA?: number | null;
  loopB?: number | null;
  speed?: number | null;
  nonce: number;
}

function migrateLegacyTheme(raw: string | null): ThemeId {
  if (raw === 'obsidian' || raw === 'fortin' || raw === 'studio_light') return raw;
  if (raw === 'ebony') return 'obsidian';
  if (raw === 'graphite' || raw === 'sapphire') return 'fortin';
  if (raw === 'luthier' || raw === 'ivory') return 'studio_light';
  return 'obsidian';
}

function readStoredWood(): FretboardWoodId {
  if (typeof localStorage === 'undefined') return 'ebony';
  const raw = localStorage.getItem('artguitar_wood');
  if (raw === 'ebony' || raw === 'rosewood' || raw === 'maple') return raw;
  return 'ebony';
}

function readStoredTheme(): ThemeId {
  if (typeof localStorage === 'undefined') return 'obsidian';
  return migrateLegacyTheme(localStorage.getItem('artguitar_theme'));
}

export interface StudioStoreState {
  // 5-Space Navigation
  activeSpace: MainTabId;
  todaySubTab: TodaySubTab;
  fretboardSubTab: FretboardSubTab;
  harmonyMode: HarmonySubMode;
  arpSubMode: ArpSubMode;
  studioBandSubTab: StudioBandSubTab;
  pluggedSubTab: PluggedSubTab;
  schoolSubTab: SchoolSubTab;
  activeTheoryModuleId: LiveTheoryModuleId;

  // Shared Global Musical Context
  rootPc: PitchClass;
  scaleId: string;
  tuningId: TuningId;
  displayMode: 'notes' | 'intervals' | 'fingers';
  maxFret: number;
  leftHanded: boolean;

  // Cycle & Deep-link Targets
  cycleMovement?: CycleMovementId;
  cycleQuality?: CycleQualityId;
  cycleStep?: CycleStepMode;
  libraryCourseId: number | null;
  librarySection: LibrarySectionId;
  trainerTarget: GuitarTrainerTarget | null;
  selectedTechniqueFamily: TechniqueFamily;
  studioPayload: StudioScorePayload | null;
  pendingDissectorMedia: PendingDissectorMedia | null;
  evalTarget: EvaluateTargetPayload | null;
  pendingTrack: PendingTrackRequest | null;
  navNonce: number;

  // Appearance & Global Drone
  theme: ThemeId;
  wood: FretboardWoodId;
  voiceId: PreviewVoiceId;
  droneOn: boolean;
  droneRoot: PitchClass;
  droneFlavor: DroneFlavor;

  // Setters
  setActiveSpace: (space: MainTabId) => void;
  setTodaySubTab: (t: TodaySubTab) => void;
  setFretboardSubTab: (t: FretboardSubTab) => void;
  setHarmonyMode: (m: HarmonySubMode) => void;
  setArpSubMode: (m: ArpSubMode) => void;
  setStudioBandSubTab: (t: StudioBandSubTab) => void;
  setPluggedSubTab: (t: PluggedSubTab) => void;
  setSelectedTechniqueFamily: (fam: TechniqueFamily) => void;
  setSchoolSubTab: (t: SchoolSubTab) => void;
  setActiveTheoryModuleId: (id: LiveTheoryModuleId) => void;
  setLibrarySection: (sec: LibrarySectionId) => void;
  openMediaInDissector: (req: { mediaId: number; filename: string; title?: string }) => void;
  setRootPc: (pc: PitchClass) => void;
  setScaleId: (id: string) => void;
  setTuningId: (id: TuningId) => void;
  setDisplayMode: (m: 'notes' | 'intervals' | 'fingers') => void;
  setMaxFret: (f: number) => void;
  setLeftHanded: (v: boolean) => void;
  setEvalTarget: (target: EvaluateTargetPayload | null) => void;
  setTheme: (t: ThemeId) => void;
  setWood: (w: FretboardWoodId) => void;
  setVoiceId: (v: PreviewVoiceId) => void;
  setDroneState: (opts: { on?: boolean; root?: PitchClass; flavor?: DroneFlavor }) => void;

  // Circular Cross-Space Deep Links
  openFretboard: (opts: {
    rootPc?: number;
    scaleId?: string;
    subTab?: FretboardSubTab;
    harmonyMode?: HarmonySubMode;
    arpSubMode?: ArpSubMode;
    cycleMovement?: CycleMovementId;
    cycleQuality?: CycleQualityId;
    cycleStep?: CycleStepMode;
  }) => void;
  openStudioBand: (opts?: {
    subTab?: StudioBandSubTab;
    trackKey?: string | null;
    loopA?: number | null;
    loopB?: number | null;
    speed?: number | null;
    score?: StudioScorePayload;
  }) => void;
  openPlugged: (subTab?: PluggedSubTab, trainerTarget?: GuitarTrainerTarget | null) => void;
  openSchoolCourse: (courseId: number) => void;
  openLickLab: () => void;
  openTabStudio: (score: StudioScorePayload) => void;
  openDissector: () => void;
  openTheory: (opts?: { moduleId?: LiveTheoryModuleId; rootPc?: number }) => void;
}

const studioStore = createStore<StudioStoreState>((set) => ({
  activeSpace: 'dissector',
  todaySubTab: 'session',
  fretboardSubTab: 'explore',
  harmonyMode: 'chords',
  arpSubMode: 'mix',
  studioBandSubTab: 'backing',
  pluggedSubTab: 'arena',
  schoolSubTab: 'library',
  activeTheoryModuleId: 'foundations_intervals',

  rootPc: 9, // A
  scaleId: 'minor',
  tuningId: 'standard',
  displayMode: 'notes',
  maxFret: 22,
  leftHanded: false,

  libraryCourseId: null,
  librarySection: 'courses',
  trainerTarget: null,
  selectedTechniqueFamily: 'spider',
  studioPayload: null,
  pendingDissectorMedia: null,
  evalTarget: null,
  pendingTrack: null,
  navNonce: 0,

  theme: readStoredTheme(),
  wood: readStoredWood(),
  voiceId: audioEngine.getActiveVoiceId(),
  droneOn: false,
  droneRoot: 9,
  droneFlavor: 'power',

  setActiveSpace: (activeSpace) => set({ activeSpace }),
  setTodaySubTab: (todaySubTab) => set({ todaySubTab }),
  setFretboardSubTab: (fretboardSubTab) => set({ fretboardSubTab }),
  setHarmonyMode: (harmonyMode) => set({ harmonyMode }),
  setArpSubMode: (arpSubMode) => set({ arpSubMode }),
  setStudioBandSubTab: (studioBandSubTab) => set({ studioBandSubTab }),
  setPluggedSubTab: (pluggedSubTab) => set({ pluggedSubTab }),
  setSelectedTechniqueFamily: (selectedTechniqueFamily) => set({ selectedTechniqueFamily }),
  setSchoolSubTab: (schoolSubTab) => set({ schoolSubTab }),
  setActiveTheoryModuleId: (activeTheoryModuleId) => set({ activeTheoryModuleId }),
  setLibrarySection: (librarySection) => set({ librarySection }),
  openMediaInDissector: (req) =>
    set({
      activeSpace: 'dissector',
      pendingDissectorMedia: {
        mediaId: req.mediaId,
        filename: req.filename,
        title: req.title || req.filename,
        nonce: Date.now(),
      },
      navNonce: Date.now(),
    }),
  setRootPc: (rootPc) => set({ rootPc: mod12(rootPc) }),
  setScaleId: (scaleId) => set({ scaleId }),
  setTuningId: (tuningId) => set({ tuningId }),
  setDisplayMode: (displayMode) => set({ displayMode }),
  setMaxFret: (maxFret) => set({ maxFret }),
  setLeftHanded: (leftHanded) => set({ leftHanded }),
  setEvalTarget: (evalTarget) => set({ evalTarget }),
  setTheme: (theme) => set({ theme }),
  setWood: (wood) => set({ wood }),
  setVoiceId: (voiceId) => set({ voiceId }),
  setDroneState: (opts) =>
    set((s) => ({
      droneOn: opts.on ?? s.droneOn,
      droneRoot: opts.root !== undefined ? mod12(opts.root) : s.droneRoot,
      droneFlavor: opts.flavor ?? s.droneFlavor,
    })),

  openFretboard: (opts) =>
    set((s) => ({
      activeSpace: 'fretboard',
      rootPc: opts.rootPc !== undefined ? mod12(opts.rootPc) : s.rootPc,
      scaleId: opts.scaleId ?? s.scaleId,
      fretboardSubTab: opts.subTab ?? 'explore',
      harmonyMode: opts.harmonyMode ?? s.harmonyMode,
      arpSubMode: opts.arpSubMode ?? s.arpSubMode,
      cycleMovement: opts.cycleMovement ?? s.cycleMovement,
      cycleQuality: opts.cycleQuality ?? s.cycleQuality,
      cycleStep: opts.cycleStep ?? s.cycleStep,
      navNonce: Date.now(),
    })),

  openStudioBand: (opts) =>
    set((s) => ({
      activeSpace: 'studio_band',
      librarySection: 'band',
      studioBandSubTab: opts?.subTab ?? (opts?.score ? 'tab' : opts?.trackKey ? 'backing' : s.studioBandSubTab),
      studioPayload: opts?.score ? { ...opts.score } : s.studioPayload,
      pendingTrack: opts?.trackKey
        ? {
            trackKey: opts.trackKey,
            loopA: opts.loopA ?? null,
            loopB: opts.loopB ?? null,
            speed: opts.speed ?? null,
            nonce: Date.now(),
          }
        : s.pendingTrack,
      navNonce: Date.now(),
    })),

  openPlugged: (subTab = 'reflex', trainerTarget = null) =>
    set({
      activeSpace: 'plugged',
      librarySection: 'plugged',
      pluggedSubTab: subTab,
      trainerTarget: trainerTarget ? { ...trainerTarget, nonce: Date.now() } : null,
      navNonce: Date.now(),
    }),

  openSchoolCourse: (courseId) =>
    set({
      activeSpace: 'school',
      librarySection: 'courses',
      schoolSubTab: 'library',
      libraryCourseId: courseId,
      navNonce: Date.now(),
    }),

  openLickLab: () =>
    set({
      activeSpace: 'school',
      librarySection: 'academy',
      schoolSubTab: 'licklab',
      navNonce: Date.now(),
    }),

  openTabStudio: (score) =>
    set({
      activeSpace: 'studio_band',
      librarySection: 'band',
      studioBandSubTab: 'tab',
      studioPayload: { ...score },
      navNonce: Date.now(),
    }),

  openDissector: () =>
    set({
      activeSpace: 'dissector',
      navNonce: Date.now(),
    }),
  openTheory: (opts) =>
    set((s) => ({
      activeSpace: 'theory',
      activeTheoryModuleId: opts?.moduleId ?? s.activeTheoryModuleId,
      rootPc: opts?.rootPc !== undefined ? mod12(opts.rootPc) : s.rootPc,
      navNonce: Date.now(),
    })),
}));

type UseStudioStore = {
  (): StudioStoreState;
  <T>(selector: (state: StudioStoreState) => T): T;
} & StoreApi<StudioStoreState>;

const identitySelector = <T,>(s: T): T => s;

function useStudioStoreImpl<T = StudioStoreState>(
  selector: (state: StudioStoreState) => T = identitySelector as unknown as (state: StudioStoreState) => T
): T {
  return useSyncExternalStore(
    studioStore.subscribe,
    () => selector(studioStore.getState()),
    () => selector(studioStore.getState())
  );
}

export const useStudioStore: UseStudioStore = Object.assign(useStudioStoreImpl, studioStore);
