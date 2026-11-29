import { describe, expect, it } from 'vitest';
import { noteName } from './piano-keys';
import { chordStrings, GUITAR_CHORDS, GUITAR_FRETS, GUITAR_STRINGS, stringNote } from './guitar-strings';

describe('guitar-strings', () => {
  it('accordage standard Mi La Ré Sol Si Mi, affiché de l\'aigu au grave', () => {
    expect(GUITAR_STRINGS.map((s) => noteName(s.open))).toEqual(['Mi4', 'Si3', 'Sol3', 'Ré3', 'La2', 'Mi2']);
  });

  it('chaque corde a sa propre touche de clavier', () => {
    expect(new Set(GUITAR_STRINGS.map((s) => s.code)).size).toBe(6);
  });

  it('stringNote ajoute une demi-note par case', () => {
    expect(stringNote(5, 0)).toBe(40); // Mi grave à vide
    expect(stringNote(5, 5)).toBe(45); // case 5 = La
    expect(noteName(stringNote(0, 3))).toBe('Sol4');
  });

  it('le manche montre la corde à vide et six frettes', () => {
    expect(GUITAR_FRETS).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('les accords ont une case par corde, dans l\'ordre d\'affichage', () => {
    expect(GUITAR_CHORDS.every((c) => c.frets.length === 6)).toBe(true);
    // Mi mineur : Mi grave à vide, La et Ré à la case 2, le reste à vide (affiché aigu → grave).
    const em = GUITAR_CHORDS.find((c) => c.id === 'Em')!;
    expect(em.frets).toEqual([0, 0, 0, 2, 2, 0]);
    // La mineur : la corde de Mi grave n'est pas jouée.
    const am = GUITAR_CHORDS.find((c) => c.id === 'Am')!;
    expect(am.frets[5]).toBe(-1);
  });

  it('un accord sonne juste : Mi mineur = Mi Si Mi Sol Si Mi', () => {
    const em = GUITAR_CHORDS.find((c) => c.id === 'Em')!;
    const names = chordStrings(em, 'down').map((s) => noteName(stringNote(s.string, s.fret)));
    expect(names).toEqual(['Mi2', 'Si2', 'Mi3', 'Sol3', 'Si3', 'Mi4']);
  });

  it('un coup vers le bas commence par la corde grave, vers le haut par l\'aiguë', () => {
    const c = GUITAR_CHORDS.find((x) => x.id === 'G')!;
    expect(chordStrings(c, 'down')[0].string).toBe(5);
    expect(chordStrings(c, 'up')[0].string).toBe(0);
  });

  it('les cordes non jouées sont ignorées', () => {
    const d = GUITAR_CHORDS.find((x) => x.id === 'D')!;
    expect(chordStrings(d, 'down').length).toBe(4);
  });

  it('les accords ont une touche chacun, sans doublon avec les cordes', () => {
    const codes = [...GUITAR_CHORDS.map((c) => c.code), ...GUITAR_STRINGS.map((s) => s.code)];
    expect(new Set(codes).size).toBe(codes.length);
  });
});
