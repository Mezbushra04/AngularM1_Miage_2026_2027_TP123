/** Part du spectre utilisée : les hautes fréquences sont presque vides en musique. */
const USABLE_SPECTRUM = 0.6;

/**
 * Regroupe les données de fréquence (0-255) de l'analyseur en `count` barres
 * dont la hauteur va de 0 à 1.
 */
export function computeBars(data: ArrayLike<number>, count: number): number[] {
  const usable = Math.max(1, Math.floor(data.length * USABLE_SPECTRUM));
  const perBar = Math.max(1, Math.floor(usable / count));

  return Array.from({ length: count }, (_, i) => {
    let sum = 0;
    let n = 0;
    for (let j = i * perBar; j < (i + 1) * perBar && j < data.length; j++) {
      sum += data[j];
      n++;
    }
    return n === 0 ? 0 : sum / n / 255;
  });
}

/** Niveau sonore moyen (0 à 1), utilisé pour faire « battre » les éléments de la page. */
export function averageLevel(data: ArrayLike<number>): number {
  const usable = Math.max(1, Math.floor(data.length * USABLE_SPECTRUM));
  let sum = 0;
  for (let i = 0; i < usable && i < data.length; i++) sum += data[i];
  return sum / usable / 255;
}

/**
 * Valeur de l'enveloppe à la position `x` (0 à 1) : interpolation linéaire
 * entre les hauteurs des barres. Sert à donner aux rubans une amplitude qui
 * suit le spectre sonore (graves à gauche, aigus à droite).
 */
export function envelopeAt(heights: ArrayLike<number>, x: number): number {
  if (heights.length === 0) return 0;
  const clamped = Math.min(1, Math.max(0, x));
  const position = clamped * (heights.length - 1);
  const left = Math.floor(position);
  const right = Math.min(heights.length - 1, left + 1);
  const fraction = position - left;
  return heights[left] * (1 - fraction) + heights[right] * fraction;
}
