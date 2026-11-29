/** Un enregistrement de session (musique + instruments), tel que renvoyé par /api/recordings. */
export interface Recording {
  id: string;
  title: string;
  mimeType: string;
  size: number;
  durationSec: number | null;
  createdAt: string;
  ownerId: string;
  ownerName: string;
  /** Vrai si je suis l'auteur de l'enregistrement. */
  mine: boolean;
  /** Pour l'auteur : les personnes avec qui il l'a partagé. */
  sharedWithNames: string[];
}

export interface RecordingsResponse {
  mine: Recording[];
  shared: Recording[];
}

/** 75 → « 1:15 ». */
export function formatDuration(seconds: number | null | undefined): string {
  const total = Math.max(0, Math.floor(seconds ?? 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Titre automatique : « Jam du 27/11 à 11:49 », avec le nom du partenaire s'il y en a un. */
export function recordingTitle(date: Date, partnerName?: string | null): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const base = `Jam du ${pad(date.getDate())}/${pad(date.getMonth() + 1)} à ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return partnerName ? `${base} avec ${partnerName}` : base;
}
