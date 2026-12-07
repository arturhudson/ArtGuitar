// ============================================================================
// ARTGUITAR — Shared App Types & Clean Backend API Client
// Works seamlessly both WITH the local Python server (port 8766) and in pure
// browser/localStorage fallback mode if the backend is offline.
// ============================================================================

import type { StudyBeat } from '../theory';

export type MainTabId = 'today' | 'dissector' | 'fretboard' | 'studio_band' | 'plugged' | 'school' | 'theory';
export type ThemeId = 'obsidian' | 'fortin' | 'studio_light';
export type FretboardWoodId = 'ebony' | 'rosewood' | 'maple';

export interface AppStatusResponse {
  ok: boolean;
  app: string;
  version: string;
  guitar_pro_exe: string;
  ffmpeg_ready?: boolean;
  pymupdf_ready?: boolean;
  pyguitarpro_ready?: boolean;
  counts: {
    courses: number;
    videos: number;
    pdfs: number;
    gp: number;
    audios: number;
    completed: number;
    converted_tabs?: number;
  };
  folders: { id: number; label: string; path: string; source_type: string; enabled: number }[];
}

export interface ProgressEntry {
  item_key: string;
  item_type: string;
  completed: number;
  best_bpm: number;
  notes: string;
  updated_at: string;
}

export interface PracticeSessionEntry {
  id: number;
  title: string;
  minutes: number;
  start_bpm: number;
  end_bpm: number;
  notes: string;
  created_at: string;
}

export interface SavedProgression {
  id: number;
  title: string;
  tonic_pc: number;
  home_mode: string;
  chords_json: string;
  created_at: string;
}

export interface LocalCourseSummary {
  id: number;
  slug: string;
  title: string;
  instructor: string;
  category: string;
  source_type: string;
  cover_color: string;
  video_count: number;
  pdf_count: number;
  gp_count: number;
  audio_count: number;
  image_count: number;
  completed_lessons: number;
}

export interface MediaFileItem {
  id: number;
  course_id: number;
  module_name: string;
  display_name: string;
  clean_name?: string;
  filename: string;
  ext: string;
  media_type: 'video' | 'pdf' | 'gp' | 'audio' | 'image' | 'subtitle' | 'other';
  full_path: string;
  rel_path: string;
  size_bytes: number;
  course_title?: string;
  needs_compat?: boolean;
  converted_tab_id?: number | null;
  companion_pdf_ids?: number[];
  companion_gp_ids?: number[];
  companion_audio_ids?: number[];
  companion_image_ids?: number[];
}

export interface StudioScorePayload {
  title: string;
  bpm: number;
  rootPc: number;
  beats?: StudyBeat[];
  alphaTex?: string;
  convertedTabId?: number;
  gpUrl?: string;
  gpLocalPath?: string;
  gpMediaId?: number;
  tuningMidis?: readonly number[];
}

export interface VideoPrepareResponse {
  ok: boolean;
  ready: boolean;
  status?: 'ready' | 'converting' | 'error';
  progress?: number;
  message?: string;
  url?: string;
  ext?: string;
  mode?: string;
  needs_ffmpeg?: boolean;
  error?: string;
}

export interface AiSettingsResponse {
  ok: boolean;
  provider: 'gemini' | 'openai';
  model: string;
  gemini_configured: boolean;
  gemini_key_hint: string;
  gemini_key_mode?: string;
  openai_configured: boolean;
  openai_key_hint: string;
  pymupdf_ok: boolean;
  pyguitarpro_ok: boolean;
  ffmpeg_ok: boolean;
}

export interface CourseBatchConvertStatus {
  ok: boolean;
  running: boolean;
  mode?: string;
  total: number;
  done: number;
  converted: number;
  deleted_originals?: number;
  current_name?: string;
  errors: string[];
  message?: string;
}

export interface PdfPagePreview {
  page: number;
  width: number;
  height: number;
  thumb_b64: string;
  text_preview: string;
  has_text: boolean;
  is_vector_tab?: boolean;
  detected_systems?: number;
}

export interface PdfPromptKitResponse {
  ok: boolean;
  title?: string;
  images?: { page: number; filename: string; data_url: string }[];
  prompt?: string;
  error?: string;
}

export interface PerformanceTakeRecord {
  id: number;
  item_key: string;
  title: string;
  category: string;
  bpm: number;
  overall_score: number;
  grade: string;
  pitch_score: number;
  timing_score: number;
  avg_offset_ms: number;
  tendency: 'rush' | 'drag' | 'tight';
  weakest_bar: number;
  weak_bars?: { barNumber: number; score: number; avgOffsetMs: number }[];
  technique_family?: string;
  created_at: string;
}

export interface TechniqueHistoryPoint {
  id: number;
  bpm: number;
  score: number;
  pitch_score: number;
  timing_score: number;
  avg_offset_ms: number;
  created_at: string;
}

export interface TechniqueFamilyMetric {
  id: string;
  label: string;
  tier_bpms: [number, number, number, number];
  takes_count: number;
  clean_max_bpm: number;
  best_score: number;
  avg_score: number;
  avg_pitch: number;
  avg_timing: number;
  avg_offset_ms: number;
  tendency: 'rush' | 'drag' | 'tight';
  tier: 'Iniciante' | 'Bronze' | 'Prata' | 'Ouro' | 'Mestre';
  next_tier_bpm: number;
  tier_progress_pct: number;
  history: TechniqueHistoryPoint[];
}

export interface TechniqueBottleneck {
  id: string;
  label: string;
  reason: string;
  suggested_bpm: number;
}

export interface TechniqueMetricsResponse {
  ok: boolean;
  summary: {
    total_takes: number;
    avg_overall_score: number;
    avg_pitch_score: number;
    avg_timing_score: number;
    avg_offset_ms: number;
    global_tendency: 'rush' | 'drag' | 'tight';
    clean_record_bpm: number;
    mastered_families_count: number;
  };
  bottlenecks: TechniqueBottleneck[];
  families: TechniqueFamilyMetric[];
}

export interface UserLickRecord {
  id: number;
  title: string;
  artist_ref: string;
  style: string;
  root_pc: number;
  scale_id: string;
  bpm: number;
  target_bpm: number;
  best_bpm: number;
  formula_summary: string;
  beats: StudyBeat[];
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface BookmarkItem {
  item_key: string;
  item_type: string;
  title: string;
  subtitle: string;
  payload?: Record<string, unknown>;
  created_at: string;
}

export interface AudioKeyCandidate {
  root_pc: number;
  note: string;
  scale_id: string;
  label: string;
  confidence: number;
}

export interface DetectedChordSegment {
  start: number;
  end: number;
  chord: string;
  root_pc: number;
  quality: 'Maj' | 'm' | '5' | string;
  notes: string[];
  roman: string;
  conf: number;
}

export interface DetectedProgressionPattern {
  sequence: string[];
  romans: string[];
  count: number;
  first_start: number;
  first_end: number;
}

export interface ChordUsageStat {
  chord: string;
  root_pc: number;
  quality: string;
  roman: string;
  notes: string[];
  pct: number;
  total_sec: number;
  count: number;
}

export interface BackingTrackItem {
  track_key: string;
  id: number;
  source: 'library' | 'upload' | 'looper';
  can_delete: boolean;
  title: string;
  filename: string;
  ext: string;
  course_id: number | null;
  course_title: string;
  full_path: string;
  audio_url: string;
  size_bytes: number;
  root_pc: number | null;
  scale_id: string;
  bpm: number;
  is_drum_loop: boolean;
  favorite: boolean;
  loop_a: number | null;
  loop_b: number | null;
  waveform?: number[];
  candidates?: AudioKeyCandidate[];
  chords?: DetectedChordSegment[];
  progressions?: DetectedProgressionPattern[];
  chord_stats?: ChordUsageStat[];
  analyzed?: boolean;
}

export interface BackingTracksListResponse {
  ok: boolean;
  tracks: BackingTrackItem[];
  total_matched: number;
  counts: {
    total: number;
    uploads: number;
    favorites: number;
    drums: number;
    bt: number;
  };
  courses: { id: number; title: string; count: number }[];
}

export type ConservatoryPillarId =
  | 'fretboard'
  | 'triads'
  | 'rhythm'
  | 'technique'
  | 'theory'
  | 'ear';

export type PillarLevel = 'unknown' | 'basic' | 'mastered';

export type ConservatoryRadar = Record<ConservatoryPillarId, number>;

export interface StudentProfile {
  onboarding_completed: boolean;
  pillars: Record<ConservatoryPillarId, PillarLevel>;
  primary_style: string;
  secondary_styles: string[];
  daily_minutes: number;
  current_stage_id: number;
  current_stage_title: string;
  session_number: number;
  stage_sessions_done: number;
  stage_sessions_required: number;
  exam_ready: boolean;
  updated_at: string;
  recommended_stage_id?: number;
}

export interface GuidedSessionBlock {
  id: string;
  order: number;
  category: string;
  pillar: ConservatoryPillarId | string;
  minutes: number;
  title: string;
  description: string;
  is_srs: boolean;
  action_label: string;
  action_type: 'open_maestro' | 'open_fretboard' | 'open_practice' | 'open_backing_track';
  action_payload: Record<string, unknown>;
  archive_ref?: {
    course_id: number | null;
    course_title: string;
    media_id: number | null;
  } | null;
  completed: boolean;
  completed_at: string;
}

export interface SrsReviewNotice {
  active: boolean;
  item_key: string;
  title: string;
  best_score: number;
  best_bpm: number;
  days_ago: number;
  reason_type: 'low_score' | 'stale_14d';
  reason: string;
}

export interface GuidedSession {
  session_number: number;
  stage_id: number;
  stage_code: string;
  stage_title: string;
  stage_subtitle: string;
  pillar_focus: ConservatoryPillarId | string;
  style_tag: string;
  root_pc: number;
  root_label: string;
  root_short: string;
  cof_position: number;
  daily_minutes: number;
  srs_review: SrsReviewNotice | null;
  blocks: GuidedSessionBlock[];
  completed: boolean;
  stage_sessions_done: number;
  stage_sessions_required: number;
  exam_ready: boolean;
  exam_criteria?: {
    min_quiz_pct: number;
    min_pitch_pct: number;
    max_spread_ms: number;
    min_bpm: number;
  };
}

export interface ConservatoryStage {
  stage_id: number;
  code: string;
  title: string;
  subtitle: string;
  pillar_focus: ConservatoryPillarId | string;
  style_tag: string;
  sessions_required: number;
  scale_id: string;
  theory_topic: string;
  ear_mode: string;
  ear_label: string;
  status: 'completed' | 'active' | 'upcoming';
  assets: {
    id: number;
    course_id: number | null;
    course_slug: string;
    course_title: string;
    media_id: number | null;
    asset_role: string;
    media_type: string;
    counts?: Record<string, unknown>;
  }[];
}

export interface DashboardTelemetry {
  ok: boolean;
  radar: {
    technique_speed: number;
    timing_precision: number;
    pitch_accuracy: number;
    fretboard_mastery: number;
    harmony_theory: number;
    repertoire_courses: number;
  };
  conservatory_radar?: ConservatoryRadar;
  profile?: StudentProfile;
  today_session?: GuidedSession;
  kpis: {
    completed_lessons: number;
    total_takes: number;
    avg_score: number;
    avg_offset_ms: number;
    tendency: 'rush' | 'drag' | 'tight';
    peak_bpm: number;
    week_minutes: number;
    streak_days: number;
    user_licks_count: number;
    saved_progressions: number;
    converted_tabs: number;
  };
  recent_takes: PerformanceTakeRecord[];
  recent_sessions: PracticeSessionEntry[];
  bookmarks: BookmarkItem[];
  last_progress: ProgressEntry | null;
}

export interface PdfInspectResponse {
  ok: boolean;
  title?: string;
  page_count?: number;
  pages?: PdfPagePreview[];
  existing_tab?: ConvertedTabRecord | null;
  error?: string;
}

export interface ConvertedTabRecord {
  id: number;
  source_media_id?: number | null;
  source_path?: string;
  pages_spec?: string;
  title: string;
  bpm: number;
  tuning: string;
  score_json?: string;
  alphatex?: string;
  gp5_path?: string;
  engine?: string;
  warnings?: string[];
  page_images?: string[];
  created_at?: string;
  updated_at?: string;
}

export type SoloHarmonicFunction =
  | 'chord_tone_root'
  | 'chord_tone_3rd'
  | 'chord_tone_5th'
  | 'chord_tone_7th'
  | 'tension'
  | 'chromatic_approach'
  | 'enclosure'
  | 'passing_tone'
  | 'pedal_point'
  | 'blue_note';

export interface SoloHarmonicOrigin {
  originType: string;
  originLabelPt: string;
  originDetailPt: string;
}

export interface SoloChordSegment {
  bar: number;
  beatStart: number;
  startSec: number;
  endSec: number;
  symbol: string;
  rootPc: number;
  quality: string;
  chordPcs: number[];
  guideTonePcs: number[];
  roman: string;
  harmonicOrigin?: SoloHarmonicOrigin | null;
}

export interface SoloPhraseSegment {
  phraseId: number;
  label: string;
  startBar: number;
  endBar: number;
  startEventIndex: number;
  endEventIndex: number;
  primaryScale: string;
  primaryArpeggio: string;
  dnaPattern: string;
  summaryPt: string;
  upperStructure?: string;
  voiceLeadingPt?: string;
}

export interface SoloBarSummary {
  bar: number;
  chordSymbol: string;
  roman: string;
  harmonicOrigin?: SoloHarmonicOrigin | null;
  upperStructure?: string;
  voiceLeadingToNext?: string;
  doubleStops?: string[];
  scaleName?: string;
}

export interface SoloNoteEvent {
  index: number;
  measure: number;
  beatInBar: number;
  startSec: number;
  durSec: number;
  dur: string;
  dotted: boolean;
  tuplet: number | null;
  string: number;
  fret: number;
  midi: number;
  noteName: string;
  octave: number;
  isRest?: boolean;
  activeChord: {
    symbol: string;
    rootPc: number;
    quality: string;
    roman: string;
    harmonicOrigin?: SoloHarmonicOrigin | null;
  };
  semitonesFromChordRoot: number;
  degreeOverChord: string;
  degreeOverKey: string;
  harmonicFunction: SoloHarmonicFunction;
  functionReasonPt: string;
  doubleStopLabel?: string;
  simultaneousNotes?: Array<{ noteName: string; degreeOverChord: string }>;
  inferredContext: {
    scaleId: string;
    scaleName: string;
    arpeggioTag: string;
    dnaTag: string;
  };
  technique: string;
  phraseId: number;
}

export interface SoloVariationSuggestion {
  id: string;
  title: string;
  descriptionPt: string;
  targetKeyName: string;
  eventsPreview: Array<{ string: number; fret: number; midi: number; noteName: string; degreeOverChord: string }>;
}

export interface SoloScore {
  ok: boolean;
  error?: string;
  title: string;
  artist?: string;
  sourceFormat: string;
  bpm: number;
  timeSignature: string;
  tuning: number[];
  tracks?: Array<{ index: number; name: string; isPercussion?: boolean; tuning?: number[] }>;
  selectedTrackIndex?: number;
  companionChordsUsed?: boolean;
  sections?: Array<{ bar: number; label: string }>;
  keyRootPc: number;
  keyName: string;
  keyScaleId: string;
  chords: SoloChordSegment[];
  barSummaries?: SoloBarSummary[];
  phrases: SoloPhraseSegment[];
  events: SoloNoteEvent[];
  variations: SoloVariationSuggestion[];
  stats: {
    totalNotes: number;
    totalMeasures: number;
    totalPhrases: number;
    chordTonePct: number;
    tensionPct: number;
    chromaticPct: number;
    dominantDna: string;
  };
}

export interface SoloSampleItem {
  id: string;
  title: string;
  artistStyle?: string;
  dnaTag?: string;
  bpm?: number;
  keyHint?: string;
  format: string;
  chordsText: string;
  contentText: string;
}

export interface SoloDeconstructRequest {
  format?: 'auto' | 'ascii_tab' | 'gp' | 'musicxml' | 'midi' | 'audio' | 'alphatex' | 'json';
  contentText?: string;
  fileBase64?: string;
  filename?: string;
  title?: string;
  chords?: Array<{ bar?: number; beatStart?: number; symbol: string }>;
  chordsText?: string;
  keyHint?: string;
  bpmOverride?: number;
  trackIndex?: number;
  mediaId?: number;
}

export interface SoloTransposeRequest {
  score: SoloScore;
  targetRootPc: number;
  shiftPosition?: boolean;
}

export interface Gp5ExportRequest {
  title: string;
  bpm: number;
  beats: StudyBeat[];
  tuning?: number[];
  timeSignature?: string;
}

async function safeFetchJson<T>(url: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(url, init);
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return (data as T | null) ?? null;
    }
    return data as T;
  } catch {
    return null;
  }
}

export const apiClient = {
  getStatus: () => safeFetchJson<AppStatusResponse>('/api/status'),

  getProgress: () => safeFetchJson<{ ok: boolean; progress: ProgressEntry[] }>('/api/progress'),

  saveProgress: (payload: {
    item_key: string;
    item_type: string;
    completed?: boolean;
    best_bpm?: number;
    notes?: string;
  }) =>
    safeFetchJson<{ ok: boolean }>('/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getPractice: () =>
    safeFetchJson<{
      ok: boolean;
      week_minutes: number;
      streak_days: number;
      recent: PracticeSessionEntry[];
    }>('/api/practice'),

  logPractice: (payload: {
    title: string;
    minutes: number;
    start_bpm: number;
    end_bpm: number;
    notes?: string;
  }) =>
    safeFetchJson<{ ok: boolean }>('/api/practice/log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getProgressions: () =>
    safeFetchJson<{ ok: boolean; progressions: SavedProgression[] }>('/api/progressions'),

  saveProgression: (payload: {
    title: string;
    tonic_pc: number;
    home_mode: string;
    chords_json: string;
  }) =>
    safeFetchJson<{ ok: boolean; id: number }>('/api/progressions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  deleteProgression: (id: number) =>
    safeFetchJson<{ ok: boolean }>('/api/progressions/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    }),

  exportAndOpenGP8: (payload: {
    title: string;
    bpm: number;
    beats: StudyBeat[];
    tuning_midis?: readonly number[];
    launch?: boolean;
  }) =>
    safeFetchJson<{ ok: boolean; error?: string; path?: string }>('/api/guitarpro/export-open', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, launch: payload.launch ?? true }),
    }),

  openLocalGP8: (payload: { media_id?: number; path?: string }) =>
    safeFetchJson<{ ok: boolean; error?: string }>('/api/guitarpro/open', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getCourses: () => safeFetchJson<{ ok: boolean; courses: LocalCourseSummary[] }>('/api/courses'),

  getCourseDetail: (courseId: number) =>
    safeFetchJson<{
      ok: boolean;
      course: LocalCourseSummary;
      modules: { name: string; files: MediaFileItem[] }[];
    }>(`/api/courses/${courseId}`),

  preparePlayableVideo: (mediaId: number) =>
    safeFetchJson<VideoPrepareResponse>(`/api/media/prepare/${mediaId}`),

  openExternalMedia: (payload: { media_id?: number; path?: string }) =>
    safeFetchJson<{ ok: boolean; error?: string }>('/api/media/open-external', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getAiSettings: () => safeFetchJson<AiSettingsResponse>('/api/settings/ai'),

  saveAiSettings: (payload: {
    provider?: 'gemini' | 'openai';
    model?: string;
    gemini_api_key?: string;
    openai_api_key?: string;
  }) =>
    safeFetchJson<AiSettingsResponse & { error?: string }>('/api/settings/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  testAiSettings: (payload?: { provider?: 'gemini' | 'openai'; model?: string; api_key?: string }) =>
    safeFetchJson<{ ok: boolean; mode?: string; model?: string; reply?: string; error?: string }>(
      '/api/settings/ai/test',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload || {}),
      }
    ),

  startCourseVideoConvert: (courseId: number, mode: 'inplace_replace' | 'inplace_keep' | 'cache' = 'inplace_replace') =>
    safeFetchJson<CourseBatchConvertStatus>(`/api/courses/${courseId}/convert-videos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode }),
    }),

  getCourseVideoConvertStatus: (courseId: number) =>
    safeFetchJson<CourseBatchConvertStatus>(`/api/courses/${courseId}/convert-status`),

  inspectPdf: (mediaId: number) =>
    safeFetchJson<PdfInspectResponse>(`/api/pdf/inspect/${mediaId}`),

  inspectPdfUpload: (filename: string, pdfBase64: string) =>
    safeFetchJson<PdfInspectResponse>('/api/pdf/inspect-upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename, pdf_base64: pdfBase64 }),
    }),

  convertPdfLocal: (payload: {
    media_id?: number;
    filename?: string;
    pdf_base64?: string;
    pages?: number[];
    title?: string;
    force?: boolean;
  }) =>
    safeFetchJson<{
      ok: boolean;
      cached?: boolean;
      is_scanned?: boolean;
      tab?: ConvertedTabRecord;
      error?: string;
    }>('/api/pdf/convert-local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getPdfPromptKit: (payload: {
    media_id?: number;
    filename?: string;
    pdf_base64?: string;
    pages?: number[];
    title?: string;
  }) =>
    safeFetchJson<PdfPromptKitResponse>('/api/pdf/prompt-kit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  importPastedTab: (payload: {
    text: string;
    title?: string;
    media_id?: number;
    pages_spec?: string;
  }) =>
    safeFetchJson<{
      ok: boolean;
      tab?: ConvertedTabRecord;
      error?: string;
    }>('/api/pdf/import-pasted', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  convertPdfToTab: (payload: {
    media_id?: number;
    filename?: string;
    pdf_base64?: string;
    pages?: number[];
    title?: string;
    provider?: 'gemini' | 'openai';
    model?: string;
    force?: boolean;
  }) =>
    safeFetchJson<{
      ok: boolean;
      cached?: boolean;
      tab?: ConvertedTabRecord;
      error?: string;
    }>('/api/pdf/convert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  listConvertedTabs: () =>
    safeFetchJson<{ ok: boolean; tabs: ConvertedTabRecord[] }>('/api/pdf/converted'),

  getConvertedTab: (tabId: number) =>
    safeFetchJson<{ ok: boolean; tab?: ConvertedTabRecord; error?: string }>(`/api/pdf/converted/${tabId}`),

  updateConvertedTab: (
    tabId: number,
    payload: { alphatex?: string; title?: string; bpm?: number }
  ) =>
    safeFetchJson<{ ok: boolean; tab?: ConvertedTabRecord; error?: string }>(
      `/api/pdf/converted/${tabId}/update`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    ),

  deleteConvertedTab: (tabId: number) =>
    safeFetchJson<{ ok: boolean }>('/api/pdf/converted/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: tabId }),
    }),

  getLocalTabs: (q = '') =>
    safeFetchJson<{ ok: boolean; tabs: MediaFileItem[] }>(`/api/tabs/local?q=${encodeURIComponent(q)}`),

  getLocalAudios: (q = '') =>
    safeFetchJson<{ ok: boolean; audios: MediaFileItem[] }>(`/api/audios/local?q=${encodeURIComponent(q)}`),

  triggerScan: () =>
    safeFetchJson<{ ok: boolean; stats?: Record<string, number> }>('/api/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    }),

  importOldProgress: () =>
    safeFetchJson<{ ok: boolean; imported?: number; error?: string }>('/api/import-legacy-progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    }),

  getDashboard: () => safeFetchJson<DashboardTelemetry>('/api/dashboard'),

  listTakes: (itemKey = '', limit = 30) =>
    safeFetchJson<{ ok: boolean; takes: PerformanceTakeRecord[] }>(
      itemKey
        ? `/api/takes?item_key=${encodeURIComponent(itemKey)}&limit=${limit}`
        : `/api/takes?limit=${limit}`
    ),

  getTechniqueMetrics: () =>
    safeFetchJson<TechniqueMetricsResponse>('/api/metrics/technique'),

  saveTake: (payload: {
    item_key: string;
    title: string;
    category?: string;
    bpm: number;
    overall_score: number;
    grade: string;
    pitch_score: number;
    timing_score: number;
    avg_offset_ms: number;
    tendency: string;
    weakest_bar: number;
    weak_bars?: unknown[];
    notes_detail?: unknown[];
    technique_family?: string;
  }) =>
    safeFetchJson<{ ok: boolean; take?: PerformanceTakeRecord }>('/api/takes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  listUserLicks: () => safeFetchJson<{ ok: boolean; licks: UserLickRecord[] }>('/api/licks'),

  saveUserLick: (payload: {
    id?: number;
    title: string;
    artist_ref?: string;
    style?: string;
    root_pc: number;
    scale_id: string;
    bpm: number;
    target_bpm?: number;
    best_bpm?: number;
    formula_summary?: string;
    beats: StudyBeat[];
    notes?: string;
  }) =>
    safeFetchJson<{ ok: boolean; lick?: UserLickRecord }>('/api/licks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  deleteUserLick: (id: number) =>
    safeFetchJson<{ ok: boolean }>('/api/licks/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    }),

  listBookmarks: () => safeFetchJson<{ ok: boolean; bookmarks: BookmarkItem[] }>('/api/bookmarks'),

  toggleBookmark: (payload: {
    item_key: string;
    item_type: string;
    title: string;
    subtitle?: string;
    payload?: Record<string, unknown>;
  }) =>
    safeFetchJson<{ ok: boolean; bookmarked: boolean }>('/api/bookmarks/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  listBackingTracks: (params?: { q?: string; course_id?: string | number | null; kind?: string; limit?: number }) => {
    const sp = new URLSearchParams();
    if (params?.q) sp.set('q', params.q);
    if (params?.course_id !== undefined && params?.course_id !== null && String(params.course_id) !== '') {
      sp.set('course_id', String(params.course_id));
    }
    if (params?.kind) sp.set('kind', params.kind);
    if (params?.limit) sp.set('limit', String(params.limit));
    return safeFetchJson<BackingTracksListResponse>(`/api/backing-tracks?${sp.toString()}`);
  },

  uploadBackingTrack: (payload: {
    title: string;
    filename: string;
    audio_base64: string;
    source?: 'upload' | 'looper';
    root_pc?: number | null;
    scale_id?: string;
    bpm?: number;
  }) =>
    safeFetchJson<{ ok: boolean; track?: BackingTrackItem; error?: string }>('/api/backing-tracks/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  updateBackingTrackMeta: (payload: {
    track_key: string;
    title?: string;
    root_pc?: number | '' | null;
    scale_id?: string;
    bpm?: number;
    favorite?: boolean;
    loop_a?: number | null;
    loop_b?: number | null;
    clear_loop?: boolean;
    chords?: DetectedChordSegment[];
  }) =>
    safeFetchJson<{ ok: boolean; meta?: Record<string, unknown>; error?: string }>('/api/backing-tracks/meta', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  deleteBackingTrack: (id: number) =>
    safeFetchJson<{ ok: boolean }>('/api/backing-tracks/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    }),

  analyzeBackingTrack: (trackKey: string, force = false) =>
    safeFetchJson<{
      ok: boolean;
      cached?: boolean;
      track_key?: string;
      root_pc?: number;
      scale_id?: string;
      label?: string;
      confidence?: number;
      bpm?: number;
      waveform?: number[];
      candidates?: AudioKeyCandidate[];
      chords?: DetectedChordSegment[];
      progressions?: DetectedProgressionPattern[];
      chord_stats?: ChordUsageStat[];
      duration_sec?: number;
      analyzed?: boolean;
      error?: string;
    }>('/api/backing-tracks/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ track_key: trackKey, force }),
    }),

  listFolders: () =>
    safeFetchJson<{
      ok: boolean;
      folders: { id: number; label: string; path: string; source_type: string; enabled: number; exists?: boolean }[];
    }>('/api/folders'),

  addFolder: (payload: { label?: string; path: string; source_type?: string; scan_now?: boolean }) =>
    safeFetchJson<{
      ok: boolean;
      folders?: { id: number; label: string; path: string; source_type: string; enabled: number; exists?: boolean }[];
      exists?: boolean;
      stats?: Record<string, number>;
      error?: string;
    }>('/api/folders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  deleteFolder: (id: number) =>
    safeFetchJson<{
      ok: boolean;
      folders?: { id: number; label: string; path: string; source_type: string; enabled: number; exists?: boolean }[];
    }>('/api/folders/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    }),

  // ---- ArtGuitar 2.4 Conservatory Academy, Diagnostic & Living Guided Session ----
  getAcademyProfile: () =>
    safeFetchJson<{ ok: boolean; profile: StudentProfile }>('/api/academy/profile'),

  saveAcademyProfile: (payload: {
    pillars: Record<ConservatoryPillarId, PillarLevel>;
    primary_style: string;
    secondary_styles: string[];
    daily_minutes: number;
    override_stage_id?: number;
  }) =>
    safeFetchJson<{ ok: boolean; profile?: StudentProfile; session?: GuidedSession }>('/api/academy/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getAcademyCurriculum: () =>
    safeFetchJson<{ ok: boolean; profile: StudentProfile; stages: ConservatoryStage[] }>('/api/academy/curriculum'),

  getAcademyToday: () =>
    safeFetchJson<{ ok: boolean; profile: StudentProfile; session: GuidedSession }>('/api/academy/today'),

  completeAcademyBlock: (payload: { session_number: number; block_id: string; completed?: boolean }) =>
    safeFetchJson<{
      ok: boolean;
      advanced?: boolean;
      completed_session_number?: number | null;
      session?: GuidedSession;
      profile?: StudentProfile;
      error?: string;
    }>('/api/academy/today/complete-block', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  recurateAcademyArchive: () =>
    safeFetchJson<{ ok: boolean; linked_assets: number; stages: ConservatoryStage[] }>('/api/academy/curate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }),

  // ---- ArtGuitar 3.0 Phase B: Active Learning (Error Log & Daily Challenge Streak) ----
  logFretboardError: (payload: {
    mode: string;
    target_label: string;
    expected_pc: number;
    played_pc?: number | null;
    string_idx?: number | null;
    fret?: number | null;
    input_source?: 'click' | 'guitar';
  }) =>
    safeFetchJson<{ ok: boolean; id?: number }>('/api/active/error-log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getFretboardErrors: (limit = 30, unresolved = true) =>
    safeFetchJson<{
      ok: boolean;
      errors: {
        id: number;
        mode: string;
        target_label: string;
        expected_pc: number;
        played_pc: number | null;
        string_idx: number | null;
        fret: number | null;
        input_source: string;
        resolved: number;
        created_at: string;
      }[];
      weak_spots: {
        mode: string;
        expected_pc: number;
        string_idx: number | null;
        target_label: string;
        miss_count: number;
        last_missed: string;
      }[];
    }>(`/api/active/error-log?limit=${limit}&unresolved=${unresolved ? 1 : 0}`),

  resolveFretboardError: (payload: { error_id?: number; expected_pc?: number; string_idx?: number | null }) =>
    safeFetchJson<{ ok: boolean }>('/api/active/error-log/resolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getDailyChallengeStatus: (dayKey?: string) =>
    safeFetchJson<{
      ok: boolean;
      day_key: string;
      completed_today: boolean;
      today_run: { day_key: string; score: number; total: number; duration_sec: number } | null;
      current_streak: number;
      best_streak: number;
      total_runs: number;
    }>(dayKey ? `/api/active/daily-challenge?day_key=${encodeURIComponent(dayKey)}` : '/api/active/daily-challenge'),

  submitDailyChallenge: (payload: {
    day_key?: string;
    score: number;
    total?: number;
    duration_sec?: number;
    answers?: unknown[];
  }) =>
    safeFetchJson<{
      ok: boolean;
      day_key: string;
      completed_today: boolean;
      current_streak: number;
      best_streak: number;
      total_runs: number;
    }>('/api/active/daily-challenge/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  // ---- ArtGuitar OS Sprint 1: 3-Gate Stage Exams, Evolution Diary & Repertoire ----
  getStageExam: (stageId: number) =>
    safeFetchJson<{
      ok: boolean;
      stage_id: number;
      stage_code: string;
      stage_title: string;
      scale_id: string;
      criteria: { min_quiz_pct: number; min_pitch_pct: number; max_spread_ms: number; min_bpm: number };
      attempt: {
        stage_id: number;
        gate1_quiz_pct: number;
        gate1_passed: number;
        gate2_pitch_pct: number;
        gate2_spread_ms: number;
        gate2_bpm: number;
        gate2_passed: number;
        gate3_type: string;
        gate3_score: number;
        gate3_diary_id: number | null;
        gate3_passed: number;
        promoted: number;
        updated_at: string;
      };
    }>(`/api/exams/stage/${stageId}`),

  recordStageExamGate: (stageId: number, payload: Record<string, unknown>) =>
    safeFetchJson<{
      ok: boolean;
      promoted_now?: boolean;
      attempt?: Record<string, unknown>;
    }>(`/api/exams/stage/${stageId}/gate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  listDiaryTakes: (opts?: { stage_id?: number; project_id?: number }) => {
    const qs = new URLSearchParams();
    if (opts?.stage_id) qs.set('stage_id', String(opts.stage_id));
    if (opts?.project_id) qs.set('project_id', String(opts.project_id));
    const q = qs.toString();
    return safeFetchJson<{
      ok: boolean;
      takes: {
        id: number;
        stage_id: number | null;
        project_id: number | null;
        label: string;
        bpm: number;
        duration_sec: number;
        audio_filename: string;
        audio_url: string;
        notes: string;
        created_at: string;
      }[];
    }>(q ? `/api/diary/takes?${q}` : '/api/diary/takes');
  },

  saveDiaryTake: (payload: {
    label: string;
    audio_base64: string;
    ext?: string;
    stage_id?: number | null;
    project_id?: number | null;
    bpm?: number;
    duration_sec?: number;
    notes?: string;
  }) =>
    safeFetchJson<{
      ok: boolean;
      take?: { id: number; label: string; audio_url: string; created_at: string };
      error?: string;
    }>('/api/diary/takes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  deleteDiaryTake: (id: number) =>
    safeFetchJson<{ ok: boolean }>('/api/diary/takes/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    }),

  listRepertoireProjects: () =>
    safeFetchJson<{
      ok: boolean;
      projects: {
        id: number;
        title: string;
        artist: string;
        source_type: string;
        source_ref: string;
        target_bpm: number;
        current_clean_bpm: number;
        status: string;
        notes: string;
        avg_pct: number;
        sections: {
          id: number;
          project_id: number;
          name: string;
          loop_start_sec: number;
          loop_end_sec: number;
          target_pct: number;
          current_pct: number;
          best_clean_bpm: number;
          sets_completed: number;
        }[];
        recent_logs: {
          id: number;
          section_id: number | null;
          bpm_clean: number;
          speed_pct: number;
          sets_count: number;
          notes: string;
          created_at: string;
        }[];
      }[];
    }>('/api/repertoire/projects'),

  createRepertoireProject: (payload: {
    title: string;
    artist?: string;
    source_type?: string;
    source_ref?: string;
    target_bpm?: number;
    notes?: string;
  }) =>
    safeFetchJson<{ ok: boolean; project_id?: number }>('/api/repertoire/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  upsertRepertoireSection: (projectId: number, payload: {
    id?: number;
    name: string;
    loop_start_sec: number;
    loop_end_sec: number;
    target_pct: number;
    current_pct: number;
  }) =>
    safeFetchJson<{ ok: boolean }>(`/api/repertoire/projects/${projectId}/sections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  logRepertoireSet: (projectId: number, payload: {
    section_id?: number | null;
    bpm_clean: number;
    speed_pct: number;
    sets_count: number;
    notes?: string;
  }) =>
    safeFetchJson<{ ok: boolean }>(`/api/repertoire/projects/${projectId}/log`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  deleteRepertoireProject: (id: number) =>
    safeFetchJson<{ ok: boolean }>('/api/repertoire/projects/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    }),

  // ---- ArtGuitar OS Sprint 2: Offline Stems (Demucs) & Low-Latency DI Bridge ----
  getStemStatus: (trackKey: string, model: 'htdemucs_6s' | 'htdemucs' = 'htdemucs_6s') =>
    safeFetchJson<{
      ok: boolean;
      track_key: string;
      model: 'htdemucs_6s' | 'htdemucs';
      safe_key: string;
      status: 'idle' | 'running' | 'done' | 'error';
      progress_pct: number;
      device?: string;
      elapsed_sec?: number;
      error?: string;
      cached: boolean;
      demucs_ready: boolean;
      cuda_available: boolean;
      gpu_name?: string;
      stems: { id: string; label: string; url: string; filename: string }[];
    }>(`/api/stems/status?track_key=${encodeURIComponent(trackKey)}&model=${encodeURIComponent(model)}`),

  startStemSeparation: (trackKey: string, model: 'htdemucs_6s' | 'htdemucs' = 'htdemucs_6s', force = false) =>
    safeFetchJson<{
      ok: boolean;
      status?: string;
      progress_pct?: number;
      error?: string;
      stems?: { id: string; label: string; url: string; filename: string }[];
    }>('/api/stems/separate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ track_key: trackKey, model, force }),
    }),

  listAudioDiDevices: () =>
    safeFetchJson<{
      ok: boolean;
      sounddevice_ready: boolean;
      devices: {
        id: number;
        name: string;
        hostapi: string;
        max_input_channels: number;
        default_samplerate: number;
        default_low_input_latency_ms: number;
        is_low_latency_api: boolean;
        is_guitar_interface: boolean;
      }[];
      config: { device_id: number | null; channel: number; enabled: boolean };
      message?: string;
      error?: string;
    }>('/api/audio-bridge/devices'),

  saveAudioDiConfig: (payload: { device_id: number | null; channel: number; enabled: boolean }) =>
    safeFetchJson<{ ok: boolean }>('/api/audio-bridge/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  probeAudioDiChannel: (payload: { device_id: number | null; channel: number; duration_sec?: number }) =>
    safeFetchJson<{
      ok: boolean;
      device_name?: string;
      channel?: number;
      samplerate?: number;
      latency_ms?: number;
      rms?: number;
      peak_db?: number;
      signal_detected?: boolean;
      detected_hz?: number | null;
      detected_note?: string;
      error?: string;
    }>('/api/audio-bridge/probe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  backupDatabase: () =>
    safeFetchJson<{
      ok: boolean;
      filename?: string;
      path?: string;
      size_kb?: number;
      total_backups?: number;
      error?: string;
    }>('/api/backup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }),

  // ---- Destrinchador de Solos (Contract #1) ----
  getSoloSamples: () =>
    safeFetchJson<{ ok: boolean; samples: SoloSampleItem[] }>('/api/solo/samples'),

  deconstructSolo: async (payload: SoloDeconstructRequest | FormData): Promise<SoloScore | null> => {
    try {
      const init: RequestInit =
        typeof FormData !== 'undefined' && payload instanceof FormData
          ? { method: 'POST', body: payload }
          : {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            };
      const res = await fetch('/api/solo/deconstruct', init);
      const data = (await res.json().catch(() => null)) as SoloScore | null;
      if (!data) return null;
      return data;
    } catch {
      return null;
    }
  },

  transposeSolo: async (payload: SoloTransposeRequest): Promise<SoloScore | null> => {
    try {
      const res = await fetch('/api/solo/transpose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => null)) as SoloScore | null;
      if (!data) return null;
      return data;
    } catch {
      return null;
    }
  },

  exportGp5: async (payload: Gp5ExportRequest): Promise<Blob | null> => {
    try {
      const res = await fetch('/api/gp/export_gp5', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return null;
      return await res.blob();
    } catch {
      return null;
    }
  },
};
