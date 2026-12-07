import { describe, it, expect } from 'vitest';
import { answerOfflineTheoryQuestion } from '../offlineTheoryQA';
import {
  formatNashvilleNumber,
  computeVoiceLeadingHint,
} from '../../features/fretboard/ChordProgressionTrainer';

describe('Offline Theory Q&A Assistant ("Pergunte à Teoria") + Nashville & Voice Leading', () => {
  it('answers b3rds cycle question on Am7 with full deep-link action', () => {
    const res = answerOfflineTheoryQuestion('como usar ciclo em b3rds sobre Am7?');
    expect(res).not.toBeNull();
    expect(res!.title).toContain('Am7');
    expect(res!.title).toContain('Cm7');
    expect(res!.actions[0].subTab).toBe('arpeggios');
    expect(res!.actions[0].cycleMovement).toBe('minor_thirds');
    expect(res!.actions[0].cycleStep).toBe(3);
    expect(res!.actions[0].rootPc).toBe(9);
  });

  it('answers harmonic field question for F# minor', () => {
    const res = answerOfflineTheoryQuestion('quais acordes do campo harmônico de F# menor?');
    expect(res).not.toBeNull();
    expect(res!.title).toContain('F#');
    expect(res!.bullets.length).toBeGreaterThanOrEqual(7);
    expect(res!.actions[0].rootPc).toBe(6);
    expect(res!.actions[0].scaleId).toBe('minor');
  });

  it('answers modal interchange and tritone substitution questions', () => {
    const mi = answerOfflineTheoryQuestion('o que é empréstimo modal em E?');
    expect(mi).not.toBeNull();
    expect(mi!.actions[0].subTab).toBe('modal');
    expect(mi!.actions[0].rootPc).toBe(4);

    const sub = answerOfflineTheoryQuestion('qual o substituto trítono de G7?');
    expect(sub).not.toBeNull();
    expect(sub!.title).toContain('Db7');
    expect(sub!.actions[0].rootPc).toBe(1);
  });

  it('computes Nashville numbers and minimum semitone Voice Leading cleanly', () => {
    expect(formatNashvilleNumber(0, 0, 'Maj7')).toBe('1Δ');
    expect(formatNashvilleNumber(2, 0, 'm7')).toBe('2m7');
    expect(formatNashvilleNumber(7, 0, '7')).toBe('57');
    expect(formatNashvilleNumber(10, 0, 'Maj')).toBe('b7');

    // G7 (B=11, F=5) -> CMaj7 (E=4, B=11): B=B (0st common tone!) or F->E (-1st)
    const vl = computeVoiceLeadingHint(
      { id: '1', rootPc: 7, quality: '7', roman: 'V7' },
      { id: '2', rootPc: 0, quality: 'Maj7', roman: 'IMaj7' }
    );
    expect(vl).toContain('B = B');
  });
});
