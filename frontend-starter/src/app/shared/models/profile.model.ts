export type LessonInstrument = 'piano' | 'guitar' | 'drums';

export const LESSON_INSTRUMENTS: { id: LessonInstrument; label: string; icon: string }[] = [
  { id: 'piano', label: 'Piano', icon: '🎹' },
  { id: 'guitar', label: 'Guitare', icon: '🎸' },
  { id: 'drums', label: 'Batterie', icon: '🥁' },
];

export const DURATIONS = [30, 45, 60, 90];

export interface Profile {
  id: string;
  name: string;
  bio: string;
  avatar: string;
  memberSince: string;
  relation: 'self' | 'friend' | 'none';
  /** Email : uniquement présent sur son propre profil. */
  email?: string;
  stats: { friends: number; publicTracks: number; recordings?: number };
}

export interface ProfileUpdate {
  name?: string;
  bio?: string;
  avatar?: string;
}

export type AppointmentStatus = 'pending' | 'accepted' | 'declined' | 'cancelled';

export interface Appointment {
  id: string;
  instrument: LessonInstrument;
  start: string;
  durationMin: number;
  message: string;
  status: AppointmentStatus;
  teacherNote: string;
  past: boolean;
  studentId: string;
  studentName: string;
  teacherId: string;
  teacherName: string;
}

export interface AppointmentsResponse {
  asTeacher: Appointment[];
  asStudent: Appointment[];
  pendingCount: number;
}

export interface AppointmentRequest {
  teacherId: string;
  instrument: LessonInstrument;
  start: string;
  durationMin: number;
  message: string;
}

export function lessonInfo(id: LessonInstrument) {
  return LESSON_INSTRUMENTS.find((i) => i.id === id) ?? LESSON_INSTRUMENTS[0];
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return parts
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export const STATUS_LABELS: Record<AppointmentStatus, string> = {
  pending: 'En attente',
  accepted: 'Accepté',
  declined: 'Refusé',
  cancelled: 'Annulé',
};

/** Carte d'un musicien dans « Découvrir » (jamais d'email). */
export interface Musician {
  id: string;
  name: string;
  bio: string;
  avatar: string;
  relation: 'none' | 'sent' | 'received' | 'friends';
}
