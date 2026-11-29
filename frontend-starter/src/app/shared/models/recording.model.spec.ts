import { describe, expect, it } from 'vitest';
import { formatDuration, recordingTitle } from './recording.model';

describe('recording.model', () => {
  it('formatDuration affiche minutes:secondes', () => {
    expect(formatDuration(75)).toBe('1:15');
    expect(formatDuration(5)).toBe('0:05');
    expect(formatDuration(600)).toBe('10:00');
  });

  it('formatDuration gère une durée absente ou négative', () => {
    expect(formatDuration(null)).toBe('0:00');
    expect(formatDuration(undefined)).toBe('0:00');
    expect(formatDuration(-4)).toBe('0:00');
    expect(formatDuration(59.9)).toBe('0:59');
  });

  it('recordingTitle donne la date et l\'heure', () => {
    expect(recordingTitle(new Date(2026, 10, 27, 9, 5))).toBe('Jam du 27/11 à 09:05');
  });

  it('recordingTitle ajoute le partenaire du jam', () => {
    expect(recordingTitle(new Date(2026, 10, 27, 11, 49), 'Léa')).toBe('Jam du 27/11 à 11:49 avec Léa');
  });
});
