// ============================================================================
// ARTGUITAR — Pillar 3: TAB Studio, AlphaTab SoundFont Player, PDF->TAB &
// Live Guitar-to-TAB Recorder
//   - Sub-Tab 1: Player AlphaTab (SVG + SoundFont Audio com Bends/Alavanca +
//                Braço Sincronizado) & Guitar Pro 8 Bridge
//   - Sub-Tab 2: Minhas Tabs (.GP do PC, Acervo & Conversor PDF -> TAB/.GP5)
//   - Sub-Tab 3: Editor Interativo de TAB + Gravar Guitarra -> TAB ao Vivo (YIN)
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Square,
  Repeat,
  FolderOpen,
  FileMusic,
  Plus,
  Trash2,
  Copy,
  Edit3,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { MASTERS_LICKS } from '../../data/academyData';
import {
  PT_NOTE_LABELS,
  TUNINGS,
  getFretMidi,
  mod12,
  spellPitchClass,
  type PitchClass,
  type StudyBeat,
} from '../../theory';
import { InteractiveFretboard, type FretboardDot } from '../../components/Fretboard/InteractiveFretboard';
import { audioEngine } from '../../audio/karplusEngine';
import { optimizeTabFingeringViterbi } from '../../audio/guitarMapping';
import {
  apiClient,
  type ConvertedTabRecord,
  type MediaFileItem,
  type StudioScorePayload,
} from '../../api/client';
import { PdfTabConverterModal } from './PdfTabConverterModal';
import { TabStrip } from '../../components/Tab/TabStrip';

type StudioTab = 'player' | 'local' | 'editor';

interface TabStudioViewProps {
  incomingScore: StudioScorePayload | null;
  onExportGP8: (title: string, bpm: number, beats: StudyBeat[]) => void;
  onOpenLocalGP8: (mediaId?: number, fullPath?: string) => void;
  onNotify: (msg: string) => void;
}

interface AlphaTabEvent<T = unknown> {
  on: (cb: (arg: T) => void) => void;
}

interface AlphaTabApiInstance {
  tex: (s: string) => void;
  load: (data: Uint8Array) => void;
  destroy: () => void;
  playPause?: () => void;
  stop?: () => void;
  playbackSpeed?: number;
  isLooping?: boolean;
  metronomeVolume?: number;
  playerReady?: AlphaTabEvent<void>;
  playerStateChanged?: AlphaTabEvent<{ state: number }>;
  playedBeatChanged?: AlphaTabEvent<{ notes?: { string: number; fret: number }[] }>;
}

declare global {
  interface Window {
    alphaTab?: {
      AlphaTabApi: new (el: HTMLElement, settings: Record<string, unknown>) => AlphaTabApiInstance;
      StaveProfile: { Default: unknown; Tab: unknown };
    };
  }
}

const ALPHATAB_SOUNDFONT_URL = '/soundfont/sonivox.sf2';

function beatsToAlphaTex(title: string, bpm: number, beats: readonly StudyBeat[], delta = 0): string {
  const safeTitle = String(title || 'Estudo').replace(/"/g, "'");
  const parts: string[] = [];
  beats.forEach((b, i) => {
    const dur = String(b.dur || '8').replace('.', '');
    const notes = b.notes || [];
    if (!notes.length) {
      parts.push(`r.${dur}`);
    } else if (notes.length === 1) {
      const f = Math.max(0, Math.min(24, notes[0].f + delta));
      const s = Math.max(1, Math.min(6, notes[0].s));
      let eff = '';
      if (b.tech === '~') eff = '{v}';
      else if (b.tech === 'PM') eff = '{pm}';
      else if (b.tech === 'h' || b.tech === 'p') eff = '{h}';
      else if (b.tech === 'T') eff = '{t}';
      else if (b.tech === 'nh') eff = '{nh}';
      else if (b.tech === '½b') eff = '{b (0 2)}';
      else if (b.tech === 'full') eff = '{b (0 4)}';
      else if (b.tech === '/' || b.tech === '\\') eff = '{sl}';
      parts.push(`${f}.${s}${eff}.${dur}`);
    } else {
      const chord = notes
        .map((n) => `${Math.max(0, Math.min(24, n.f + delta))}.${Math.max(1, Math.min(6, n.s))}`)
        .join(' ');
      parts.push(`(${chord}).${dur}`);
    }
    if ((i + 1) % 8 === 0 && i < beats.length - 1) parts.push('|');
  });
  return `\\title "${safeTitle}"\n\\tempo ${bpm || 100}\n\\instrument 27\n.\n${parts.join(' ')}`;
}

export const TabStudioView: React.FC<TabStudioViewProps> = ({
  incomingScore,
  onExportGP8,
  onOpenLocalGP8,
  onNotify,
}) => {
  const defaultLick = MASTERS_LICKS[5] ?? MASTERS_LICKS[0];

  const [tab, setTab] = useState<StudioTab>('player');
  const [title, setTitle] = useState<string>(defaultLick?.title ?? 'Navegação CAGED em Dó Maior');
  const [bpm, setBpm] = useState<number>(defaultLick?.bpm ?? 100);
  const [speed, setSpeed] = useState<number>(1.0);
  const [baseRoot, setBaseRoot] = useState<PitchClass>((defaultLick?.baseRoot ?? 0) as PitchClass);
  const [keyRoot, setKeyRoot] = useState<PitchClass>((defaultLick?.baseRoot ?? 0) as PitchClass);
  const [beats, setBeats] = useState<StudyBeat[]>(defaultLick?.beats ?? []);
  const [richAlphaTex, setRichAlphaTex] = useState<string | null>(null);
  const [gpUrl, setGpUrl] = useState<string | null>(null);
  const [gpLocalPath, setGpLocalPath] = useState<string | null>(null);
  const [gpMediaId, setGpMediaId] = useState<number | null>(null);
  const [staveProfile, setStaveProfile] = useState<'Default' | 'Tab'>('Default');
  const [playing, setPlaying] = useState<boolean>(false);
  const [loop, setLoop] = useState<boolean>(false);
  const [activeBeatIdx, setActiveBeatIdx] = useState<number>(-1);

  // AlphaTab SoundFont Player state (real bends, whammy bar, tremolo & live fretboard sync!)
  const [alphaReady, setAlphaReady] = useState<boolean>(false);
  const [alphaPlaying, setAlphaPlaying] = useState<boolean>(false);
  const [alphaMetronome, setAlphaMetronome] = useState<boolean>(false);
  const [alphaLiveNotes, setAlphaLiveNotes] = useState<{ s: number; f: number }[]>([]);
  const alphaApiRef = useRef<AlphaTabApiInstance | null>(null);

  // Local GP Tabs & Converted PDF Tabs browser
  const [localTabs, setLocalTabs] = useState<MediaFileItem[]>([]);
  const [convertedTabs, setConvertedTabs] = useState<ConvertedTabRecord[]>([]);
  const [localFilter, setLocalFilter] = useState<string>('');
  const [pdfModalOpen, setPdfModalOpen] = useState<boolean>(false);
  const [uploadedPdf, setUploadedPdf] = useState<{ filename: string; pdfBase64: string } | null>(null);

  // Editor cursor
  const [edCol, setEdCol] = useState<number>(0);
  const [edStr, setEdStr] = useState<number>(1);

  const alphaBoxRef = useRef<HTMLDivElement | null>(null);

  const isRichScore = Boolean(gpUrl || richAlphaTex);

  const loadSavedLists = () => {
    apiClient.getLocalTabs('').then((res) => {
      if (res?.tabs) setLocalTabs(res.tabs);
    });
    apiClient.listConvertedTabs().then((res) => {
      if (res?.tabs) setConvertedTabs(res.tabs);
    });
  };

  useEffect(() => {
    if (!incomingScore) return;
    stopPlay();
    setTitle(incomingScore.title);
    setBpm(incomingScore.bpm || 100);
    setBaseRoot(mod12(incomingScore.rootPc || 0));
    setKeyRoot(mod12(incomingScore.rootPc || 0));
    if (incomingScore.alphaTex) {
      setRichAlphaTex(incomingScore.alphaTex);
      setGpUrl(null);
      setGpLocalPath(incomingScore.gpLocalPath ?? null);
      setGpMediaId(null);
      setBeats([]);
    } else if (incomingScore.gpUrl) {
      setRichAlphaTex(null);
      setGpUrl(incomingScore.gpUrl);
      setGpLocalPath(incomingScore.gpLocalPath ?? null);
      setGpMediaId(incomingScore.gpMediaId ?? null);
      setBeats([]);
    } else {
      setRichAlphaTex(null);
      setGpUrl(null);
      setGpLocalPath(null);
      setGpMediaId(null);
      setBeats(incomingScore.beats ?? []);
    }
    setTab('player');
  }, [incomingScore]);

  useEffect(() => {
    if (tab !== 'local') return;
    loadSavedLists();
  }, [tab]);

  const deltaFret = useMemo(() => {
    let d = ((keyRoot - baseRoot) + 12) % 12;
    if (d > 6) d -= 12;
    return d;
  }, [keyRoot, baseRoot]);

  // Mount AlphaTab with Native SoundFont Synthesizer (bends, whammy bar, tremolo, cursor!)
  useEffect(() => {
    if (tab !== 'player' || !alphaBoxRef.current) return;
    const container = alphaBoxRef.current;
    container.innerHTML = '';
    setAlphaReady(false);
    setAlphaPlaying(false);
    setAlphaLiveNotes([]);
    alphaApiRef.current = null;

    if (!window.alphaTab?.AlphaTabApi) {
      container.innerHTML =
        '<div style="padding:12px;color:#334155;font-size:12.5px;">AlphaTab offline — use o visor TAB de alto contraste abaixo ou abra no <strong>Guitar Pro 8</strong>.</div>';
      return;
    }

    let api: AlphaTabApiInstance | null = null;
    try {
      api = new window.alphaTab.AlphaTabApi(container, {
        core: { engine: 'svg', logLevel: 0 },
        display: {
          staveProfile:
            staveProfile === 'Tab' ? window.alphaTab.StaveProfile.Tab : window.alphaTab.StaveProfile.Default,
          scale: 0.94,
        },
        player: {
          enablePlayer: true,
          enableCursor: true,
          enableUserInteraction: true,
          soundFont: ALPHATAB_SOUNDFONT_URL,
        },
      });
      alphaApiRef.current = api;

      api.playerReady?.on(() => {
        setAlphaReady(true);
        if (api) {
          api.playbackSpeed = speed;
          api.isLooping = loop;
          api.metronomeVolume = alphaMetronome ? 1 : 0;
        }
      });

      api.playerStateChanged?.on((ev) => {
        setAlphaPlaying(ev.state === 1);
        if (ev.state === 0) setAlphaLiveNotes([]);
      });

      api.playedBeatChanged?.on((beat) => {
        const notes = (beat?.notes ?? []).map((n) => ({
          // AlphaTab string 1 = lowest string .. 6 = highest string -> convert to TAB 1=high e..6=low E
          s: Math.max(1, Math.min(6, 7 - Number(n.string || 1))),
          f: Math.max(0, Math.min(24, Number(n.fret || 0))),
        }));
        setAlphaLiveNotes(notes);
      });

      if (gpUrl) {
        fetch(gpUrl)
          .then((r) => r.arrayBuffer())
          .then((buf) => api?.load(new Uint8Array(buf)))
          .catch(() => {
            container.innerHTML =
              '<div style="padding:12px;color:#b91c1c;font-size:12.5px;">Não foi possível renderizar o binário aqui. Use o botão <strong>Abrir no Guitar Pro 8</strong>!</div>';
          });
      } else if (richAlphaTex) {
        api.tex(richAlphaTex);
      } else if (beats.length) {
        api.tex(beatsToAlphaTex(title, bpm, beats, deltaFret));
      }
    } catch {
      container.innerHTML = '<div style="padding:12px;color:#334155;font-size:12.5px;">Visor TAB disponível abaixo.</div>';
    }

    return () => {
      try {
        api?.stop?.();
        api?.destroy();
      } catch {}
      alphaApiRef.current = null;
    };
  }, [tab, gpUrl, richAlphaTex, beats, title, bpm, deltaFret, staveProfile]);

  // Sync live AlphaTab playback parameters without remounting
  useEffect(() => {
    const api = alphaApiRef.current;
    if (!api) return;
    api.playbackSpeed = speed;
    api.isLooping = loop;
    api.metronomeVolume = alphaMetronome ? 1 : 0;
  }, [speed, loop, alphaMetronome]);

  const stopPlay = () => {
    audioEngine.stopSequence();
    try {
      alphaApiRef.current?.stop?.();
    } catch {}
    setPlaying(false);
    setAlphaPlaying(false);
    setActiveBeatIdx(-1);
    setAlphaLiveNotes([]);
  };

  const togglePlay = () => {
    if (isRichScore) {
      if (alphaApiRef.current?.playPause && alphaReady) {
        alphaApiRef.current.playPause();
      } else {
        onNotify('Carregando SoundFont do AlphaTab... aguarde 1 segundo ou abra no Guitar Pro 8!');
      }
      return;
    }

    if (playing) {
      stopPlay();
      return;
    }
    if (!beats.length) return;
    setPlaying(true);
    const effBpm = Math.round(bpm * speed);
    const run = () => {
      audioEngine.playBeats(
        beats,
        effBpm,
        deltaFret,
        TUNINGS.standard.midi,
        (idx) => setActiveBeatIdx(idx),
        () => {
          if (loop) run();
          else stopPlay();
        }
      );
    };
    run();
  };

  const handleOptimizeViterbi = () => {
    if (!beats.length || (beats.length === 1 && beats[0].notes.length === 0)) return;
    const optimized = optimizeTabFingeringViterbi(beats, {
      region: 'auto',
      tuning: TUNINGS.standard,
    });
    setBeats(optimized);
    onNotify('Digitação otimizada (Viterbi) mantendo ligados H/P/Slide na mesma corda!');
  };

  const syncDots = useMemo<FretboardDot[]>(() => {
    const seen = new Set<string>();
    const out: FretboardDot[] = [];
    if (isRichScore) {
      for (const n of alphaLiveNotes) {
        const s = Math.max(0, Math.min(5, n.s - 1));
        const f = Math.max(0, Math.min(24, n.f));
        const key = `${s}_${f}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const midi = getFretMidi(TUNINGS.standard, s, f);
        out.push({
          s,
          f,
          label: spellPitchClass(mod12(midi), false),
          role: 'root',
        });
      }
      return out;
    }
    for (const b of beats) {
      for (const n of b.notes || []) {
        const s = Math.max(0, Math.min(5, n.s - 1));
        const f = Math.max(0, Math.min(24, n.f + deltaFret));
        const key = `${s}_${f}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const midi = getFretMidi(TUNINGS.standard, s, f);
        out.push({
          s,
          f,
          label: spellPitchClass(mod12(midi), false),
          role: mod12(midi) === keyRoot ? 'root' : 'fifth',
        });
      }
    }
    return out;
  }, [beats, deltaFret, keyRoot, isRichScore, alphaLiveNotes]);

  const activeKeys = useMemo<Set<string>>(() => {
    if (isRichScore) {
      return new Set(alphaLiveNotes.map((n) => `${n.s - 1}_${n.f}`));
    }
    if (activeBeatIdx < 0 || !beats[activeBeatIdx]) return new Set();
    return new Set(
      beats[activeBeatIdx].notes.map((n) => `${n.s - 1}_${Math.max(0, Math.min(24, n.f + deltaFret))}`)
    );
  }, [beats, activeBeatIdx, deltaFret, isRichScore, alphaLiveNotes]);

  const handleOpenGP8 = () => {
    if (gpMediaId || gpLocalPath) {
      onOpenLocalGP8(gpMediaId ?? undefined, gpLocalPath ?? undefined);
      return;
    }
    const transposed = beats.map((b) => ({
      ...b,
      notes: b.notes.map((n) => ({ s: n.s, f: Math.max(0, Math.min(24, n.f + deltaFret)) })),
    }));
    onExportGP8(title, bpm, transposed);
  };

  const handleLocalFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopPlay();
    setTitle(file.name);
    setRichAlphaTex(null);
    setGpUrl(URL.createObjectURL(file));
    setGpLocalPath(null);
    setGpMediaId(null);
    setTab('player');
    onNotify(`Arquivo carregado: ${file.name}`);
  };

  const handlePdfUploadForConvert = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const b64 = typeof reader.result === 'string' ? reader.result : '';
      if (!b64) return;
      setUploadedPdf({ filename: file.name, pdfBase64: b64 });
      setPdfModalOpen(true);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const openConvertedTabInPlayer = async (rec: ConvertedTabRecord) => {
    stopPlay();
    let full = rec;
    if (!rec.alphatex) {
      const res = await apiClient.getConvertedTab(rec.id);
      if (res?.ok && res.tab) full = res.tab;
    }
    setTitle(full.title);
    setBpm(full.bpm || 100);
    setRichAlphaTex(full.alphatex || null);
    setGpUrl(null);
    setGpLocalPath(full.gp5_path || null);
    setGpMediaId(null);
    setBeats([]);
    setTab('player');
    onNotify(`TAB carregada no AlphaTab: ${full.title}`);
  };

  // Editor helpers
  const edSetFret = (fret: number) => {
    setGpUrl(null);
    setRichAlphaTex(null);
    setBeats((prev) => {
      const next = prev.length ? [...prev] : [{ dur: '8', tech: '↓', notes: [] }];
      const cur = { ...next[edCol], notes: [...(next[edCol]?.notes ?? [])] };
      const idx = cur.notes.findIndex((n) => n.s === edStr);
      if (idx >= 0) cur.notes[idx] = { s: edStr, f: fret };
      else cur.notes.push({ s: edStr, f: fret });
      next[edCol] = cur;
      return next;
    });
    audioEngine.playNote(getFretMidi(TUNINGS.standard, edStr - 1, fret), 0.55, 0.24, '');
  };

  const edClearCell = () => {
    setBeats((prev) =>
      prev.map((b, i) => (i === edCol ? { ...b, notes: b.notes.filter((n) => n.s !== edStr) } : b))
    );
  };

  const filteredLocalTabs = useMemo(() => {
    const q = localFilter.trim().toLowerCase();
    if (!q) return localTabs.slice(0, 150);
    return localTabs
      .filter(
        (t) =>
          t.display_name.toLowerCase().includes(q) ||
          t.filename.toLowerCase().includes(q) ||
          (t.course_title ?? '').toLowerCase().includes(q)
      )
      .slice(0, 150);
  }, [localTabs, localFilter]);

  const isCurrentlyPlaying = isRichScore ? alphaPlaying : playing;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="mode-tabs">
        <button className={`mode-tab ${tab === 'player' ? 'active' : ''}`} onClick={() => setTab('player')}>
          <FileMusic size={15} /> 1. Player AlphaTab & Braço Sincronizado
        </button>
        <button className={`mode-tab ${tab === 'local' ? 'active' : ''}`} onClick={() => setTab('local')}>
          <FolderOpen size={15} /> 2. Minhas Tabs (.GP, Acervo & PDF → TAB)
        </button>
        <button className={`mode-tab ${tab === 'editor' ? 'active' : ''}`} onClick={() => setTab('editor')}>
          <Edit3 size={15} /> 3. Editor Interativo de TAB
        </button>
      </div>

      {/* ---- SUB-TAB 1: PLAYER ---- */}
      {tab === 'player' && (
        <>
          <div className="card">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                <button className={`btn btn-sm ${isCurrentlyPlaying ? 'btn-rose' : 'btn-primary'}`} onClick={togglePlay}>
                  {isCurrentlyPlaying ? <Square size={14} /> : <Play size={14} />} {isCurrentlyPlaying ? 'Parar' : 'Tocar'}
                </button>
                {!isRichScore && (
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'var(--bg-subtle)', padding: '3px 7px', borderRadius: 9, border: '1px solid var(--border)' }}>
                    <button className="btn btn-sm" onClick={() => setBpm((v) => Math.max(40, v - 5))}>-5</button>
                    <span className="mono" style={{ fontSize: 12, fontWeight: 800, minWidth: 62, textAlign: 'center' }}>
                      {Math.round(bpm * speed)} BPM
                    </span>
                    <button className="btn btn-sm" onClick={() => setBpm((v) => Math.min(240, v + 5))}>+5</button>
                  </div>
                )}
                <select className="select" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
                  {[0.5, 0.75, 0.85, 1.0, 1.15, 1.25].map((s) => (
                    <option key={s} value={s}>Vel: {Math.round(s * 100)}%</option>
                  ))}
                </select>
                <button className={`btn btn-sm ${loop ? 'btn-emerald' : ''}`} onClick={() => setLoop((v) => !v)}>
                  <Repeat size={13} /> Loop
                </button>
                {isRichScore && (
                  <button
                    className={`btn btn-sm ${alphaMetronome ? 'btn-primary' : ''}`}
                    onClick={() => setAlphaMetronome((v) => !v)}
                    title="Ativar clique do metrônomo do AlphaTab"
                  >
                    <Volume2 size={13} /> Click
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <label className="btn btn-sm btn-emerald" style={{ cursor: 'pointer' }} title="Converter uma tablatura em PDF do PC com bends, tremolo e alavanca">
                  <Sparkles size={14} /> Converter PDF → TAB
                  <input type="file" accept=".pdf" style={{ display: 'none' }} onChange={handlePdfUploadForConvert} />
                </label>
                <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                  <FolderOpen size={14} /> Abrir .GP/.GPX do PC
                  <input type="file" accept=".gp,.gpx,.gp5,.gp4,.gp3,.xml,.musicxml" style={{ display: 'none' }} onChange={handleLocalFileUpload} />
                </label>
                <button className="btn btn-sm btn-blue" onClick={handleOpenGP8}>
                  <FileMusic size={14} /> Abrir no Guitar Pro 8
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', paddingTop: 10, borderTop: '1px solid var(--border)' }}>
              <select
                className="select"
                style={{ flex: 1, minWidth: 240 }}
                value=""
                onChange={(e) => {
                  const l = MASTERS_LICKS.find((x) => x.id === e.target.value);
                  if (!l) return;
                  stopPlay();
                  setTitle(`${l.artist} — ${l.title}`);
                  setBpm(l.bpm);
                  setBaseRoot(mod12(l.baseRoot));
                  setKeyRoot(mod12(l.baseRoot));
                  setBeats(l.beats);
                  setRichAlphaTex(null);
                  setGpUrl(null);
                  setGpLocalPath(null);
                  setGpMediaId(null);
                }}
              >
                <option value="">— Carregar um Lick / Estudo dos Mestres —</option>
                {MASTERS_LICKS.map((l) => (
                  <option key={l.id} value={l.id}>
                    [{l.cat}] {l.artist} — {l.title}
                  </option>
                ))}
              </select>

              {!isRichScore && (
                <select className="select mono" value={keyRoot} onChange={(e) => setKeyRoot(Number(e.target.value) as PitchClass)}>
                  {PT_NOTE_LABELS.map((lbl, i) => (
                    <option key={i} value={i}>Tom: {lbl}</option>
                  ))}
                </select>
              )}

              <select className="select" value={staveProfile} onChange={(e) => setStaveProfile(e.target.value as 'Default' | 'Tab')}>
                <option value="Default">Partitura + TAB</option>
                <option value="Tab">Somente TAB</option>
              </select>
            </div>
          </div>

          <div className="card">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <div>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span className="pill pill-accent">
                    {richAlphaTex
                      ? 'TAB CONVERTIDA DE PDF (BENDS • ALAVANCA • TREMOLO)'
                      : gpUrl
                      ? 'ARQUIVO GUITAR PRO / MUSICXML'
                      : 'ALPHATAB + ÁUDIO ARTGUITAR'}
                  </span>
                  {isRichScore && (
                    <span className={`pill ${alphaReady ? 'pill-emerald' : ''}`}>
                      {alphaReady ? 'Player SoundFont Pronto' : 'Carregando SoundFont...'}
                    </span>
                  )}
                </div>
                <h3 style={{ margin: '5px 0 0', fontSize: 16 }}>{title}</h3>
              </div>
            </div>
            <div ref={alphaBoxRef} className="alphatab-sheet" />
            {!isRichScore && beats.length > 0 && (
              <TabStrip beats={beats} delta={deltaFret} activeIdx={activeBeatIdx} maxBeats={beats.length} style={{ marginTop: 10 }} />
            )}
          </div>

          <div className="card">
            <div style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--accent)', marginBottom: 8 }}>
              Braço Sincronizado em Tempo Real {isRichScore ? '(acompanha o Player SoundFont ao vivo)' : '(clique em qualquer casa para testar)'}
            </div>
            <InteractiveFretboard tuning={TUNINGS.standard} dots={syncDots} activeKeys={activeKeys} maxFret={22} compact />
          </div>
        </>
      )}

      {/* ---- SUB-TAB 2: LOCAL PC, CONVERTED PDF TABS & ACERVO TABS ---- */}
      {tab === 'local' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* PDF-to-TAB Upload Card */}
          <div className="card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, borderColor: 'var(--emerald)' }}>
            <div>
              <span className="pill pill-emerald">NOVO: CONVERSOR PROFISSIONAL PDF → TAB INTERATIVA + .GP5</span>
              <h3 style={{ margin: '6px 0 3px', fontSize: 16 }}>Transforme qualquer Tablatura em PDF do PC para dentro do ArtGuitar</h3>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Preserva compassos exatos, durações/tercinas, bends, tremolo picking, alavanca (whammy bar), slides, H/P, vibrato e gera arquivo .gp5 para o Guitar Pro 8.
              </div>
            </div>
            <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
              <Sparkles size={16} /> Escolher PDF no PC
              <input type="file" accept=".pdf" style={{ display: 'none' }} onChange={handlePdfUploadForConvert} />
            </label>
          </div>

          {/* Saved Converted PDF Tabs */}
          {convertedTabs.length > 0 && (
            <div className="card">
              <span className="pill pill-emerald">TABS CONVERTIDAS DE PDF SALVAS ({convertedTabs.length})</span>
              <h3 style={{ margin: '6px 0 10px', fontSize: 15.5 }}>Suas Tabs Convertidas com Cache Instantâneo</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 280, overflowY: 'auto' }}>
                {convertedTabs.map((ct) => (
                  <div key={ct.id} className="card-subtle" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '8px 10px' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {ct.title}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {ct.bpm} BPM • Págs: {ct.pages_spec} • {ct.tuning}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <button className="btn btn-sm btn-primary" onClick={() => openConvertedTabInPlayer(ct)}>
                        Player
                      </button>
                      {ct.gp5_path && (
                        <button className="btn btn-sm btn-blue" onClick={() => onOpenLocalGP8(undefined, ct.gp5_path)}>
                          GP8 (.gp5)
                        </button>
                      )}
                      <button
                        className="btn btn-sm btn-rose"
                        onClick={async () => {
                          await apiClient.deleteConvertedTab(ct.id);
                          loadSavedLists();
                          onNotify('TAB convertida removida.');
                        }}
                        title="Excluir"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Local GP file picker */}
          <div className="card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <div>
              <span className="pill pill-blue">ABRIR QUALQUER TABLATURA DO SEU COMPUTADOR</span>
              <h3 style={{ margin: '6px 0 3px', fontSize: 16 }}>Escolha arquivos .gp, .gpx, .gp5, .gp4, .gp3 ou .musicxml</h3>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Baixe suas tablaturas preferidas no PC e abra direto no Player AlphaTab (com som SoundFont!) ou no Guitar Pro 8.
              </div>
            </div>
            <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
              <FolderOpen size={16} /> Escolher Arquivo .GP no PC
              <input type="file" accept=".gp,.gpx,.gp5,.gp4,.gp3,.xml,.musicxml" style={{ display: 'none' }} onChange={handleLocalFileUpload} />
            </label>
          </div>

          <div className="card">
            <span className="pill pill-accent">SEU ACERVO LOCAL DE GUITAR PRO ({localTabs.length})</span>
            <h3 style={{ margin: '6px 0 10px', fontSize: 15.5 }}>Minhas Tablaturas Indexadas (Estudo Guitarra / Tabs Convertidas)</h3>
            <input
              className="input"
              style={{ width: '100%', marginBottom: 10 }}
              value={localFilter}
              onChange={(e) => setLocalFilter(e.target.value)}
              placeholder="Filtrar por música, curso ou professor..."
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 420, overflowY: 'auto' }}>
              {filteredLocalTabs.length === 0 ? (
                <div className="card-subtle" style={{ fontSize: 12.5, color: 'var(--text-muted)', textAlign: 'center' }}>
                  Nenhuma tablatura local indexada ainda. Use "Sincronizar Pastas" na aba Meu Acervo ou escolha um arquivo do PC acima.
                </div>
              ) : (
                filteredLocalTabs.map((t) => (
                  <div key={t.id} className="card-subtle" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '8px 10px' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {t.display_name}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t.course_title || 'Acervo'}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <button
                        className="btn btn-sm btn-primary"
                        onClick={() => {
                          stopPlay();
                          setTitle(t.display_name);
                          setRichAlphaTex(null);
                          setGpUrl(`/api/media/${t.id}`);
                          setGpMediaId(t.id);
                          setGpLocalPath(t.full_path);
                          setTab('player');
                        }}
                      >
                        Player
                      </button>
                      <button className="btn btn-sm btn-blue" onClick={() => onOpenLocalGP8(t.id, t.full_path)}>
                        GP8
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ---- SUB-TAB 3: INTERACTIVE TAB EDITOR ---- */}
      {tab === 'editor' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <input className="input" style={{ flex: 1, minWidth: 200 }} value={title} onChange={(e) => setTitle(e.target.value)} />
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  className="btn btn-sm btn-emerald"
                  onClick={handleOptimizeViterbi}
                  disabled={beats.length < 2}
                  title="Recalcula cordas e casas de toda a frase usando Viterbi ergonômico (preserva ligados H/P/Slide na mesma corda)"
                >
                  <Sparkles size={13} /> Otimizar Digitação
                </button>
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    setBeats((p) => [...p, { dur: '8', tech: '↓', notes: [] }]);
                    setEdCol(beats.length);
                  }}
                >
                  <Plus size={13} /> Coluna
                </button>
                <button
                  className="btn btn-sm"
                  onClick={() =>
                    setBeats((p) => {
                      const copy = JSON.parse(JSON.stringify(p[edCol] ?? { dur: '8', tech: '↓', notes: [] }));
                      return [...p.slice(0, edCol + 1), copy, ...p.slice(edCol + 1)];
                    })
                  }
                >
                  <Copy size={13} /> Duplicar
                </button>
                <button className="btn btn-sm btn-primary" onClick={togglePlay}>
                  <Play size={13} /> Ouvir
                </button>
                <button className="btn btn-sm btn-emerald" onClick={() => setTab('player')}>
                  Ver no AlphaTab
                </button>
                <button className="btn btn-sm btn-blue" onClick={handleOpenGP8}>
                  GP8
                </button>
                <button
                  className="btn btn-sm btn-rose"
                  onClick={() => {
                    setBeats([{ dur: '8', tech: '↓', notes: [] }]);
                    setEdCol(0);
                  }}
                >
                  <Trash2 size={13} /> Limpar
                </button>
              </div>
            </div>

            <div className="dark-console mono" style={{ overflowX: 'auto', marginBottom: 12 }}>
              {/* Technique Row (h, p, /, \, ½b, 1T, ~, PM) above the 6 strings */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 6 }}>
                <span style={{ width: 22, color: '#94a3b8', fontSize: 9.5, fontWeight: 800 }}>TÉC</span>
                {beats.map((bt, ci) => {
                  const t = bt.tech || '';
                  const isHP = t === 'h' || t === 'p';
                  const isSlide = t === '/' || t === '\\';
                  const isBend = t === '½b' || t === 'full';
                  const isVib = t === '~';
                  const isPm = t === 'PM';
                  const badge = t === 'full' ? '1T' : t;
                  const color = isHP
                    ? '#34d399'
                    : isSlide
                    ? '#38bdf8'
                    : isBend
                    ? '#fbbf24'
                    : isVib
                    ? '#c084fc'
                    : isPm
                    ? '#f472b6'
                    : '#64748b';
                  const bg = isHP
                    ? 'rgba(16,185,129,0.16)'
                    : isSlide
                    ? 'rgba(56,189,248,0.16)'
                    : isBend
                    ? 'rgba(245,158,11,0.18)'
                    : isVib
                    ? 'rgba(192,132,252,0.16)'
                    : isPm
                    ? 'rgba(244,114,182,0.16)'
                    : 'transparent';
                  return (
                    <button
                      key={`t_${ci}`}
                      onClick={() => setEdCol(ci)}
                      title="Técnica da coluna"
                      style={{
                        width: 32,
                        height: 18,
                        borderRadius: 5,
                        border: 'none',
                        background: bg,
                        color,
                        fontSize: 10,
                        fontWeight: 900,
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    >
                      {badge || '·'}
                    </button>
                  );
                })}
              </div>

              {[1, 2, 3, 4, 5, 6].map((sNum) => (
                <div key={sNum} style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 4 }}>
                  <span style={{ width: 22, color: '#38bdf8', fontWeight: 800 }}>{TUNINGS.standard.labels[sNum - 1]}|</span>
                  {beats.map((bt, ci) => {
                    const found = bt.notes.find((n) => n.s === sNum);
                    const sel = ci === edCol && sNum === edStr;
                    const t = bt.tech || '';
                    const techAccent =
                      t === 'h' || t === 'p'
                        ? '#34d399'
                        : t === '/' || t === '\\'
                        ? '#38bdf8'
                        : t === '½b' || t === 'full'
                        ? '#fb923c'
                        : t === '~'
                        ? '#c084fc'
                        : '#fbbf24';
                    return (
                      <button
                        key={ci}
                        onClick={() => { setEdCol(ci); setEdStr(sNum); }}
                        style={{
                          width: 32,
                          height: 26,
                          borderRadius: 6,
                          border: `1px solid ${sel ? '#f59e0b' : 'rgba(148,163,184,0.2)'}`,
                          background: sel ? 'rgba(245,158,11,0.22)' : found ? '#0f172a' : 'transparent',
                          color: found ? techAccent : '#475569',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        {found ? found.f : '—'}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>

            <div className="card-subtle" style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--accent)', marginBottom: 8 }}>
                Coluna #{edCol + 1} • {edStr}ª Corda ({TUNINGS.standard.labels[edStr - 1]}) — Escolha a Casa (0–24):
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 10 }}>
                {Array.from({ length: 25 }, (_, f) => (
                  <button key={f} className="btn btn-sm mono" style={{ minWidth: 32 }} onClick={() => edSetFret(f)}>
                    {f}
                  </button>
                ))}
                <button className="btn btn-sm btn-rose" onClick={edClearCell}>Apagar</button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
                <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-muted)' }}>TÉCNICA:</span>
                {[
                  ['↓', '↓'],
                  ['↑', '↑'],
                  ['h', 'Hammer (h)'],
                  ['p', 'Pull-off (p)'],
                  ['/', 'Slide ↑ (/)'],
                  ['\\', 'Slide ↓ (\\)'],
                  ['½b', 'Bend ½T'],
                  ['full', 'Bend 1T'],
                  ['~', 'Vibrato (~)'],
                  ['PM', 'Palm Mute'],
                ].map(([code, lbl]) => (
                  <button
                    key={code}
                    className={`btn btn-sm ${beats[edCol]?.tech === code ? 'btn-primary' : ''}`}
                    onClick={() => setBeats((p) => p.map((b, i) => (i === edCol ? { ...b, tech: code } : b)))}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <InteractiveFretboard tuning={TUNINGS.standard} dots={syncDots} activeKeys={activeKeys} maxFret={22} compact />
          </div>
        </div>
      )}

      {/* PDF-to-TAB Converter Modal (for uploaded PC PDFs!) */}
      <PdfTabConverterModal
        open={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        uploadedFile={uploadedPdf}
        onConverted={() => loadSavedLists()}
        onOpenInStudio={(ct) => openConvertedTabInPlayer(ct)}
        onOpenGP8={(p) => onOpenLocalGP8(undefined, p)}
        onNotify={onNotify}
      />
    </div>
  );
};
