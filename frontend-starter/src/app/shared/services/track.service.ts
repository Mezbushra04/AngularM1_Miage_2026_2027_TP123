import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Page } from '../models/page.model';
import { PublicFilters, Track, TrackMeta } from '../models/track.model';

/** Encapsulates all HTTP operations for backing tracks. */
@Injectable({ providedIn: 'root' })
export class TrackService {
  private readonly http = inject(HttpClient);

  list(page = 1, limit = 5) {
    return this.http.get<Page<Track>>('/api/tracks', {
      params: { page, limit },
    });
  }

  /** Aime / n'aime plus une piste publique. */
  like(id: string) {
    return this.http.post<{ liked: boolean; likeCount: number }>(`/api/tracks/${encodeURIComponent(id)}/like`, {});
  }

  /** Compte une écoute d'une piste publique. */
  countPlay(id: string) {
    return this.http.post<{ plays: number | null }>(`/api/tracks/${encodeURIComponent(id)}/play`, {});
  }

  /** TP4 : pistes publiques de tous les utilisateurs, avec filtres facultatifs. */
  listPublic(page = 1, limit = 6, filters: PublicFilters = {}) {
    let params = new HttpParams().set('page', page).set('limit', limit);
    const q = filters.q?.trim();
    const style = filters.style?.trim();
    const key = filters.key?.trim();

    if (q) params = params.set('q', q);
    if (style) params = params.set('style', style);
    if (key) params = params.set('key', key);
    if (filters.bpmMin != null) params = params.set('bpmMin', filters.bpmMin);
    if (filters.bpmMax != null) params = params.set('bpmMax', filters.bpmMax);
    if (filters.sort) params = params.set('sort', filters.sort);

    return this.http.get<Page<Track>>('/api/tracks/public', { params });
  }

  upload(file: File, title: string, meta: TrackMeta = {}) {
    const body = new FormData();
    body.append('audio', file);
    body.append('title', title);
    if (meta.visibility) body.append('visibility', meta.visibility);
    if (meta.style?.trim()) body.append('style', meta.style.trim());
    if (meta.bpm != null) body.append('bpm', String(meta.bpm));
    if (meta.key?.trim()) body.append('key', meta.key.trim());

    return this.http.post<Track>('/api/tracks', body, {
      reportProgress: true,
      observe: 'events',
    });
  }

  /** TP4 : change la visibilité, le titre ou les métadonnées d'une piste. */
  update(id: string, patch: TrackMeta & { title?: string }) {
    return this.http.patch<Track>(`/api/tracks/${id}`, patch);
  }

  audio(id: string) {
    return this.http.get(`/api/tracks/${id}/audio`, {
      responseType: 'blob',
    });
  }

  delete(id: string) {
    return this.http.delete<void>(`/api/tracks/${id}`);
  }
}
