import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { FriendService } from './friend.service';

describe('FriendService', () => {
  let service: FriendService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FriendService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('searchUsers envoie le paramètre q', () => {
    service.searchUsers('ali').subscribe();
    const req = http.expectOne((r) => r.url === '/api/users/search');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('q')).toBe('ali');
    req.flush([]);
  });

  it("invite envoie POST /api/friends/requests avec l'identifiant", () => {
    service.invite('u1').subscribe();
    const req = http.expectOne('/api/friends/requests');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ userId: 'u1' });
    req.flush({ friendshipId: 'f1', status: 'pending' });
  });

  it('accept envoie POST sur la route accept', () => {
    service.accept('f1').subscribe();
    const req = http.expectOne('/api/friends/requests/f1/accept');
    expect(req.request.method).toBe('POST');
    req.flush({ friendshipId: 'f1', status: 'accepted' });
  });

  it('remove envoie DELETE /api/friends/:id', () => {
    service.remove('f1').subscribe();
    const req = http.expectOne('/api/friends/f1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });

  it('overview, activity et shared appellent les bonnes routes', () => {
    service.overview().subscribe();
    http.expectOne('/api/friends').flush({ friends: [], incoming: [], outgoing: [] });

    service.activity().subscribe();
    http.expectOne('/api/friends/activity').flush({ items: [] });

    service.shared(2, 5).subscribe();
    const req = http.expectOne((r) => r.url === '/api/tracks/shared');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('limit')).toBe('5');
    req.flush({ items: [], page: 2, limit: 5, total: 0, pages: 1 });
  });

  it('setShares envoie PUT avec la liste des amis', () => {
    service.setShares('t1', ['a', 'b']).subscribe();
    const req = http.expectOne('/api/tracks/t1/shares');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ userIds: ['a', 'b'] });
    req.flush({});
  });
});
