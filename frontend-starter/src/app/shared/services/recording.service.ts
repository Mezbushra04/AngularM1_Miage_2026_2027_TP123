import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RecordedClip } from '../audio/recorder.service';
import { RecordingsResponse } from '../models/recording.model';
import { Track } from '../models/track.model';

const EXTENSIONS: Record<string, string> = {
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
};

/** Opérations HTTP de « Mes enregistrements ». L'écoute et la suppression passent par /api/tracks. */
@Injectable({ providedIn: 'root' })
export class RecordingService {
  private readonly http = inject(HttpClient);

  list() {
    return this.http.get<RecordingsResponse>('/api/recordings');
  }

  /** Envoie un enregistrement ; `shareWith` est l'identifiant de l'ami qui pourra l'écouter. */
  upload(clip: RecordedClip, title: string, shareWith?: string | null) {
    const extension = EXTENSIONS[clip.mimeType] ?? 'webm';
    const body = new FormData();
    body.append('audio', new File([clip.blob], `jam.${extension}`, { type: clip.mimeType }));
    body.append('title', title);
    body.append('kind', 'recording');
    body.append('durationSec', String(clip.durationSec));
    if (shareWith) body.append('shareWith', shareWith);
    return this.http.post<Track>('/api/tracks', body);
  }

  audio(id: string) {
    return this.http.get(`/api/tracks/${id}/audio`, { responseType: 'blob' });
  }

  remove(id: string) {
    return this.http.delete<void>(`/api/tracks/${id}`);
  }
}
