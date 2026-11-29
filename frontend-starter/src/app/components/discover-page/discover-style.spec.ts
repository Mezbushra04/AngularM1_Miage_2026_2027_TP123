import { describe, expect, it } from 'vitest';
import { coverGradient, shortCount, styleLook } from './discover-style';

describe('discover-style', () => {
  it('donne un look par style, sans tenir compte de la casse', () => {
    expect(styleLook('Rock').emoji).toBe('🤘');
    expect(styleLook(' blues ').emoji).toBe('🎸');
  });
  it('a un look par défaut pour un style inconnu ou vide', () => {
    expect(styleLook('Zouk').emoji).toBe('🎵');
    expect(styleLook('').emoji).toBe('🎵');
    expect(styleLook(undefined).emoji).toBe('🎵');
  });
  it('construit un dégradé CSS', () => {
    expect(coverGradient('Jazz')).toMatch(/^linear-gradient\(135deg, #[0-9a-f]{6}, #[0-9a-f]{6}\)$/);
  });
  it('raccourcit les compteurs', () => {
    expect(shortCount(0)).toBe('0');
    expect(shortCount(undefined)).toBe('0');
    expect(shortCount(999)).toBe('999');
    expect(shortCount(1000)).toBe('1 k');
    expect(shortCount(1250)).toBe('1,2 k');
  });
});
