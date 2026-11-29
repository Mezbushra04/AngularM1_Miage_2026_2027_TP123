import { describe, expect, it } from 'vitest';
import { initials, lessonInfo, LESSON_INSTRUMENTS } from './profile.model';

describe('profile.model', () => {
  it('propose exactement piano, guitare et batterie (pas de trompette)', () => {
    expect(LESSON_INSTRUMENTS.map((i) => i.id)).toEqual(['piano', 'guitar', 'drums']);
    expect(lessonInfo('drums').label).toBe('Batterie');
  });
  it('calcule les initiales', () => {
    expect(initials('Mez Bushra')).toBe('MB');
    expect(initials('léa')).toBe('L');
    expect(initials('   ')).toBe('?');
  });
});
