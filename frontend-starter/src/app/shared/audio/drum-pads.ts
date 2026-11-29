export type DrumPadId = 'kick' | 'snare' | 'hihat' | 'openhat' | 'tom1' | 'tom2' | 'tom3' | 'crash';

export interface DrumPad {
  id: DrumPadId;
  name: string;
  /** Touche physique du clavier (indépendante de AZERTY/QWERTY). */
  code: string;
}

/** Huit pads sur la rangée du milieu du clavier, comme les touches blanches du piano. */
export const DRUM_PADS: DrumPad[] = [
  { id: 'kick', name: 'Grosse caisse', code: 'KeyA' },
  { id: 'snare', name: 'Caisse claire', code: 'KeyS' },
  { id: 'hihat', name: 'Charleston fermé', code: 'KeyD' },
  { id: 'openhat', name: 'Charleston ouvert', code: 'KeyF' },
  { id: 'tom1', name: 'Tom aigu', code: 'KeyJ' },
  { id: 'tom2', name: 'Tom médium', code: 'KeyK' },
  { id: 'tom3', name: 'Tom grave', code: 'KeyL' },
  { id: 'crash', name: 'Cymbale', code: 'Semicolon' },
];

export function isDrumPadId(value: unknown): value is DrumPadId {
  return DRUM_PADS.some((pad) => pad.id === value);
}

export type DrumKind = 'kick' | 'drum' | 'cymbal';

/** Position de chaque élément sur le dessin du kit (repère 680 × 340). */
export interface DrumShape {
  kind: DrumKind;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** Nom court écrit sur le dessin. */
  short: string;
  /** Écrit le nom au-dessus de l'élément (charleston ouvert, pour ne pas être caché par le fermé). */
  nameAbove?: boolean;
}

export const DRUM_KIT: Record<DrumPadId, DrumShape> = {
  kick: { kind: 'kick', cx: 330, cy: 245, rx: 84, ry: 84, short: 'Grosse caisse' },
  snare: { kind: 'drum', cx: 175, cy: 215, rx: 70, ry: 24, short: 'Caisse claire' },
  tom1: { kind: 'drum', cx: 255, cy: 120, rx: 56, ry: 20, short: 'Tom aigu' },
  tom2: { kind: 'drum', cx: 400, cy: 120, rx: 56, ry: 20, short: 'Tom médium' },
  tom3: { kind: 'drum', cx: 575, cy: 215, rx: 72, ry: 24, short: 'Tom grave' },
  openhat: { kind: 'cymbal', cx: 58, cy: 118, rx: 52, ry: 13, short: 'Charl. ouvert', nameAbove: true },
  hihat: { kind: 'cymbal', cx: 58, cy: 146, rx: 52, ry: 13, short: 'Charl. fermé' },
  crash: { kind: 'cymbal', cx: 130, cy: 46, rx: 80, ry: 15, short: 'Cymbale' },
};

/** Ordre de dessin : le fond d'abord, les cymbales en dernier pour qu'elles passent devant. */
export const DRUM_DRAW_ORDER: DrumPadId[] = ['kick', 'snare', 'tom1', 'tom2', 'tom3', 'openhat', 'hihat', 'crash'];
