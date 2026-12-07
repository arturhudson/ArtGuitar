/// <reference types="vite/client" />
// ============================================================================
// ARTGUITAR "Implacável" — Opaque-Box Frontend E2E Requirements Suite (Tiers 1-4)
// Derived strictly from ORIGINAL_REQUEST.md (R1-R6) & PROJECT.md (F1-F15, Contracts 1-3)
// Runs in Vitest (environment: 'node') with React SSR + Zustand + fetch stubs.
// ============================================================================

import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

import { App } from '../App';
import { apiClient, type MainTabId, type StudioScorePayload } from '../api/client';
import { useStudioStore } from '../store/useStudioStore';
import { PersistentAudioHost, usePersistentAudio } from '../context/PersistentAudioHost';
import { InteractiveFretboard, computeLiveDegreeLabel } from '../components/Fretboard/InteractiveFretboard';
import { TabStrip } from '../components/Tab/TabStrip';
import { DashboardView } from '../features/dashboard/DashboardView';
import { FretboardWorkspace } from '../features/fretboard/FretboardWorkspace';
import { StudioBandWorkspace } from '../features/studioBand/StudioBandWorkspace';
import { PluggedWorkspace } from '../features/plugged/PluggedWorkspace';
import { SchoolWorkspace } from '../features/school/SchoolWorkspace';
import { ConservatoryTheoryView } from '../features/academy/ConservatoryTheoryView';
import { AcademyView } from '../features/academy/AcademyView';
import { RepertoireProjectsPanel } from '../features/dashboard/RepertoireProjectsPanel';
import { EvolutionDiaryPanel } from '../features/dashboard/EvolutionDiaryPanel';
import { StemMixerPanel } from '../features/fretboard/StemMixerPanel';
import { LickEngineeringView } from '../features/lickLab/LickEngineeringView';
import { TimingHighwayCanvas, evaluateHighwayHit, nextAutoRampState } from '../features/plugged/TimingHighwayCanvas';
import {
  BAND_STYLES,
  evaluateLiveBandHit,
  realizeBandProgression,
} from '../features/studioBand/syntheticBandEngine';
import { LIVE_THEORY_MODULE_LIST, buildLiveTheoryModule, type LiveTheoryModuleId } from '../data/liveTheoryModules';
import { SYNNER_COURSES, THEORY_CHAPTERS } from '../data/academyData';
import { ENRICHED_LESSONS } from '../data/enrichedLessons';
import {
  SCALES,
  TUNINGS,
  generateChordVoicings,
  mod12,
  spellPitchClass,
  type PitchClass,
  type StudyBeat,
} from '../theory';

// Minimal localStorage polyfill for Node SSR test environment
if (typeof globalThis.localStorage === 'undefined') {
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  };
}

// ----------------------------------------------------------------------------
// Lazy-Safe Module Discovery via import.meta.glob (tsc --noEmit clean pre/post M1-M5)
// ----------------------------------------------------------------------------
const DISCOVERED_MODULES = import.meta.glob<Record<string, unknown>>([
  '../components/**/*.{ts,tsx}',
  '../features/**/*.{ts,tsx}',
  '../engine/**/*.{ts,tsx}',
  '../theory/**/*.ts',
  '../audio/**/*.ts',
  '../context/**/*.{ts,tsx}',
  '../data/**/*.ts',
  '!../**/*.test.*',
]);

async function loadModuleBySuffix(suffixes: readonly string[]): Promise<Record<string, unknown> | undefined> {
  const keys = Object.keys(DISCOVERED_MODULES);
  const match = keys.find((k) => {
    const normalized = k.replace(/\\/g, '/');
    return suffixes.some((s) => normalized.endsWith(s));
  });
  if (!match) return undefined;
  return await DISCOVERED_MODULES[match]();
}

function pickExport<T>(mod: Record<string, unknown> | undefined, names: readonly string[]): T | undefined {
  if (!mod) return undefined;
  for (const name of names) {
    if (mod[name] !== undefined) return mod[name] as T;
  }
  if (mod.default !== undefined) return mod.default as T;
  return undefined;
}

function getApiBinding(candidates: readonly string[]): ((...args: unknown[]) => Promise<unknown>) | undefined {
  const clientRecord = apiClient as unknown as Record<string, unknown>;
  for (const name of candidates) {
    const fn = clientRecord[name];
    if (typeof fn === 'function') {
      return fn as (...args: unknown[]) => Promise<unknown>;
    }
  }
  return undefined;
}

// ----------------------------------------------------------------------------
// Contract #3 Type Shapes & Discovery Helpers
// ----------------------------------------------------------------------------
interface DnaFormulaContract {
  id: string;
  dnaId: 'kiko_angra' | 'synyster_gates' | 'eric_johnson' | 'jeff_beck';
  title: string;
  subTechnique: string;
  rootPc: number;
  keyLabel: string;
  bpmDefault: number;
  progressionRoman: string;
  activeChordSymbol: string;
  beats: StudyBeat[];
  whyItWorksPt: string;
  noteRationales: Array<{ stepIndex: number; degree: string; rolePt: string }>;
  variationChallengePromptPt: string;
}

interface RepertoireTemplateSectionContract {
  name: string;
  startPct: number;
  endPct: number;
  targetPctSequence: [number, number, number];
  focusTechnique: string;
  loopBarsHint: string;
}

interface RepertoireTemplateContract {
  id: string;
  artist: string;
  songTitle: string;
  targetBpm: number;
  style: string;
  keyLabel: string;
  sections: RepertoireTemplateSectionContract[];
  copyrightNotePt: string;
}

async function loadRepertoireTemplates(): Promise<RepertoireTemplateContract[] | undefined> {
  const candidateSuffixes = [
    '/RepertoireProjectsPanel.tsx',
    '/repertoireTemplates.ts',
    '/RepertoireTemplates.ts',
  ];
  const candidateExportNames = [
    'REPERTOIRE_TEMPLATES',
    'STRUCTURED_REPERTOIRE_TEMPLATES',
    'REPERTOIRE_SONG_TEMPLATES',
    'SONG_TEMPLATES',
    'TEMPLATES',
  ];

  for (const suffix of candidateSuffixes) {
    const mod = await loadModuleBySuffix([suffix]);
    if (!mod) continue;
    for (const exportName of candidateExportNames) {
      const val = mod[exportName];
      if (Array.isArray(val) && val.length > 0) {
        return val as RepertoireTemplateContract[];
      }
    }
    for (const val of Object.values(mod)) {
      if (
        Array.isArray(val) &&
        val.length > 0 &&
        typeof val[0] === 'object' &&
        val[0] !== null &&
        'songTitle' in (val[0] as Record<string, unknown>) &&
        'sections' in (val[0] as Record<string, unknown>)
      ) {
        return val as RepertoireTemplateContract[];
      }
    }
  }
  return undefined;
}

function assertValidDnaFormulaContract(formula: DnaFormulaContract, expectedDnaId?: string): void {
  expect(typeof formula.id).toBe('string');
  expect(formula.id.trim().length).toBeGreaterThan(0);
  if (expectedDnaId) {
    expect(formula.dnaId).toBe(expectedDnaId);
  } else {
    expect(['kiko_angra', 'synyster_gates', 'eric_johnson', 'jeff_beck']).toContain(formula.dnaId);
  }
  expect(typeof formula.title).toBe('string');
  expect(formula.title.trim().length).toBeGreaterThan(3);
  expect(typeof formula.subTechnique).toBe('string');
  expect(formula.subTechnique.trim().length).toBeGreaterThan(2);
  expect(formula.rootPc).toBeGreaterThanOrEqual(0);
  expect(formula.rootPc).toBeLessThanOrEqual(11);
  expect(typeof formula.keyLabel).toBe('string');
  expect(formula.keyLabel.trim().length).toBeGreaterThan(0);
  expect(formula.bpmDefault).toBeGreaterThan(30);
  expect(typeof formula.progressionRoman).toBe('string');
  expect(formula.progressionRoman.trim().length).toBeGreaterThan(0);
  expect(typeof formula.activeChordSymbol).toBe('string');
  expect(formula.activeChordSymbol.trim().length).toBeGreaterThan(0);
  expect(Array.isArray(formula.beats)).toBe(true);
  expect(formula.beats.length).toBeGreaterThan(0);
  for (const beat of formula.beats) {
    for (const n of beat.notes) {
      expect(n.s).toBeGreaterThanOrEqual(1);
      expect(n.s).toBeLessThanOrEqual(6);
      expect(n.f).toBeGreaterThanOrEqual(0);
      expect(n.f).toBeLessThanOrEqual(24);
    }
  }
  expect(typeof formula.whyItWorksPt).toBe('string');
  expect(formula.whyItWorksPt.trim().length).toBeGreaterThan(15);
  expect(Array.isArray(formula.noteRationales)).toBe(true);
  expect(formula.noteRationales.length).toBeGreaterThan(0);
  for (const nr of formula.noteRationales) {
    expect(typeof nr.stepIndex).toBe('number');
    expect(nr.stepIndex).toBeGreaterThanOrEqual(0);
    expect(nr.stepIndex).toBeLessThan(formula.beats.length);
    expect(typeof nr.degree).toBe('string');
    expect(nr.degree.trim().length).toBeGreaterThan(0);
    expect(typeof nr.rolePt).toBe('string');
    expect(nr.rolePt.trim().length).toBeGreaterThan(2);
  }
  expect(String(formula.variationChallengePromptPt ?? '').toLowerCase()).toMatch(/2 varia/);
}

// ----------------------------------------------------------------------------
// Contract #1 Fixtures & Fetch Stub Helpers
// ----------------------------------------------------------------------------
const SAMPLE_ASCII_TAB = [
  'e|-----12-15-17-15-12----------------|',
  'B|---13--------------13--------------|',
  'G|-14------------------14------------|',
  'D|-----------------------14----------|',
  'A|-------------------------15-12-----|',
  'E|-----------------------------------|',
].join('\n');

const SAMPLE_DECONSTRUCT_RESPONSE = {
  ok: true,
  title: 'Neoclassical Harmonic Minor Etude (Am)',
  sourceFormat: 'ascii_tab',
  bpm: 112,
  timeSignature: '4/4',
  tuning: [64, 59, 55, 50, 45, 40],
  keyRootPc: 9,
  keyName: 'A minor',
  keyScaleId: 'harmonic_min',
  chords: [
    {
      bar: 1,
      beatStart: 1,
      startSec: 0,
      endSec: 2.14,
      symbol: 'Am',
      rootPc: 9,
      quality: 'm',
      chordPcs: [9, 0, 4],
      guideTonePcs: [0, 4],
      roman: 'i',
    },
    {
      bar: 2,
      beatStart: 1,
      startSec: 2.14,
      endSec: 4.28,
      symbol: 'E7',
      rootPc: 4,
      quality: '7',
      chordPcs: [4, 8, 11, 2],
      guideTonePcs: [8, 2],
      roman: 'V7',
    },
  ],
  phrases: [
    {
      phraseId: 1,
      label: 'Frase 1 — Arpejo Am + Aproximação Harmônica',
      startBar: 1,
      endBar: 2,
      startEventIndex: 0,
      endEventIndex: 3,
      primaryScale: 'A Menor Harmônica',
      primaryArpeggio: 'Am',
      dnaPattern: 'kiko_angra',
      summaryPt: 'Arpejo menor sobre i seguido de sensível G# preparando E7.',
    },
  ],
  events: [
    {
      index: 0,
      measure: 1,
      beatInBar: 1,
      startSec: 0,
      durSec: 0.25,
      dur: '16',
      dotted: false,
      tuplet: null,
      string: 3,
      fret: 14,
      midi: 69,
      noteName: 'A',
      octave: 4,
      activeChord: { symbol: 'Am', rootPc: 9, quality: 'm', roman: 'i' },
      semitonesFromChordRoot: 0,
      degreeOverChord: '1',
      degreeOverKey: '1',
      harmonicFunction: 'chord_tone_root' as const,
      functionReasonPt: 'Tônica de Am (pouso estável no tempo 1).',
      inferredContext: {
        scaleId: 'harmonic_min',
        scaleName: 'A Menor Harmônica',
        arpeggioTag: 'Am',
        dnaTag: 'kiko_angra',
      },
      technique: '↓',
      phraseId: 1,
    },
    {
      index: 1,
      measure: 1,
      beatInBar: 1.5,
      startSec: 0.25,
      durSec: 0.25,
      dur: '16',
      dotted: false,
      tuplet: null,
      string: 2,
      fret: 13,
      midi: 72,
      noteName: 'C',
      octave: 5,
      activeChord: { symbol: 'Am', rootPc: 9, quality: 'm', roman: 'i' },
      semitonesFromChordRoot: 3,
      degreeOverChord: 'b3',
      degreeOverKey: 'b3',
      harmonicFunction: 'chord_tone_3rd' as const,
      functionReasonPt: '3ª menor de Am (define o caráter menor).',
      inferredContext: {
        scaleId: 'harmonic_min',
        scaleName: 'A Menor Harmônica',
        arpeggioTag: 'Am',
        dnaTag: 'kiko_angra',
      },
      technique: '↓',
      phraseId: 1,
    },
    {
      index: 2,
      measure: 1,
      beatInBar: 2,
      startSec: 0.5,
      durSec: 0.25,
      dur: '16',
      dotted: false,
      tuplet: null,
      string: 1,
      fret: 12,
      midi: 76,
      noteName: 'E',
      octave: 5,
      activeChord: { symbol: 'Am', rootPc: 9, quality: 'm', roman: 'i' },
      semitonesFromChordRoot: 7,
      degreeOverChord: '5',
      degreeOverKey: '5',
      harmonicFunction: 'chord_tone_5th' as const,
      functionReasonPt: '5ª justa do arpejo Am.',
      inferredContext: {
        scaleId: 'harmonic_min',
        scaleName: 'A Menor Harmônica',
        arpeggioTag: 'Am',
        dnaTag: 'kiko_angra',
      },
      technique: '↓',
      phraseId: 1,
    },
    {
      index: 3,
      measure: 2,
      beatInBar: 1,
      startSec: 2.14,
      durSec: 0.25,
      dur: '16',
      dotted: false,
      tuplet: null,
      string: 1,
      fret: 16,
      midi: 80,
      noteName: 'G#',
      octave: 5,
      activeChord: { symbol: 'E7', rootPc: 4, quality: '7', roman: 'V7' },
      semitonesFromChordRoot: 4,
      degreeOverChord: '3',
      degreeOverKey: '7',
      harmonicFunction: 'chord_tone_3rd' as const,
      functionReasonPt: 'Sensível (3ª maior de E7) criando tensão dominante.',
      inferredContext: {
        scaleId: 'phrygian_dom',
        scaleName: 'E Frígio Dominante',
        arpeggioTag: 'E7',
        dnaTag: 'kiko_angra',
      },
      technique: 'h',
      phraseId: 1,
    },
  ],
  variations: [
    {
      id: 'var_octave_up',
      title: 'Variação 1 — Oitava + Enclosure',
      descriptionPt: 'Aproxima a 3ª do acorde com enclosure cromático.',
      targetKeyName: 'C minor',
      eventsPreview: [
        { string: 1, fret: 15, midi: 79, noteName: 'G', degreeOverChord: '5' },
      ],
    },
  ],
  stats: {
    totalNotes: 4,
    totalMeasures: 2,
    totalPhrases: 1,
    chordTonePct: 100,
    tensionPct: 0,
    chromaticPct: 0,
    dominantDna: 'kiko_angra',
  },
};

function buildTransposedSampleScore() {
  return {
    ...SAMPLE_DECONSTRUCT_RESPONSE,
    title: 'Neoclassical Harmonic Minor Etude (Cm)',
    keyRootPc: 0,
    keyName: 'C minor',
    chords: [
      {
        bar: 1,
        beatStart: 1,
        startSec: 0,
        endSec: 2.14,
        symbol: 'Cm',
        rootPc: 0,
        quality: 'm',
        chordPcs: [0, 3, 7],
        guideTonePcs: [3, 7],
        roman: 'i',
      },
      {
        bar: 2,
        beatStart: 1,
        startSec: 2.14,
        endSec: 4.28,
        symbol: 'G7',
        rootPc: 7,
        quality: '7',
        chordPcs: [7, 11, 2, 5],
        guideTonePcs: [11, 5],
        roman: 'V7',
      },
    ],
    phrases: [
      {
        phraseId: 1,
        label: 'Frase 1 — Arpejo Cm + Sensível B',
        startBar: 1,
        endBar: 2,
        startEventIndex: 0,
        endEventIndex: 3,
        primaryScale: 'C Menor Harmônica',
        primaryArpeggio: 'Cm',
        dnaPattern: 'kiko_angra',
        summaryPt: 'Arpejo menor sobre Cm seguido de sensível B preparando G7.',
      },
    ],
    events: [
      {
        ...SAMPLE_DECONSTRUCT_RESPONSE.events[0],
        fret: 17,
        midi: 72,
        noteName: 'C',
        activeChord: { symbol: 'Cm', rootPc: 0, quality: 'm', roman: 'i' },
        functionReasonPt: 'Tônica de Cm (pouso estável no tempo 1).',
        inferredContext: {
          scaleId: 'harmonic_min',
          scaleName: 'C Menor Harmônica',
          arpeggioTag: 'Cm',
          dnaTag: 'kiko_angra',
        },
      },
      {
        ...SAMPLE_DECONSTRUCT_RESPONSE.events[1],
        fret: 16,
        midi: 75,
        noteName: 'Eb',
        activeChord: { symbol: 'Cm', rootPc: 0, quality: 'm', roman: 'i' },
        functionReasonPt: '3ª menor de Cm (define o caráter menor).',
        inferredContext: {
          scaleId: 'harmonic_min',
          scaleName: 'C Menor Harmônica',
          arpeggioTag: 'Cm',
          dnaTag: 'kiko_angra',
        },
      },
      {
        ...SAMPLE_DECONSTRUCT_RESPONSE.events[2],
        fret: 15,
        midi: 79,
        noteName: 'G',
        activeChord: { symbol: 'Cm', rootPc: 0, quality: 'm', roman: 'i' },
        functionReasonPt: '5ª justa do arpejo Cm.',
        inferredContext: {
          scaleId: 'harmonic_min',
          scaleName: 'C Menor Harmônica',
          arpeggioTag: 'Cm',
          dnaTag: 'kiko_angra',
        },
      },
      {
        ...SAMPLE_DECONSTRUCT_RESPONSE.events[3],
        fret: 19,
        midi: 83,
        noteName: 'B',
        activeChord: { symbol: 'G7', rootPc: 7, quality: '7', roman: 'V7' },
        functionReasonPt: 'Sensível (3ª maior de G7) criando tensão dominante.',
        inferredContext: {
          scaleId: 'phrygian_dom',
          scaleName: 'G Frígio Dominante',
          arpeggioTag: 'G7',
          dnaTag: 'kiko_angra',
        },
      },
    ],
  };
}

function createStudioFetchMock(overrides?: Record<string, unknown>) {
  return vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

    if (url.startsWith('/api/gp/export_gp5')) {
      return new Response(new Uint8Array([0x46, 0x49, 0x43, 0x48, 0x50, 0x52, 0x4f, 0x56, 0x35]), {
        status: 200,
        headers: {
          'Content-Type': 'audio/x-guitar-pro',
          'Content-Disposition': 'attachment; filename="solo.gp5"',
        },
      });
    }

    let body: unknown = { ok: true };
    if (url.startsWith('/api/status')) {
      body = {
        ok: true,
        app: 'ArtGuitar',
        version: '4.0.0',
        guitar_pro_exe: '',
        counts: { courses: 72, videos: 1200, pdfs: 400, gp: 600, audios: 6500, completed: 12 },
        folders: [],
      };
    } else if (url.startsWith('/api/dashboard')) {
      body = {
        ok: true,
        radar: {
          technique_speed: 60,
          timing_precision: 65,
          pitch_accuracy: 70,
          fretboard_mastery: 72,
          harmony_theory: 68,
          repertoire_courses: 55,
        },
        kpis: {
          completed_lessons: 12,
          total_takes: 30,
          avg_score: 84,
          avg_offset_ms: -4,
          tendency: 'tight',
          peak_bpm: 132,
          week_minutes: 180,
          streak_days: 5,
          user_licks_count: 4,
          saved_progressions: 3,
          converted_tabs: 2,
        },
        recent_takes: [],
        recent_sessions: [],
        bookmarks: [],
        last_progress: null,
      };
    } else if (url.startsWith('/api/courses/1')) {
      body = {
        ok: true,
        course: { id: 1, title: 'Curso 1', video_count: 10, pdf_count: 2, gp_count: 3, audio_count: 4, image_count: 0, completed_lessons: 1 },
        modules: [],
      };
    } else if (url.startsWith('/api/courses')) {
      body = { ok: true, courses: [{ id: 1, title: 'Curso 1' }] };
    } else if (url.startsWith('/api/progressions')) {
      body = { ok: true, progressions: [] };
    } else if (url.startsWith('/api/progress')) {
      body = { ok: true, progress: [] };
    } else if (url.startsWith('/api/academy/curriculum')) {
      body = { ok: true, profile: { onboarding_completed: true, current_stage_id: 1 }, stages: [] };
    } else if (url.startsWith('/api/academy/profile')) {
      body = { ok: true, profile: { onboarding_completed: true, current_stage_id: 1, current_stage_title: 'Etapa 1' } };
    } else if (url.startsWith('/api/solo/samples')) {
      body = {
        ok: true,
        samples: [
          {
            id: 'neoclassical_am',
            title: 'Neoclassical Harmonic Minor Etude (Am)',
            format: 'ascii_tab',
            chordsText: 'Am | F | Dm | E7',
            contentText: SAMPLE_ASCII_TAB,
          },
          {
            id: 'fusion_251',
            title: 'Fusion Enclosure II-V-I (Dm7-G7-Cmaj7)',
            format: 'ascii_tab',
            chordsText: 'Dm7 | G7 | Cmaj7',
            contentText: SAMPLE_ASCII_TAB,
          },
          {
            id: 'southern_hybrid_g',
            title: 'Southern Pentatonic Hybrid (G)',
            format: 'ascii_tab',
            chordsText: 'G7 | C7 | D7',
            contentText: SAMPLE_ASCII_TAB,
          },
        ],
      };
    } else if (url.startsWith('/api/solo/deconstruct')) {
      body = SAMPLE_DECONSTRUCT_RESPONSE;
    } else if (url.startsWith('/api/solo/transpose')) {
      body = buildTransposedSampleScore();
    } else if (url.startsWith('/api/licks')) {
      body = { ok: true, licks: [], lick: { id: 101, title: 'DNA Variation', root_pc: 7 } };
    } else if (url.startsWith('/api/repertoire/projects')) {
      body = { ok: true, projects: [] };
    } else if (url.startsWith('/api/backing-tracks')) {
      body = {
        ok: true,
        tracks: [],
        total_matched: 0,
        counts: { total: 0, uploads: 0, favorites: 0, drums: 0, bt: 0 },
        courses: [],
      };
    } else if (url.startsWith('/api/stems/status')) {
      body = {
        ok: true,
        track_key: 'user:1',
        model: 'htdemucs_6s',
        safe_key: 'user_1',
        status: 'idle',
        progress_pct: 0,
        cached: false,
        demucs_ready: true,
        cuda_available: false,
        stems: [],
      };
    } else if (url.startsWith('/api/diary/takes')) {
      body = { ok: true, takes: [] };
    }

    if (overrides && Object.prototype.hasOwnProperty.call(overrides, url)) {
      body = overrides[url];
    }

    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });
}

function getBinarySize(val: unknown): number {
  if (!val) return 0;
  if (typeof Blob !== 'undefined' && val instanceof Blob) return val.size;
  if (val instanceof ArrayBuffer) return val.byteLength;
  if (ArrayBuffer.isView(val)) return val.byteLength;
  if (typeof val === 'object' && val !== null && 'byteLength' in val && typeof (val as { byteLength: unknown }).byteLength === 'number') {
    return (val as { byteLength: number }).byteLength;
  }
  return 0;
}

function resetStudioStore() {
  const s = useStudioStore.getState();
  s.setActiveSpace('today');
  s.setTodaySubTab('session');
  s.setFretboardSubTab('scales');
  s.setStudioBandSubTab('backing');
  s.setPluggedSubTab('arena');
  s.setSchoolSubTab('academy');
  s.setRootPc(9);
  s.setScaleId('minor');
  s.setTuningId('standard');
  s.setDisplayMode('notes');
  s.setMaxFret(22);
  s.setLeftHanded(false);
  s.setEvalTarget(null);
}

beforeEach(() => {
  localStorage.clear();
  resetStudioStore();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// ============================================================================
// TIER 1 — FEATURE COVERAGE (Happy Paths across F1–F6, >=5 per feature area)
// ============================================================================
describe('Tier 1 — Feature Coverage', () => {
  // ---------------- F1: Destrinchador de Solos (5 tests) ----------------
  it('T1.1 (F1/R1): SoloDeconstructorView renders multi-format dropzone/paste/sample loader controls without NaN', async () => {
    const mod = await loadModuleBySuffix(['/SoloDeconstructorView.tsx']);
    const SoloDeconstructorComp = pickExport<React.ComponentType<Record<string, unknown>>>(mod, [
      'SoloDeconstructorView',
    ]);
    expect(SoloDeconstructorComp, 'SoloDeconstructorView component must exist (M3)').toBeDefined();
    const SoloDeconstructorView = SoloDeconstructorComp!;

    const html = renderToStaticMarkup(
      <PersistentAudioHost onNotify={() => {}}>
        <SoloDeconstructorView onSendToStudio={() => {}} onExportGP8={() => {}} onNotify={() => {}} />
      </PersistentAudioHost>
    );
    const lower = html.toLowerCase();
    expect(lower).toMatch(/destrinchador|solo/);
    expect(lower).toMatch(/<textarea|colar|paste/);
    expect(lower).toMatch(/type="file"|drop|arraste|arquivo/);
    expect(lower).toMatch(/amostra|exemplo|sample/);
    expect(html).not.toContain('**');
    expect(html).not.toContain('NaN');
  });

  it('T1.2 (F1/R1): SoloDeconstructorView renders data-driven note inspector, fretboard, TAB & Speed Trainer when given initialScore', async () => {
    const mod = await loadModuleBySuffix(['/SoloDeconstructorView.tsx']);
    const SoloDeconstructorComp = pickExport<React.ComponentType<Record<string, unknown>>>(mod, [
      'SoloDeconstructorView',
    ]);
    expect(SoloDeconstructorComp).toBeDefined();
    const SoloDeconstructorView = SoloDeconstructorComp!;

    const html = renderToStaticMarkup(
      <PersistentAudioHost onNotify={() => {}}>
        <SoloDeconstructorView
          initialScore={SAMPLE_DECONSTRUCT_RESPONSE}
          onSendToStudio={() => {}}
          onExportGP8={() => {}}
          onNotify={() => {}}
        />
      </PersistentAudioHost>
    );

    // Must render concrete data from SAMPLE_DECONSTRUCT_RESPONSE (blocks placeholder false passes)
    expect(html).toContain('Neoclassical Harmonic Minor Etude (Am)');
    expect(html).toContain('G#');
    expect(html).toContain('b3');
    expect(html).toContain('Sensível');
    expect(html).toContain('E Frígio Dominante');
    expect(html).toContain('A Menor Harmônica');
    expect(html).toContain('Frase 1');
    expect(html).toContain('Variação 1');
    expect(html).toMatch(/<table|<th/i);
    expect(html).toContain('gap-fretboard-svg');
    expect(html).toContain('dark-console');
    expect(html.toLowerCase()).toMatch(/65%|100%/);
    expect(html.toLowerCase()).toContain('loop');
    expect(html).not.toContain('NaN');
  });

  it('T1.3 (F1/Contract#1): apiClient solo endpoints send exact HTTP methods, JSON payloads & exportGp5 returns binary data', async () => {
    const fetchMock = createStudioFetchMock();
    vi.stubGlobal('fetch', fetchMock);

    const deconstructFn = getApiBinding(['deconstructSolo', 'soloDeconstruct', 'analyzeSolo']);
    const transposeFn = getApiBinding(['transposeSolo', 'soloTranspose']);
    const samplesFn = getApiBinding(['getSoloSamples', 'listSoloSamples', 'soloSamples']);
    const exportGp5Fn = getApiBinding(['exportGp5', 'exportGP5', 'downloadGp5']);

    expect(deconstructFn, 'apiClient must expose deconstructSolo (/api/solo/deconstruct)').toBeTypeOf('function');
    expect(transposeFn, 'apiClient must expose transposeSolo (/api/solo/transpose)').toBeTypeOf('function');
    expect(samplesFn, 'apiClient must expose getSoloSamples (/api/solo/samples)').toBeTypeOf('function');
    expect(exportGp5Fn, 'apiClient must expose exportGp5 (/api/gp/export_gp5)').toBeTypeOf('function');

    const samplesRes = (await samplesFn!()) as { ok?: boolean; samples?: unknown[] } | null;
    expect(samplesRes?.ok).toBe(true);
    expect(samplesRes?.samples?.length).toBeGreaterThanOrEqual(3);

    const decRes = (await deconstructFn!({
      format: 'ascii_tab',
      contentText: SAMPLE_ASCII_TAB,
      chordsText: 'Am | E7',
    })) as typeof SAMPLE_DECONSTRUCT_RESPONSE | null;
    expect(decRes?.ok).toBe(true);
    expect(decRes?.events.length).toBe(4);

    const trRes = (await transposeFn!({
      score: SAMPLE_DECONSTRUCT_RESPONSE,
      targetRootPc: 0,
    })) as typeof SAMPLE_DECONSTRUCT_RESPONSE | null;
    expect(trRes?.ok).toBe(true);
    expect(trRes?.keyRootPc).toBe(0);

    const gp5Out = await exportGp5Fn!({
      title: 'Solo Export',
      bpm: 112,
      beats: [{ dur: '8', tech: '↓', notes: [{ s: 1, f: 12 }] }],
    });
    expect(getBinarySize(gp5Out)).toBeGreaterThan(0);

    // Inspect fetchMock.mock.calls for HTTP methods & serialized JSON request bodies
    const calls = fetchMock.mock.calls;
    const samplesCall = calls.find((c) => String(c[0]).includes('/api/solo/samples'));
    expect(samplesCall).toBeDefined();
    expect(samplesCall![1]?.method ?? 'GET').toBe('GET');

    const decCall = calls.find((c) => String(c[0]).includes('/api/solo/deconstruct'));
    expect(decCall).toBeDefined();
    expect(decCall![1]?.method).toBe('POST');
    const decPayload = JSON.parse(String(decCall![1]?.body)) as Record<string, unknown>;
    expect(decPayload.format).toBe('ascii_tab');
    expect(decPayload.contentText).toBe(SAMPLE_ASCII_TAB);
    expect(decPayload.chordsText).toBe('Am | E7');

    const trCall = calls.find((c) => String(c[0]).includes('/api/solo/transpose'));
    expect(trCall).toBeDefined();
    expect(trCall![1]?.method).toBe('POST');
    const trPayload = JSON.parse(String(trCall![1]?.body)) as Record<string, unknown>;
    expect(trPayload.targetRootPc).toBe(0);
    expect(trPayload.score).toBeDefined();

    const gp5Call = calls.find((c) => String(c[0]).includes('/api/gp/export_gp5'));
    expect(gp5Call).toBeDefined();
    expect(gp5Call![1]?.method).toBe('POST');
    const gp5Payload = JSON.parse(String(gp5Call![1]?.body)) as { beats?: unknown[]; bpm?: number };
    expect(Array.isArray(gp5Payload.beats)).toBe(true);
    expect(gp5Payload.beats!.length).toBeGreaterThan(0);
    expect(gp5Payload.bpm).toBe(112);
  });

  it('T1.4 (F1/Contract#1): SoloScore note-by-note schema enforces 100% note coverage, degrees, harmonicFunction, context & phrases', () => {
    const score = SAMPLE_DECONSTRUCT_RESPONSE;
    expect(score.events.length).toBe(score.stats.totalNotes);
    expect(score.phrases.length).toBe(score.stats.totalPhrases);
    for (const ev of score.events) {
      expect(ev.noteName.length).toBeGreaterThan(0);
      expect(ev.degreeOverChord.length).toBeGreaterThan(0);
      expect(ev.degreeOverKey.length).toBeGreaterThan(0);
      expect(ev.harmonicFunction.length).toBeGreaterThan(0);
      expect(ev.functionReasonPt.length).toBeGreaterThan(5);
      expect(ev.inferredContext.scaleName.length).toBeGreaterThan(0);
      expect(ev.inferredContext.arpeggioTag.length).toBeGreaterThan(0);
      expect(ev.inferredContext.dnaTag.length).toBeGreaterThan(0);
      expect(ev.activeChord.symbol.length).toBeGreaterThan(0);
      expect(ev.phraseId).toBeGreaterThan(0);
    }
  });

  it('T1.5 (F1/R1): SoloDeconstructorView renders chord progression badges & 12-key transposer / variation cards from initialScore', async () => {
    const mod = await loadModuleBySuffix(['/SoloDeconstructorView.tsx']);
    const SoloDeconstructorView = pickExport<React.ComponentType<Record<string, unknown>>>(mod, [
      'SoloDeconstructorView',
    ])!;
    expect(SoloDeconstructorView).toBeDefined();

    const html = renderToStaticMarkup(
      <PersistentAudioHost onNotify={() => {}}>
        <SoloDeconstructorView
          initialScore={SAMPLE_DECONSTRUCT_RESPONSE}
          onSendToStudio={() => {}}
          onExportGP8={() => {}}
          onNotify={() => {}}
        />
      </PersistentAudioHost>
    );
    expect(html).toContain('Am');
    expect(html).toContain('E7');
    expect(html).toContain('Variação 1 — Oitava + Enclosure');
    expect(html).toContain('C minor');
    expect(html.toLowerCase()).toMatch(/transpo/);
    expect(html).not.toContain('NaN');
  });

  // ---------------- F2: DB Preservation, Shell, Store & Routes (5 tests) ----------------
  it('T1.6 (F2/R2): Shell renders all 6 MainTabId workspaces including dissector, StudioRackModal & studio_bridge absent', () => {
    const rackFiles = Object.keys(DISCOVERED_MODULES).filter(
      (p) => p.toLowerCase().includes('studiorack') || p.toLowerCase().includes('studio_bridge')
    );
    expect(rackFiles).toEqual([]);

    const appHtml = renderToStaticMarkup(<App />);
    expect(appHtml).toContain('Estúdio &amp; Solos');
    expect(appHtml).toContain('Braço &amp; Escalas');
    expect(appHtml).toContain('Acervo &amp; Prática');
    expect(appHtml).toContain('Teoria Viva');
    expect(appHtml).toContain('Plugar Guitarra');
    expect(appHtml.toLowerCase()).not.toContain('studiorackmodal');
    expect(appHtml).not.toContain('**');
    expect(appHtml).not.toContain('NaN');
  });

  it('T1.7 (F2/R2): Store deep-link actions transition cleanly across all 6 workspaces without broken destinations', () => {
    const store = useStudioStore.getState();

    store.openDissector();
    expect(useStudioStore.getState().activeSpace).toBe('dissector');

    store.openFretboard({ rootPc: 4, scaleId: 'phrygian_dom', subTab: 'harmony', harmonyMode: 'modal' });
    expect(useStudioStore.getState().activeSpace).toBe('fretboard');
    expect(useStudioStore.getState().rootPc).toBe(4);
    expect(useStudioStore.getState().scaleId).toBe('phrygian_dom');
    expect(useStudioStore.getState().fretboardSubTab).toBe('harmony');
    expect(useStudioStore.getState().harmonyMode).toBe('modal');

    store.openStudioBand({ subTab: 'repertoire', trackKey: 'user:9', loopA: 12, loopB: 28, speed: 0.6 });
    expect(useStudioStore.getState().activeSpace).toBe('studio_band');
    expect(useStudioStore.getState().studioBandSubTab).toBe('repertoire');
    expect(useStudioStore.getState().pendingTrack?.trackKey).toBe('user:9');
    expect(useStudioStore.getState().pendingTrack?.speed).toBe(0.6);

    store.openPlugged('bends');
    expect(useStudioStore.getState().activeSpace).toBe('plugged');
    expect(useStudioStore.getState().pluggedSubTab).toBe('bends');

    store.openSchoolCourse(42);
    expect(useStudioStore.getState().activeSpace).toBe('school');
    expect(useStudioStore.getState().schoolSubTab).toBe('library');
    expect(useStudioStore.getState().libraryCourseId).toBe(42);

    store.openLickLab();
    expect(useStudioStore.getState().activeSpace).toBe('school');
    expect(useStudioStore.getState().schoolSubTab).toBe('licklab');

    const scorePayload: StudioScorePayload = {
      title: 'Teste DeepLink',
      bpm: 120,
      rootPc: 9,
      beats: [{ dur: '8', tech: '↓', notes: [{ s: 1, f: 12 }] }],
    };
    store.openTabStudio(scorePayload);
    expect(useStudioStore.getState().activeSpace).toBe('studio_band');
    expect(useStudioStore.getState().studioBandSubTab).toBe('tab');
    expect(useStudioStore.getState().studioPayload?.title).toBe('Teste DeepLink');
  });

  it('T1.8 (F2/R2): All core workspace shells render non-empty distinct markup without NaN', () => {
    const dashHtml = renderToStaticMarkup(
      <DashboardView onNavigate={() => {}} onLaunchEvaluator={() => {}} onOpenFretboard={() => {}} />
    );
    expect(dashHtml).toContain('TREINO GUIADO DE HOJE');
    expect(dashHtml).not.toContain('NaN');

    const fbHtml = renderToStaticMarkup(
      <FretboardWorkspace initialRootPc={9} initialScaleId="minor" onSendToStudio={() => {}} onNotify={() => {}} />
    );
    expect(fbHtml).toContain('gap-fretboard-svg');
    expect(fbHtml).not.toContain('NaN');

    const bandHtml = renderToStaticMarkup(
      <PersistentAudioHost onNotify={() => {}}>
        <StudioBandWorkspace onExportGP8={() => {}} onOpenLocalGP8={() => {}} onNotify={() => {}} />
      </PersistentAudioHost>
    );
    expect(bandHtml).toContain('Backing Tracks &amp; Stems');
    expect(bandHtml).not.toContain('NaN');

    const pluggedHtml = renderToStaticMarkup(
      <PluggedWorkspace onLaunchEvaluator={() => {}} onSendToStudio={() => {}} onNotify={() => {}} />
    );
    expect(pluggedHtml).toContain('Arena &amp; Técnica');
    expect(pluggedHtml).not.toContain('NaN');

    const schoolHtml = renderToStaticMarkup(
      <SchoolWorkspace
        progressMap={new Map()}
        onToggleComplete={() => {}}
        onExportGP8={() => {}}
        onOpenLocalGP8={() => {}}
        onRefreshStatus={() => {}}
        onNotify={() => {}}
      />
    );
    expect(schoolHtml).toContain('Academia &amp; Teoria Aplicada');
    expect(schoolHtml).not.toContain('NaN');
  });

  it('T1.9 (F2/R2): Studio store preserves shared musical context, themes, wood finishes & global drone state', () => {
    const s = useStudioStore.getState();
    s.setRootPc(4);
    s.setScaleId('dorian');
    s.setTuningId('drop_d');
    s.setDisplayMode('intervals');
    s.setMaxFret(24);
    s.setLeftHanded(true);
    s.setTheme('fortin');
    s.setWood('maple');
    s.setDroneState({ on: true, root: 4, flavor: 'minor' });

    const next = useStudioStore.getState();
    expect(next.rootPc).toBe(4);
    expect(next.scaleId).toBe('dorian');
    expect(next.tuningId).toBe('drop_d');
    expect(next.displayMode).toBe('intervals');
    expect(next.maxFret).toBe(24);
    expect(next.leftHanded).toBe(true);
    expect(next.theme).toBe('fortin');
    expect(next.wood).toBe('maple');
    expect(next.droneOn).toBe(true);
    expect(next.droneRoot).toBe(4);
    expect(next.droneFlavor).toBe('minor');
  });

  it('T1.10 (F2/R2): apiClient preserved endpoints (/api/status, /api/dashboard, /api/courses, /api/academy/curriculum, /api/licks, /api/repertoire/projects) resolve accurately', async () => {
    const fetchMock = createStudioFetchMock();
    vi.stubGlobal('fetch', fetchMock);

    const status = await apiClient.getStatus();
    expect(status?.ok).toBe(true);
    expect(status?.counts.courses).toBe(72);

    const dash = await apiClient.getDashboard();
    expect(dash?.ok).toBe(true);
    expect(dash?.kpis.total_takes).toBe(30);

    const courses = await apiClient.getCourses();
    expect(courses?.ok).toBe(true);

    const curr = await apiClient.getAcademyCurriculum();
    expect(curr?.ok).toBe(true);

    const licks = await apiClient.listUserLicks();
    expect(licks?.ok).toBe(true);

    const rep = await apiClient.listRepertoireProjects();
    expect(rep?.ok).toBe(true);

    const urls = fetchMock.mock.calls.map((c) => String(c[0]));
    expect(urls).toContain('/api/status');
    expect(urls).toContain('/api/dashboard');
    expect(urls).toContain('/api/courses');
    expect(urls).toContain('/api/academy/curriculum');
    expect(urls).toContain('/api/licks');
    expect(urls).toContain('/api/repertoire/projects');
  });

  // ---------------- F3: FretForge Studio Integrations (5 tests) ----------------
  it('T1.11 (F3/R3.1): TopGuitarInputBar & PersistentAudioHost expose Plugar Guitarra & ALL Contract #2 fields', async () => {
    const mod = await loadModuleBySuffix(['/TopGuitarInputBar.tsx']);
    const TopBarComp = pickExport<React.ComponentType<Record<string, unknown>>>(mod, [
      'TopGuitarInputBar',
    ]);
    expect(TopBarComp, 'TopGuitarInputBar component must exist (M1)').toBeDefined();
    const TopGuitarInputBar = TopBarComp!;

    const ctxBox: { value: Record<string, unknown> | null } = { value: null };
    const ContextProbe: React.FC = () => {
      ctxBox.value = usePersistentAudio() as unknown as Record<string, unknown>;
      return <TopGuitarInputBar />;
    };

    const html = renderToStaticMarkup(
      <PersistentAudioHost onNotify={() => {}}>
        <ContextProbe />
      </PersistentAudioHost>
    );

    expect(html).toContain('Plugar Guitarra');
    expect(html).toContain('±0¢');
    expect(html).toContain('STANDBY');
    expect(html).toContain('ms');
    expect(html).not.toContain('NaN');

    expect(ctxBox.value).not.toBeNull();
    const capturedCtx = ctxBox.value!;
    // Full Contract #2 assertion
    expect(capturedCtx).toHaveProperty('liveInputEnabled');
    expect(typeof capturedCtx.toggleLiveInput).toBe('function');
    expect(capturedCtx).toHaveProperty('livePitch');
    expect(capturedCtx).toHaveProperty('inputMeter');
    expect(capturedCtx).toHaveProperty('lastOnset');
    expect(capturedCtx).toHaveProperty('audioCtx');
    expect(typeof capturedCtx.inputDeviceId).toBe('string');
    expect(typeof capturedCtx.setInputDeviceId).toBe('function');
    expect(typeof capturedCtx.noiseGate).toBe('number');
    expect(typeof capturedCtx.setNoiseGate).toBe('function');
    expect(typeof capturedCtx.latencyCompMs).toBe('number');
    expect(typeof capturedCtx.setLatencyCompMs).toBe('function');
  });

  it('T1.12 (F3/R3.2): InteractiveFretboard supports liveMidi, liveCents & liveDegreeLabel emerald reactive highlight & HUD', () => {
    const html = renderToStaticMarkup(
      <InteractiveFretboard
        tuning={TUNINGS.standard}
        dots={[{ s: 2, f: 2, label: 'A', role: 'root' }]}
        liveMidi={69}
        liveCents={-4}
        liveDegreeLabel="b13"
      />
    );
    expect(html).toContain('gap-fretboard-svg');
    expect(html).toContain('AO VIVO');
    expect(html).toContain('A4');
    expect(html).toContain('-4¢');
    expect(html).toContain('b13');
    expect(html).toContain('#10e5a8');
    expect(html).not.toContain('NaN');
  });

  it('T1.13 (F3/R3.3): PluggedWorkspace integrates TimingHighwayCanvas (60fps <canvas>, ±22ms pocket & +4 BPM auto-ramp)', () => {
    expect(evaluateHighwayHit(0)).toEqual({ verdict: 'pocket', score: 100 });
    expect(evaluateHighwayHit(-22)).toEqual({ verdict: 'pocket', score: 100 });
    expect(evaluateHighwayHit(22)).toEqual({ verdict: 'pocket', score: 100 });
    expect(evaluateHighwayHit(-25).verdict).toBe('early');
    expect(evaluateHighwayHit(25).verdict).toBe('late');
    expect(nextAutoRampState(100, 1, 90, true)).toEqual({ nextBpm: 104, nextStreak: 0, ramped: true });

    // Assert PluggedWorkspace ITSELF renders TimingHighwayCanvas <canvas> and controls
    const pluggedHtml = renderToStaticMarkup(
      <PersistentAudioHost onNotify={() => {}}>
        <PluggedWorkspace onLaunchEvaluator={() => {}} onSendToStudio={() => {}} onNotify={() => {}} />
      </PersistentAudioHost>
    );
    expect(pluggedHtml).toContain('<canvas');
    expect(pluggedHtml).toContain('TIMING HIGHWAY 60FPS');
    expect(pluggedHtml).toContain('Auto-Ramp (+4 BPM)');
    expect(pluggedHtml).toContain('Pocket (±22ms)');
    expect(pluggedHtml).not.toContain('NaN');
  });

  it('T1.14 (F3/R3.4): SyntheticBandPanel renders Drums + Bass + E-Piano independent mutes across all 12 keys and 8+ styles with 0 MP3', async () => {
    const mod = await loadModuleBySuffix(['/SyntheticBandPanel.tsx']);
    const SynthBandComp = pickExport<React.ComponentType<Record<string, unknown>>>(mod, [
      'SyntheticBandPanel',
    ]);
    expect(SynthBandComp, 'SyntheticBandPanel component must exist (M1)').toBeDefined();
    const SyntheticBandPanel = SynthBandComp!;

    expect(BAND_STYLES.length).toBeGreaterThanOrEqual(8);
    const styleIds = BAND_STYLES.map((s) => s.id);
    expect(styleIds).toContain('ii_v_i_maj');
    expect(styleIds).toContain('dorian_fusion');
    expect(styleIds).toContain('blues_12');
    expect(styleIds).toContain('neoclassical_minor');

    for (let pc = 0; pc < 12; pc++) {
      useStudioStore.getState().setRootPc(pc as PitchClass);
      const keyName = spellPitchClass(pc as PitchClass, false);
      const html = renderToStaticMarkup(
        <PersistentAudioHost onNotify={() => {}}>
          <SyntheticBandPanel />
        </PersistentAudioHost>
      );
      expect(html).toContain(`Tom ${keyName}`);
      expect(html).toContain('Bateria');
      expect(html).toContain('Baixo');
      expect(html).toContain('Teclado');
      expect(html).toContain('ZERO MP3');
      expect(html.toLowerCase()).not.toContain('.mp3');
      expect(html).not.toContain('NaN');
    }
  });

  it('T1.15 (F3/R3.4): StudioBandWorkspace integrates SyntheticBandPanel on drums tab & renders all 5 studio sub-tabs', () => {
    const subTabs = ['backing', 'drums', 'looper', 'repertoire', 'tab'] as const;
    for (const sub of subTabs) {
      useStudioStore.getState().setStudioBandSubTab(sub);
      const html = renderToStaticMarkup(
        <PersistentAudioHost onNotify={() => {}}>
          <StudioBandWorkspace onExportGP8={() => {}} onOpenLocalGP8={() => {}} onNotify={() => {}} />
        </PersistentAudioHost>
      );
      expect(html.length).toBeGreaterThan(200);
      expect(html).not.toContain('NaN');
      if (sub === 'drums') {
        expect(html).toContain('BANDA SINTÉTICA WEBAUDIO');
        expect(html).toContain('Bateria');
        expect(html).toContain('Baixo');
        expect(html).toContain('Teclado');
      }
    }
  });

  // ---------------- F4: Laboratório DNA — 4 DNAs in 12 Keys (5 tests) ----------------
  it('T1.16 (F4/R4): DNA Kiko / Angra formula validates Contract #3, Sweep/Pedal/i-bVI-bVII-V7 & Harmonic Minor/Phrygian Dom', async () => {
    const engineMod = await loadModuleBySuffix(['/dnaSoloEngine.ts']);
    expect(engineMod, 'dnaSoloEngine.ts must exist (M4)').toBeDefined();
    const generateFn = pickExport<(dnaId: string, rootPc: PitchClass) => DnaFormulaContract>(engineMod, [
      'generateDnaFormula',
      'buildDnaFormula',
      'createDnaFormula',
    ]);
    expect(generateFn).toBeTypeOf('function');

    const kiko = generateFn!('kiko_angra', 4);
    assertValidDnaFormulaContract(kiko, 'kiko_angra');
    const corpus = `${kiko.title} ${kiko.subTechnique} ${kiko.progressionRoman} ${kiko.whyItWorksPt}`.toLowerCase();
    expect(corpus).toMatch(/sweep|pedal|harm[ôo]nic|fr[íi]gi|bvi|bvii|v7|sextina|3-nps/);
  });

  it('T1.17 (F4/R4): DNA Synyster Gates formula validates Contract #3, dim7 / Enclosures / 3rds Duets', async () => {
    const engineMod = await loadModuleBySuffix(['/dnaSoloEngine.ts']);
    expect(engineMod, 'dnaSoloEngine.ts must exist (M4)').toBeDefined();
    const generateFn = pickExport<(dnaId: string, rootPc: PitchClass) => DnaFormulaContract>(engineMod, [
      'generateDnaFormula',
      'buildDnaFormula',
      'createDnaFormula',
    ]);
    expect(generateFn).toBeTypeOf('function');

    const syn = generateFn!('synyster_gates', 2);
    assertValidDnaFormulaContract(syn, 'synyster_gates');
    const corpus = `${syn.title} ${syn.subTechnique} ${syn.whyItWorksPt}`.toLowerCase();
    expect(corpus).toMatch(/dim7|diminut|enclosure|3[ªa]s|dueto|gypsy/);
  });

  it('T1.18 (F4/R4): DNA Eric Johnson formula validates Contract #3, Fives / Spread Triads / String Skipping', async () => {
    const engineMod = await loadModuleBySuffix(['/dnaSoloEngine.ts']);
    expect(engineMod, 'dnaSoloEngine.ts must exist (M4)').toBeDefined();
    const generateFn = pickExport<(dnaId: string, rootPc: PitchClass) => DnaFormulaContract>(engineMod, [
      'generateDnaFormula',
      'buildDnaFormula',
      'createDnaFormula',
    ]);
    expect(generateFn).toBeTypeOf('function');

    const ej = generateFn!('eric_johnson', 7);
    assertValidDnaFormulaContract(ej, 'eric_johnson');
    const corpus = `${ej.title} ${ej.subTechnique} ${ej.whyItWorksPt}`.toLowerCase();
    expect(corpus).toMatch(/fives|grupos de 5|spread|tr[íi]ade|string skipping|salto|h[íi]brid/);
  });

  it('T1.19 (F4/R4): DNA Jeff Beck formula validates Contract #3, Micro-bends (¼T..1½T) / Pre-bends & ±12¢ cents meter link', async () => {
    const engineMod = await loadModuleBySuffix(['/dnaSoloEngine.ts']);
    expect(engineMod, 'dnaSoloEngine.ts must exist (M4)').toBeDefined();
    const generateFn = pickExport<(dnaId: string, rootPc: PitchClass) => DnaFormulaContract>(engineMod, [
      'generateDnaFormula',
      'buildDnaFormula',
      'createDnaFormula',
    ]);
    expect(generateFn).toBeTypeOf('function');

    const jb = generateFn!('jeff_beck', 9);
    assertValidDnaFormulaContract(jb, 'jeff_beck');
    const corpus = `${jb.title} ${jb.subTechnique} ${jb.whyItWorksPt}`.toLowerCase();
    expect(corpus).toMatch(/bend|micro|pre-bend|¼t|1\/4|±12¢|cents|vocal/);
  });

  it('T1.20 (F4/R4): DnaFormulaGeneratorPanel is integrated in LickEngineeringView with 4 DNAs, ±12¢ meter, Speed Trainer 65%->100% & GP5/TAB export', async () => {
    const panelMod = await loadModuleBySuffix(['/DnaFormulaGeneratorPanel.tsx']);
    const DnaPanelComp = pickExport<React.ComponentType<Record<string, unknown>>>(panelMod, [
      'DnaFormulaGeneratorPanel',
    ]);
    expect(DnaPanelComp, 'DnaFormulaGeneratorPanel component must exist (M4)').toBeDefined();
    const DnaFormulaGeneratorPanel = DnaPanelComp!;

    const panelHtml = renderToStaticMarkup(
      <DnaFormulaGeneratorPanel onSendToStudio={() => {}} onExportGP8={() => {}} onNotify={() => {}} />
    );
    const lower = panelHtml.toLowerCase();
    expect(lower).toContain('kiko');
    expect(lower).toContain('synyster');
    expect(lower).toContain('eric johnson');
    expect(lower).toContain('jeff beck');
    expect(panelHtml).toContain('±12¢');
    expect(lower).toContain('por que funciona');
    expect(lower).toMatch(/2 varia/);
    expect(lower).toContain('65%');
    expect(lower).toContain('100%');
    expect(lower).toMatch(/gp5|gp8|tab/);
    expect(panelHtml).not.toContain('NaN');

    // Verify DnaFormulaGeneratorPanel is mounted/accessible inside LickEngineeringView
    const lickLabHtml = renderToStaticMarkup(
      <LickEngineeringView
        onSendToStudio={() => {}}
        onExportGP8={() => {}}
        onLaunchEvaluator={() => {}}
        onNotify={() => {}}
      />
    );
    expect(lickLabHtml.toLowerCase()).toMatch(/f[óo]rmulas dna|gerador.*dna|laborat[óo]rio dna|kiko/);
    expect(lickLabHtml).not.toContain('NaN');
  });

  // ---------------- F5: Teoria Viva nos 12 Tons & Zero Raw ** (5 tests) ----------------
  it('T1.21 (F5/R5): LIVE_THEORY_MODULE_LIST has >=9 modules incl. triads_spread_caged, jazz_251_drop23 & country_hybrid_doublestops with zero fallthrough', () => {
    expect(LIVE_THEORY_MODULE_LIST.length).toBeGreaterThanOrEqual(9);
    const ids = LIVE_THEORY_MODULE_LIST.map((m) => m.id as string);
    expect(ids).toContain('triads_spread_caged');
    expect(ids).toContain('jazz_251_drop23');
    expect(ids).toContain('country_hybrid_doublestops');

    for (const meta of LIVE_THEORY_MODULE_LIST) {
      const mod = buildLiveTheoryModule(meta.id as LiveTheoryModuleId, 9);
      expect(mod.id).toBe(meta.id);
    }
  });

  it('T1.22 (F5/R5): ConservatoryTheoryView renders live 12-key selector, Harmonic Field, A vs B comparator, 4 styles & Quiz without **', () => {
    const html = renderToStaticMarkup(
      <ConservatoryTheoryView onOpenInFretboard={() => {}} onLaunchEvaluator={() => {}} onSendToStudio={() => {}} />
    );
    expect(html).toContain('TRANSPOR AULA AO VIVO');
    expect(html).toContain('CAMPO HARMÔNICO');
    expect(html).toContain('VS');
    expect(html).toContain('QUIZ DINÂMICO');
    expect(html).toContain('Rock &amp; Metal');
    expect(html).toContain('Blues');
    expect(html).toContain('Jazz');
    expect(html).toContain('Country');
    expect(html).not.toContain('**');
    expect(html).not.toContain('NaN');
  });

  it('T1.23 (F5/R5): Shared RichInlineText component parses **bold**, *italic* and `code` with zero literal ** markers', async () => {
    const mod = await loadModuleBySuffix(['/RichInlineText.tsx']);
    const RichInlineComp = pickExport<React.ComponentType<{ text: string }>>(mod, ['RichInlineText']);
    expect(RichInlineComp, 'Shared RichInlineText component must exist at components/RichInlineText.tsx (M5)').toBeDefined();
    const RichInlineText = RichInlineComp!;

    const html = renderToStaticMarkup(
      <RichInlineText text="Use **Spread Triads** com *palhetada híbrida* sobre `Cmaj7`." />
    );
    expect(html).toContain('<strong');
    expect(html).toContain('Spread Triads');
    expect(html).toContain('<em');
    expect(html).toContain('palhetada híbrida');
    expect(html).toContain('<code');
    expect(html).toContain('Cmaj7');
    expect(html).not.toContain('**');
  });

  it('T1.24 (F5/R5): All >=9 Living Theory modules build complete Harmonic Fields, A vs B midis, 4 styles, Quizzes & Etudes', () => {
    expect(LIVE_THEORY_MODULE_LIST.length).toBeGreaterThanOrEqual(9);
    for (const meta of LIVE_THEORY_MODULE_LIST) {
      const mod = buildLiveTheoryModule(meta.id as LiveTheoryModuleId, 4);
      expect(mod.id).toBe(meta.id);
      expect(mod.harmonicField.length).toBeGreaterThanOrEqual(3);
      expect(mod.comparisons.length).toBeGreaterThanOrEqual(2);
      for (const cmp of mod.comparisons) {
        expect(cmp.midisA.length).toBeGreaterThan(0);
        expect(cmp.midisB.length).toBeGreaterThan(0);
      }
      expect(mod.styleApplications.map((s) => s.style)).toEqual(['Rock & Metal', 'Blues', 'Jazz', 'Country']);
      expect(mod.quiz.length).toBeGreaterThanOrEqual(3);
      expect(mod.etudeBeats.length).toBeGreaterThan(0);
    }
  });

  it('T1.25 (F5/R5): AcademyView renders courses & theory cleanly without raw ** or NaN', () => {
    const html = renderToStaticMarkup(
      <AcademyView
        progressMap={new Map()}
        onToggleComplete={() => {}}
        onOpenInFretboard={() => {}}
        onSendToStudio={() => {}}
        onExportGP8={() => {}}
        onLaunchEvaluator={() => {}}
      />
    );
    expect(html).toContain('Academia ArtGuitar');
    expect(html).toContain('154 Aulas');
    expect(html).toContain('12 Capítulos');
    expect(html).not.toContain('**');
    expect(html).not.toContain('NaN');
  });

  // ---------------- F6: Repertório — 3 Copyright-Safe Templates (6 tests) ----------------
  it('T1.26 (F6/Contract#3): Structured RepertoireTemplate catalog exports all 3 Contract #3 templates (Nova Era, Save Me, Cliffs of Dover)', async () => {
    const templates = await loadRepertoireTemplates();
    expect(templates, 'RepertoireTemplate catalog must be exported (M5)').toBeDefined();
    expect(templates!.length).toBeGreaterThanOrEqual(3);

    const joinedTitles = templates!.map((t) => `${t.artist} — ${t.songTitle}`).join(' | ').toLowerCase();
    expect(joinedTitles).toContain('nova era');
    expect(joinedTitles).toContain('save me');
    expect(joinedTitles).toContain('cliffs of dover');

    for (const tpl of templates!) {
      expect(typeof tpl.id).toBe('string');
      expect(tpl.id.length).toBeGreaterThan(0);
      expect(typeof tpl.artist).toBe('string');
      expect(tpl.artist.length).toBeGreaterThan(0);
      expect(typeof tpl.songTitle).toBe('string');
      expect(tpl.songTitle.length).toBeGreaterThan(0);
      expect(tpl.targetBpm).toBeGreaterThan(40);
      expect(typeof tpl.style).toBe('string');
      expect(tpl.style.length).toBeGreaterThan(0);
      expect(typeof tpl.keyLabel).toBe('string');
      expect(tpl.keyLabel.length).toBeGreaterThan(0);
      expect(Array.isArray(tpl.sections)).toBe(true);
      expect(tpl.sections.length).toBeGreaterThanOrEqual(2);
      expect(typeof tpl.copyrightNotePt).toBe('string');
      expect(tpl.copyrightNotePt.length).toBeGreaterThan(10);
    }
  });

  it('T1.27 (F6/R5): Template "Angra — Nova Era" enforces Loop A-B targetPctSequence [60, 80, 100] & technical focus', async () => {
    const templates = await loadRepertoireTemplates();
    expect(templates).toBeDefined();
    const novaEra = templates!.find((t) => t.songTitle.toLowerCase().includes('nova era'));
    expect(novaEra, 'Angra — Nova Era template must exist').toBeDefined();
    expect(novaEra!.artist.toLowerCase()).toContain('angra');
    for (const sec of novaEra!.sections) {
      expect(sec.targetPctSequence).toEqual([60, 80, 100]);
      expect(sec.focusTechnique.length).toBeGreaterThan(3);
      expect(sec.loopBarsHint.length).toBeGreaterThan(1);
    }
  });

  it('T1.28 (F6/R5): Template "Avenged Sevenfold — Save Me" enforces Loop A-B targetPctSequence [60, 80, 100] & technical focus', async () => {
    const templates = await loadRepertoireTemplates();
    expect(templates).toBeDefined();
    const saveMe = templates!.find((t) => t.songTitle.toLowerCase().includes('save me'));
    expect(saveMe, 'Avenged Sevenfold — Save Me template must exist').toBeDefined();
    expect(saveMe!.artist.toLowerCase()).toContain('avenged sevenfold');
    for (const sec of saveMe!.sections) {
      expect(sec.targetPctSequence).toEqual([60, 80, 100]);
      expect(sec.focusTechnique.length).toBeGreaterThan(3);
      expect(sec.loopBarsHint.length).toBeGreaterThan(1);
    }
  });

  it('T1.29 (F6/R5): Template "Eric Johnson — Cliffs of Dover" enforces Loop A-B targetPctSequence [60, 80, 100] & technical focus', async () => {
    const templates = await loadRepertoireTemplates();
    expect(templates).toBeDefined();
    const cliffs = templates!.find((t) => t.songTitle.toLowerCase().includes('cliffs of dover'));
    expect(cliffs, 'Eric Johnson — Cliffs of Dover template must exist').toBeDefined();
    expect(cliffs!.artist.toLowerCase()).toContain('eric johnson');
    for (const sec of cliffs!.sections) {
      expect(sec.targetPctSequence).toEqual([60, 80, 100]);
      expect(sec.focusTechnique.length).toBeGreaterThan(3);
      expect(sec.loopBarsHint.length).toBeGreaterThan(1);
    }
  });

  it('T1.30 (F6/R5): RepertoireProjectsPanel renders all 3 templates, 60->80->100 Speed Trainer Loop A-B & Stem/Diary links', () => {
    const onOpenBackingLoop = vi.fn();
    const html = renderToStaticMarkup(
      <RepertoireProjectsPanel onOpenBackingLoop={onOpenBackingLoop} onNotify={() => {}} />
    );
    expect(html).toContain('Nova Era');
    expect(html).toContain('Save Me');
    expect(html).toContain('Cliffs of Dover');
    expect(html).toMatch(/60%.*80%.*100%|60\s*→\s*80\s*→\s*100/);
    expect(html.toLowerCase()).toMatch(/stems|demucs|diário|diary/);
    expect(html).not.toContain('NaN');
  });

  it('T1.31 (F6/R5): StemMixerPanel (Demucs 6 Stems) and EvolutionDiaryPanel render ready for Repertoire workflow without NaN', () => {
    const stemHtml = renderToStaticMarkup(
      <StemMixerPanel
        trackKey="user:1"
        trackTitle="Repertoire Backing"
        playing={false}
        currentTime={0}
        speed={0.6}
        masterVolume={0.85}
        loopA={10}
        loopB={25}
        loopEnabled={true}
      />
    );
    expect(stemHtml).toContain('SEPARADOR DE STEMS OFFLINE');
    expect(stemHtml).toContain('6 Stems');
    expect(stemHtml).not.toContain('NaN');

    const diaryHtml = renderToStaticMarkup(<EvolutionDiaryPanel />);
    expect(diaryHtml).toContain('DIÁRIO DE EVOLUÇÃO');
    expect(diaryHtml).not.toContain('NaN');
  });
});

// ============================================================================
// TIER 2 — BOUNDARY & CORNER CASES (>=5 per F1–F6, >=30 total)
// ============================================================================
describe('Tier 2 — Boundary & Corner Cases', () => {
  // ---------------- F1 Boundaries (5 tests) ----------------
  it('T2.1 (F1/R1): SoloDeconstructorView renders AND escapes adversarial XSS payloads in score title without raw <script> or <img> onerror', async () => {
    const mod = await loadModuleBySuffix(['/SoloDeconstructorView.tsx']);
    const SoloDeconstructorView = pickExport<React.ComponentType<Record<string, unknown>>>(mod, [
      'SoloDeconstructorView',
    ])!;
    expect(SoloDeconstructorView).toBeDefined();

    const xssTitle = '<script>alert("xss_probe")</script><img src=x onerror=alert(1)>';
    const xssScore = { ...SAMPLE_DECONSTRUCT_RESPONSE, title: xssTitle };
    const html = renderToStaticMarkup(
      <PersistentAudioHost onNotify={() => {}}>
        <SoloDeconstructorView
          initialScore={xssScore}
          initialTitle={xssTitle}
          onSendToStudio={() => {}}
          onNotify={() => {}}
        />
      </PersistentAudioHost>
    );

    // Must actually render the title (escaped) so placeholder shells cannot false-pass
    expect(html).toContain('xss_probe');
    expect(html).not.toContain('<script>alert');
    expect(html).not.toMatch(/<img[^>]+onerror/i);
    expect(html).not.toContain('NaN');
  });

  it('T2.2 (F1/R1): SoloDeconstructorView handles empty events, empty phrases & empty variations gracefully without NaN', async () => {
    const mod = await loadModuleBySuffix(['/SoloDeconstructorView.tsx']);
    const SoloDeconstructorView = pickExport<React.ComponentType<Record<string, unknown>>>(mod, [
      'SoloDeconstructorView',
    ])!;
    expect(SoloDeconstructorView).toBeDefined();

    const emptyScore = {
      ...SAMPLE_DECONSTRUCT_RESPONSE,
      title: 'Empty Solo Probe',
      events: [],
      phrases: [],
      variations: [],
      stats: { ...SAMPLE_DECONSTRUCT_RESPONSE.stats, totalNotes: 0, totalPhrases: 0 },
    };
    const html = renderToStaticMarkup(
      <PersistentAudioHost onNotify={() => {}}>
        <SoloDeconstructorView initialScore={emptyScore} onSendToStudio={() => {}} onNotify={() => {}} />
      </PersistentAudioHost>
    );
    expect(html).toContain('Empty Solo Probe');
    expect(html).not.toContain('NaN');
  });

  it('T2.3 (F1/R1): TabStrip handles empty beats, fret 24 high E, fret 0 low E & extreme ±12 transposition deltas cleanly', () => {
    const emptyHtml = renderToStaticMarkup(<TabStrip beats={[]} />);
    expect(emptyHtml).toContain('e|-');
    expect(emptyHtml).not.toContain('NaN');

    const highHtml = renderToStaticMarkup(
      <TabStrip
        beats={[
          { dur: '16', tech: 'full', notes: [{ s: 1, f: 24 }] },
          { dur: '16', tech: 'b', notes: [{ s: 6, f: 0 }] },
        ]}
        delta={12}
      />
    );
    expect(highHtml).toContain('24');
    expect(highHtml).not.toContain('NaN');

    const negDeltaHtml = renderToStaticMarkup(
      <TabStrip beats={[{ dur: '16', tech: '↓', notes: [{ s: 1, f: 2 }] }]} delta={-12} />
    );
    expect(negDeltaHtml).toContain('0');
    expect(negDeltaHtml).not.toContain('-10');
    expect(negDeltaHtml).not.toContain('NaN');
  });

  it('T2.4 (F1/Contract#1): apiClient solo endpoints handle HTTP 404/422/500, malformed JSON & network failures safely', async () => {
    const deconstructFn = getApiBinding(['deconstructSolo', 'soloDeconstruct', 'analyzeSolo']);
    const transposeFn = getApiBinding(['transposeSolo', 'soloTranspose']);
    expect(deconstructFn).toBeTypeOf('function');
    expect(transposeFn).toBeTypeOf('function');

    vi.stubGlobal('fetch', vi.fn(async () => new Response('not-valid-json', { status: 500 })));
    await expect(deconstructFn!({ format: 'ascii_tab', contentText: '' })).resolves.toBeNull();
    await expect(transposeFn!({ score: SAMPLE_DECONSTRUCT_RESPONSE, targetRootPc: -1 })).resolves.toBeNull();

    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: false, error: 'Unprocessable' }), { status: 422 })));
    const errRes = (await deconstructFn!({ format: 'ascii_tab', contentText: '' })) as { ok?: boolean } | null;
    expect(errRes === null || errRes.ok === false).toBe(true);

    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('ECONNREFUSED'))));
    await expect(deconstructFn!({ format: 'ascii_tab', contentText: '' })).resolves.toBeNull();
    await expect(transposeFn!({ score: SAMPLE_DECONSTRUCT_RESPONSE, targetRootPc: 0 })).resolves.toBeNull();
  });

  it('T2.5 (F1/R1): SoloDeconstructorView handles boundary events (fret 0, fret 24, rest, tuplet 6, dotted, empty technique)', async () => {
    const mod = await loadModuleBySuffix(['/SoloDeconstructorView.tsx']);
    const SoloDeconstructorView = pickExport<React.ComponentType<Record<string, unknown>>>(mod, [
      'SoloDeconstructorView',
    ])!;
    expect(SoloDeconstructorView).toBeDefined();

    const edgeScore = {
      ...SAMPLE_DECONSTRUCT_RESPONSE,
      title: 'Boundary Events Solo',
      events: [
        { ...SAMPLE_DECONSTRUCT_RESPONSE.events[0], index: 0, string: 6, fret: 0, midi: 40, noteName: 'E', dotted: true, tuplet: 6, technique: '' },
        { ...SAMPLE_DECONSTRUCT_RESPONSE.events[1], index: 1, string: 1, fret: 24, midi: 88, noteName: 'E', isRest: true, technique: '' },
      ],
      stats: { ...SAMPLE_DECONSTRUCT_RESPONSE.stats, totalNotes: 2 },
    };
    const html = renderToStaticMarkup(
      <PersistentAudioHost onNotify={() => {}}>
        <SoloDeconstructorView initialScore={edgeScore} onSendToStudio={() => {}} onNotify={() => {}} />
      </PersistentAudioHost>
    );
    expect(html).toContain('Boundary Events Solo');
    expect(html).not.toContain('NaN');
  });

  // ---------------- F2 Boundaries (5 tests) ----------------
  it('T2.6 (F2/R2): App & ConservatoryTheoryView survive corrupt localStorage JSON without throwing', () => {
    localStorage.setItem('artguitar_theme', 'unknown_legacy_theme');
    localStorage.setItem('artguitar_wood', 'corrupt_wood');
    localStorage.setItem('gap_local_progress', '{not-valid-json');
    localStorage.setItem('gap_theory_mastered', '[[broken');

    const appHtml = renderToStaticMarkup(<App />);
    expect(appHtml).toContain('ART<span>GUITAR</span>');
    expect(appHtml).not.toContain('NaN');

    const theoryHtml = renderToStaticMarkup(
      <ConservatoryTheoryView onOpenInFretboard={() => {}} onLaunchEvaluator={() => {}} onSendToStudio={() => {}} />
    );
    expect(theoryHtml).toContain('TRANSPOR AULA AO VIVO');
    expect(theoryHtml).not.toContain('NaN');
  });

  it('T2.7 (F2/R2): Store wraps negative/out-of-range rootPc via mod12 & handles null evalTarget / empty openStudioBand()', () => {
    const s = useStudioStore.getState();
    s.setRootPc(-1 as PitchClass);
    expect(useStudioStore.getState().rootPc).toBe(11);
    s.setRootPc(14 as PitchClass);
    expect(useStudioStore.getState().rootPc).toBe(2);

    s.setEvalTarget(null);
    expect(useStudioStore.getState().evalTarget).toBeNull();

    s.openStudioBand();
    expect(useStudioStore.getState().activeSpace).toBe('studio_band');
  });

  it('T2.8 (F2/R2): App renders resiliently even if activeSpace receives an invalid runtime key', () => {
    useStudioStore.getState().setActiveSpace('nonexistent_space' as unknown as MainTabId);
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('ART<span>GUITAR</span>');
    expect(html).toContain('Plugar Guitarra');
    expect(html).not.toContain('NaN');
  });

  it('T2.9 (F2/R2): apiClient handles HTTP 404/422/500 & network errors gracefully across all preserved routes', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('not-valid-json', { status: 404 })));
    await expect(apiClient.getStatus()).resolves.toBeNull();
    await expect(apiClient.getDashboard()).resolves.toBeNull();
    await expect(apiClient.getCourseDetail(999999)).resolves.toBeNull();
    await expect(apiClient.listRepertoireProjects()).resolves.toBeNull();

    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('Network down'))));
    await expect(apiClient.getStatus()).resolves.toBeNull();
    await expect(apiClient.saveUserLick({ title: 'x', root_pc: 0, scale_id: 'minor', bpm: 100, beats: [] })).resolves.toBeNull();
  });

  it('T2.10 (F2/R2): DashboardView & SchoolWorkspace handle empty progressMap and 0 vs 72 course counts cleanly', () => {
    const dashHtml = renderToStaticMarkup(
      <DashboardView onNavigate={() => {}} onLaunchEvaluator={() => {}} onOpenFretboard={() => {}} />
    );
    expect(dashHtml).toContain('TREINO GUIADO DE HOJE');
    expect(dashHtml).not.toContain('NaN');

    for (const cnt of [0, 72]) {
      const schHtml = renderToStaticMarkup(
        <SchoolWorkspace
          progressMap={new Map()}
          onToggleComplete={() => {}}
          onExportGP8={() => {}}
          onOpenLocalGP8={() => {}}
          onRefreshStatus={() => {}}
          onNotify={() => {}}
          totalCoursesCount={cnt}
        />
      );
      expect(schHtml).not.toContain('NaN');
      expect(schHtml).not.toContain('**');
    }
  });

  // ---------------- F3 Boundaries (5 tests) ----------------
  it('T2.11 (F3/R3.2): InteractiveFretboard extreme liveMidi (40..88, out-of-range 15/110) & ±12¢/±13¢ cents boundaries render cleanly', () => {
    const boundaryCases: Array<Record<string, unknown>> = [
      { liveMidi: null, liveCents: null, liveDegreeLabel: null },
      { liveMidi: 40, liveCents: -12, liveDegreeLabel: '1' },
      { liveMidi: 88, liveCents: 12, liveDegreeLabel: '1' },
      { liveMidi: 69, liveCents: 13, liveDegreeLabel: 'b3' },
      { liveMidi: 15, liveCents: -45, liveDegreeLabel: 'out' },
      { liveMidi: 110, liveCents: 45, liveDegreeLabel: 'out' },
    ];
    for (const extra of boundaryCases) {
      const html = renderToStaticMarkup(
        <InteractiveFretboard
          tuning={TUNINGS.standard}
          maxFret={24}
          leftHanded={true}
          dots={[{ s: 0, f: 24, label: 'E', role: 'root' }]}
          {...extra}
        />
      );
      expect(html).toContain('gap-fretboard-svg');
      expect(html).not.toContain('NaN');
    }
  });

  it('T2.12 (F3/R3.3): TimingHighwayCanvas handles extreme BPMs (40/240), empty notes & exact ±22ms pocket boundaries', () => {
    expect(evaluateHighwayHit(-22, 22)).toEqual({ verdict: 'pocket', score: 100 });
    expect(evaluateHighwayHit(22, 22)).toEqual({ verdict: 'pocket', score: 100 });
    expect(evaluateHighwayHit(-23, 22).verdict).toBe('early');
    expect(evaluateHighwayHit(23, 22).verdict).toBe('late');
    expect(nextAutoRampState(238, 1, 95, true)).toEqual({ nextBpm: 240, nextStreak: 0, ramped: true });

    for (const bpmVal of [40, 240]) {
      const html = renderToStaticMarkup(
        <TimingHighwayCanvas title="Extreme BPM" notes={[]} bpm={bpmVal} onChangeBpm={() => {}} />
      );
      expect(html).toContain('<canvas');
      expect(html).toContain(`${bpmVal} BPM`);
      expect(html).not.toContain('NaN');
    }
  });

  it('T2.13 (F3/R3.1): PersistentAudioHost & TopGuitarInputBar clamp noiseGate & latencyCompMs extreme inputs safely', () => {
    let setNoiseGateFn: ((g: number) => void) | null = null;
    let setLatencyFn: ((ms: number) => void) | null = null;
    let capturedGate = 0;
    let capturedLat = 0;

    const Probe: React.FC = () => {
      const ctx = usePersistentAudio();
      setNoiseGateFn = ctx.setNoiseGate;
      setLatencyFn = ctx.setLatencyCompMs;
      capturedGate = ctx.noiseGate;
      capturedLat = ctx.latencyCompMs;
      return null;
    };

    renderToStaticMarkup(
      <PersistentAudioHost onNotify={() => {}}>
        <Probe />
      </PersistentAudioHost>
    );
    expect(setNoiseGateFn).toBeTypeOf('function');
    expect(setLatencyFn).toBeTypeOf('function');
    expect(capturedGate).toBeGreaterThanOrEqual(0.002);
    expect(capturedLat).toBeGreaterThanOrEqual(0);
    // Invoke clamping paths directly
    setNoiseGateFn!(0.0001);
    setNoiseGateFn!(5.0);
    setLatencyFn!(-50);
    setLatencyFn!(999);
    expect(localStorage.getItem('artguitar_noise_gate')).toBe('0.1');
    expect(localStorage.getItem('artguitar_latency_ms')).toBe('200');
  });

  it('T2.14 (F3/R3.4): SyntheticBandEngine wraps B (11) -> C (0) across all 8 styles (96 combos) with valid SCALES IDs & 0 MP3', () => {
    for (const style of BAND_STYLES) {
      for (let pc = 0; pc < 12; pc++) {
        const realized = realizeBandProgression(style.id, pc as PitchClass);
        expect(realized.bars.length).toBeGreaterThanOrEqual(4);
        for (const bar of realized.bars) {
          expect(SCALES[bar.scaleId]).toBeDefined();
          expect(bar.chordPcs.size).toBeGreaterThanOrEqual(2);
          expect(bar.guideTonePcs.size).toBeGreaterThanOrEqual(1);
          expect(bar.midiChord.length).toBeGreaterThanOrEqual(3);
          expect(bar.symbol).not.toContain('NaN');
        }
      }
    }
    const unknownStyle = realizeBandProgression('invalid_style_id', 11 as PitchClass);
    expect(unknownStyle.bars.length).toBeGreaterThan(0);
  });

  it('T2.15 (F3/R3.2+R3.4): computeLiveDegreeLabel & evaluateLiveBandHit handle null/undefined/NaN & all 12 semitones', () => {
    expect(computeLiveDegreeLabel(null, 0)).toBeNull();
    expect(computeLiveDegreeLabel(undefined, 0)).toBeNull();
    expect(computeLiveDegreeLabel(Number.NaN, 0)).toBeNull();
    for (let s = 0; s < 12; s++) {
      expect(computeLiveDegreeLabel(60 + s, 0)).toBeTruthy();
    }

    const bar = realizeBandProgression('ii_v_i_maj', 0).bars[2]; // Cmaj7
    expect(evaluateLiveBandHit(null, bar)).toBe('none');
    expect(evaluateLiveBandHit(undefined, bar)).toBe('none');
    expect(evaluateLiveBandHit(Number.NaN, bar)).toBe('none');
    expect(evaluateLiveBandHit(64, bar)).toBe('guide_tone');
    expect(evaluateLiveBandHit(60, bar)).toBe('chord_tone');
  });

  // ---------------- F4 Boundaries (5 tests) ----------------
  it('T2.16 (F4/R4): Combinatorial check — all 4 DNAs x all 12 keys (48 formulas) produce playable frets 0..24 & full Contract #3', async () => {
    const engineMod = await loadModuleBySuffix(['/dnaSoloEngine.ts']);
    expect(engineMod, 'dnaSoloEngine.ts must exist (M4)').toBeDefined();
    const generateFn = pickExport<(dnaId: string, rootPc: PitchClass) => DnaFormulaContract>(engineMod, [
      'generateDnaFormula',
      'buildDnaFormula',
      'createDnaFormula',
    ]);
    expect(generateFn).toBeTypeOf('function');

    const dnas = ['kiko_angra', 'synyster_gates', 'eric_johnson', 'jeff_beck'] as const;
    for (const dnaId of dnas) {
      for (let pc = 0; pc < 12; pc++) {
        const f = generateFn!(dnaId, pc as PitchClass);
        expect(f.rootPc).toBe(pc);
        assertValidDnaFormulaContract(f, dnaId);
      }
    }
  });

  it('T2.17 (F4/R4): DNA key wrap-around B (11) -> C (0) updates keyLabel, rootPc & chord symbols cleanly', async () => {
    const engineMod = await loadModuleBySuffix(['/dnaSoloEngine.ts']);
    const generateFn = pickExport<(dnaId: string, rootPc: PitchClass) => DnaFormulaContract>(engineMod, [
      'generateDnaFormula',
      'buildDnaFormula',
      'createDnaFormula',
    ])!;
    expect(generateFn).toBeTypeOf('function');

    for (const dnaId of ['kiko_angra', 'synyster_gates', 'eric_johnson', 'jeff_beck'] as const) {
      const fB = generateFn(dnaId, 11);
      const fC = generateFn(dnaId, 0);
      expect(fB.rootPc).toBe(11);
      expect(fC.rootPc).toBe(0);
      expect(fB.keyLabel).not.toBe(fC.keyLabel);
      expect(fB.activeChordSymbol).not.toBe(fC.activeChordSymbol);
    }
  });

  it('T2.18 (F4/R4): Jeff Beck DNA micro-bend ±12¢ cents meter boundary renders cleanly in DnaFormulaGeneratorPanel', async () => {
    const panelMod = await loadModuleBySuffix(['/DnaFormulaGeneratorPanel.tsx']);
    const DnaFormulaGeneratorPanel = pickExport<React.ComponentType<Record<string, unknown>>>(panelMod, [
      'DnaFormulaGeneratorPanel',
    ])!;
    expect(DnaFormulaGeneratorPanel).toBeDefined();

    const html = renderToStaticMarkup(
      <PersistentAudioHost onNotify={() => {}}>
        <DnaFormulaGeneratorPanel onSendToStudio={() => {}} onExportGP8={() => {}} onNotify={() => {}} />
      </PersistentAudioHost>
    );
    expect(html).toContain('±12¢');
    expect(html.toLowerCase()).toMatch(/micro|bend/);
    expect(html).not.toContain('NaN');
  });

  it('T2.19 (F4/R4): DNA variation challenge generates distinct playable transposition when key shifts from A (9) to C (0)', async () => {
    const engineMod = await loadModuleBySuffix(['/dnaSoloEngine.ts']);
    const generateFn = pickExport<(dnaId: string, rootPc: PitchClass) => DnaFormulaContract>(engineMod, [
      'generateDnaFormula',
      'buildDnaFormula',
      'createDnaFormula',
    ])!;
    expect(generateFn).toBeTypeOf('function');

    const orig = generateFn('eric_johnson', 9);
    const shifted = generateFn('eric_johnson', 0);
    expect(shifted.keyLabel).not.toBe(orig.keyLabel);
    expect(shifted.variationChallengePromptPt.toLowerCase()).toMatch(/2 varia/);
  });

  it('T2.20 (F4/R4): dnaSoloEngine handles out-of-range rootPc (-1, 12) & unknown DNA id gracefully without throwing or NaN', async () => {
    const engineMod = await loadModuleBySuffix(['/dnaSoloEngine.ts']);
    const generateFn = pickExport<(dnaId: string, rootPc: PitchClass) => DnaFormulaContract>(engineMod, [
      'generateDnaFormula',
      'buildDnaFormula',
      'createDnaFormula',
    ])!;
    expect(generateFn).toBeTypeOf('function');

    const neg = generateFn('kiko_angra', -1 as PitchClass);
    expect(neg.rootPc).toBe(11);
    assertValidDnaFormulaContract(neg, 'kiko_angra');

    const over = generateFn('jeff_beck', 12 as PitchClass);
    expect(over.rootPc).toBe(0);
    assertValidDnaFormulaContract(over, 'jeff_beck');

    const fallback = generateFn('nonexistent_dna', 5 as PitchClass);
    assertValidDnaFormulaContract(fallback);
  });

  // ---------------- F5 Boundaries (6 tests) ----------------
  it('T2.21 (F5/R5): Zero raw ** or NaN across ALL >=9 Living Theory modules in boundary keys (C=0, F#=6, B=11) with strict id check', () => {
    expect(LIVE_THEORY_MODULE_LIST.length).toBeGreaterThanOrEqual(9);
    const keys: PitchClass[] = [0, 6, 11];
    for (const meta of LIVE_THEORY_MODULE_LIST) {
      for (const rpc of keys) {
        const mod = buildLiveTheoryModule(meta.id as LiveTheoryModuleId, rpc);
        expect(mod.id).toBe(meta.id);
        expect(mod.title.length).toBeGreaterThan(5);
        expect(mod.sections.length).toBeGreaterThanOrEqual(3);
        expect(mod.harmonicField.length).toBeGreaterThanOrEqual(3);
        expect(mod.comparisons.length).toBeGreaterThanOrEqual(2);
        expect(mod.styleApplications.length).toBe(4);
        expect(mod.quiz.length).toBeGreaterThanOrEqual(3);

        const joined = [
          mod.title,
          mod.subtitle,
          mod.harmonicFieldTitle,
          ...mod.sections.flatMap((s) => [s.heading, s.body]),
          ...mod.comparisons.flatMap((c) => [c.title, c.labelA, c.labelB, c.takeaway]),
          ...mod.styleApplications.map((a) => a.text),
          ...mod.quiz.flatMap((q) => [q.question, ...q.options, q.explanation]),
        ].join('\n');

        expect(joined).not.toContain('**');
        expect(joined).not.toContain('NaN');
      }
    }
  });

  it('T2.22 (F5/R5): Zero raw ** leaks across ALL THEORY_CHAPTERS, SYNNER_COURSES lessons & ENRICHED_LESSONS when rendered via RichInlineText & AcademyView', async () => {
    const mod = await loadModuleBySuffix(['/RichInlineText.tsx']);
    const RichInlineComp = pickExport<React.ComponentType<{ text: string }>>(mod, ['RichInlineText']);
    expect(RichInlineComp, 'Shared RichInlineText component must exist (M5)').toBeDefined();
    const RichInlineText = RichInlineComp!;

    const acHtml = renderToStaticMarkup(
      <AcademyView
        progressMap={new Map()}
        onToggleComplete={() => {}}
        onOpenInFretboard={() => {}}
        onSendToStudio={() => {}}
        onExportGP8={() => {}}
        onLaunchEvaluator={() => {}}
      />
    );
    expect(acHtml).not.toContain('**');
    expect(acHtml).not.toContain('NaN');

    for (const ch of THEORY_CHAPTERS) {
      const chStrings = [ch.title, ch.summary, ...ch.sections.flatMap((s) => [s.heading, s.body])];
      for (const txt of chStrings) {
        const rendered = renderToStaticMarkup(<RichInlineText text={txt} />);
        expect(rendered).not.toContain('**');
      }
    }

    expect(SYNNER_COURSES.length).toBeGreaterThan(0);
    for (const course of SYNNER_COURSES) {
      for (const unit of course.units) {
        for (const lesson of unit.lessons) {
          const texts = [lesson.title, lesson.goal, lesson.theory, ...lesson.tips];
          for (const txt of texts) {
            const rendered = renderToStaticMarkup(<RichInlineText text={txt} />);
            expect(rendered).not.toContain('**');
          }
        }
      }
    }

    for (const enriched of Object.values(ENRICHED_LESSONS)) {
      const texts = [
        ...enriched.sections.flatMap((s) => [s.heading, s.body]),
        ...enriched.styleApplications.map((a) => a.text),
        ...enriched.commonMistakes.flatMap((m) => [m.mistake, m.fix]),
        ...enriched.quiz.flatMap((q) => [q.question, ...q.options, q.explanation]),
      ];
      for (const txt of texts) {
        const rendered = renderToStaticMarkup(<RichInlineText text={txt} />);
        expect(rendered).not.toContain('**');
      }
    }
  });

  it('T2.23 (F5/R5): RichInlineText handles empty strings, unclosed **/*/` markers & nested formatting without leaking literal **', async () => {
    const mod = await loadModuleBySuffix(['/RichInlineText.tsx']);
    const RichInlineComp = pickExport<React.ComponentType<{ text: string }>>(mod, ['RichInlineText']);
    expect(RichInlineComp).toBeDefined();
    const RichInlineText = RichInlineComp!;

    const edgeCases = [
      '',
      '**unclosed bold marker',
      '*unclosed italic',
      '`unclosed code',
      '***nested*** and **bold `code`**',
      '**A** e *B* com `C` e **D**',
      'Texto normal sem marcação',
    ];
    for (const sample of edgeCases) {
      const rendered = renderToStaticMarkup(<RichInlineText text={sample} />);
      expect(rendered).not.toContain('**');
      expect(rendered).not.toContain('NaN');
    }
  });

  it('T2.24 (F5/R5): 12-key wrap-around (B=11 -> C=0) produces playable Drop 2 AND Drop 3 voicings in frets 0..24', () => {
    for (const rpc of [11, 0] as PitchClass[]) {
      const spell = spellPitchClass(mod12(rpc), false);
      expect(spell.length).toBeGreaterThan(0);

      const voicings = generateChordVoicings(rpc, 'Maj7', TUNINGS.standard);
      expect(voicings.length).toBeGreaterThan(0);
      for (const v of voicings) {
        expect(v.minFret).toBeGreaterThanOrEqual(0);
        expect(v.maxFret).toBeLessThanOrEqual(24);
      }

      const hasDrop2 = voicings.some((v) => v.family === 'drop2' || v.label.toLowerCase().includes('drop 2'));
      const hasDrop3 = voicings.some((v) => (v.family as string) === 'drop3' || v.label.toLowerCase().includes('drop 3'));
      expect(hasDrop2, 'generateChordVoicings must produce Drop 2 voicings').toBe(true);
      expect(hasDrop3, 'generateChordVoicings must produce Drop 3 voicings (M5 F12)').toBe(true);

      const jazzMod = buildLiveTheoryModule('jazz_251_drop23' as LiveTheoryModuleId, rpc);
      expect(jazzMod.id).toBe('jazz_251_drop23');
      expect(jazzMod.harmonicField.length).toBeGreaterThan(0);
      for (const ch of jazzMod.harmonicField) {
        for (const m of ch.midis) {
          expect(m).toBeGreaterThanOrEqual(24);
          expect(m).toBeLessThanOrEqual(108);
        }
      }
    }
  });

  it('T2.25 (F5/R5): All 3 new Living Theory modules build cleanly across all 12 keys (0..11) without fallthrough or NaN', () => {
    const newIds = ['triads_spread_caged', 'jazz_251_drop23', 'country_hybrid_doublestops'] as const;
    for (const id of newIds) {
      for (let pc = 0; pc < 12; pc++) {
        const mod = buildLiveTheoryModule(id as LiveTheoryModuleId, pc as PitchClass);
        expect(mod.id).toBe(id);
        expect(mod.harmonicField.length).toBeGreaterThanOrEqual(3);
        expect(mod.etudeBeats.length).toBeGreaterThan(0);
        expect(mod.title).not.toContain('NaN');
      }
    }
  });

  it('T2.26 (F5/R5): ConservatoryTheoryView renders flat/sharp boundary keys (Db=1, F#=6, B=11) cleanly without NaN or **', () => {
    for (const rpc of [1, 6, 11] as PitchClass[]) {
      useStudioStore.getState().setRootPc(rpc);
      const html = renderToStaticMarkup(
        <ConservatoryTheoryView onOpenInFretboard={() => {}} onLaunchEvaluator={() => {}} onSendToStudio={() => {}} />
      );
      expect(html).toContain('TRANSPOR AULA AO VIVO');
      expect(html).not.toContain('**');
      expect(html).not.toContain('NaN');
    }
  });

  // ---------------- F6 Boundaries (5 tests) ----------------
  it('T2.27 (F6/R5): Repertoire templates enforce strict copyright safety (no bundled MP3/WAV/GP5 or full tab dumps + explicit copyrightNotePt)', async () => {
    const templates = await loadRepertoireTemplates();
    expect(templates).toBeDefined();
    for (const tpl of templates!) {
      expect(tpl.copyrightNotePt.toLowerCase()).toMatch(/direitos|copyright|pr[óo]pri|sem áudio|estudo/);
      const serialized = JSON.stringify(tpl).toLowerCase();
      expect(serialized).not.toContain('.mp3');
      expect(serialized).not.toContain('.wav');
      expect(serialized).not.toContain('.gp5');
    }

    const html = renderToStaticMarkup(<RepertoireProjectsPanel />);
    const lower = html.toLowerCase();
    expect(lower).toContain('nova era');
    expect(lower).toContain('save me');
    expect(lower).toContain('cliffs of dover');
    expect(lower).not.toContain('nova_era.mp3');
    expect(lower).not.toContain('save_me.mp3');
    expect(lower).not.toContain('cliffs_of_dover.mp3');
    expect(lower).toMatch(/direitos|copyright|backing track própria|seu próprio áudio/);
  });

  it('T2.28 (F6/Contract#3): Repertoire template sections enforce monotonic targetPctSequence [60,80,100] & valid 0 <= startPct < endPct <= 100', async () => {
    const templates = await loadRepertoireTemplates();
    expect(templates).toBeDefined();
    for (const tpl of templates!) {
      for (const sec of tpl.sections) {
        expect(sec.targetPctSequence).toEqual([60, 80, 100]);
        expect(sec.startPct).toBeGreaterThanOrEqual(0);
        expect(sec.endPct).toBeLessThanOrEqual(100);
        expect(sec.startPct).toBeLessThan(sec.endPct);
      }
    }
  });

  it('T2.29 (F6/R5): RepertoireProjectsPanel handles empty backend project list cleanly while displaying all 3 structured templates', async () => {
    const fetchMock = createStudioFetchMock({ '/api/repertoire/projects': { ok: true, projects: [] } });
    vi.stubGlobal('fetch', fetchMock);

    const html = renderToStaticMarkup(<RepertoireProjectsPanel onOpenBackingLoop={() => {}} onNotify={() => {}} />);
    expect(html).toContain('Nova Era');
    expect(html).toContain('Save Me');
    expect(html).toContain('Cliffs of Dover');
    expect(html).not.toContain('NaN');
  });

  it('T2.30 (F6/Contract#3): All 3 Repertoire templates have unique IDs and realistic targetBpm bounds (40..260)', async () => {
    const templates = await loadRepertoireTemplates();
    expect(templates).toBeDefined();
    const ids = new Set<string>();
    for (const tpl of templates!) {
      expect(ids.has(tpl.id)).toBe(false);
      ids.add(tpl.id);
      expect(tpl.targetBpm).toBeGreaterThanOrEqual(40);
      expect(tpl.targetBpm).toBeLessThanOrEqual(260);
    }
  });

  it('T2.31 (F6/R5): StemMixerPanel handles null trackKey, error status & inverted loop bounds without NaN', () => {
    const html = renderToStaticMarkup(
      <StemMixerPanel
        trackKey={null}
        trackTitle=""
        playing={false}
        currentTime={0}
        speed={1}
        masterVolume={0.85}
        loopA={30}
        loopB={10}
        loopEnabled={false}
      />
    );
    expect(html).toContain('SEPARADOR DE STEMS OFFLINE');
    expect(html).not.toContain('NaN');
  });
});

// ============================================================================
// TIER 3 — CROSS-FEATURE COMBINATIONS (Pairwise Integration)
// ============================================================================
describe('Tier 3 — Cross-Feature Combinations', () => {
  it('T3.1 (F1+F2): Solo Deconstructor -> 12-Key Transpose -> openTabStudio -> GP5 Export POST payload & binary response', async () => {
    const fetchMock = createStudioFetchMock();
    vi.stubGlobal('fetch', fetchMock);

    const deconstructFn = getApiBinding(['deconstructSolo', 'soloDeconstruct', 'analyzeSolo']);
    const transposeFn = getApiBinding(['transposeSolo', 'soloTranspose']);
    const exportGp5Fn = getApiBinding(['exportGp5', 'exportGP5', 'downloadGp5']);
    expect(deconstructFn).toBeTypeOf('function');
    expect(transposeFn).toBeTypeOf('function');
    expect(exportGp5Fn).toBeTypeOf('function');

    const dec = (await deconstructFn!({
      format: 'ascii_tab',
      contentText: SAMPLE_ASCII_TAB,
      chordsText: 'Am | E7',
    })) as typeof SAMPLE_DECONSTRUCT_RESPONSE;
    const transposed = (await transposeFn!({
      score: dec,
      targetRootPc: 0,
    })) as typeof SAMPLE_DECONSTRUCT_RESPONSE;

    const beats: StudyBeat[] = transposed.events.map((e) => ({
      dur: (e.dur as StudyBeat['dur']) || '16',
      tech: e.technique || '↓',
      notes: [{ s: e.string, f: e.fret }],
    }));

    useStudioStore.getState().openTabStudio({
      title: `${transposed.title} (${transposed.keyName})`,
      bpm: transposed.bpm,
      rootPc: transposed.keyRootPc,
      beats,
    });
    expect(useStudioStore.getState().activeSpace).toBe('studio_band');
    expect(useStudioStore.getState().studioBandSubTab).toBe('tab');

    const bandHtml = renderToStaticMarkup(
      <PersistentAudioHost onNotify={() => {}}>
        <StudioBandWorkspace onExportGP8={() => {}} onOpenLocalGP8={() => {}} onNotify={() => {}} />
      </PersistentAudioHost>
    );
    expect(bandHtml).toContain('Editor Interativo de TAB');
    expect(bandHtml).not.toContain('NaN');

    const gp5Out = await exportGp5Fn!({ title: transposed.title, bpm: transposed.bpm, beats });
    expect(getBinarySize(gp5Out)).toBeGreaterThan(0);

    const gp5Call = fetchMock.mock.calls.find((c) => String(c[0]).includes('/api/gp/export_gp5'));
    expect(gp5Call).toBeDefined();
    expect(gp5Call![1]?.method).toBe('POST');
    const gp5Body = JSON.parse(String(gp5Call![1]?.body)) as { title?: string; beats?: unknown[] };
    expect(gp5Body.title).toBe(transposed.title);
    expect(gp5Body.beats?.length).toBe(beats.length);
  });

  it('T3.2 (F4+F2): DNA Formula -> Speed Trainer (65%->100%) -> user_licks POST save & LickEngineeringView integration', async () => {
    const fetchMock = createStudioFetchMock();
    vi.stubGlobal('fetch', fetchMock);

    const engineMod = await loadModuleBySuffix(['/dnaSoloEngine.ts']);
    const generateFn = pickExport<(dnaId: string, rootPc: PitchClass) => DnaFormulaContract>(engineMod, [
      'generateDnaFormula',
      'buildDnaFormula',
      'createDnaFormula',
    ]);
    expect(generateFn).toBeTypeOf('function');

    const formula = generateFn!('eric_johnson', 7);
    assertValidDnaFormulaContract(formula, 'eric_johnson');

    const saved = await apiClient.saveUserLick({
      title: `${formula.title} (Variação em G)`,
      artist_ref: 'Eric Johnson DNA',
      style: 'pent_minor',
      root_pc: 7,
      scale_id: 'pent_minor',
      bpm: Math.round(formula.bpmDefault * 0.65),
      target_bpm: formula.bpmDefault,
      formula_summary: formula.whyItWorksPt,
      beats: formula.beats,
    });
    expect(saved?.ok).toBe(true);

    const saveCall = fetchMock.mock.calls.find((c) => String(c[0]).includes('/api/licks'));
    expect(saveCall).toBeDefined();
    expect(saveCall![1]?.method).toBe('POST');
    const saveBody = JSON.parse(String(saveCall![1]?.body)) as { root_pc?: number; beats?: unknown[]; target_bpm?: number };
    expect(saveBody.root_pc).toBe(7);
    expect(saveBody.beats?.length).toBe(formula.beats.length);
    expect(saveBody.target_bpm).toBe(formula.bpmDefault);

    const html = renderToStaticMarkup(
      <LickEngineeringView
        onSendToStudio={() => {}}
        onExportGP8={() => {}}
        onLaunchEvaluator={() => {}}
        onNotify={() => {}}
      />
    );
    expect(html.toLowerCase()).toMatch(/f[óo]rmulas dna|gerador.*dna|laborat[óo]rio dna|kiko/);
    expect(html).not.toContain('NaN');
  });

  it('T3.3 (F5+F3): Living Theory 12-key switch -> openFretboard deep-link -> FretboardWorkspace harmony sync', () => {
    const mod = buildLiveTheoryModule('jazz_251_drop23' as LiveTheoryModuleId, 3);
    expect(mod.id).toBe('jazz_251_drop23');
    useStudioStore.getState().openFretboard({
      rootPc: 3,
      scaleId: mod.scaleIdForFretboard,
      subTab: 'harmony',
      harmonyMode: 'chords',
    });

    const st = useStudioStore.getState();
    expect(st.activeSpace).toBe('fretboard');
    expect(st.rootPc).toBe(3);
    expect(st.fretboardSubTab).toBe('harmony');

    const fbHtml = renderToStaticMarkup(
      <FretboardWorkspace
        initialRootPc={st.rootPc}
        initialScaleId={st.scaleId}
        initialSubTab={st.fretboardSubTab}
        onSendToStudio={() => {}}
        onNotify={() => {}}
      />
    );
    expect(fbHtml).toContain('gap-fretboard-svg');
    expect(fbHtml).not.toContain('NaN');
  });

  it('T3.4 (F6+F2+F3): Repertoire Template Loop A-B (60->80->100) -> openStudioBand -> StemMixerPanel & EvolutionDiaryPanel', () => {
    useStudioStore.getState().openStudioBand({
      subTab: 'backing',
      trackKey: 'user:7',
      loopA: 45,
      loopB: 75,
      speed: 0.6,
    });
    expect(useStudioStore.getState().pendingTrack?.loopA).toBe(45);
    expect(useStudioStore.getState().pendingTrack?.loopB).toBe(75);
    expect(useStudioStore.getState().pendingTrack?.speed).toBe(0.6);

    const stemHtml = renderToStaticMarkup(
      <StemMixerPanel
        trackKey="user:7"
        trackTitle="Nova Era Backing"
        playing={false}
        currentTime={45}
        speed={0.6}
        masterVolume={0.85}
        loopA={45}
        loopB={75}
        loopEnabled={true}
      />
    );
    expect(stemHtml).toContain('SEPARADOR DE STEMS OFFLINE');
    expect(stemHtml).not.toContain('NaN');

    const diaryHtml = renderToStaticMarkup(<EvolutionDiaryPanel />);
    expect(diaryHtml).toContain('DIÁRIO DE EVOLUÇÃO');
    expect(diaryHtml).not.toContain('NaN');
  });

  it('T3.5 (F3+F2): Global TopGuitarInputBar + Live Reactive Fretboard + TimingHighway + SyntheticBand survive workspace transitions', async () => {
    const topMod = await loadModuleBySuffix(['/TopGuitarInputBar.tsx']);
    const bandMod = await loadModuleBySuffix(['/SyntheticBandPanel.tsx']);

    const TopGuitarInputBar = pickExport<React.ComponentType>(topMod, ['TopGuitarInputBar']);
    const SyntheticBandPanel = pickExport<React.ComponentType<Record<string, unknown>>>(bandMod, ['SyntheticBandPanel']);
    expect(TopGuitarInputBar).toBeDefined();
    expect(SyntheticBandPanel).toBeDefined();

    const TopBar = TopGuitarInputBar!;
    const SynthBand = SyntheticBandPanel!;

    for (const space of ['plugged', 'studio_band', 'dissector'] as const) {
      useStudioStore.getState().setActiveSpace(space as MainTabId);
      useStudioStore.getState().setRootPc(4);
      const html = renderToStaticMarkup(
        <PersistentAudioHost onNotify={() => {}}>
          <TopBar />
          <InteractiveFretboard
            tuning={TUNINGS.standard}
            dots={[{ s: 0, f: 0, label: 'E', role: 'root' }]}
            liveMidi={64}
            liveCents={2}
            liveDegreeLabel="1"
          />
          <TimingHighwayCanvas title="Sync Drill" notes={[]} bpm={120} onChangeBpm={() => {}} />
          <SynthBand />
        </PersistentAudioHost>
      );
      expect(html).toContain('Plugar Guitarra');
      expect(html).toContain('gap-fretboard-svg');
      expect(html).toContain('<canvas');
      expect(html).toContain('Tom E');
      expect(html).not.toContain('NaN');
    }
  });

  it('T3.6 (F5+F2): AcademyView wires ConservatoryTheoryView & SchoolWorkspace navigates cleanly across 3 sub-tabs with zero **', () => {
    for (const sub of ['academy', 'licklab', 'library'] as const) {
      useStudioStore.getState().setSchoolSubTab(sub);
      const html = renderToStaticMarkup(
        <SchoolWorkspace
          progressMap={new Map()}
          onToggleComplete={() => {}}
          onExportGP8={() => {}}
          onOpenLocalGP8={() => {}}
          onRefreshStatus={() => {}}
          onNotify={() => {}}
          totalCoursesCount={72}
        />
      );
      expect(html).toContain('72 Cursos');
      expect(html).not.toContain('**');
      expect(html).not.toContain('NaN');
    }
  });
});

// ============================================================================
// TIER 4 — REAL-WORLD APPLICATION SCENARIOS (S1–S5)
// ============================================================================
describe('Tier 4 — Real-World Application Scenarios', () => {
  it('S1: Full Solo Import -> 100% Note Engineering -> 12-Key Transpose -> GP5 Round-Trip & Data-Driven UI Inspection', async () => {
    const fetchMock = createStudioFetchMock();
    vi.stubGlobal('fetch', fetchMock);

    const status = await apiClient.getStatus();
    expect(status?.counts.courses).toBe(72);

    const samplesFn = getApiBinding(['getSoloSamples', 'listSoloSamples', 'soloSamples']);
    const deconstructFn = getApiBinding(['deconstructSolo', 'soloDeconstruct', 'analyzeSolo']);
    const transposeFn = getApiBinding(['transposeSolo', 'soloTranspose']);
    const exportGp5Fn = getApiBinding(['exportGp5', 'exportGP5', 'downloadGp5']);
    expect(samplesFn).toBeTypeOf('function');
    expect(deconstructFn).toBeTypeOf('function');
    expect(transposeFn).toBeTypeOf('function');
    expect(exportGp5Fn).toBeTypeOf('function');

    const samplesRes = (await samplesFn!()) as {
      ok: boolean;
      samples: Array<{ id: string; contentText: string; chordsText: string }>;
    };
    const sample = samplesRes.samples[0];
    const analyzed = (await deconstructFn!({
      format: 'ascii_tab',
      contentText: sample.contentText,
      chordsText: sample.chordsText,
    })) as typeof SAMPLE_DECONSTRUCT_RESPONSE;

    expect(analyzed.ok).toBe(true);
    expect(analyzed.events.length).toBe(analyzed.stats.totalNotes);

    const transposed = (await transposeFn!({ score: analyzed, targetRootPc: 0 })) as ReturnType<
      typeof buildTransposedSampleScore
    >;
    expect(transposed.keyRootPc).toBe(0);

    const gp5Out = await exportGp5Fn!({
      title: transposed.title,
      bpm: transposed.bpm,
      beats: transposed.events.map((e) => ({ dur: '16', tech: e.technique, notes: [{ s: e.string, f: e.fret }] })),
    });
    expect(getBinarySize(gp5Out)).toBeGreaterThan(0);

    // Verify POST methods & JSON payloads
    const decCall = fetchMock.mock.calls.find((c) => String(c[0]).includes('/api/solo/deconstruct'));
    expect(decCall![1]?.method).toBe('POST');
    expect(JSON.parse(String(decCall![1]?.body)).contentText).toBe(sample.contentText);

    const trCall = fetchMock.mock.calls.find((c) => String(c[0]).includes('/api/solo/transpose'));
    expect(trCall![1]?.method).toBe('POST');
    expect(JSON.parse(String(trCall![1]?.body)).targetRootPc).toBe(0);

    const viewMod = await loadModuleBySuffix(['/SoloDeconstructorView.tsx']);
    const SoloDeconstructorView = pickExport<React.ComponentType<Record<string, unknown>>>(viewMod, [
      'SoloDeconstructorView',
    ])!;
    expect(SoloDeconstructorView).toBeDefined();

    // Render transposed SoloScore and verify EVERY rendered inspector field
    const html = renderToStaticMarkup(
      <PersistentAudioHost onNotify={() => {}}>
        <SoloDeconstructorView
          initialScore={transposed}
          onSendToStudio={() => {}}
          onExportGP8={() => {}}
          onNotify={() => {}}
        />
      </PersistentAudioHost>
    );
    expect(html).toContain('Neoclassical Harmonic Minor Etude (Cm)');
    expect(html).toContain('Cm');
    expect(html).toContain('G7');
    expect(html).toContain('Eb');
    expect(html).toContain('b3');
    expect(html).toContain('Sensível');
    expect(html).toContain('G Frígio Dominante');
    expect(html).toContain('Frase 1');
    expect(html).toContain('Variação 1');
    expect(html).toContain('gap-fretboard-svg');
    expect(html).not.toContain('NaN');
  });

  it('S2: DNA Formula Generation (4 DNAs) -> Speed Trainer (65%->100%) -> New Key Variation -> user_licks POST Save & GP5 Export', async () => {
    const fetchMock = createStudioFetchMock();
    vi.stubGlobal('fetch', fetchMock);

    const engineMod = await loadModuleBySuffix(['/dnaSoloEngine.ts']);
    const panelMod = await loadModuleBySuffix(['/DnaFormulaGeneratorPanel.tsx']);
    const generateFn = pickExport<(dnaId: string, rootPc: PitchClass) => DnaFormulaContract>(engineMod, [
      'generateDnaFormula',
      'buildDnaFormula',
      'createDnaFormula',
    ])!;
    const DnaFormulaGeneratorPanel = pickExport<React.ComponentType<Record<string, unknown>>>(panelMod, [
      'DnaFormulaGeneratorPanel',
    ])!;
    expect(generateFn).toBeTypeOf('function');
    expect(DnaFormulaGeneratorPanel).toBeDefined();

    const kiko = generateFn('kiko_angra', 9);
    const jeff = generateFn('jeff_beck', 4);
    assertValidDnaFormulaContract(kiko, 'kiko_angra');
    assertValidDnaFormulaContract(jeff, 'jeff_beck');

    const res = await apiClient.saveUserLick({
      title: `${kiko.title} — Variação em E`,
      artist_ref: 'Kiko Loureiro DNA',
      style: 'harmonic_min',
      root_pc: 4,
      scale_id: 'harmonic_min',
      bpm: Math.round(kiko.bpmDefault * 0.65),
      target_bpm: kiko.bpmDefault,
      formula_summary: kiko.whyItWorksPt,
      beats: kiko.beats,
    });
    expect(res?.ok).toBe(true);

    const lickCall = fetchMock.mock.calls.find((c) => String(c[0]).includes('/api/licks'));
    expect(lickCall![1]?.method).toBe('POST');
    expect(JSON.parse(String(lickCall![1]?.body)).root_pc).toBe(4);

    const exportGp5Fn = getApiBinding(['exportGp5', 'exportGP5', 'downloadGp5'])!;
    expect(exportGp5Fn).toBeTypeOf('function');
    const gp5Out = await exportGp5Fn({ title: kiko.title, bpm: kiko.bpmDefault, beats: kiko.beats });
    expect(getBinarySize(gp5Out)).toBeGreaterThan(0);

    const html = renderToStaticMarkup(
      <DnaFormulaGeneratorPanel onSendToStudio={() => {}} onExportGP8={() => {}} onNotify={() => {}} />
    );
    expect(html).toContain('±12¢');
    expect(html.toLowerCase()).toContain('65%');
    expect(html).toContain('100%');
    expect(html).not.toContain('NaN');
  });

  it('S3: Living Theory 9+ Modules (Zero Fallthrough) -> Live 12-Key Switch -> Harmonic Field -> A vs B -> 4 Styles -> Quiz -> Zero **', async () => {
    expect(LIVE_THEORY_MODULE_LIST.length).toBeGreaterThanOrEqual(9);

    const bandMod = await loadModuleBySuffix(['/SyntheticBandPanel.tsx']);
    const SyntheticBandPanel = pickExport<React.ComponentType<Record<string, unknown>>>(bandMod, ['SyntheticBandPanel'])!;
    expect(SyntheticBandPanel).toBeDefined();

    for (const rpc of [9, 6, 10] as PitchClass[]) {
      useStudioStore.getState().setRootPc(rpc);
      const html = renderToStaticMarkup(
        <PersistentAudioHost onNotify={() => {}}>
          <ConservatoryTheoryView onOpenInFretboard={() => {}} onLaunchEvaluator={() => {}} onSendToStudio={() => {}} />
          <SyntheticBandPanel />
        </PersistentAudioHost>
      );
      expect(html).toContain('gap-fretboard-svg');
      expect(html).toContain('QUIZ DINÂMICO');
      expect(html).toContain(`Tom ${spellPitchClass(rpc, false)}`);
      expect(html).not.toContain('**');
      expect(html).not.toContain('NaN');
    }

    const newIds = ['triads_spread_caged', 'jazz_251_drop23', 'country_hybrid_doublestops'] as const;
    for (const id of newIds) {
      const m = buildLiveTheoryModule(id as LiveTheoryModuleId, 10);
      expect(m.id).toBe(id); // Blocks buildLiveTheoryModule silent fallthrough
      expect(m.harmonicField.length).toBeGreaterThanOrEqual(4);
      expect(m.comparisons.length).toBeGreaterThanOrEqual(2);
      expect(m.styleApplications.length).toBe(4);
      expect(m.quiz.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('S4: Repertoire Templates (Nova Era / Save Me / Cliffs of Dover) -> Loop A-B (60->80->100) -> Stems & Diary -> Copyright Safety', async () => {
    const fetchMock = createStudioFetchMock();
    vi.stubGlobal('fetch', fetchMock);

    const templates = await loadRepertoireTemplates();
    expect(templates).toBeDefined();
    expect(templates!.length).toBeGreaterThanOrEqual(3);

    const repHtml = renderToStaticMarkup(
      <RepertoireProjectsPanel
        onOpenBackingLoop={(link) =>
          useStudioStore.getState().openStudioBand({
            subTab: 'backing',
            trackKey: link.trackKey,
            loopA: link.loopA,
            loopB: link.loopB,
            speed: link.speed,
          })
        }
        onNotify={() => {}}
      />
    );
    expect(repHtml).toContain('Nova Era');
    expect(repHtml).toContain('Save Me');
    expect(repHtml).toContain('Cliffs of Dover');
    expect(repHtml).toMatch(/60%.*80%.*100%|60\s*→\s*80\s*→\s*100/);
    expect(repHtml).not.toContain('NaN');

    const studioBandHtml = renderToStaticMarkup(
      <PersistentAudioHost onNotify={() => {}}>
        <StudioBandWorkspace onExportGP8={() => {}} onOpenLocalGP8={() => {}} onNotify={() => {}} />
        <EvolutionDiaryPanel />
      </PersistentAudioHost>
    );
    expect(studioBandHtml).toContain('SEPARADOR DE STEMS OFFLINE');
    expect(studioBandHtml).toContain('DIÁRIO DE EVOLUÇÃO');
    expect(studioBandHtml).not.toContain('NaN');
  });

  it('S5: Full App Shell & FretForge Plugged Session mounts TopGuitarInputBar across ALL 6 spaces + distinct workspace stages', async () => {
    const dissectorMod = await loadModuleBySuffix(['/SoloDeconstructorView.tsx']);
    const SoloDeconstructorView = pickExport<React.ComponentType<Record<string, unknown>>>(dissectorMod, [
      'SoloDeconstructorView',
    ])!;
    expect(SoloDeconstructorView).toBeDefined();

    const { FretboardWorkspace } = await import('../features/fretboard/FretboardWorkspace');
    const { LibraryPracticeWorkspace } = await import('../features/library/LibraryPracticeWorkspace');

    const spaceExpectations: MainTabId[] = ['dissector', 'fretboard', 'school', 'theory', 'today', 'studio_band', 'plugged'];

    for (const id of spaceExpectations) {
      useStudioStore.getState().setActiveSpace(id);
      const appHtml = renderToStaticMarkup(<App />);
      expect(appHtml).toContain('ART<span>GUITAR</span>');
      expect(appHtml).toContain('Estúdio &amp; Solos');
      expect(appHtml).toContain('Braço &amp; Escalas');
      expect(appHtml).toContain('Acervo &amp; Prática');
      expect(appHtml).toContain('Teoria Viva');
      expect(appHtml).toContain('Plugar Guitarra'); // TopGuitarInputBar mounted across all spaces
      if (id === 'dissector') {
        expect(appHtml).toContain('Destrinchador GP8 / Solo');
      }
      expect(appHtml.toLowerCase()).not.toContain('studiorackmodal');
      expect(appHtml).not.toContain('**');
      expect(appHtml).not.toContain('NaN');
    }

    // Verify all 4 Pillars + Plugged/StudioBand render cleanly without Suspense placeholders
    useStudioStore.getState().setStudioBandSubTab('drums');
    const integratedHtml = renderToStaticMarkup(
      <PersistentAudioHost onNotify={() => {}}>
        <FretboardWorkspace initialRootPc={9} initialScaleId="minor" onSendToStudio={() => {}} onNotify={() => {}} />
        <LibraryPracticeWorkspace
          progressMap={new Map()}
          dashboardRefreshKey={0}
          onToggleComplete={() => {}}
          onExportGP8={() => {}}
          onOpenLocalGP8={() => {}}
          onLaunchEvaluator={() => {}}
          onOpenDiagnostic={() => {}}
          onRefreshStatus={() => {}}
          onNotify={() => {}}
        />
        <ConservatoryTheoryView onOpenInFretboard={() => {}} onLaunchEvaluator={() => {}} onSendToStudio={() => {}} />
        <PluggedWorkspace onLaunchEvaluator={() => {}} onSendToStudio={() => {}} onNotify={() => {}} />
        <StudioBandWorkspace onExportGP8={() => {}} onOpenLocalGP8={() => {}} onNotify={() => {}} />
        <SoloDeconstructorView initialScore={SAMPLE_DECONSTRUCT_RESPONSE} onSendToStudio={() => {}} onNotify={() => {}} />
      </PersistentAudioHost>
    );
    expect(integratedHtml).toContain('Treinar 12 Tons');
    expect(integratedHtml).toContain('ACERVO &amp; PRÁTICA');
    expect(integratedHtml).toContain('ESTÚDIO DE ESCALAS • SOBE &amp; DESCE');
    expect(integratedHtml).toContain('CURRÍCULO (0/12)');
    expect(integratedHtml).toContain('<canvas');
    expect(integratedHtml).toContain('TIMING HIGHWAY 60FPS');
    expect(integratedHtml).toContain('BANDA SINTÉTICA WEBAUDIO');
    expect(integratedHtml).toContain('Neoclassical Harmonic Minor Etude (Am)');
    expect(integratedHtml).toContain('gap-fretboard-svg');
    expect(integratedHtml).not.toContain('NaN');
  });
});
