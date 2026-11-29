import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FriendsOverview, UserSearchResult } from '../models/friend.model';
import { NotificationsResponse } from '../models/notification.model';
import { Page } from '../models/page.model';
import { Track } from '../models/track.model';

/** Encapsulates all HTTP operations for friends and track sharing. */
@Injectable({ providedIn: 'root' })
export class FriendService {
  private readonly http = inject(HttpClient);

  searchUsers(q: string) {
    return this.http.get<UserSearchResult[]>('/api/users/search', { params: { q } });
  }

  overview() {
    return this.http.get<FriendsOverview>('/api/friends');
  }

  invite(userId: string) {
    return this.http.post<{ friendshipId: string; status: string }>('/api/friends/requests', {
      userId,
    });
  }

  accept(friendshipId: string) {
    return this.http.post<{ friendshipId: string; status: string }>(
      `/api/friends/requests/${friendshipId}/accept`,
      {},
    );
  }

  /** Refuse, annule une invitation ou retire un ami (même route côté serveur). */
  remove(friendshipId: string) {
    return this.http.delete<void>(`/api/friends/${friendshipId}`);
  }

  notifications() {
    return this.http.get<NotificationsResponse>('/api/notifications');
  }

  activity() {
    return this.http.get<{ items: Track[] }>('/api/friends/activity');
  }

  shared(page = 1, limit = 6) {
    return this.http.get<Page<Track>>('/api/tracks/shared', { params: { page, limit } });
  }

  setShares(trackId: string, userIds: string[]) {
    return this.http.put<Track>(`/api/tracks/${trackId}/shares`, { userIds });
  }
}
