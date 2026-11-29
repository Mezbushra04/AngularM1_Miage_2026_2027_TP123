/** Une touche du piano : note MIDI, touche physique du clavier, noire ou blanche. */
export interface PianoKey {
  midi: number;
  name: string;
  /** Position physique de la touche (event.code), indépendante de la disposition AZERTY/QWERTY. */
  code: string;
  black: boolean;
  /** Pour une touche noire : index de la touche blanche juste à sa gauche. */
  afterWhite?: number;
}

const NOTE_NAMES = ['Do', 'Do♯', 'Ré', 'Ré♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];

/** Fréquence en Hz d'une note MIDI (La4 = 69 = 440 Hz). */
export function noteFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Nom français d'une note MIDI, avec son octave : 60 → « Do4 ». */
export function noteName(midi: number): string {
  return `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

const WHITE: [number, string][] = [
  [60, 'KeyA'], [62, 'KeyS'], [64, 'KeyD'], [65, 'KeyF'], [67, 'KeyG'], [69, 'KeyH'],
  [71, 'KeyJ'], [72, 'KeyK'], [74, 'KeyL'], [76, 'Semicolon'], [77, 'Quote'],
];

const BLACK: [number, string, number][] = [
  [61, 'KeyW', 0], [63, 'KeyE', 1], [66, 'KeyT', 3], [68, 'KeyY', 4],
  [70, 'KeyU', 5], [73, 'KeyO', 7], [75, 'KeyP', 8],
];

/** Du Do4 au Fa5 : 11 touches blanches et 7 touches noires. */
export const WHITE_KEYS: PianoKey[] = WHITE.map(([midi, code]) => ({
  midi, code, name: noteName(midi), black: false,
}));

export const BLACK_KEYS: PianoKey[] = BLACK.map(([midi, code, afterWhite]) => ({
  midi, code, name: noteName(midi), black: true, afterWhite,
}));

export const ALL_KEYS: PianoKey[] = [...WHITE_KEYS, ...BLACK_KEYS];

/** Étiquette de secours (disposition QWERTY) quand le navigateur ne donne pas la vraie. */
export function fallbackLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code === 'Semicolon') return ';';
  if (code === 'Quote') return "'";
  return code;
}
