import { describe, expect, it, vi } from 'vitest';
import {
  acquireGuitarMediaStream,
  computeLiveTimingVerdict,
  computePeakDb,
  describeMediaInputError,
  downsampleWaveform,
  matchLiveNoteHit,
  summarizeLiveSession,
} from '../liveSignalEngine';

describe('Live Signal Engine (v4.0 Phase 2)', () => {
  it('computes peak dB, clipping state, and downsampled oscilloscope waveform', () => {
    const quiet = new Float32Array(256).fill(0);
    expect(computePeakDb(quiet)).toEqual({ rms: 0, peakDb: -60, clipping: false });

    const hot = new Float32Array(256);
    for (let i = 0; i < hot.length; i++) hot[i] = i % 2 === 0 ? 0.98 : -0.5;
    const stats = computePeakDb(hot);
    expect(stats.clipping).toBe(true);
    expect(stats.peakDb).toBeGreaterThan(-1);
    expect(stats.rms).toBeGreaterThan(0.5);

    const wave = downsampleWaveform(hot, 32);
    expect(wave.length).toBe(32);
    expect(Math.max(...wave)).toBeLessThanOrEqual(1);
    expect(Math.min(...wave)).toBeGreaterThanOrEqual(-1);
  });

  it('evaluates live pitch matching within cents tolerance and timing verdicts', () => {
    expect(matchLiveNoteHit(69, 69, 12, 42)).toBe(true);
    expect(matchLiveNoteHit(69, 68, 70, 42)).toBe(true); // -30 cents from 69
    expect(matchLiveNoteHit(69, 71, 0, 42)).toBe(false);

    expect(computeLiveTimingVerdict(-8)).toBe('pocket');
    expect(computeLiveTimingVerdict(-35)).toBe('rush');
    expect(computeLiveTimingVerdict(30)).toBe('drag');
  });

  it('summarizes live Wait Mode and Groove Mode sessions with grade & tendency', () => {
    const waitOnly = summarizeLiveSession([
      { matched: true },
      { matched: true },
      { matched: true },
      { matched: false },
    ]);
    expect(waitOnly.pitchScore).toBe(75);
    expect(waitOnly.overallScore).toBe(75);
    expect(waitOnly.grade).toBe('B');

    const groove = summarizeLiveSession([
      { matched: true, offsetMs: -25 },
      { matched: true, offsetMs: -18 },
      { matched: true, offsetMs: -24 },
      { matched: true, offsetMs: -15 },
    ]);
    expect(groove.pitchScore).toBe(100);
    expect(groove.tendency).toBe('rush');
    expect(groove.pocketPct).toBe(50);
    expect(groove.overallScore).toBeGreaterThan(85);
  });

  it('recovers from stale saved deviceId & explains exact getUserMedia failures', async () => {
    const fakeStream = { getTracks: () => [] } as unknown as MediaStream;
    const getUserMedia = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error('No device'), { name: 'OverconstrainedError' }))
      .mockResolvedValueOnce(fakeStream);
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });

    const staleCleared = vi.fn();
    const acquired = await acquireGuitarMediaStream({
      deviceId: 'stale-usb-id',
      onStaleDeviceCleared: staleCleared,
    });
    expect(acquired).toBe(fakeStream);
    expect(staleCleared).toHaveBeenCalledTimes(1);
    expect(getUserMedia).toHaveBeenCalledTimes(2);

    vi.unstubAllGlobals();

    expect(describeMediaInputError(Object.assign(new Error('Denied'), { name: 'NotAllowedError' }))).toContain('Privacidade');
    expect(describeMediaInputError(Object.assign(new Error('Busy'), { name: 'NotReadableError' }))).toContain('Modo Exclusivo');
    expect(describeMediaInputError(Object.assign(new Error('Missing'), { name: 'NotFoundError' }))).toContain('Dispositivos de Gravação');
  });
});
