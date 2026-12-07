// ============================================================================
// ARTGUITAR v5 — Unified Interactive AlphaTab + SoundFont Stage
// Soundslice / Synner-grade engraving with:
//   - Toggleable Soft Ivory Paper (#f8f6f1) vs Integrated Dark (#111824) themes
//   - Click any beat on the score (beatMouseDown) -> selects note in Inspector
//   - Drag range on score (playbackRangeChanged) -> arms Loop A-B automatically
//   - Multi-track Solo / Mute / Volume mixer popover
//   - Zero-crash graceful no-op in Node/Vitest SSR environments
// ============================================================================

import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Maximize2, Minimize2, Moon, Sun, Sliders, VolumeX } from 'lucide-react';

export interface AlphaTabBeatHit {
  barNumber: number;
  midis: number[];
  startTick?: number;
}

export interface AlphaTabStageTrackInfo {
  index: number;
  name: string;
  isPercussion?: boolean;
}

export interface AlphaTabStageHandle {
  playPause: () => void;
  stop: () => void;
  seekBar: (bar1: number) => void;
  setLoopRangeBars: (startBar1: number, endBar1: number) => void;
  clearLoopRange: () => void;
}

export interface AlphaTabStageProps {
  scoreBinary?: Uint8Array | null;
  alphaTex?: string;
  selectedTrackIndex?: number;
  speedPct: number;
  loopOn: boolean;
  metronomeOn: boolean;
  staveProfile: 'Default' | 'Tab';
  onStaveProfileChange?: (p: 'Default' | 'Tab') => void;
  onReadyChange?: (ready: boolean) => void;
  onPlayingChange?: (playing: boolean) => void;
  onBeatPlayed?: (barNumber: number, liveFretKeys: Set<string>) => void;
  onBeatClicked?: (hit: AlphaTabBeatHit) => void;
  onSelectTrackIndex?: (idx: number) => void;
  onLoopRangeArmed?: (startBar: number, endBar: number) => void;
  tracksMeta?: readonly AlphaTabStageTrackInfo[];
  heightStyle?: React.CSSProperties;
}

interface RawAlphaApi {
  tex: (s: string) => void;
  load: (data: Uint8Array) => void;
  renderTracks?: (tracks: unknown[]) => void;
  changeTrackMute?: (tracks: unknown[], mute: boolean) => void;
  changeTrackSolo?: (tracks: unknown[], solo: boolean) => void;
  changeTrackVolume?: (tracks: unknown[], vol: number) => void;
  playPause?: () => void;
  stop?: () => void;
  destroy: () => void;
  playbackSpeed: number;
  isLooping: boolean;
  metronomeVolume: number;
  tickPosition?: number;
  playbackRange?: { startTick: number; endTick: number } | null;
  score?: {
    tracks?: Array<{
      index: number;
      name?: string;
      staves?: Array<{
        bars?: Array<{
          voices?: Array<{
            beats?: Array<{ playbackStart?: number; playbackDuration?: number }>;
          }>;
        }>;
      }>;
    }>;
    masterBars?: Array<{ start?: number; calculateDuration?: () => number }>;
  };
  playerReady?: { on: (cb: () => void) => void };
  scoreLoaded?: { on: (cb: () => void) => void };
  playerStateChanged?: { on: (cb: (ev: { state: number }) => void) => void };
  playedBeatChanged?: {
    on: (cb: (beat: { notes?: Array<{ string?: number; fret?: number; realValue?: number }>; voice?: { bar?: { index?: number } } }) => void) => void;
  };
  beatMouseDown?: {
    on: (cb: (beat: { notes?: Array<{ realValue?: number; fret?: number; string?: number }>; voice?: { bar?: { index?: number } }; absolutePlaybackStart?: number }) => void) => void;
  };
  playbackRangeChanged?: {
    on: (cb: (ev: { playbackRange?: { startTick: number; endTick: number } | null }) => void) => void;
  };
}

export const AlphaTabStage = React.forwardRef<AlphaTabStageHandle, AlphaTabStageProps>(
  (
    {
      scoreBinary,
      alphaTex,
      selectedTrackIndex = 0,
      speedPct,
      loopOn,
      metronomeOn,
      staveProfile,
      onStaveProfileChange,
      onReadyChange,
      onPlayingChange,
      onBeatPlayed,
      onBeatClicked,
      onSelectTrackIndex,
      onLoopRangeArmed,
      tracksMeta,
      heightStyle,
    },
    ref
  ) => {
    const boxRef = useRef<HTMLDivElement | null>(null);
    const apiRef = useRef<RawAlphaApi | null>(null);
    const wrapRef = useRef<HTMLDivElement | null>(null);

    const [ready, setReady] = useState<boolean>(false);
    const [scoreTheme, setScoreTheme] = useState<'ivory' | 'dark'>('ivory');
    const [mixerOpen, setMixerOpen] = useState<boolean>(false);
    const [mutedTracks, setMutedTracks] = useState<Record<number, boolean>>({});
    const [soloTracks, setSoloTracks] = useState<Record<number, boolean>>({});
    const [fullscreen, setFullscreen] = useState<boolean>(false);

    const hasAlpha =
      typeof window !== 'undefined' &&
      Boolean((window as unknown as { alphaTab?: { AlphaTabApi?: unknown } }).alphaTab?.AlphaTabApi);

    const cbRefs = useRef({
      onReadyChange,
      onPlayingChange,
      onBeatPlayed,
      onBeatClicked,
      onLoopRangeArmed,
    });
    cbRefs.current = { onReadyChange, onPlayingChange, onBeatPlayed, onBeatClicked, onLoopRangeArmed };

    useImperativeHandle(ref, () => ({
      playPause: () => {
        try {
          apiRef.current?.playPause?.();
        } catch {}
      },
      stop: () => {
        try {
          apiRef.current?.stop?.();
        } catch {}
      },
      seekBar: (bar1: number) => {
        const api = apiRef.current;
        if (!api?.score?.masterBars) return;
        const mb = api.score.masterBars[Math.max(0, bar1 - 1)];
        if (mb && typeof mb.start === 'number') {
          try {
            api.tickPosition = mb.start;
          } catch {}
        }
      },
      setLoopRangeBars: (startBar1: number, endBar1: number) => {
        const api = apiRef.current;
        const mbs = api?.score?.masterBars;
        if (!api || !mbs?.length) return;
        const sIdx = Math.max(0, Math.min(mbs.length - 1, startBar1 - 1));
        const eIdx = Math.max(sIdx, Math.min(mbs.length - 1, endBar1 - 1));
        const sTick = mbs[sIdx]?.start ?? 0;
        const eEnd = (mbs[eIdx]?.start ?? sTick) + (mbs[eIdx]?.calculateDuration?.() ?? 3840);
        try {
          api.playbackRange = { startTick: sTick, endTick: Math.max(sTick + 960, eEnd) };
          api.isLooping = true;
          api.tickPosition = sTick;
        } catch {}
      },
      clearLoopRange: () => {
        const api = apiRef.current;
        if (!api) return;
        try {
          api.playbackRange = null;
        } catch {}
      },
    }));

    useEffect(() => {
      if (!boxRef.current || !hasAlpha) return;
      if (!scoreBinary && !alphaTex) return;

      const winAlpha = (
        window as unknown as {
          alphaTab?: {
            AlphaTabApi: new (el: HTMLElement, cfg: Record<string, unknown>) => RawAlphaApi;
            StaveProfile: { Default: unknown; Tab: unknown };
          };
        }
      ).alphaTab;

      const el = boxRef.current;
      el.innerHTML = '';
      setReady(false);
      cbRefs.current.onReadyChange?.(false);
      cbRefs.current.onPlayingChange?.(false);
      apiRef.current = null;

      if (!winAlpha?.AlphaTabApi) return;

      const isDark = scoreTheme === 'dark';
      const resources = isDark
        ? {
            mainGlyphColor: '#e2e8f0',
            secondaryGlyphColor: '#94a3b8',
            staffLineColor: '#2d3b50',
            barSeparatorColor: '#3b4c66',
            barNumberColor: '#64748b',
            scoreInfoColor: '#cbd5e1',
          }
        : {
            mainGlyphColor: '#14181f',
            secondaryGlyphColor: '#475569',
            staffLineColor: '#94a3b8',
            barSeparatorColor: '#64748b',
            barNumberColor: '#64748b',
            scoreInfoColor: '#1e293b',
          };

      let api: RawAlphaApi | null = null;
      try {
        api = new winAlpha.AlphaTabApi(el, {
          core: { engine: 'svg', logLevel: 0 },
          display: {
            staveProfile: staveProfile === 'Tab' ? winAlpha.StaveProfile.Tab : winAlpha.StaveProfile.Default,
            scale: 0.92,
            resources,
          },
          player: {
            enablePlayer: true,
            enableCursor: true,
            enableUserInteraction: true,
            soundFont: '/soundfont/sonivox.sf2',
          },
        });
        apiRef.current = api;

        const applyActiveTrack = () => {
          if (
            api?.score?.tracks &&
            typeof selectedTrackIndex === 'number' &&
            api.score.tracks[selectedTrackIndex] &&
            api.renderTracks
          ) {
            try {
              api.renderTracks([api.score.tracks[selectedTrackIndex]]);
            } catch {}
          }
        };

        api.scoreLoaded?.on(() => applyActiveTrack());

        api.playerReady?.on(() => {
          setReady(true);
          cbRefs.current.onReadyChange?.(true);
          if (api) {
            api.playbackSpeed = speedPct / 100;
            api.isLooping = loopOn;
            api.metronomeVolume = metronomeOn ? 1 : 0;
            applyActiveTrack();
          }
        });

        api.playerStateChanged?.on((ev) => {
          const isPl = ev.state === 1;
          cbRefs.current.onPlayingChange?.(isPl);
          if (!isPl) cbRefs.current.onBeatPlayed?.(-1, new Set());
        });

        api.playedBeatChanged?.on((beat) => {
          const keys = new Set<string>();
          for (const n of beat?.notes ?? []) {
            const s = Math.max(1, Math.min(6, 7 - Number(n.string || 1)));
            const f = Math.max(0, Math.min(24, Number(n.fret || 0)));
            keys.add(`${s - 1}_${f}`);
          }
          const barIdx = beat?.voice?.bar?.index;
          const barNo = typeof barIdx === 'number' && barIdx >= 0 ? barIdx + 1 : -1;
          cbRefs.current.onBeatPlayed?.(barNo, keys);
        });

        api.beatMouseDown?.on((beat) => {
          const barIdx = beat?.voice?.bar?.index;
          const barNumber = typeof barIdx === 'number' && barIdx >= 0 ? barIdx + 1 : 1;
          const midis = (beat?.notes ?? [])
            .map((n) => Number(n.realValue))
            .filter((m) => Number.isFinite(m) && m > 0);
          cbRefs.current.onBeatClicked?.({
            barNumber,
            midis,
            startTick: beat?.absolutePlaybackStart,
          });
        });

        api.playbackRangeChanged?.on((ev) => {
          const rng = ev?.playbackRange;
          const mbs = api?.score?.masterBars;
          if (!rng || !mbs?.length) return;
          let sBar = 1;
          let eBar = 1;
          mbs.forEach((mb, idx) => {
            const st = mb.start ?? 0;
            if (st <= rng.startTick) sBar = idx + 1;
            if (st < rng.endTick) eBar = idx + 1;
          });
          cbRefs.current.onLoopRangeArmed?.(sBar, eBar);
        });

        if (scoreBinary) {
          api.load(scoreBinary);
        } else if (alphaTex) {
          api.tex(alphaTex);
        }
      } catch {
        el.innerHTML = '';
      }

      return () => {
        try {
          api?.stop?.();
          api?.destroy();
        } catch {}
        apiRef.current = null;
      };
    }, [scoreBinary, alphaTex, staveProfile, scoreTheme, selectedTrackIndex, hasAlpha]);

    useEffect(() => {
      const api = apiRef.current;
      if (!api) return;
      api.playbackSpeed = speedPct / 100;
      api.isLooping = loopOn;
      api.metronomeVolume = metronomeOn ? 1 : 0;
    }, [speedPct, loopOn, metronomeOn]);

    const toggleFs = () => {
      const next = !fullscreen;
      setFullscreen(next);
      if (wrapRef.current && next && wrapRef.current.requestFullscreen) {
        wrapRef.current.requestFullscreen().catch(() => {});
      } else if (!next && document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    };

    if (!hasAlpha) return null;

    return (
      <div
        ref={wrapRef}
        style={{
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          minHeight: 0,
          background: scoreTheme === 'dark' ? '#111824' : '#f8f6f1',
          borderRadius: 8,
          border: '1px solid var(--border)',
          overflow: 'hidden',
          ...heightStyle,
        }}
      >
        {/* Minimal Soundslice Score Chrome */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '5px 10px',
            background: scoreTheme === 'dark' ? '#0b111b' : '#ebe7dd',
            color: scoreTheme === 'dark' ? '#cbd5e1' : '#334155',
            borderBottom: '1px solid var(--border)',
            fontSize: 11,
            gap: 8,
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="mono" style={{ fontWeight: 700, color: ready ? '#10b981' : 'inherit' }}>
              {ready ? '● SoundFont Pronto' : 'Carregando Partitura...'}
            </span>
            <span style={{ opacity: 0.72 }}>
              Clique em qualquer nota para Raio-X • Arraste compassos para Loop A–B
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 5, position: 'relative' }}>
            {onStaveProfileChange && (
              <button
                type="button"
                className="btn btn-sm"
                style={{ padding: '2px 8px', fontSize: 10.5 }}
                onClick={() => onStaveProfileChange(staveProfile === 'Default' ? 'Tab' : 'Default')}
              >
                {staveProfile === 'Default' ? 'Partitura + TAB' : 'Só TAB'}
              </button>
            )}

            <button
              type="button"
              className="btn btn-sm"
              style={{ padding: '2px 8px', fontSize: 10.5 }}
              onClick={() => setScoreTheme((t) => (t === 'ivory' ? 'dark' : 'ivory'))}
              title="Alternar papel marfim / modo noturno"
            >
              {scoreTheme === 'ivory' ? <Moon size={11} /> : <Sun size={11} />}
              {scoreTheme === 'ivory' ? 'Noturno' : 'Marfim'}
            </button>

            {tracksMeta && tracksMeta.length > 1 && (
              <button
                type="button"
                className={`btn btn-sm ${mixerOpen ? 'btn-primary' : ''}`}
                style={{ padding: '2px 8px', fontSize: 10.5 }}
                onClick={() => setMixerOpen((v) => !v)}
              >
                <Sliders size={11} /> Trilhas ({tracksMeta.length})
              </button>
            )}

            <button
              type="button"
              className="btn btn-sm"
              style={{ padding: '2px 7px' }}
              onClick={toggleFs}
              title="Tela cheia"
            >
              {fullscreen ? <Minimize2 size={11} /> : <Maximize2 size={11} />}
            </button>

            {mixerOpen && tracksMeta && tracksMeta.length > 1 && (
              <div className="ws-popover" style={{ top: 'calc(100% + 6px)', right: 0, width: 290 }}>
                <strong style={{ fontSize: 12 }}>Mixer de Trilhas do GP</strong>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {tracksMeta.map((tr) => {
                    const isSel = tr.index === selectedTrackIndex;
                    const isMuted = Boolean(mutedTracks[tr.index]);
                    const isSolo = Boolean(soloTracks[tr.index]);
                    const rawTrack = apiRef.current?.score?.tracks?.[tr.index];
                    return (
                      <div
                        key={tr.index}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 6,
                          padding: '5px 7px',
                          borderRadius: 6,
                          background: isSel ? 'color-mix(in srgb, var(--accent) 14%, var(--bg-subtle))' : 'var(--bg-subtle)',
                          border: `1px solid ${isSel ? 'var(--border-strong)' : 'var(--border)'}`,
                        }}
                      >
                        <button
                          type="button"
                          disabled={tr.isPercussion}
                          onClick={() => {
                            onSelectTrackIndex?.(tr.index);
                            setMixerOpen(false);
                          }}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--text-main)',
                            fontSize: 11.5,
                            fontWeight: isSel ? 700 : 500,
                            cursor: tr.isPercussion ? 'not-allowed' : 'pointer',
                            textAlign: 'left',
                            flex: 1,
                          }}
                        >
                          {tr.name} {isSel ? '• Analisada' : ''}
                        </button>
                        <button
                          type="button"
                          className={`btn btn-sm ${isMuted ? 'btn-rose' : ''}`}
                          style={{ padding: '2px 6px', fontSize: 10 }}
                          onClick={() => {
                            const next = !isMuted;
                            setMutedTracks((p) => ({ ...p, [tr.index]: next }));
                            if (rawTrack) apiRef.current?.changeTrackMute?.([rawTrack], next);
                          }}
                        >
                          <VolumeX size={10} /> M
                        </button>
                        <button
                          type="button"
                          className={`btn btn-sm ${isSolo ? 'btn-emerald' : ''}`}
                          style={{ padding: '2px 6px', fontSize: 10 }}
                          onClick={() => {
                            const next = !isSolo;
                            setSoloTracks((p) => ({ ...p, [tr.index]: next }));
                            if (rawTrack) apiRef.current?.changeTrackSolo?.([rawTrack], next);
                          }}
                        >
                          S
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* AlphaTab SVG Canvas */}
        <div
          ref={boxRef}
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            overflowX: 'hidden',
            padding: '8px 12px',
          }}
        />
      </div>
    );
  }
);
