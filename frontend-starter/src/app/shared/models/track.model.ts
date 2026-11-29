/** Visibilité d'une piste : privée (propriétaire seul) ou publique (tout le monde). */
export type Visibility = 'public' | 'private';

/** Métadonnées musicales facultatives saisies à l'upload ou modifiées ensuite. */
export interface TrackMeta {
  visibility?: Visibility;
  style?: string;
  bpm?: number | null;
  key?: string;
}

/** Audio track metadata returned by the API. */
export interface Track {
  id: string;
  title: string;
  originalName: string;
  mimeType: string;
  size: number;
  createdAt: string;
  visibility: Visibility;
  style: string;
  bpm: number | null;
  key: string;
  /** Renseigné par les listes publiques, partagées et d'activité. */
  ownerName?: string;
  ownerId?: string;
  /** Identifiants des amis avec qui la piste est partagée (liste « Ma setlist »). */
  sharedWith?: string[];
  /** Vrai si la piste m'a été partagée par un ami (liste d'activité). */
  sharedWithMe?: boolean;
  /** « recording » = enregistrement d'une session de jeu (absent = morceau normal). */
  kind?: 'track' | 'recording';
  durationSec?: number | null;
  /** Page Découvrir : nombre de likes, d'écoutes, et si je l'ai aimée. */
  likeCount?: number;
  plays?: number;
  liked?: boolean;
}

/** Filtres de la recherche publique (page Découvrir). */
export interface PublicFilters {
  q?: string;
  style?: string;
  key?: string;
  bpmMin?: number | null;
  bpmMax?: number | null;
  /** « recent » (défaut) ou « trending » (likes puis écoutes). */
  sort?: 'recent' | 'trending';
}
