import { describe, expect, it } from 'vitest';
import {
  analyzeLickAnatomy,
  mutateLick,
  LICK_BUILDING_BLOCKS,
  TUNINGS,
  type StudyBeat,
} from '../index';
import {
  CALIBRATION_EXERCISES,
  buildExpectedTimeline,
  evaluateRecordedTake,
  settleCapturedOnsets,
  type CapturedOnsetEvent,
} from '../../audio/performanceEvaluator';
import {
  trimAndCrossfadePcm,
  mixLayersToWavBytes,
  computePeaks,
} from '../../audio/looperEngine';
import {
  analyzeRecordedTakePcm,
  measureCalibrationLatencyMs,
  computeGrooveSpreadMs,
} from '../../audio/pcmOnsetAnalyzer';
import { MASTERS_LICKS, THEORY_CHAPTERS } from '../../data/academyData';

const SAMPLE_AM_LICK: StudyBeat[] = [
  { dur: '8', tech: '↓', notes: [{ s: 4, f: 7 }] }, // A3 (root)
  { dur: '8', tech: '↑', notes: [{ s: 3, f: 5 }] }, // C4 (b3)
  { dur: '8', tech: 'h', notes: [{ s: 3, f: 7 }] }, // D4 (4)
  { dur: '8', tech: 's', notes: [{ s: 3, f: 8 }] }, // Eb4 (b5 blue note)
  { dur: '8', tech: '↓', notes: [{ s: 3, f: 9 }] }, // E4 (5)
  { dur: '8', tech: '↑', notes: [{ s: 2, f: 8 }] }, // G4 (b7)
  { dur: '4', tech: 'v', notes: [{ s: 1, f: 5 }] }, // A4 (root)
];

describe('ArtGuitar 2.0 — Lick Engineering Engine (X-Ray, Mutator & Building Blocks)', () => {
  it('expands Academy curriculum to 12 Theory Chapters and 52 Curated Master Licks', () => {
    expect(THEORY_CHAPTERS.length).toBe(12);
    expect(MASTERS_LICKS.length).toBe(52);
    expect(LICK_BUILDING_BLOCKS.length).toBe(12);
  });

  it('produces accurate Harmonic X-Ray degree & role classification for a lick', () => {
    const ana = analyzeLickAnatomy(SAMPLE_AM_LICK, 9, 'pent_minor', 0); // A minor
    expect(ana.notes.length).toBe(7);
    expect(ana.notes[0].role).toBe('root');
    expect(ana.notes[1].degreeLabel).toBe('b3');
    expect(ana.notes[1].role).toBe('chord_tone');
    expect(ana.notes[3].degreeLabel).toBe('#4/b5');
    expect(ana.notes[3].role).toBe('blue_note');
    expect(ana.formulaSummary).toContain('1');
    expect(ana.chordTonePct).toBeGreaterThan(40);
    expect(ana.fretSpan).toBeGreaterThanOrEqual(4);
  });

  it('mutates licks across region remap, modal shift, inversion, retrograde and rhythm transforms', () => {
    const upper = mutateLick(SAMPLE_AM_LICK, 'region_remap', { rootPc: 9, region: 'high' });
    expect(upper.length).toBe(SAMPLE_AM_LICK.length);
    const avgUpper = upper.reduce((a, b) => a + b.notes[0].f, 0) / upper.length;
    expect(avgUpper).toBeGreaterThanOrEqual(8);

    const retro = mutateLick(SAMPLE_AM_LICK, 'retrograde', { rootPc: 9 });
    expect(retro[0].notes[0]).toEqual(SAMPLE_AM_LICK[SAMPLE_AM_LICK.length - 1].notes[0]);

    const inv = mutateLick(SAMPLE_AM_LICK, 'invert', { rootPc: 9, targetScaleId: 'dorian' });
    expect(inv.length).toBe(SAMPLE_AM_LICK.length);

    const dorianShift = mutateLick(SAMPLE_AM_LICK, 'modal_shift', { rootPc: 9, targetScaleId: 'major' });
    expect(dorianShift.length).toBe(SAMPLE_AM_LICK.length);

    const doubled = mutateLick(SAMPLE_AM_LICK, 'rhythm_double', { rootPc: 9 });
    expect(doubled[0].dur).toBe('16');
    const halved = mutateLick(SAMPLE_AM_LICK, 'rhythm_half', { rootPc: 9 });
    expect(halved[0].dur).toBe('4');
    const displaced = mutateLick(SAMPLE_AM_LICK, 'rhythm_displace', { rootPc: 9 });
    expect(displaced[0].notes.length).toBe(0); // Opening rest displaces phrase by 1 subdivision
    expect(displaced[1].notes[0]).toEqual(SAMPLE_AM_LICK[0].notes[0]);
  });
});

describe('ArtGuitar 2.0 — Real-Time Note-by-Note Performance Evaluator & Offline Maestro Coach', () => {
  it('builds exact millisecond timelines and grades a tight S-rank take', () => {
    const tl = buildExpectedTimeline(SAMPLE_AM_LICK, 120, 0, TUNINGS.standard);
    // At 120 BPM, quarter = 500ms, eighth = 250ms
    expect(tl.events.length).toBe(7);
    expect(tl.events[0].expectedMs).toBe(0);
    expect(tl.events[1].expectedMs).toBe(250);
    expect(tl.events[6].expectedMs).toBe(1500);

    const perfectCapture: CapturedOnsetEvent[] = tl.events.map((ev) => ({
      timeMs: ev.expectedMs + 4,
      midi: ev.expectedMidi,
      cents: 2,
      rms: 0.12,
    }));
    const rep = evaluateRecordedTake(tl.events, perfectCapture, 120, 'Lick Am Teste');
    expect(rep.grade).toBe('S');
    expect(rep.pitchScore).toBe(100);
    expect(rep.timingScore).toBeGreaterThanOrEqual(95);
    expect(rep.tendency).toBe('tight');
    expect(Math.abs(rep.avgOffsetMs)).toBeLessThanOrEqual(10);
  });

  it('detects rushing (-ms), dragging (+ms), wrong pitches and weakest bar accurately', () => {
    const tl = buildExpectedTimeline(SAMPLE_AM_LICK, 100, 0, TUNINGS.standard);

    // Rushing by -48ms on every note
    const rushed: CapturedOnsetEvent[] = tl.events.map((ev) => ({
      timeMs: Math.max(0, ev.expectedMs - 48),
      midi: ev.expectedMidi,
      cents: 0,
      rms: 0.1,
    }));
    const rushRep = evaluateRecordedTake(tl.events, rushed, 100, 'Rush Test');
    expect(rushRep.tendency).toBe('rush');
    expect(rushRep.avgOffsetMs).toBeLessThan(-18);

    // Dragging by +52ms and wrong pitch on half the notes
    const dragged: CapturedOnsetEvent[] = tl.events.map((ev, idx) => ({
      timeMs: ev.expectedMs + 52,
      midi: idx % 2 === 0 ? ev.expectedMidi : ev.expectedMidi + 1,
      cents: 0,
      rms: 0.1,
    }));
    const dragRep = evaluateRecordedTake(tl.events, dragged, 100, 'Drag Test');
    expect(dragRep.tendency).toBe('drag');
    expect(dragRep.pitchScore).toBeLessThan(70);
    expect(dragRep.weakestBar).toBeGreaterThanOrEqual(1);
    expect(dragRep.coach.headline.length).toBeGreaterThan(10);
    expect(dragRep.coach.steps.length).toBeGreaterThanOrEqual(3);
  });

  it('provides 3 calibration exercises, compensates audio latency, filters double-triggers & handles early beat-1 attacks', () => {
    expect(CALIBRATION_EXERCISES.length).toBe(3);
    const cal = CALIBRATION_EXERCISES[0]; // Open strings E-A-D-G-B-e
    const tl = buildExpectedTimeline(cal.beats, cal.bpm, 0, TUNINGS.standard);
    expect(tl.events.length).toBe(8);

    // Simulate +25ms audio interface latency + 1 transient double-trigger + slightly early (-20ms) beat 1!
    const raw: CapturedOnsetEvent[] = [
      { timeMs: 5, midi: tl.events[0].expectedMidi, cents: 0, rms: 0.12 },  // 5 - 25 = -20ms (early beat 1!)
      { timeMs: 32, midi: tl.events[0].expectedMidi, cents: 0, rms: 0.1 },  // 27ms later same MIDI -> filtered glitch!
      ...tl.events.slice(1).map((ev) => ({
        timeMs: ev.expectedMs + 25, // exact after 25ms latency compensation
        midi: ev.expectedMidi,
        cents: 1,
        rms: 0.12,
      })),
    ];

    const settled = settleCapturedOnsets(raw, 25, 65);
    expect(settled.length).toBe(8);
    expect(settled[0].timeMs).toBe(-20);

    const rep = evaluateRecordedTake(tl.events, settled, cal.bpm, cal.title);
    expect(rep.grade).toBe('S');
    expect(rep.pitchScore).toBe(100);
    expect(rep.notes[0].status).toBe('perfect');
    expect(rep.notes[0].offsetMs).toBe(-20);
  });
});

describe('ArtGuitar 2.1 — WebAudio Guitar Looper DSP & WAV Exporter', () => {
  it('trims latency cleanly, applies click-free 5ms edge crossfades, computes peaks & encodes valid 16-bit RIFF WAV', () => {
    const sr = 44100;
    const raw = new Float32Array(sr); // 1 second of 440Hz sine
    for (let i = 0; i < sr; i++) raw[i] = Math.sin((2 * Math.PI * 440 * i) / sr) * 0.6;

    // Trim 25ms latency into exact 22050-sample (0.5s) loop
    const loop = trimAndCrossfadePcm(raw, sr, 25, 22050, 5);
    expect(loop.length).toBe(22050);
    expect(Math.abs(loop[0])).toBeLessThan(0.001); // faded to zero at head
    expect(Math.abs(loop[loop.length - 1])).toBeLessThan(0.001); // faded to zero at tail

    const peaks = computePeaks(loop, 32);
    expect(peaks.length).toBe(32);
    expect(Math.max(...peaks)).toBe(1);

    const wav = mixLayersToWavBytes(
      [
        { samples: loop, volume: 0.9, muted: false },
        { samples: loop, volume: 0.5, muted: true }, // muted layer ignored
      ],
      sr
    );
    // Verify valid RIFF WAVE header + exact 44 + 22050*2 byte payload
    expect(wav.length).toBe(44 + 22050 * 2);
    expect(String.fromCharCode(wav[0], wav[1], wav[2], wav[3])).toBe('RIFF');
    expect(String.fromCharCode(wav[8], wav[9], wav[10], wav[11])).toBe('WAVE');
    expect(String.fromCharCode(wav[36], wav[37], wav[38], wav[39])).toBe('data');
  });
});

describe('ArtGuitar 2.2 — DAW-Grade 5ms PCM Onset Analyzer & Latency Calibration', () => {
  it('pinpoints connected guitar pick attacks with +185ms USB latency within ±10ms and 100% pitch accuracy', () => {
    const sr = 44100;
    const totalSec = 2.6;
    const pcm = new Float32Array(Math.floor(sr * totalSec));

    // Synthesize 4 connected plucked guitar notes (C4, D4, E4, F4) at 0, 500, 1000, 1500ms + 185ms hardware latency!
    const notes = [
      { tMs: 0 + 185, midi: 60 },   // C4
      { tMs: 500 + 185, midi: 62 }, // D4
      { tMs: 1000 + 185, midi: 64 },// E4
      { tMs: 1500 + 185, midi: 65 },// F4
    ];

    for (let idx = 0; idx < notes.length; idx++) {
      const start = Math.round((notes[idx].tMs / 1000) * sr);
      const end = idx + 1 < notes.length ? Math.round((notes[idx + 1].tMs / 1000) * sr) : pcm.length;
      const freq = 440 * Math.pow(2, (notes[idx].midi - 69) / 12);
      for (let i = start; i < end; i++) {
        const dt = (i - start) / sr;
        // Sharp high-frequency pick transient in first 8ms + warm harmonic string body
        const pickBurst = dt < 0.008 ? Math.sin(2 * Math.PI * 1950 * dt) * (1 - dt / 0.008) * 0.45 : 0;
        const body = (Math.sin(2 * Math.PI * freq * dt) * 0.55 + Math.sin(4 * Math.PI * freq * dt) * 0.2) * Math.exp(-dt * 1.8);
        pcm[i] = pickBurst + body;
      }
    }

    const rawOnsets = analyzeRecordedTakePcm(pcm, sr, { gate: 0.015, bufferOriginMs: 0 });
    expect(rawOnsets.length).toBeGreaterThanOrEqual(4);

    // Measure calibration latency on those exact 4 clicks [0, 500, 1000, 1500]
    const cal = measureCalibrationLatencyMs(pcm, sr, [0, 500, 1000, 1500], 0.015, 0);
    expect(cal.ok).toBe(true);
    expect(Math.abs(cal.latencyMs - 185)).toBeLessThanOrEqual(10);

    // Re-evaluate take after subtracting measured latency -> Grade S & 100% pitch!
    const settled = settleCapturedOnsets(rawOnsets, cal.latencyMs, 60);
    const tl = buildExpectedTimeline(
      [
        { dur: '4', tech: '↓', notes: [{ s: 5, f: 15 }] }, // C4 (midi 60)
        { dur: '4', tech: '↑', notes: [{ s: 4, f: 12 }] }, // D4 (midi 62)
        { dur: '4', tech: '↓', notes: [{ s: 4, f: 14 }] }, // E4 (midi 64)
        { dur: '4', tech: '↑', notes: [{ s: 4, f: 15 }] }, // F4 (midi 65)
      ],
      120,
      0,
      TUNINGS.standard
    );
    const rep = evaluateRecordedTake(tl.events, settled, 120, 'PCM 5ms Test');
    expect(rep.pitchScore).toBe(100);
    expect(rep.timingScore).toBeGreaterThanOrEqual(92);
    expect(rep.grade).toBe('S');
    expect(computeGrooveSpreadMs(rep.notes)).toBeLessThanOrEqual(10);
  });
});
