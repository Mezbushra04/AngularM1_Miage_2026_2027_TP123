import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TrackService } from './track.service';

describe('TrackService (TP4)', () => {
  let service: TrackService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TrackService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('listPublic envoie page, limit et seulement les filtres renseignés', () => {
    service.listPublic(2, 6, { q: ' blues ', style: 'Rock', key: '', bpmMin: 80, bpmMax: null }).subscribe();

    const req = http.expectOne((r) => r.url === '/api/tracks/public');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('limit')).toBe('6');
    expect(req.request.params.get('q')).toBe('blues');
    expect(req.request.params.get('style')).toBe('Rock');
    expect(req.request.params.get('bpmMin')).toBe('80');
    expect(req.request.params.has('key')).toBe(false);
    expect(req.request.params.has('bpmMax')).toBe(false);
    req.flush({ items: [], page: 2, limit: 6, total: 0, pages: 1 });
  });

  it('update envoie un PATCH avec la nouvelle visibilité', () => {
    service.update('abc', { visibility: 'public' }).subscribe();

    const req = http.expectOne('/api/tracks/abc');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ visibility: 'public' });
    req.flush({});
  });

  it("upload ajoute visibilité et métadonnées au multipart", () => {
    const file = new File(['x'], 'a.mp3', { type: 'audio/mpeg' });
    service.upload(file, 'Titre', { visibility: 'public', style: 'Blues', bpm: 90, key: 'Am' }).subscribe();

    const req = http.expectOne('/api/tracks');
    const body = req.request.body as FormData;
    expect(body.get('title')).toBe('Titre');
    expect(body.get('visibility')).toBe('public');
    expect(body.get('style')).toBe('Blues');
    expect(body.get('bpm')).toBe('90');
    expect(body.get('key')).toBe('Am');
    req.flush({});
  });

  it("upload sans métadonnées n'envoie aucun champ en plus", () => {
    const file = new File(['x'], 'a.mp3', { type: 'audio/mpeg' });
    service.upload(file, 'Titre').subscribe();

    const req = http.expectOne('/api/tracks');
    const body = req.request.body as FormData;
    expect(body.has('visibility')).toBe(false);
    expect(body.has('bpm')).toBe(false);
    req.flush({});
  });

  it('listPublic envoie le tri demandé', () => {
    service.listPublic(1, 4, { sort: 'trending' }).subscribe();
    const req = http.expectOne((r) => r.url === '/api/tracks/public');
    expect(req.request.params.get('sort')).toBe('trending');
    req.flush({ items: [], page: 1, limit: 4, total: 0, pages: 1 });
    service.listPublic().subscribe();
    const other = http.expectOne((r) => r.url === '/api/tracks/public');
    expect(other.request.params.has('sort')).toBe(false);
    other.flush({ items: [], page: 1, limit: 6, total: 0, pages: 1 });
  });

  it('like et countPlay appellent les bonnes routes', () => {
    service.like('a b').subscribe();
    const like = http.expectOne('/api/tracks/a%20b/like');
    expect(like.request.method).toBe('POST');
    like.flush({ liked: true, likeCount: 1 });
    service.countPlay('t1').subscribe();
    const play = http.expectOne('/api/tracks/t1/play');
    expect(play.request.method).toBe('POST');
    play.flush({ plays: 3 });
  });
});
