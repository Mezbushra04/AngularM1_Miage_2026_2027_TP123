import { DrumPadId } from '../../shared/audio/drum-pads';
import { LessonInstrument } from '../../shared/models/profile.model';

/** Contenu des cours « Apprendre » : données pures, faciles à tester. */

export interface LessonStep {
  id: string;
  title: string;
}

export const LESSON_STEPS: Record<LessonInstrument, LessonStep[]> = {
  piano: [
    { id: 'staff', title: '1. La portée et la clé de sol' },
    { id: 'keys', title: '2. Les touches du clavier' },
    { id: 'song', title: '3. Votre première mélodie' },
  ],
  guitar: [
    { id: 'strings', title: '1. Les 6 cordes' },
    { id: 'frets', title: '2. Le manche et les cases' },
    { id: 'chord', title: '3. Votre premier accord' },
  ],
  drums: [
    { id: 'kit', title: '1. Les éléments du kit' },
    { id: 'beat', title: '2. Le rythme de base' },
  ],
};

/** Une octave de clavier : de Do (60) au Do suivant. */
export interface OctaveKey {
  midi: number;
  name: string;
  black: boolean;
  /** Position de gauche, en nombre de touches blanches. */
  left: number;
}

const OCTAVE: [number, string, boolean][] = [
  [60, 'Do', false], [61, 'Do♯', true], [62, 'Ré', false], [63, 'Ré♯', true], [64, 'Mi', false],
  [65, 'Fa', false], [66, 'Fa♯', true], [67, 'Sol', false], [68, 'Sol♯', true], [69, 'La', false],
  [70, 'La♯', true], [71, 'Si', false], [72, 'Do', false],
];

export const OCTAVE_KEYS: OctaveKey[] = (() => {
  let white = 0;
  return OCTAVE.map(([midi, name, black]) => {
    const key = { midi, name, black, left: black ? white - 0.3 : white };
    if (!black) white++;
    return key;
  });
})();
export const OCTAVE_WHITE_COUNT = OCTAVE_KEYS.filter((k) => !k.black).length;

/** Notes de la gamme sur la portée en clé de sol : Do central (sous la portée) jusqu'au Do aigu. */
export interface StaffNote {
  name: string;
  midi: number;
  /** 0 = Do central sur sa ligne supplémentaire, +1 par demi-case (une ligne ou un interligne). */
  step: number;
}
export const STAFF_NOTES: StaffNote[] = [
  { name: 'Do', midi: 60, step: 0 },
  { name: 'Ré', midi: 62, step: 1 },
  { name: 'Mi', midi: 64, step: 2 },
  { name: 'Fa', midi: 65, step: 3 },
  { name: 'Sol', midi: 67, step: 4 },
  { name: 'La', midi: 69, step: 5 },
  { name: 'Si', midi: 71, step: 6 },
  { name: 'Do', midi: 72, step: 7 },
];

/** « Au clair de la lune » : note MIDI et durée en temps. */
export const FIRST_SONG: { midi: number; beats: number }[] = [
  { midi: 60, beats: 1 }, { midi: 60, beats: 1 }, { midi: 60, beats: 1 }, { midi: 62, beats: 1 },
  { midi: 64, beats: 2 }, { midi: 62, beats: 2 },
  { midi: 60, beats: 1 }, { midi: 64, beats: 1 }, { midi: 62, beats: 1 }, { midi: 62, beats: 1 },
  { midi: 60, beats: 3 },
];

/** Rythme rock de base sur 8 croches (1 et 2 et 3 et 4 et). */
export interface BeatRow {
  pad: DrumPadId;
  label: string;
  steps: boolean[];
}
export const ROCK_BEAT: BeatRow[] = [
  { pad: 'hihat', label: 'Charleston', steps: [true, true, true, true, true, true, true, true] },
  { pad: 'snare', label: 'Caisse claire', steps: [false, false, true, false, false, false, true, false] },
  { pad: 'kick', label: 'Grosse caisse', steps: [true, false, false, false, true, false, false, false] },
];
export const BEAT_COUNTS = ['1', '&', '2', '&', '3', '&', '4', '&'];

/** Planifie une mélodie : retourne, pour chaque note, son instant de départ en ms. */
export function songSchedule(song: { midi: number; beats: number }[], bpm: number): { midi: number; at: number; length: number }[] {
  const beatMs = 60_000 / bpm;
  let at = 0;
  return song.map((n) => {
    const item = { midi: n.midi, at: Math.round(at), length: Math.round(n.beats * beatMs) };
    at += n.beats * beatMs;
    return item;
  });
}

/** Pads à jouer à un temps donné (0 à 7) du rythme de base. */
export function padsAtStep(step: number): DrumPadId[] {
  return ROCK_BEAT.filter((row) => row.steps[step % 8]).map((row) => row.pad);
}
