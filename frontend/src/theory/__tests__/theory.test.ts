import { describe, expect, it } from 'vitest';
import {
  TUNINGS,
  CHORD_QUALITIES,
  analyzeProgression,
  buildArpeggioMix,
  buildArpeggioStudyBeats,
  buildFretboardShape,
  buildModalInterchangeMatrix,
  computeModalDelta,
  generateChordVoicings,
  getCompatibleChordsForScale,
  getCompatibleScalesForChord,
  getScale,
  identifyChordFromPitchClasses,
  mod12,
  realizeModalPreset,
  MODAL_PROGRESSION_PRESETS,
  spellScale,
  type PitchClass,
} from '../index';

describe('Enharmonic Spelling & Scales', () => {
  it('spells F Major with Bb (never A#)', () => {
    const sp = spellScale(5, 'major');
    expect(sp.notes.map((n) => n.name)).toEqual(['F', 'G', 'A', 'Bb', 'C', 'D', 'E']);
  });

  it('spells Eb Major with exact flats', () => {
    const sp = spellScale(3, 'major');
    expect(sp.notes.map((n) => n.name)).toEqual(['Eb', 'F', 'G', 'Ab', 'Bb', 'C', 'D']);
  });

  it('spells A Harmonic Minor with G# leading tone', () => {
    const sp = spellScale(9, 'harmonic_min');
    expect(sp.notes.map((n) => n.name)).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G#']);
  });

  it('spells C Phrygian Dominant with Db, E, Ab, Bb', () => {
    const sp = spellScale(0, 'phrygian_dom');
    expect(sp.notes.map((n) => n.name)).toEqual(['C', 'Db', 'E', 'F', 'G', 'Ab', 'Bb']);
  });

  it('spells F# Major with E# (1 letter per degree)', () => {
    const sp = spellScale(6, 'major');
    expect(sp.notes.map((n) => n.name)).toEqual(['F#', 'G#', 'A#', 'B', 'C#', 'D#', 'E#']);
  });
});

describe('Algorithmic Fretboard Shapes (All Keys, Modes & Tunings)', () => {
  it('generates strictly 3 notes per string in 3-NPS across all 7 positions and multiple keys/modes', () => {
    const keys: PitchClass[] = [0, 2, 5, 6, 9, 10];
    const modeIds = ['major', 'dorian', 'lydian', 'harmonic_min', 'melodic_min', 'phrygian_dom'];
    const std = TUNINGS.standard;

    for (const rootPc of keys) {
      for (const modeId of modeIds) {
        const scale = getScale(modeId);
        for (let pos = 0; pos < 7; pos++) {
          const shape = buildFretboardShape({
            rootPc,
            degrees: scale.degrees,
            tuning: std,
            system: '3nps',
            positionIndex: pos,
          });
          expect(shape.notes.length).toBe(18); // 6 strings × 3 notes
          for (let s = 0; s < 6; s++) {
            const onStr = shape.notes.filter((n) => n.s === s);
            expect(onStr.length).toBe(3);
            for (const n of onStr) {
              expect(n.f).toBeGreaterThanOrEqual(0);
              expect(n.f).toBeLessThanOrEqual(24);
            }
          }
        }
      }
    }
  });

  it('transposes CAGED shapes dynamically across all 12 keys (no hardcoded C-major windows)', () => {
    const scale = getScale('major');
    const cShapeE = buildFretboardShape({
      rootPc: 0,
      degrees: scale.degrees,
      tuning: TUNINGS.standard,
      system: 'caged',
      positionIndex: 3, // Forma E
    });
    const aShapeE = buildFretboardShape({
      rootPc: 9,
      degrees: scale.degrees,
      tuning: TUNINGS.standard,
      system: 'caged',
      positionIndex: 3, // Forma E
    });

    // In C Major, Forma E anchors around fret 8; in A Major, Forma E anchors around fret 5!
    expect(cShapeE.windowBounds[0]).toBe(7);
    expect(aShapeE.windowBounds[0]).toBe(4);
    expect(cShapeE.notes.some((n) => n.s === 5 && n.f === 8 && n.pc === 0)).toBe(true);
    expect(aShapeE.notes.some((n) => n.s === 5 && n.f === 5 && n.pc === 9)).toBe(true);

    // Every CAGED shape in every key must contain the root note
    for (let r = 0; r < 12; r++) {
      for (let pos = 0; pos < 5; pos++) {
        const sh = buildFretboardShape({
          rootPc: r as PitchClass,
          degrees: scale.degrees,
          tuning: TUNINGS.standard,
          system: 'caged',
          positionIndex: pos,
        });
        expect(sh.notes.some((n) => n.pc === r)).toBe(true);
      }
    }
  });

  it('handles alternate tunings (Drop D and Eb Standard) without negative frets', () => {
    const scale = getScale('minor');
    for (const tid of ['drop_d', 'eb_std', 'dadgad'] as const) {
      const sh = buildFretboardShape({
        rootPc: 2,
        degrees: scale.degrees,
        tuning: TUNINGS[tid],
        system: '3nps',
        positionIndex: 0,
      });
      expect(sh.notes.length).toBeGreaterThan(0);
      expect(sh.notes.every((n) => n.f >= 0 && n.f <= 24)).toBe(true);
    }
  });

  it('generates iconic Sweep 3-String and Sweep 5-String arpeggio shapes in A Minor', () => {
    const am = CHORD_QUALITIES.m;
    const sweep3 = buildFretboardShape({
      rootPc: 9,
      degrees: am.degrees,
      tuning: TUNINGS.standard,
      system: 'sweep3',
      positionIndex: 2, // strings 3-2-1, 2nd inv (E on G str fret 9)
      isArpeggio: true,
    });
    expect(sweep3.notes.map((n) => `${n.s + 1}:${n.f}`)).toEqual(['3:9', '2:10', '1:8', '1:12']);

    const sweep5 = buildFretboardShape({
      rootPc: 9,
      degrees: am.degrees,
      tuning: TUNINGS.standard,
      system: 'sweep5',
      positionIndex: 0,
      isArpeggio: true,
    });
    expect(sweep5.notes.map((n) => `${n.s + 1}:${n.f}`)).toEqual([
      '5:12',
      '5:15',
      '4:14',
      '3:14',
      '2:13',
      '1:12',
      '1:17',
    ]);
  });
});

describe('Dynamic Harmony Engine (Scale -> Chords & Chord -> Scales)', () => {
  it('computes exact harmonic field for C Major, A Dorian, C Lydian, A Harmonic Minor, C Melodic Minor', () => {
    const cMaj = getCompatibleChordsForScale(0, 'major');
    expect(cMaj.chords.map((c) => c.tetradSymbol)).toEqual([
      'Cmaj7', 'Dm7', 'Em7', 'Fmaj7', 'G7', 'Am7', 'Bm7b5',
    ]);

    const aDor = getCompatibleChordsForScale(9, 'dorian');
    expect(aDor.chords.map((c) => c.tetradSymbol)).toEqual([
      'Am7', 'Bm7', 'Cmaj7', 'D7', 'Em7', 'F#m7b5', 'Gmaj7',
    ]);
    // IV7 (D7) contains F# (6M) so it MUST be flagged as characteristic modal chord!
    expect(aDor.chords[3].isCharacteristic).toBe(true);

    const cLyd = getCompatibleChordsForScale(0, 'lydian');
    expect(cLyd.chords.map((c) => c.tetradSymbol)).toEqual([
      'Cmaj7', 'D7', 'Em7', 'F#m7b5', 'Gmaj7', 'Am7', 'Bm7',
    ]);
    expect(cLyd.chords[1].isCharacteristic).toBe(true);

    const aHarm = getCompatibleChordsForScale(9, 'harmonic_min');
    expect(aHarm.chords.map((c) => c.tetradSymbol)).toEqual([
      'Am(maj7)', 'Bm7b5', 'Cmaj7#5', 'Dm7', 'E7', 'Fmaj7', 'G#°7',
    ]);

    const cMel = getCompatibleChordsForScale(0, 'melodic_min');
    expect(cMel.chords.map((c) => c.tetradSymbol)).toEqual([
      'Cm(maj7)', 'Dm7', 'Ebmaj7#5', 'F7', 'G7', 'Am7b5', 'Bm7b5',
    ]);
  });

  it('finds compatible scales for chords (Chord-Scale Theory)', () => {
    const forDom7 = getCompatibleScalesForChord(7, '7');
    const ids = forDom7.map((m) => m.scale.id);
    expect(ids).toContain('mixolydian');
    expect(ids).toContain('lydian_dom');
    expect(ids).toContain('phrygian_dom');
    expect(ids).toContain('bebop_dom');
  });

  it('identifies reverse chords accurately', () => {
    const res = identifyChordFromPitchClasses([0, 4, 7, 11]);
    expect(res.some((r) => r.startsWith('Cmaj7'))).toBe(true);
  });

  it('generates playable CAGED, Triad, Shell and Drop 2 voicings with fret span <= 5', () => {
    const voicings = generateChordVoicings(0, 'Maj7', TUNINGS.standard);
    expect(voicings.some((v) => v.family === 'caged')).toBe(true);
    expect(voicings.some((v) => v.family === 'triad')).toBe(true);
    expect(voicings.some((v) => v.family === 'shell')).toBe(true);
    expect(voicings.some((v) => v.family === 'drop2')).toBe(true);

    const cMaj7Set = new Set([0, 4, 7, 11]);
    for (const v of voicings) {
      expect(v.maxFret - v.minFret).toBeLessThanOrEqual(5);
      for (const m of v.midis) {
        expect(cMaj7Set.has(mod12(m))).toBe(true);
      }
    }
  });
});

describe('Solo & Mixed Arpeggios Across Shapes & Modes', () => {
  it('computes exact Pivot Tones and Half-Step Voice Leading for Dm7 -> G7 inside CAGED Forma E', () => {
    const mix = buildArpeggioMix({
      mode: 'mix',
      slots: [
        { id: 'A', rootPc: 2, quality: 'm7', enabled: true, color: '#f59e0b' },
        { id: 'B', rootPc: 7, quality: '7', enabled: true, color: '#38bdf8' },
      ],
      parentRootPc: 0,
      parentScaleId: 'major',
      showParentScale: true,
      shapeSystem: 'caged',
      shapePos: 3, // Forma E
      tuning: TUNINGS.standard,
    });

    // Dm7 (D F A C) ∩ G7 (G B D F) = {D, F}
    expect(new Set(mix.pivotNoteNames)).toEqual(new Set(['D', 'F']));
    // Half-step voice-leading: C (b7 of Dm7) -> B (3M of G7) = -1 semitone!
    expect(
      mix.voiceLeadingLinks.some((l) => l.fromNote === 'C' && l.toNote === 'B' && l.semitones === -1)
    ).toBe(true);

    const study = buildArpeggioStudyBeats(mix);
    expect(study.beats.length).toBeGreaterThan(4);
    expect(study.beats.every((b) => b.notes[0].s >= 1 && b.notes[0].s <= 6)).toBe(true);
  });

  it('updates diatonic shortcuts dynamically when parent mode switches to A Dorian', () => {
    const mix = buildArpeggioMix({
      mode: 'solo',
      slots: [{ id: 'A', rootPc: 9, quality: 'm7', enabled: true, color: '#f59e0b' }],
      parentRootPc: 9,
      parentScaleId: 'dorian',
      showParentScale: true,
      shapeSystem: '3nps',
      shapePos: 0,
      tuning: TUNINGS.standard,
    });
    expect(mix.diatonicShortcuts.map((c) => c.tetradSymbol)).toContain('D7');
    expect(mix.diatonicShortcuts.map((c) => c.tetradSymbol)).toContain('F#m7b5');
  });
});

describe('Modal Interchange (Empréstimo Modal) & Progression Analysis', () => {
  it('builds the Parallel Modes Matrix for C Major with iv, bVI, bVII, II7, bII', () => {
    const matrix = buildModalInterchangeMatrix(0, 'major');
    const aeolian = matrix.find((r) => r.modeId === 'minor')!;
    const lydian = matrix.find((r) => r.modeId === 'lydian')!;
    const phrygian = matrix.find((r) => r.modeId === 'phrygian')!;

    expect(aeolian.chords[3].tetradSymbol).toBe('Fm7');
    expect(aeolian.chords[3].isDiatonicToHome).toBe(false);
    expect(aeolian.chords[5].tetradSymbol).toBe('Abmaj7');
    expect(aeolian.chords[6].tetradSymbol).toBe('Bb7');
    expect(lydian.chords[1].tetradSymbol).toBe('D7');
    expect(phrygian.chords[1].tetradSymbol).toBe('Dbmaj7');
  });

  it('computes exact Modal Delta between C Major and C Aeolian', () => {
    const delta = computeModalDelta(0, 'major', 'minor');
    expect(delta.addedPcs).toEqual([3, 8, 10]); // Eb, Ab, Bb
    expect(delta.removedPcs).toEqual([4, 9, 11]); // E, A, B
  });

  it('realizes all built-in Modal Interchange progression presets cleanly', () => {
    for (const preset of MODAL_PROGRESSION_PRESETS) {
      const steps = realizeModalPreset(0, preset);
      expect(steps.length).toBe(4);
      expect(steps.every((s) => s.midis.length >= 3)).toBe(true);
    }
  });

  it('detects borrowed chords and SubV7 in real progressions', () => {
    const prog1 = analyzeProgression('C G Am Fm');
    expect(prog1).not.toBeNull();
    expect(prog1!.keyRootPc).toBe(0);
    expect(prog1!.chords[3].status).toBe('borrowed');
    expect(prog1!.chords[3].roman).toBe('iv');

    const prog2 = analyzeProgression('Dm7 Db7 Cmaj7');
    expect(prog2).not.toBeNull();
    expect(prog2!.keyRootPc).toBe(0);
    expect(prog2!.chords[1].status).toBe('sub_v');
  });
});
