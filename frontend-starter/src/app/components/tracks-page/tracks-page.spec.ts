import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TracksPageComponent } from './tracks-page';
import { Track } from '../../shared/models/track.model';

const track = (over: Partial<Track> = {}): Track => ({
  id: '1',
  title: 'Riff',
  originalName: 'r.mp3',
  mimeType: 'audio/mpeg',
  size: 1000,
  createdAt: '2026-11-20T10:00:00Z',
  visibility: 'private',
  style: '',
  bpm: null,
  key: '',
  ...over,
});

describe('TracksPageComponent (TP4 visibilité)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  function create() {
    const component = TestBed.createComponent(TracksPageComponent).componentInstance;
    http
      .expectOne((r) => r.url === '/api/tracks')
      .flush({ items: [track()], page: 1, limit: 5, total: 1, pages: 1 });
    return component;
  }

  it('une nouvelle piste est privée par défaut dans le formulaire', () => {
    const component = create();
    expect(component.visibility.value).toBe('private');
  });

  it('toggleVisibility passe une piste privée en publique', () => {
    const component = create();

    component.toggleVisibility(component.tracks()[0]);
    const req = http.expectOne('/api/tracks/1');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ visibility: 'public' });
    req.flush(track({ visibility: 'public' }));

    expect(component.tracks()[0].visibility).toBe('public');
    expect(component.isToggling('1')).toBe(false);
  });

  it('toggleVisibility repasse une piste publique en privée', () => {
    const component = create();
    component.tracks.set([track({ visibility: 'public' })]);

    component.toggleVisibility(component.tracks()[0]);
    const req = http.expectOne('/api/tracks/1');
    expect(req.request.body).toEqual({ visibility: 'private' });
    req.flush(track({ visibility: 'private' }));

    expect(component.tracks()[0].visibility).toBe('private');
  });

  it('en cas d\'erreur la piste garde sa visibilité', () => {
    const component = create();

    component.toggleVisibility(component.tracks()[0]);
    http.expectOne('/api/tracks/1').flush({ message: 'Piste inconnue' }, { status: 404, statusText: 'Not Found' });

    expect(component.tracks()[0].visibility).toBe('private');
    expect(component.isToggling('1')).toBe(false);
  });
});
