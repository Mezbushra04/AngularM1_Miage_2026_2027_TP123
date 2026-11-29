/** Couleur et emoji d'une carte de piste selon son style : donne de l'identité à la grille. */
export interface StyleLook {
  emoji: string;
  from: string;
  to: string;
}

const LOOKS: Record<string, StyleLook> = {
  blues: { emoji: '🎸', from: '#1e3a8a', to: '#3b82f6' },
  rock: { emoji: '🤘', from: '#7f1d1d', to: '#ef4444' },
  jazz: { emoji: '🎷', from: '#78350f', to: '#f59e0b' },
  funk: { emoji: '🕺', from: '#831843', to: '#ec4899' },
  metal: { emoji: '⚡', from: '#111827', to: '#6b7280' },
  pop: { emoji: '🎤', from: '#6d28d9', to: '#f472b6' },
  reggae: { emoji: '🌴', from: '#14532d', to: '#eab308' },
  country: { emoji: '🤠', from: '#7c2d12', to: '#fb923c' },
};

const DEFAULT_LOOK: StyleLook = { emoji: '🎵', from: '#4c1d95', to: '#8b5cf6' };

export function styleLook(style: string | undefined | null): StyleLook {
  return LOOKS[(style ?? '').trim().toLowerCase()] ?? DEFAULT_LOOK;
}

export function coverGradient(style: string | undefined | null): string {
  const look = styleLook(style);
  return `linear-gradient(135deg, ${look.from}, ${look.to})`;
}

/** 1 → « 1 », 1250 → « 1,2 k » : compteurs courts pour les cartes. */
export function shortCount(n: number | undefined | null): string {
  const value = n ?? 0;
  if (value < 1000) return String(value);
  return `${(Math.floor(value / 100) / 10).toString().replace('.', ',')} k`;
}
