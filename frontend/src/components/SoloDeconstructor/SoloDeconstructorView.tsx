// ============================================================================
// ARTGUITAR v5 — Pillar 1: Estúdio & Destrinchador (Soundslice + GP8 + Song Lab)
// Locked 100vh Desktop Workstation:
//   - Sub-header: Destrinchar Arquivo/Solo | Song Lab + Open/Harmonia/Transpor popovers
//   - Split Stage: AlphaTabStage (click note, drag loop, Ivory/Dark) | Fixed 390px Inspector
//   - Collapsible Fretboard Dock (chord tones + playing note + live guitar pitch)
//   - Unified DAW Transport Bar (46px)
//   - Full SSR / Vitest fallback when AlphaTab is unavailable
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload,
  Play,
  Square,
  Repeat,
  FileMusic,
  Sparkles,
  Compass,
  Microscope,
  ArrowRightLeft,
  Download,
  Gauge,
  Mic,
  SlidersHorizontal,
  Grid,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  SHARP_NAMES,
  TUNINGS,
  mod12,
  type PitchClass,
  type StudyBeat,
} from '../../theory';
import {
  apiClient,
  type SoloNoteEvent,
  type SoloPhraseSegment,
  type SoloSampleItem,
  type SoloScore,
  type SoloVariationSuggestion,
} from '../../api/client';
import {
  InteractiveFretboard,
  computeLiveDegreeLabel,
  type FretboardDot,
  type FretDotRole,
} from '../Fretboard/InteractiveFretboard';
import { TabStrip } from '../Tab/TabStrip';
import { audioEngine } from '../../audio/karplusEngine';
import { useStudioStore } from '../../store/useStudioStore';
import { useOptionalPersistentAudio } from '../../context/PersistentAudioHost';
import type { EvaluateTargetPayload } from '../../features/practice/PerformanceEvaluatorModal';
import { AlphaTabStage, type AlphaTabBeatHit, type AlphaTabStageHandle } from './AlphaTabStage';
import { HarmonicInspectorPane, type InspectorSectionFilter } from './HarmonicInspectorPane';
import { SongLabPanel } from './SongLabPanel';

export interface SoloDeconstructorViewProps {
  initialScore?: SoloScore | null;
  initialTitle?: string;
  onSendToStudio?: (payload: {
    title: string;
    bpm: number;
    rootPc: PitchClass;
    beats: StudyBeat[];
    alphaTex?: string;
  }) => void;
  onExportGP8?: (title: string, bpm: number, beats: StudyBeat[]) => void;
  onLaunchEvaluator?: (target: EvaluateTargetPayload) => void;
  onNotify?: (msg: string) => void;
}

const FALLBACK_SAMPLES: SoloSampleItem[] = [
  {
    id: 'neoclassical_am',
    title: 'Estudo Neoclássico em Lá Menor (Pedal Point)',
    artistStyle: 'Neoclássico / Power Metal',
    dnaTag: 'Pedal Point & Menor Harmônica',
    bpm: 124,
    keyHint: 'A harmonic_min',
    chordsText: 'Am | F | Dm | E7',
    format: 'ascii_tab',
    contentText: [
      'BPM=124 4/4',
      'Am                      F                       Dm                      E7',
      'e|-5-12-5-10-5-8-5-7---|-5-13-5-12-5-10-5-8----|-10p5---6h10-13p10-----|-12-10-8-7-10-8-7-4--|',
      'B|---------------------|-----------------------|------6------------10--|-------------------5-|',
      'G|---------------------|-----------------------|-----------------------|---------------------|',
      'D|---------------------|-----------------------|-----------------------|---------------------|',
      'A|---------------------|-----------------------|-----------------------|---------------------|',
      'E|---------------------|-----------------------|-----------------------|---------------------|',
    ].join('\n'),
  },
  {
    id: 'fusion_251_c',
    title: 'Cadência II–V–I com Enclosures & Dim7 (Dó Maior)',
    artistStyle: 'Bebop / Fusion',
    dnaTag: 'Enclosures Cromáticos & Dim7 Simétrico',
    bpm: 108,
    keyHint: 'C major',
    chordsText: 'Dm7 | G7 | Cmaj7 | A7b9',
    format: 'ascii_tab',
    contentText: [
      'BPM=108 4/4',
      'Dm7                  G7                   Cmaj7                A7b9',
      'e|------------------|--------------------|--------------------|--------------------|',
      'B|---6-5-8-6--------|-6-4-5---8-7-6-5----|-5~-----------------|-------8-11-14-17~--|',
      'G|-7---------7-5----|-------7---------7--|---5-4-6-5----------|---6-9--------------|',
      'D|------------------|--------------------|-----------7-5------|-7------------------|',
      'A|------------------|--------------------|--------------------|--------------------|',
      'E|------------------|--------------------|--------------------|--------------------|',
    ].join('\n'),
  },
  {
    id: 'blues_g7',
    title: 'Pentatônica Blues-Rock & Blue Note (G7)',
    artistStyle: 'Blues-Rock / Fusion',
    dnaTag: 'Pentatônica & String Skipping',
    bpm: 112,
    keyHint: 'G blues_minor',
    chordsText: 'G7 | C7 | G7 | D7',
    format: 'ascii_tab',
    contentText: [
      'BPM=112 4/4',
      'G7                   C7                   G7                   D7',
      'e|---6-3------------|-8-6----------------|--------------------|--------------------|',
      'B|-6-----6-3--------|-----8-5-6b8--------|-6-3----------------|--------------------|',
      'G|-----------6-5-3--|-------------5------|-----6-5-3----------|---7b9r7-5-7~-------|',
      'D|------------------|---------------5----|-----------5-3-5----|-7------------------|',
      'A|------------------|--------------------|--------------------|--------------------|',
      'E|------------------|--------------------|--------------------|--------------------|',
    ].join('\n'),
  },
  {
    id: 'vocal_dorian_em',
    title: 'Fraseado Vocal com Bends & Pre-Bends (Em Dórico)',
    artistStyle: 'Fusion Lírico',
    dnaTag: 'Pre-Bends, Bends & Vibrato',
    bpm: 88,
    keyHint: 'E dorian',
    chordsText: 'Em7 | A7 | Cmaj7 | B7',
    format: 'ascii_tab',
    contentText: [
      'BPM=88 4/4',
      'Em7                  A7                   Cmaj7                B7',
      'e|------------------|--------------------|--------------------|--------------------|',
      'B|-12b14~---12-10---|-pb10r8---10~-------|-12-13-12-10-8~-----|-10-8-7-8/12~-------|',
      'G|------------------|--------9-----------|--------------------|--------------------|',
      'D|------------------|--------------------|--------------------|--------------------|',
      'A|------------------|--------------------|--------------------|--------------------|',
      'E|------------------|--------------------|--------------------|--------------------|',
    ].join('\n'),
  },
];

const FUNCTION_META: Record<string, { label: string; color: string; role: FretDotRole }> = {
  chord_tone_root: { label: 'Tônica (1)', color: 'var(--amber)', role: 'root' },
  chord_tone_3rd: { label: '3ª do Acorde', color: 'var(--emerald)', role: 'third' },
  chord_tone_5th: { label: '5ª do Acorde', color: 'var(--blue)', role: 'fifth' },
  chord_tone_7th: { label: '7ª do Acorde', color: 'var(--emerald)', role: 'seventh' },
  tension: { label: 'Tensão (9/11/13)', color: 'var(--blue)', role: 'characteristic' },
  chromatic_approach: { label: 'Aprox. Cromática', color: 'var(--rose)', role: 'avoid' },
  enclosure: { label: 'Enclosure', color: 'var(--rose)', role: 'avoid' },
  passing_tone: { label: 'Nota de Passagem', color: 'var(--text-muted)', role: 'scale' },
  pedal_point: { label: 'Pedal Point', color: 'var(--accent)', role: 'characteristic' },
  blue_note: { label: 'Blue Note', color: 'var(--amber)', role: 'avoid' },
};

const TECH_LABELS_PT: Record<string, string> = {
  hammer_on: 'Hammer-on (h)',
  pull_off: 'Pull-off (p)',
  bend: 'Bend (b)',
  bend_release: 'Bend/Rel',
  prebend: 'Pre-Bend',
  prebend_release: 'Pre-Bend/Rel',
  slide: 'Slide',
  slide_up: 'Slide ↑',
  slide_down: 'Slide ↓',
  vibrato: 'Vibrato (~)',
  palm_mute: 'Palm Mute',
  tapping: 'Tapping (T)',
  harmonic_natural: 'Harm. Natural',
  harmonic_pinch: 'Harm. Artificial',
  dead_note: 'Abafada (x)',
  ghost_note: 'Ghost Note',
  '↓': 'Palhetada ↓',
  '↑': 'Palhetada ↑',
  h: 'Hammer-on (h)',
  p: 'Pull-off (p)',
};

function shortTechToken(raw: string | undefined): string {
  const t = String(raw || '').toLowerCase();
  if (!t) return '↓';
  if (t.includes('hammer') || t === 'h') return 'h';
  if (t.includes('pull') || t === 'p') return 'p';
  if (t.includes('prebend')) return 'pb';
  if (t.includes('bend') || t === 'b' || t === 'full' || t === '½b') return 'b';
  if (t.includes('slide') || t === '/' || t === '\\') return 'sl';
  if (t.includes('vibrato') || t === '~') return '~';
  if (t.includes('palm') || t === 'pm') return 'PM';
  if (t.includes('tap') || t === 't') return 'T';
  if (t.includes('harm') || t === 'nh') return 'nh';
  if (t.includes('dead') || t === 'x') return 'x';
  return raw!.slice(0, 2);
}

function safeDur(raw: string | undefined): StudyBeat['dur'] {
  if (raw === '1' || raw === '2' || raw === '4' || raw === '8' || raw === '16' || raw === '32') return raw;
  return '16';
}

function eventsToPolyphonicStudyBeats(events: readonly SoloNoteEvent[]): StudyBeat[] {
  const groups: StudyBeat[] = [];
  let lastKey = '';
  for (const ev of events) {
    if (!ev || ev.isRest) continue;
    const s = Math.max(1, Math.min(6, Number.isFinite(ev.string) ? Math.round(ev.string) : 1));
    const f = Math.max(0, Math.min(24, Number.isFinite(ev.fret) ? Math.round(ev.fret) : 0));
    const tKey = `${ev.measure}_${Math.round((ev.startSec || 0) * 1000)}`;
    if (tKey === lastKey && groups.length > 0) {
      const prev = groups[groups.length - 1];
      if (!prev.notes.some((n) => n.s === s && n.f === f)) prev.notes.push({ s, f });
    } else {
      lastKey = tKey;
      groups.push({ dur: safeDur(ev.dur), tech: shortTechToken(ev.technique), notes: [{ s, f }] });
    }
  }
  return groups;
}

function eventsToAlphaTex(title: string, bpm: number, events: readonly SoloNoteEvent[]): string {
  const safeTitle = String(title || 'Solo').replace(/"/g, "'");
  const beats = eventsToPolyphonicStudyBeats(events.slice(0, 120));
  const parts: string[] = [];
  beats.forEach((b, i) => {
    const dur = b.dur || '8';
    if (b.notes.length > 1) {
      parts.push(`(${b.notes.map((n) => `${n.f}.${n.s}`).join(' ')}).${dur}`);
    } else {
      const n = b.notes[0];
      const eff = b.tech === 'b' ? '{b}' : b.tech === '~' ? '{v}' : b.tech === 'h' || b.tech === 'p' ? '{h}' : '';
      parts.push(`${n.f}.${n.s}.${dur}${eff}`);
    }
    if ((i + 1) % 8 === 0 && i < beats.length - 1) parts.push('|');
  });
  return `\\title "${safeTitle}"\n\\tempo ${Math.max(40, Math.min(220, Math.round(bpm || 100)))}\n.\n${parts.join(' ')} |`;
}

export const SoloDeconstructorView: React.FC<SoloDeconstructorViewProps> = ({
  initialScore = null,
  initialTitle,
  onSendToStudio,
  onExportGP8,
  onLaunchEvaluator,
  onNotify,
}) => {
  const rootPc = useStudioStore((s) => s.rootPc);
  const wood = useStudioStore((s) => s.wood);
  const leftHanded = useStudioStore((s) => s.leftHanded);
  const setRootPc = useStudioStore((s) => s.setRootPc);
  const openFretboard = useStudioStore((s) => s.openFretboard);
  const pendingDissectorMedia = useStudioStore((s) => s.pendingDissectorMedia);
  const studioPayload = useStudioStore((s) => s.studioPayload);

  const persistent = useOptionalPersistentAudio();

  const [studioMode, setStudioMode] = useState<'dissector' | 'songlab'>('dissector');
  const [samples, setSamples] = useState<SoloSampleItem[]>(FALLBACK_SAMPLES);
  const [score, setScore] = useState<SoloScore | null>(initialScore);
  const [scoreBinary, setScoreBinary] = useState<Uint8Array | null>(null);
  const uploadedFileRef = useRef<File | null>(null);

  const [tabInput, setTabInput] = useState<string>('');
  const [chordsInput, setChordsInput] = useState<string>('');
  const [keyHintInput, setKeyHintInput] = useState<string>('');
  const [bpmInput, setBpmInput] = useState<string>('');
  const [titleInput, setTitleInput] = useState<string>('');
  const [importerOpen, setImporterOpen] = useState<boolean>(false);
  const [overrideOpen, setOverrideOpen] = useState<boolean>(false);
  const [transposeOpen, setTransposeOpen] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [dragOver, setDragOver] = useState<boolean>(false);

  // Scoped View + Inspector + Dock Fretboard
  const [scopeMode, setScopeMode] = useState<'bar' | 'phrase' | 'all'>(() =>
    (initialScore?.events?.length ?? 0) > 24 ? 'bar' : 'all'
  );
  const [activeBar, setActiveBar] = useState<number>(() => initialScore?.events?.[0]?.measure || 1);
  const [activePhraseId, setActivePhraseId] = useState<number | null>(null);
  const [selectedEventIdx, setSelectedEventIdx] = useState<number>(0);
  const [inspectorFilter, setInspectorFilter] = useState<InspectorSectionFilter>('all');
  const [neckDockOpen, setNeckDockOpen] = useState<boolean>(true);

  // Playback & AlphaTab
  const [speedPct, setSpeedPct] = useState<number>(85);
  const [loopOn, setLoopOn] = useState<boolean>(true);
  const [autoRampOn, setAutoRampOn] = useState<boolean>(false);
  const [playing, setPlaying] = useState<boolean>(false);
  const [playingBeatIdx, setPlayingBeatIdx] = useState<number>(-1);
  const [staveProfile, setStaveProfile] = useState<'Default' | 'Tab'>('Default');
  const [alphaReady, setAlphaReady] = useState<boolean>(false);
  const [alphaPlaying, setAlphaPlaying] = useState<boolean>(false);
  const [alphaMetronome, setAlphaMetronome] = useState<boolean>(false);
  const [alphaLiveKeys, setAlphaLiveKeys] = useState<Set<string>>(new Set());

  const alphaStageRef = useRef<AlphaTabStageHandle | null>(null);
  const loopCycleRef = useRef<number>(0);
  const playbackCfgRef = useRef({ speedPct, loopOn, autoRampOn });
  playbackCfgRef.current = { speedPct, loopOn, autoRampOn };

  const hasAlphaTab =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { alphaTab?: { AlphaTabApi?: unknown } }).alphaTab?.AlphaTabApi);

  const notify = (msg: string) => onNotify?.(msg);

  useEffect(() => {
    if (initialScore) {
      setScore(initialScore);
      setScopeMode(initialScore.events.length > 24 ? 'bar' : 'all');
      setActiveBar(initialScore.events[0]?.measure || 1);
      setActivePhraseId(null);
      setSelectedEventIdx(0);
    }
  }, [initialScore]);

  useEffect(() => {
    let cancelled = false;
    apiClient.getSoloSamples().then((res) => {
      if (!cancelled && res?.ok && Array.isArray(res.samples) && res.samples.length > 0) {
        setSamples(res.samples);
      }
    });
    return () => {
      cancelled = true;
      audioEngine.stopSequence();
    };
  }, []);

  // 1-Click from Pillar 3 Library ("Destrinchar no Estúdio")
  useEffect(() => {
    if (!pendingDissectorMedia?.mediaId) return;
    let cancelled = false;
    setStudioMode('dissector');
    setLoading(true);
    setErrorMsg('');
    const ext = pendingDissectorMedia.filename.split('.').pop()?.toLowerCase() || '';
    const isScoreBin = ['gp', 'gp3', 'gp4', 'gp5', 'gpx', 'xml', 'musicxml'].includes(ext);

    Promise.all([
      apiClient.deconstructSolo({
        mediaId: pendingDissectorMedia.mediaId,
        filename: pendingDissectorMedia.filename,
        title: pendingDissectorMedia.title,
      }),
      isScoreBin
        ? fetch(`/api/media/${pendingDissectorMedia.mediaId}`)
            .then((r) => (r.ok ? r.arrayBuffer() : null))
            .then((ab) => (ab ? new Uint8Array(ab) : null))
            .catch(() => null)
        : Promise.resolve(null),
    ]).then(([res, bin]) => {
      if (cancelled) return;
      setLoading(false);
      if (bin) setScoreBinary(bin);
      else setScoreBinary(null);
      if (!res || !res.ok) {
        const err = res?.error || 'Falha ao abrir partitura do acervo.';
        setErrorMsg(err);
        notify(err);
        return;
      }
      applyNewScore(res);
      notify(`Aberto do Acervo: ${res.title} (${res.keyName})`);
    });
    return () => {
      cancelled = true;
    };
  }, [pendingDissectorMedia?.mediaId, pendingDissectorMedia?.nonce]);

  // Accept StudyBeat payloads sent from other workspaces via openTabStudio(...)
  useEffect(() => {
    if (!studioPayload?.beats?.length || initialScore) return;
    let cancelled = false;
    setStudioMode('dissector');
    setScoreBinary(null);
    apiClient
      .deconstructSolo({
        format: 'json',
        title: studioPayload.title,
        bpmOverride: studioPayload.bpm,
        contentText: JSON.stringify({
          title: studioPayload.title,
          bpm: studioPayload.bpm,
          beats: studioPayload.beats,
        }),
      })
      .then((res) => {
        if (!cancelled && res?.ok) {
          applyNewScore(res);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [studioPayload?.title, studioPayload?.beats?.length]);

  const stopPlayback = () => {
    audioEngine.stopSequence();
    alphaStageRef.current?.stop();
    setPlaying(false);
    setAlphaPlaying(false);
    setPlayingBeatIdx(-1);
    setAlphaLiveKeys(new Set());
    loopCycleRef.current = 0;
  };

  const applyNewScore = (res: SoloScore, opts?: { keepImporterOpen?: boolean }) => {
    setScore(res);
    const hasMany = (res.events?.length ?? 0) > 24;
    setScopeMode(hasMany ? 'bar' : 'all');
    setActiveBar(res.events?.[0]?.measure || 1);
    setActivePhraseId(null);
    setSelectedEventIdx(res.events?.[0]?.index ?? 0);
    if (!opts?.keepImporterOpen) setImporterOpen(false);
    if (Number.isFinite(res.keyRootPc)) {
      setRootPc(mod12(res.keyRootPc));
    }
  };

  const handleDeconstructText = async (
    overrideContent?: string,
    overrideChords?: string,
    overrideKey?: string,
    overrideTitle?: string
  ) => {
    stopPlayback();
    const content = (overrideContent ?? tabInput).trim();
    if (!content) {
      setErrorMsg('Cole uma TAB ASCII / AlphaTex / JSON ou envie um arquivo primeiro.');
      return;
    }
    setScoreBinary(null);
    uploadedFileRef.current = null;
    setLoading(true);
    setErrorMsg('');
    const parsedBpm = Number(bpmInput);
    const res = await apiClient.deconstructSolo({
      format: 'auto',
      contentText: content,
      chordsText: (overrideChords ?? chordsInput).trim() || undefined,
      keyHint: (overrideKey ?? keyHintInput).trim() || undefined,
      title: (overrideTitle ?? titleInput).trim() || undefined,
      bpmOverride: Number.isFinite(parsedBpm) && parsedBpm >= 30 ? parsedBpm : undefined,
    });
    setLoading(false);

    if (!res || !res.ok) {
      const err = res?.error || 'Não foi possível destrinchar este solo.';
      setErrorMsg(err);
      notify(err);
      return;
    }
    applyNewScore(res);
    notify(`Solo analisado: ${res.stats?.totalNotes ?? res.events.length} notas em ${res.keyName}!`);
  };

  const handleFileUpload = async (file: File | null | undefined, trackIdx?: number) => {
    if (!file) return;
    stopPlayback();
    setLoading(true);
    setErrorMsg('');
    uploadedFileRef.current = file;
    setChordsInput('');
    setKeyHintInput('');
    setBpmInput('');
    setTitleInput('');

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (['gp', 'gp3', 'gp4', 'gp5', 'gpx', 'xml', 'musicxml'].includes(ext) && typeof file.arrayBuffer === 'function') {
      try {
        const ab = await file.arrayBuffer();
        setScoreBinary(new Uint8Array(ab));
      } catch {
        setScoreBinary(null);
      }
    } else {
      setScoreBinary(null);
    }

    const fd = new FormData();
    fd.append('file', file);
    if (typeof trackIdx === 'number') fd.append('trackIndex', String(trackIdx));

    const res = await apiClient.deconstructSolo(fd);
    setLoading(false);
    if (!res || !res.ok) {
      const err = res?.error || `Falha ao ler ${file.name}.`;
      setErrorMsg(err);
      notify(err);
      return;
    }
    applyNewScore(res);
    notify(`Arquivo "${file.name}" destrinchado (${res.keyName})!`);
  };

  const handleReanalyzeUploadedWithOverrides = async () => {
    if (!uploadedFileRef.current) {
      await handleDeconstructText();
      return;
    }
    stopPlayback();
    setLoading(true);
    setErrorMsg('');
    const fd = new FormData();
    fd.append('file', uploadedFileRef.current);
    if (chordsInput.trim()) fd.append('chordsText', chordsInput.trim());
    if (keyHintInput.trim()) fd.append('keyHint', keyHintInput.trim());
    const parsedBpm = Number(bpmInput);
    if (Number.isFinite(parsedBpm) && parsedBpm >= 30) fd.append('bpmOverride', String(parsedBpm));
    if (typeof score?.selectedTrackIndex === 'number') fd.append('trackIndex', String(score.selectedTrackIndex));

    const res = await apiClient.deconstructSolo(fd);
    setLoading(false);
    if (!res || !res.ok) {
      const err = res?.error || 'Falha ao reanalisar arquivo.';
      setErrorMsg(err);
      notify(err);
      return;
    }
    applyNewScore(res);
    setOverrideOpen(false);
    notify('Análise harmônica recalculada!');
  };

  const handleLoadSample = async (smp: SoloSampleItem) => {
    setStudioMode('dissector');
    setTabInput(smp.contentText);
    setChordsInput(smp.chordsText);
    setKeyHintInput(smp.keyHint || '');
    setBpmInput(smp.bpm ? String(smp.bpm) : '');
    setTitleInput(smp.title);
    await handleDeconstructText(smp.contentText, smp.chordsText, smp.keyHint, smp.title);
  };

  const handleTranspose = async (targetPc: PitchClass) => {
    if (!score) return;
    stopPlayback();
    setLoading(true);
    const res = await apiClient.transposeSolo({ score, targetRootPc: targetPc, shiftPosition: true });
    setLoading(false);
    if (!res || !res.ok) {
      notify(res?.error || 'Erro ao transpor solo.');
      return;
    }
    setScoreBinary(null);
    applyNewScore(res);
    setTransposeOpen(false);
    notify(`Solo transposto para ${SHARP_NAMES[targetPc]}!`);
  };

  const allEvents = score?.events ?? [];
  const allPhrases = score?.phrases ?? [];
  const allChords = score?.chords ?? [];
  const totalMeasures = useMemo(() => {
    const m1 = score?.stats?.totalMeasures ?? 0;
    const m2 = allEvents.reduce((acc, e) => Math.max(acc, e.measure || 1), 1);
    return Math.max(1, m1, m2);
  }, [score, allEvents]);

  const onsetCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const ev of allEvents) {
      if (ev.isRest) continue;
      const k = `${ev.measure}_${Math.round((ev.startSec || 0) * 1000)}`;
      m.set(k, (m.get(k) ?? 0) + 1);
    }
    return m;
  }, [allEvents]);

  const visibleEvents = useMemo(() => {
    if (!allEvents.length) return [];
    if (scopeMode === 'bar') return allEvents.filter((e) => e.measure === activeBar);
    if (scopeMode === 'phrase' && activePhraseId !== null) {
      const ph = allPhrases.find((p) => p.phraseId === activePhraseId);
      if (ph) return allEvents.filter((e) => e.index >= ph.startEventIndex && e.index <= ph.endEventIndex);
      return allEvents.filter((e) => e.phraseId === activePhraseId);
    }
    return allEvents;
  }, [allEvents, allPhrases, scopeMode, activeBar, activePhraseId]);

  const selectedEvent: SoloNoteEvent | null = useMemo(() => {
    if (!allEvents.length) return null;
    const exact = allEvents.find((e) => e.index === selectedEventIdx);
    if (exact && visibleEvents.some((v) => v.index === exact.index)) return exact;
    return visibleEvents[0] ?? allEvents[0];
  }, [allEvents, visibleEvents, selectedEventIdx]);

  const studyBeats = useMemo<StudyBeat[]>(() => eventsToPolyphonicStudyBeats(visibleEvents), [visibleEvents]);
  const fullStudyBeats = useMemo<StudyBeat[]>(() => eventsToPolyphonicStudyBeats(allEvents), [allEvents]);

  const alphaTexSource = useMemo(() => {
    if (!score || scoreBinary) return undefined;
    return eventsToAlphaTex(score.title, score.bpm, allEvents);
  }, [score, scoreBinary, allEvents]);

  const activeBpm = useMemo(() => Math.round(((score?.bpm || 100) * speedPct) / 100), [score?.bpm, speedPct]);

  // Scoped Fretboard Dots: subtle active chord tones + current bar/selected notes
  const fretboardDots = useMemo<FretboardDot[]>(() => {
    const dotMap = new Map<string, FretboardDot>();
    const activeCh = selectedEvent?.activeChord ?? allChords.find((c) => c.bar === activeBar);
    const chRootPc = activeCh ? mod12(activeCh.rootPc) : mod12(score?.keyRootPc ?? 0);

    // Ghost outline for active bar notes (NOT dumping 400 notes!)
    const barEvents = allEvents.filter((e) => e.measure === activeBar && !e.isRest);
    for (const ev of barEvents) {
      const s = Math.max(0, Math.min(5, ev.string - 1));
      const f = Math.max(0, Math.min(24, ev.fret));
      const key = `${s}_${f}`;
      const isCur = selectedEvent?.index === ev.index;
      const meta = FUNCTION_META[ev.harmonicFunction] ?? FUNCTION_META.tension;
      dotMap.set(key, {
        s,
        f,
        label: ev.noteName,
        subLabel: ev.degreeOverChord,
        role: isCur ? 'active' : meta.role,
        pulse: isCur,
        tooltip: `${ev.noteName}${ev.octave} • ${ev.degreeOverChord} de ${ev.activeChord?.symbol}`,
      });
    }
    if (!dotMap.size && activeCh) {
      for (let f = 0; f <= 15; f++) {
        for (let s = 0; s < 6; s++) {
          if (mod12(TUNINGS.standard.midi[s] + f) === chRootPc) {
            dotMap.set(`${s}_${f}`, { s, f, label: SHARP_NAMES[chRootPc], subLabel: '1', role: 'root', dimmed: true });
          }
        }
      }
    }
    return Array.from(dotMap.values());
  }, [allEvents, allChords, activeBar, selectedEvent, score?.keyRootPc]);

  const activeNeckKeys = useMemo<Set<string>>(() => {
    const s = new Set<string>(alphaLiveKeys);
    if (playingBeatIdx >= 0 && studyBeats[playingBeatIdx]) {
      for (const n of studyBeats[playingBeatIdx].notes) s.add(`${n.s - 1}_${n.f}`);
    } else if (selectedEvent && !selectedEvent.isRest) {
      s.add(`${selectedEvent.string - 1}_${selectedEvent.fret}`);
    }
    return s;
  }, [alphaLiveKeys, playingBeatIdx, studyBeats, selectedEvent]);

  const togglePlay = () => {
    if (alphaReady && alphaStageRef.current) {
      alphaStageRef.current.playPause();
      return;
    }
    if (playing) {
      stopPlayback();
      return;
    }
    if (!studyBeats.length) return;
    setPlaying(true);
    const runCycle = (pct: number) => {
      const effBpm = Math.max(35, Math.round(((score?.bpm || 100) * pct) / 100));
      audioEngine.playBeats(
        studyBeats,
        effBpm,
        0,
        TUNINGS.standard.midi,
        (bi: number) => setPlayingBeatIdx(bi),
        () => {
          const cfg = playbackCfgRef.current;
          if (!cfg.loopOn) {
            stopPlayback();
            return;
          }
          loopCycleRef.current += 1;
          let nextPct = cfg.speedPct;
          if (cfg.autoRampOn && loopCycleRef.current % 2 === 0) {
            nextPct = Math.min(100, cfg.speedPct + 5);
            setSpeedPct(nextPct);
          }
          runCycle(nextPct);
        }
      );
    };
    runCycle(speedPct);
  };

  const handleBeatClicked = (hit: AlphaTabBeatHit) => {
    setActiveBar(hit.barNumber);
    if (scopeMode === 'bar') {
      // keep bar sync clean
    }
    const barEvs = allEvents.filter((e) => e.measure === hit.barNumber && !e.isRest);
    if (barEvs.length > 0) {
      const matched =
        hit.midis.length > 0
          ? barEvs.find((e) => hit.midis.includes(e.midi)) ?? barEvs[0]
          : barEvs[0];
      setSelectedEventIdx(matched.index);
    }
  };

  const handleDownloadGp5 = async () => {
    const beatsToExport = fullStudyBeats.length ? fullStudyBeats : studyBeats;
    if (!score || !beatsToExport.length) return;
    const blob = await apiClient.exportGp5({
      title: score.title,
      bpm: activeBpm,
      beats: beatsToExport,
      tuning: score.tuning,
      timeSignature: score.timeSignature,
    });
    if (!blob) {
      notify('Falha ao gerar arquivo .gp5 no servidor.');
      return;
    }
    if (typeof document !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${score.title.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 48) || 'Solo_ArtGuitar'}.gp5`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }
    notify('Arquivo .gp5 exportado!');
  };

  const handleSaveVariation = async (v: SoloVariationSuggestion) => {
    if (!v.eventsPreview?.length) return;
    const beats: StudyBeat[] = v.eventsPreview.map((ep) => ({
      dur: '8',
      tech: '↓',
      notes: [{ s: Math.max(1, Math.min(6, ep.string || 1)), f: Math.max(0, Math.min(24, ep.fret || 0)) }],
    }));
    const res = await apiClient.saveUserLick({
      title: `${score?.title || 'Solo'} — ${v.title}`,
      artist_ref: score?.artist || 'Estúdio ArtGuitar',
      style: score?.keyScaleId || 'major',
      root_pc: mod12(score?.keyRootPc ?? rootPc),
      scale_id: score?.keyScaleId || 'major',
      bpm: activeBpm,
      target_bpm: Math.min(220, (score?.bpm || 110) + 10),
      formula_summary: v.descriptionPt,
      beats,
    });
    if (res?.ok) notify(`Salvo no Cofre de Licks: ${v.title}`);
  };

  const isPlayingNow = playing || alphaPlaying;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}>
      {/* Clean 40px Workspace Sub-Bar */}
      <div className="ws-subbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <button
            type="button"
            className={`btn btn-sm ${studioMode === 'dissector' ? 'btn-primary' : ''}`}
            onClick={() => setStudioMode('dissector')}
          >
            <Microscope size={12} /> Destrinchador GP8 / Solo
          </button>
          <button
            type="button"
            className={`btn btn-sm ${studioMode === 'songlab' ? 'btn-primary' : ''}`}
            onClick={() => setStudioMode('songlab')}
          >
            <Sparkles size={12} /> Song Lab (Criar)
          </button>

          {studioMode === 'dissector' && score && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 8, overflow: 'hidden' }}>
              <strong style={{ fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 260 }}>
                {score.title || initialTitle}
              </strong>
              <span className="pill pill-emerald mono" style={{ fontSize: 10 }}>{score.keyName}</span>
              <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {score.bpm} BPM • {score.timeSignature} • {score.stats?.chordTonePct ?? 0}% alvos
              </span>
              {score.companionChordsUsed && (
                <span className="pill pill-blue" style={{ fontSize: 9.5, textTransform: 'none' }}>
                  Harmonia lida da Base/Baixo
                </span>
              )}
            </div>
          )}
        </div>

        {studioMode === 'dissector' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, position: 'relative' }}>
            {score && (
              <>
                <button type="button" className="btn btn-sm" onClick={() => setImporterOpen((v) => !v)}>
                  <Upload size={12} /> Abrir Arquivo
                </button>
                <button type="button" className={`btn btn-sm ${overrideOpen ? 'btn-blue' : ''}`} onClick={() => setOverrideOpen((v) => !v)}>
                  <SlidersHorizontal size={12} /> Ajustar Harmonia
                </button>
                <button type="button" className={`btn btn-sm ${transposeOpen ? 'btn-emerald' : ''}`} onClick={() => setTransposeOpen((v) => !v)}>
                  <ArrowRightLeft size={12} /> Transpor 12 Tons
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-blue"
                  onClick={() => openFretboard({ rootPc: score.keyRootPc, scaleId: score.keyScaleId, subTab: 'explore' })}
                >
                  <Compass size={12} /> Braço ({SHARP_NAMES[mod12(score.keyRootPc)]})
                </button>
              </>
            )}

            {overrideOpen && score && (
              <div className="ws-popover" style={{ width: 340 }}>
                <strong style={{ fontSize: 12 }}>Ajuste Manual de Harmonia</strong>
                <input
                  className="input mono"
                  value={chordsInput}
                  onChange={(e) => setChordsInput(e.target.value)}
                  placeholder="Acordes (ex: Amaj7 | Emaj7 | F#m7)"
                />
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    className="input"
                    style={{ flex: 1 }}
                    value={keyHintInput}
                    onChange={(e) => setKeyHintInput(e.target.value)}
                    placeholder="Tom (ex: E major)"
                  />
                  <input
                    className="input mono"
                    style={{ width: 70 }}
                    value={bpmInput}
                    onChange={(e) => setBpmInput(e.target.value)}
                    placeholder="BPM"
                  />
                </div>
                <button type="button" className="btn btn-sm btn-primary" onClick={handleReanalyzeUploadedWithOverrides}>
                  Reanalisar
                </button>
              </div>
            )}

            {transposeOpen && score && (
              <div className="ws-popover" style={{ width: 300 }}>
                <strong style={{ fontSize: 12 }}>Transpor Solo nos 12 Tons</strong>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
                  {SHARP_NAMES.map((nm, pc) => (
                    <button
                      key={pc}
                      type="button"
                      className={`btn btn-sm mono ${mod12(score.keyRootPc) === pc ? 'btn-emerald' : ''}`}
                      onClick={() => handleTranspose(pc as PitchClass)}
                    >
                      {nm}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* MODE 2: SONG LAB */}
      {studioMode === 'songlab' && (
        <SongLabPanel
          onSendAnalyzedScore={(newScore) => {
            setStudioMode('dissector');
            setScoreBinary(null);
            applyNewScore(newScore);
          }}
          onNotify={notify}
        />
      )}

      {/* MODE 1: IMPORTER (when no score or toggled open) */}
      {studioMode === 'dissector' && (!score || importerOpen) && (
        <div className={score ? 'ws-popover' : 'ws-pane-scroll'} style={score ? { position: 'relative', alignSelf: 'center', width: 'min(960px, 95%)', margin: '10px auto', zIndex: 40 } : undefined}>
          <div style={{ maxWidth: 1080, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <h2 style={{ margin: '0 0 4px', fontSize: 20 }}>
                Envie Qualquer Solo ou GP8 e Entenda Cada Nota
              </h2>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-muted)' }}>
                Suporta Guitar Pro (.gp, .gp3, .gp4, .gp5, .gpx), MusicXML, MIDI, Áudio e TAB ASCII — com leitura automática das trilhas de base/baixo, AlphaTab SoundFont e Raio-X Harmônico.
              </p>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--emerald)' }}>Exemplos prontos:</span>
              {samples.map((smp) => (
                <button
                  key={smp.id}
                  type="button"
                  className="btn btn-sm"
                  onClick={() => handleLoadSample(smp)}
                  disabled={loading}
                >
                  <Sparkles size={11} style={{ color: 'var(--accent)' }} /> {smp.title}
                </button>
              ))}
            </div>

            <div className="grid-2" style={{ gap: 14 }}>
              <label
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  handleFileUpload(e.dataTransfer?.files?.[0]);
                }}
                className="card"
                style={{
                  borderStyle: 'dashed',
                  borderWidth: 2,
                  borderColor: dragOver ? 'var(--accent)' : 'var(--border-strong)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  alignItems: 'center',
                  textAlign: 'center',
                  gap: 10,
                  cursor: 'pointer',
                  minHeight: 168,
                }}
              >
                <Upload size={26} style={{ color: 'var(--accent)' }} />
                <div style={{ fontSize: 13.5, fontWeight: 700 }}>
                  Arraste seu arquivo Guitar Pro, MusicXML, MIDI ou Áudio
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  Usa automaticamente o tom, BPM, acordes e trilhas originais (.gp .gp5 .gpx .xml .mid .wav)
                </div>
                <input
                  type="file"
                  accept=".gp,.gp3,.gp4,.gp5,.gpx,.xml,.musicxml,.mxl,.mid,.midi,.txt,.tab,.wav,.mp3,.ogg,.flac,.json"
                  onChange={(e) => handleFileUpload(e.target.files?.[0])}
                  style={{ fontSize: 11.5, maxWidth: '100%' }}
                />
              </label>

              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <textarea
                  className="input mono"
                  rows={4}
                  value={tabInput}
                  onChange={(e) => setTabInput(e.target.value)}
                  placeholder="Ou cole aqui uma TAB ASCII (e|---12-15-17---|), AlphaTex ou JSON..."
                  style={{ fontSize: 11.5, width: '100%', resize: 'vertical' }}
                />
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <input
                    className="input mono"
                    style={{ flex: '1 1 160px', fontSize: 12 }}
                    value={chordsInput}
                    onChange={(e) => setChordsInput(e.target.value)}
                    placeholder="Acordes opcionais (ex: Am | F | Dm | E7)"
                    aria-label="Progressão de acordes do solo"
                  />
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => handleDeconstructText()}
                    disabled={loading}
                  >
                    <Microscope size={13} /> {loading ? 'Analisando...' : 'Destrinchar TAB'}
                  </button>
                </div>
              </div>
            </div>

            {errorMsg && (
              <div className="card-subtle" style={{ borderColor: 'var(--rose)', color: 'var(--rose)', fontSize: 12, fontWeight: 700 }}>
                {errorMsg}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODE 1 ACTIVE SCORE: SPLIT 100vh WORKSTATION */}
      {studioMode === 'dissector' && score && (
        <>
          <div className="ws-split-studio">
            {/* LEFT CENTER STAGE: AlphaTab (or TabStrip SSR fallback) + Collapsible Fretboard Dock */}
            <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden', padding: '10px 12px', gap: 8 }}>
              {hasAlphaTab ? (
                <AlphaTabStage
                  ref={alphaStageRef}
                  scoreBinary={scoreBinary}
                  alphaTex={alphaTexSource}
                  selectedTrackIndex={score.selectedTrackIndex ?? 0}
                  speedPct={speedPct}
                  loopOn={loopOn}
                  metronomeOn={alphaMetronome}
                  staveProfile={staveProfile}
                  onStaveProfileChange={setStaveProfile}
                  onReadyChange={setAlphaReady}
                  onPlayingChange={(pl) => {
                    setAlphaPlaying(pl);
                    if (!pl) setAlphaLiveKeys(new Set());
                  }}
                  onBeatPlayed={(barNo, keys) => {
                    setAlphaLiveKeys(keys);
                    if (barNo > 0) setActiveBar(barNo);
                  }}
                  onBeatClicked={handleBeatClicked}
                  onSelectTrackIndex={(idx) => {
                    if (uploadedFileRef.current) handleFileUpload(uploadedFileRef.current, idx);
                  }}
                  onLoopRangeArmed={(sBar, eBar) => {
                    setLoopOn(true);
                    setActiveBar(sBar);
                    notify(`Loop A–B armado nos compassos ${sBar}–${eBar}`);
                  }}
                  tracksMeta={score.tracks}
                />
              ) : (
                <div className="ws-pane-scroll" style={{ padding: 0 }}>
                  <TabStrip beats={studyBeats} activeIdx={playingBeatIdx} maxBeats={48} />
                </div>
              )}

              {/* Collapsible Scoped Fretboard Dock */}
              {neckDockOpen && (
                <div style={{ flexShrink: 0, borderTop: '1px solid var(--border)', paddingTop: 6 }}>
                  <InteractiveFretboard
                    tuning={TUNINGS.standard}
                    dots={fretboardDots}
                    activeKeys={activeNeckKeys}
                    wood={wood}
                    leftHanded={leftHanded}
                    maxFret={24}
                    liveMidi={persistent?.liveInputEnabled ? (persistent.livePitch?.midi ?? null) : null}
                    liveCents={persistent?.liveInputEnabled ? (persistent.livePitch?.cents ?? null) : null}
                    liveDegreeLabel={
                      persistent?.liveInputEnabled
                        ? computeLiveDegreeLabel(
                            persistent.livePitch?.midi,
                            (selectedEvent?.activeChord?.rootPc as PitchClass | undefined) ?? mod12(score.keyRootPc ?? rootPc)
                          )
                        : null
                    }
                    compact
                  />
                </div>
              )}
            </div>

            {/* RIGHT FIXED HARMONIC INSPECTOR (390px) */}
            <HarmonicInspectorPane
              score={score}
              activeBar={activeBar}
              totalMeasures={totalMeasures}
              scopeMode={scopeMode}
              activePhraseId={activePhraseId}
              selectedEvent={selectedEvent}
              visibleEvents={visibleEvents}
              onsetCounts={onsetCounts}
              functionMeta={FUNCTION_META}
              techLabelsPt={TECH_LABELS_PT}
              filterMode={inspectorFilter}
              onFilterModeChange={setInspectorFilter}
              onSelectBar={(b) => {
                setActiveBar(b);
                alphaStageRef.current?.seekBar(b);
              }}
              onSelectScopeMode={(m) => {
                stopPlayback();
                setScopeMode(m);
              }}
              onSelectPhrase={(ph: SoloPhraseSegment) => {
                stopPlayback();
                setActivePhraseId(ph.phraseId);
                setScopeMode('phrase');
                setActiveBar(ph.startBar);
                setSelectedEventIdx(ph.startEventIndex);
                alphaStageRef.current?.setLoopRangeBars(ph.startBar, ph.endBar);
              }}
              onSelectEvent={(ev) => {
                setSelectedEventIdx(ev.index);
                setActiveBar(ev.measure);
              }}
              onSaveVariation={handleSaveVariation}
            />
          </div>

          {/* SINGLE DAW BOTTOM TRANSPORT BAR (46px) */}
          <div className="ws-transport">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className={`btn btn-sm ${isPlayingNow ? 'btn-rose' : 'btn-primary'}`}
                onClick={togglePlay}
              >
                {isPlayingNow ? <Square size={12} /> : <Play size={12} />}
                {isPlayingNow ? 'Parar' : `Tocar (${activeBpm} BPM)`}
              </button>

              <button
                type="button"
                className={`btn btn-sm ${loopOn ? 'btn-emerald' : ''}`}
                onClick={() => {
                  const next = !loopOn;
                  setLoopOn(next);
                  if (!next) alphaStageRef.current?.clearLoopRange();
                }}
              >
                <Repeat size={12} /> Loop {loopOn ? 'ON' : 'OFF'}
              </button>

              {[65, 75, 85, 100].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  className={`btn btn-sm mono ${speedPct === pct ? 'btn-primary' : ''}`}
                  style={{ padding: '2px 7px', fontSize: 10.5 }}
                  onClick={() => setSpeedPct(pct)}
                >
                  {pct}%
                </button>
              ))}

              <input
                type="range"
                min={50}
                max={115}
                value={speedPct}
                onChange={(e) => setSpeedPct(Number(e.target.value))}
                aria-label="Velocidade percentual do Speed Trainer"
                style={{ width: 78 }}
              />

              <button
                type="button"
                className={`btn btn-sm ${autoRampOn ? 'btn-blue' : ''}`}
                onClick={() => {
                  setAutoRampOn((v) => !v);
                  if (!autoRampOn) setLoopOn(true);
                }}
              >
                <Gauge size={11} /> Auto-Ramp
              </button>

              <button
                type="button"
                className={`btn btn-sm ${alphaMetronome ? 'btn-emerald' : ''}`}
                onClick={() => setAlphaMetronome((v) => !v)}
              >
                Click
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className={`btn btn-sm ${neckDockOpen ? 'btn-emerald' : ''}`}
                onClick={() => setNeckDockOpen((v) => !v)}
                title="Mostrar / Ocultar Braço Sincronizado"
              >
                <Grid size={12} /> Braço {neckDockOpen ? <ChevronDown size={11} /> : <ChevronUp size={11} />}
              </button>

              <button
                type="button"
                className="btn btn-sm btn-emerald"
                disabled={!studyBeats.length}
                onClick={() => {
                  stopPlayback();
                  onLaunchEvaluator?.({
                    itemKey: `solo_decon:${score.title}`,
                    title: score.title,
                    category: 'lick',
                    bpm: activeBpm,
                    beats: studyBeats,
                  });
                }}
              >
                <Mic size={12} /> Maestro 5ms
              </button>

              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  onSendToStudio?.({
                    title: score.title,
                    bpm: activeBpm,
                    rootPc: mod12(score.keyRootPc ?? rootPc),
                    beats: studyBeats,
                    alphaTex: alphaTexSource,
                  })
                }
              >
                <FileMusic size={12} /> TAB
              </button>

              <button type="button" className="btn btn-sm" onClick={handleDownloadGp5} disabled={!studyBeats.length}>
                <Download size={12} /> .gp5
              </button>

              {onExportGP8 && (
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={!studyBeats.length}
                  onClick={() => onExportGP8(score.title, activeBpm, fullStudyBeats)}
                >
                  GP8
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
