import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import React from 'react';
import { App } from '../App';
import { SoloDeconstructorView } from '../components/SoloDeconstructor/SoloDeconstructorView';
import { TopGuitarInputBar } from '../components/TopGuitarInputBar';
import {
  PersistentAudioHost,
  useOptionalPersistentAudio,
  type PersistentAudioContextValue,
} from '../context/PersistentAudioHost';
import {
  InteractiveFretboard,
  computeLiveDegreeLabel,
} from '../components/Fretboard/InteractiveFretboard';
import {
  TimingHighwayCanvas,
  computeHighwayNoteX,
  evaluateHighwayHit,
  nextAutoRampState,
} from '../features/plugged/TimingHighwayCanvas';
import {
  BAND_STYLES,
  evaluateLiveBandHit,
  realizeBandProgression,
} from '../features/studioBand/syntheticBandEngine';
import { SyntheticBandPanel } from '../features/studioBand/SyntheticBandPanel';
import { useStudioStore, type MainTabId } from '../store/useStudioStore';
import { SCALES, TUNINGS, type PitchClass } from '../theory';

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

describe('M1 FretForge Integrations & 6-Workspace Shell', () => {
  it('supports 6 workspaces including dissector in MainTabId, store deep-links, App shell, and SoloDeconstructorView', () => {
    const spaces: MainTabId[] = ['today', 'dissector', 'fretboard', 'studio_band', 'plugged', 'school'];
    expect(spaces).toHaveLength(6);

    const appHtml = renderToStaticMarkup(<App />);
    expect(appHtml).toContain('Estúdio &amp; Solos');
    expect(appHtml).toContain('Braço &amp; Escalas');
    expect(appHtml).toContain('Acervo &amp; Prática');
    expect(appHtml).toContain('Teoria Viva');
    expect(appHtml).toContain('Plugar Guitarra');
    expect(appHtml).not.toContain('NaN');
    expect(appHtml).not.toContain('**');

    useStudioStore.getState().openDissector();
    expect(useStudioStore.getState().activeSpace).toBe('dissector');
    useStudioStore.getState().setActiveSpace('today');

    const dissectorHtml = renderToStaticMarkup(<SoloDeconstructorView />);
    expect(dissectorHtml).toContain('Destrinchador GP8 / Solo');
    expect(dissectorHtml).not.toContain('NaN');
    expect(dissectorHtml).not.toContain('**');
  });

  it('renders TopGuitarInputBar standalone & inside PersistentAudioHost and exposes §2 global input contract', () => {
    const standaloneHtml = renderToStaticMarkup(<TopGuitarInputBar />);
    expect(standaloneHtml).toContain('Plugar Guitarra');
    expect(standaloneHtml).toContain('±0¢');
    expect(standaloneHtml).not.toContain('NaN');

    let capturedCtx: PersistentAudioContextValue | null = null;
    const Probe: React.FC = () => {
      capturedCtx = useOptionalPersistentAudio();
      return <TopGuitarInputBar />;
    };

    const hostedHtml = renderToStaticMarkup(
      <PersistentAudioHost onNotify={() => {}}>
        <Probe />
      </PersistentAudioHost>
    );
    expect(hostedHtml).toContain('Plugar Guitarra');
    expect(hostedHtml).not.toContain('NaN');
    expect(capturedCtx).not.toBeNull();
    expect(capturedCtx!.liveInputEnabled).toBe(false);
    expect(capturedCtx!.liveCaptureMode).toBe('off');
    expect(capturedCtx!.livePitch).toBeNull();
    expect(capturedCtx!.inputMeter.peakDb).toBe(-60);
    expect(capturedCtx!.lastOnset).toBeNull();
    expect(typeof capturedCtx!.toggleLiveInput).toBe('function');
    expect(typeof capturedCtx!.ensureLiveInput).toBe('function');
    expect(typeof capturedCtx!.refreshInputDevices).toBe('function');
    expect(typeof capturedCtx!.setInputDeviceId).toBe('function');
    expect(typeof capturedCtx!.setNoiseGate).toBe('function');
    expect(typeof capturedCtx!.setLatencyCompMs).toBe('function');
  });

  it('renders InteractiveFretboard live reactive emerald rings and HUD for liveMidi, liveCents, liveDegreeLabel', () => {
    expect(computeLiveDegreeLabel(null, 0)).toBeNull();
    expect(computeLiveDegreeLabel(60, 0)).toBe('1 (Tônica)');
    expect(computeLiveDegreeLabel(64, 0)).toBe('3');
    expect(computeLiveDegreeLabel(69, 1)).toBe('b6'); // A over C#

    const html = renderToStaticMarkup(
      <InteractiveFretboard
        tuning={TUNINGS.standard}
        dots={[{ s: 5, f: 5, label: 'A', role: 'root' }]}
        liveMidi={69}
        liveCents={-4}
        liveDegreeLabel="b13"
      />
    );
    expect(html).toContain('AO VIVO');
    expect(html).toContain('A4');
    expect(html).toContain('-4¢');
    expect(html).toContain('b13');
    expect(html).toContain('#10e5a8');
    expect(html).not.toContain('NaN');

    const leftDropHtml = renderToStaticMarkup(
      <InteractiveFretboard
        tuning={TUNINGS.drop_d}
        dots={[]}
        leftHanded
        liveMidi={62}
        liveCents={2}
        liveDegreeLabel="1 (Tônica)"
      />
    );
    expect(leftDropHtml).toContain('D4');
    expect(leftDropHtml).toContain('+2¢');
    expect(leftDropHtml).toContain('#10e5a8');
    expect(leftDropHtml).not.toContain('NaN');
  });

  it('computes ±22ms pocket scoring, Auto-Ramp +4 BPM after 2 clean passes, and renders TimingHighwayCanvas in SSR', () => {
    expect(evaluateHighwayHit(0)).toEqual({ verdict: 'pocket', score: 100 });
    expect(evaluateHighwayHit(-22)).toEqual({ verdict: 'pocket', score: 100 });
    expect(evaluateHighwayHit(22)).toEqual({ verdict: 'pocket', score: 100 });
    expect(evaluateHighwayHit(-35).verdict).toBe('early');
    expect(evaluateHighwayHit(40).verdict).toBe('late');

    // Clean pass 1 -> streak 1, no ramp
    expect(nextAutoRampState(100, 0, 90, true)).toEqual({
      nextBpm: 100,
      nextStreak: 1,
      ramped: false,
    });
    // Clean pass 2 -> +4 BPM, streak reset
    expect(nextAutoRampState(100, 1, 88, true)).toEqual({
      nextBpm: 104,
      nextStreak: 0,
      ramped: true,
    });
    // Dirty pass -> resets streak
    expect(nextAutoRampState(100, 1, 70, true)).toEqual({
      nextBpm: 100,
      nextStreak: 0,
      ramped: false,
    });

    expect(computeHighwayNoteX(2, 2, 130, 96)).toBe(130);
    expect(computeHighwayNoteX(3, 2, 130, 96)).toBe(226);

    const highwayHtml = renderToStaticMarkup(
      <TimingHighwayCanvas
        title="Spider 1-2-3-4"
        notes={[
          { index: 0, s: 5, f: 5, midi: 45, noteName: 'A', quarterOffset: 0, quarterLen: 0.5 },
          { index: 1, s: 5, f: 6, midi: 46, noteName: 'A#', quarterOffset: 0.5, quarterLen: 0.5 },
        ]}
        bpm={96}
        onChangeBpm={() => {}}
      />
    );
    expect(highwayHtml).toContain('TIMING HIGHWAY 60FPS');
    expect(highwayHtml).toContain('Auto-Ramp (+4 BPM)');
    expect(highwayHtml).toContain('<canvas');
    expect(highwayHtml).toContain('Pocket (±22ms)');
    expect(highwayHtml).not.toContain('NaN');
  });

  it('realizes all 8 Synthetic Band styles across all 12 keys with valid SCALES IDs, 12-bar Blues, Neoclassical i-bVI-bVII-V7, and renders SyntheticBandPanel', () => {
    expect(BAND_STYLES).toHaveLength(8);

    for (const style of BAND_STYLES) {
      for (let pc = 0; pc < 12; pc++) {
        const realized = realizeBandProgression(style.id, pc as PitchClass);
        expect(realized.bars.length).toBeGreaterThanOrEqual(4);
        for (const bar of realized.bars) {
          expect(SCALES[bar.scaleId]).toBeDefined();
          expect(bar.chordPcs.size).toBeGreaterThanOrEqual(2);
          expect(bar.guideTonePcs.size).toBeGreaterThanOrEqual(1);
          expect(bar.midiChord.length).toBeGreaterThanOrEqual(3);
        }
      }
    }

    const blues = realizeBandProgression('blues_12', 9); // A Blues 12 bars
    expect(blues.bars).toHaveLength(12);
    expect(blues.bars.map((b) => b.roman)).toEqual([
      'I7', 'IV7', 'I7', 'I7',
      'IV7', 'IV7', 'I7', 'I7',
      'V7', 'IV7', 'I7', 'V7',
    ]);
    expect(blues.bars[0].scaleId).toBe('blues_minor');
    expect(blues.bars[0].symbol).toBe('A7');
    expect(blues.bars[1].symbol).toBe('D7');
    expect(blues.bars[8].symbol).toBe('E7');

    const neo = realizeBandProgression('neoclassical_minor', 4); // E minor: Em - C - D - B7
    expect(neo.bars.map((b) => b.roman)).toEqual(['i', 'bVI', 'bVII', 'V7']);
    expect(neo.bars.map((b) => b.symbol)).toEqual(['Em', 'C', 'D', 'B7']);

    // Live hit feedback classification
    const barCmaj7 = realizeBandProgression('ii_v_i_maj', 0).bars[2]; // Cmaj7 (guide tones E=4, B=11; root C=0)
    expect(evaluateLiveBandHit(64, barCmaj7)).toBe('guide_tone'); // E4
    expect(evaluateLiveBandHit(60, barCmaj7)).toBe('chord_tone'); // C4
    expect(evaluateLiveBandHit(62, barCmaj7)).toBe('other'); // D4
    expect(evaluateLiveBandHit(null, barCmaj7)).toBe('none');

    const bandHtml = renderToStaticMarkup(<SyntheticBandPanel />);
    expect(bandHtml).toContain('BANDA SINTÉTICA WEBAUDIO');
    expect(bandHtml).toContain('II–V–I Maior');
    expect(bandHtml).toContain('Blues 12 Compassos');
    expect(bandHtml).toContain('Neoclássico i–bVI–bVII–V7');
    expect(bandHtml).toContain('Bateria');
    expect(bandHtml).toContain('Baixo');
    expect(bandHtml).toContain('Teclado');
    expect(bandHtml).toContain('Tocar Banda');
    expect(bandHtml).toContain('gap-fretboard-svg');
    expect(bandHtml).not.toContain('NaN');
  });
});
