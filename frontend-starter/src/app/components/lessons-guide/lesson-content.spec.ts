import { describe, expect, it } from 'vitest';
import {
  FIRST_SONG, LESSON_STEPS, OCTAVE_KEYS, OCTAVE_WHITE_COUNT, padsAtStep, ROCK_BEAT, songSchedule, STAFF_NOTES,
} from './lesson-content';

describe('lesson-content', () => {
  it('a des étapes pour piano, guitare et batterie seulement', () => {
    expect(Object.keys(LESSON_STEPS).sort()).toEqual(['drums', 'guitar', 'piano']);
    for (const steps of Object.values(LESSON_STEPS)) expect(steps.length).toBeGreaterThanOrEqual(2);
  });

  it('une octave : 8 touches blanches et 5 noires, de Do à Do', () => {
    expect(OCTAVE_WHITE_COUNT).toBe(8);
    expect(OCTAVE_KEYS.filter((k) => k.black).length).toBe(5);
    expect(OCTAVE_KEYS[0].name).toBe('Do');
    expect(OCTAVE_KEYS[OCTAVE_KEYS.length - 1].midi).toBe(72);
  });

  it('place les touches noires entre les blanches', () => {
    const dieseDo = OCTAVE_KEYS.find((k) => k.midi === 61)!;
    expect(dieseDo.left).toBeGreaterThan(0);
    expect(dieseDo.left).toBeLessThan(1);
  });

  it('la portée contient les 7 notes puis le Do aigu', () => {
    expect(STAFF_NOTES.map((n) => n.name)).toEqual(['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si', 'Do']);
    expect(STAFF_NOTES.map((n) => n.step)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('planifie la mélodie selon le tempo', () => {
    const plan = songSchedule([{ midi: 60, beats: 1 }, { midi: 62, beats: 2 }], 60);
    expect(plan).toEqual([{ midi: 60, at: 0, length: 1000 }, { midi: 62, at: 1000, length: 2000 }]);
    expect(songSchedule(FIRST_SONG, 120).length).toBe(FIRST_SONG.length);
  });

  it('le rythme rock : charleston partout, grosse caisse sur 1 et 3, caisse claire sur 2 et 4', () => {
    expect(ROCK_BEAT.find((r) => r.pad === 'hihat')!.steps.every(Boolean)).toBe(true);
    expect(padsAtStep(0).sort()).toEqual(['hihat', 'kick']);
    expect(padsAtStep(2).sort()).toEqual(['hihat', 'snare']);
    expect(padsAtStep(4).sort()).toEqual(['hihat', 'kick']);
    expect(padsAtStep(1)).toEqual(['hihat']);
    expect(padsAtStep(8)).toEqual(padsAtStep(0));
  });
});
