export type InstrumentId = 'piano' | 'drums' | 'guitar';

/** Instruments à notes (numéro MIDI) ; la batterie, elle, a ses propres pads. */
export type MelodicInstrument = 'piano' | 'guitar';

export interface InstrumentInfo {
  id: InstrumentId;
  label: string;
  emoji: string;
}

export const INSTRUMENTS: InstrumentInfo[] = [
  { id: 'piano', label: 'Piano', emoji: '🎹' },
  { id: 'guitar', label: 'Guitare', emoji: '🎸' },
  { id: 'drums', label: 'Batterie', emoji: '🥁' },
];

export function isInstrumentId(value: unknown): value is InstrumentId {
  return INSTRUMENTS.some((instrument) => instrument.id === value);
}

export function isMelodic(id: unknown): id is MelodicInstrument {
  return id === 'piano' || id === 'guitar';
}

export function instrumentInfo(id: InstrumentId): InstrumentInfo {
  return INSTRUMENTS.find((instrument) => instrument.id === id) ?? INSTRUMENTS[0];
}
