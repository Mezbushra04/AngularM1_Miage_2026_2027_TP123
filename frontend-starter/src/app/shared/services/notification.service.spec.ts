import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from './auth.service';
import { NotificationService } from './notification.service';
import { NotificationsResponse } from '../models/notification.model';
import { User } from '../models/user.model';

const response: NotificationsResponse = {
  invitations: [{ friendshipId: 'f1', userId: 'u1', name: 'Alice', at: '2026-11-21T08:00:00Z' }],
  events: [
    { type: 'shared', trackId: 't1', title: 'Secret', ownerName: 'Bob', at: '2026-11-21T10:00:00Z' },
    { type: 'public', trackId: 't2', title: 'Pub', ownerName: 'Bob', at: '2026-11-20T10:00:00Z' },
  ],
};

describe('NotificationService', () => {
  let service: NotificationService;
  let auth: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(NotificationService);
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => localStorage.clear());

  it("ne contacte pas le serveur quand personne n'est connecté", () => {
    service.refresh();
    http.expectNone('/api/notifications');
    expect(service.total()).toBe(0);
  });

  it('refresh charge les notifications quand un token existe', () => {
    auth.token.set('fake');
    service.refresh();

    http.expectOne('/api/notifications').flush(response);

    expect(service.invitationCount()).toBe(1);
    expect(service.data().events.length).toBe(2);
  });

  it('total additionne les invitations et les événements non lus', () => {
    service.data.set(response);
    expect(service.unreadEvents().length).toBe(2);
    expect(service.total()).toBe(3);

    service.seenAt.set(Date.parse('2026-11-20T12:00:00Z'));
    expect(service.unreadEvents().length).toBe(1);
    expect(service.total()).toBe(2);
  });

  it('markSeen marque les événements comme lus mais garde les invitations', () => {
    service.data.set(response);
    service.markSeen();

    expect(service.seenAt()).toBe(Date.parse('2026-11-21T10:00:00Z'));
    expect(service.unreadEvents().length).toBe(0);
    expect(service.total()).toBe(1);
  });

  it("markSeen mémorise la lecture pour l'utilisateur connecté", () => {
    auth.currentUser.set({ id: 'me', name: 'Moi', email: 'm@x.fr' } as unknown as User);
    service.data.set(response);
    service.markSeen();

    expect(localStorage.getItem('gpc_notif_seen_me')).toBe(String(Date.parse('2026-11-21T10:00:00Z')));
  });

  it('compte les demandes de cours en attente dans le total', () => {
    auth.token.set('jwt');
    TestBed.tick();
    http.expectOne('/api/notifications').flush({ invitations: [], events: [], pendingAppointments: 2 });
    expect(service.pendingAppointments()).toBe(2);
    expect(service.total()).toBe(2);
  });
});
