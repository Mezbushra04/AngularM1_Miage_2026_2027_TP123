export interface GuitarString {
  name: string;
  /** Note MIDI de la corde à vide. */
  open: number;
  /** Touche du clavier qui pince cette corde (avec la forme de l'accord choisi). */
  code: string;
}

/** Accordage standard, affiché comme sur une tablature : corde aiguë en haut, grave en bas. */
export const GUITAR_STRINGS: GuitarString[] = [
  { name: 'Mi aigu', open: 64, code: 'KeyH' },
  { name: 'Si', open: 59, code: 'KeyG' },
  { name: 'Sol', open: 55, code: 'KeyF' },
  { name: 'Ré', open: 50, code: 'KeyD' },
  { name: 'La', open: 45, code: 'KeyS' },
  { name: 'Mi grave', open: 40, code: 'KeyA' },
];

/** Cases visibles sur le manche : 0 = corde à vide, puis les frettes 1 à 6. */
export const GUITAR_FRETS = [0, 1, 2, 3, 4, 5, 6];

export interface GuitarChord {
  id: string;
  name: string;
  /** Case jouée sur chaque corde, dans l'ordre de GUITAR_STRINGS ; -1 = corde non jouée. */
  frets: number[];
  /** Touche du clavier qui choisit cet accord. */
  code: string;
}

/** Accords ouverts, écrits de la corde grave à l'aiguë puis retournés pour suivre l'affichage. */
function chord(id: string, name: string, lowToHigh: number[], code: string): GuitarChord {
  return { id, name, frets: [...lowToHigh].reverse(), code };
}

export const GUITAR_CHORDS: GuitarChord[] = [
  chord('Em', 'Mi mineur', [0, 2, 2, 0, 0, 0], 'Digit1'),
  chord('Am', 'La mineur', [-1, 0, 2, 2, 1, 0], 'Digit2'),
  chord('C', 'Do', [-1, 3, 2, 0, 1, 0], 'Digit3'),
  chord('G', 'Sol', [3, 2, 0, 0, 0, 3], 'Digit4'),
  chord('D', 'Ré', [-1, -1, 0, 2, 3, 2], 'Digit5'),
  chord('E', 'Mi', [0, 2, 2, 1, 0, 0], 'Digit6'),
];

/** Note MIDI jouée par une corde à une case donnée. */
export function stringNote(stringIndex: number, fret: number): number {
  return GUITAR_STRINGS[stringIndex].open + fret;
}

/** Cordes jouées par un accord, de la grave à l'aiguë (ou l'inverse pour un coup vers le haut). */
export function chordStrings(chordShape: GuitarChord, direction: 'down' | 'up'): { string: number; fret: number }[] {
  const played = chordShape.frets
    .map((fret, index) => ({ string: index, fret }))
    .filter((item) => item.fret >= 0);
  // L'index 5 est la corde grave : un coup vers le bas la touche en premier.
  return direction === 'down' ? played.reverse() : played;
}
