import { beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TracksPageComponent } from './tracks-page';
import { Track } from '../../shared/models/track.model';

const track = (over: Partial<Track> = {}): Track => ({
  id: 't1',
  title: 'Riff',
  originalName: 'r.mp3',
  mimeType: 'audio/mpeg',
  size: 1000,
  createdAt: '2026-11-20T10:00:00Z',
  visibility: 'private',
  style: '',
  bpm: null,
  key: '',
  sharedWith: ['a'],
  ...over,
});

const friend = (id: string, name: string) => ({ friendshipId: 'f' + id, id, name, createdAt: '' });

describe('TracksPageComponent (TP4 partage)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  function create() {
    const component = TestBed.createComponent(TracksPageComponent).componentInstance;
    http.expectOne((r) => r.url === '/api/tracks').flush({ items: [track()], page: 1, limit: 5, total: 1, pages: 1 });
    return component;
  }

  function openPanel(component: TracksPageComponent) {
    component.openShare(component.tracks()[0]);
    http
      .expectOne('/api/friends')
      .flush({ friends: [friend('a', 'Alice'), friend('b', 'Bob')], incoming: [], outgoing: [] });
  }

  it('openShare charge les amis et coche ceux déjà choisis', () => {
    const component = create();
    openPanel(component);

    expect(component.sharingTrack()?.id).toBe('t1');
    expect(component.shareFriends().length).toBe(2);
    expect(component.shareSelection().has('a')).toBe(true);
    expect(component.shareSelection().has('b')).toBe(false);
    expect(component.shareLoading()).toBe(false);
  });

  it('toggleShareFriend coche et décoche un ami', () => {
    const component = create();
    openPanel(component);

    component.toggleShareFriend('b');
    expect(component.shareSelection().has('b')).toBe(true);
    component.toggleShareFriend('a');
    expect(component.shareSelection().has('a')).toBe(false);
  });

  it('saveShares envoie PUT et met à jour la piste', () => {
    const component = create();
    openPanel(component);
    component.toggleShareFriend('b');

    component.saveShares();
    const req = http.expectOne('/api/tracks/t1/shares');
    expect(req.request.method).toBe('PUT');
    expect([...req.request.body.userIds].sort()).toEqual(['a', 'b']);
    req.flush(track({ sharedWith: ['a', 'b'] }));

    expect(component.tracks()[0].sharedWith).toEqual(['a', 'b']);
    expect(component.sharingTrack()).toBeNull();
    expect(component.shareSaving()).toBe(false);
  });

  it("garde le panneau ouvert quand l'enregistrement échoue", () => {
    const component = create();
    openPanel(component);

    component.saveShares();
    http.expectOne('/api/tracks/t1/shares').flush({ message: 'Vous ne pouvez partager qu\'avec vos amis' }, { status: 400, statusText: 'Bad Request' });

    expect(component.sharingTrack()).not.toBeNull();
    expect(component.shareSaving()).toBe(false);
  });

  it('closeShare ferme le panneau', () => {
    const component = create();
    openPanel(component);
    component.closeShare();
    expect(component.sharingTrack()).toBeNull();
  });
});
