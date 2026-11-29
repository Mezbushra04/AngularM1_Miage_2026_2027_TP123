import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Musician, Profile, ProfileUpdate } from '../models/profile.model';

@Injectable({ providedIn: 'root' })
export class ProfileService {
  private readonly http = inject(HttpClient);

  me() {
    return this.http.get<Profile>('/api/profile');
  }

  update(changes: ProfileUpdate) {
    return this.http.put<Profile>('/api/profile', changes);
  }

  of(userId: string) {
    return this.http.get<Profile>(`/api/users/${encodeURIComponent(userId)}/profile`);
  }

  musicians(q = '') {
    let params = new HttpParams();
    if (q.trim()) params = params.set('q', q.trim());
    return this.http.get<{ items: Musician[] }>('/api/musicians', { params });
  }
}
