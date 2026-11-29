import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TrackService } from './track.service';

describe('TrackService', () => {
  let service: TrackService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [TrackService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TrackService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('transmet page et limit à GET /api/tracks', () => {
    service.list(2, 10).subscribe();

    const req = httpMock.expectOne(
      (request) => request.url === '/api/tracks' && request.method === 'GET',
    );

    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('limit')).toBe('10');

    req.flush({ items: [], page: 2, limit: 10, total: 0, pages: 0 });
  });

  it('appelle DELETE /api/tracks/:id', () => {
    service.delete('abc123').subscribe();

    const req = httpMock.expectOne('/api/tracks/abc123');
    expect(req.request.method).toBe('DELETE');

    req.flush(null);
  });

  // ---------- TP4 : pistes publiques, visibilité, métadonnées ----------

  it('listPublic envoie page, limit et seulement les filtres renseignés', () => {
    service
      .listPublic(2, 6, { q: ' blues ', style: 'Rock', key: '', bpmMin: 80, bpmMax: null })
      .subscribe();

    const req = httpMock.expectOne((r) => r.url === '/api/tracks/public');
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

    const req = httpMock.expectOne('/api/tracks/abc');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ visibility: 'public' });

    req.flush({});
  });

  it('upload ajoute visibilité et métadonnées au multipart', () => {
    const file = new File(['x'], 'a.mp3', { type: 'audio/mpeg' });
    service
      .upload(file, 'Titre', { visibility: 'public', style: 'Blues', bpm: 90, key: 'Am' })
      .subscribe();

    const req = httpMock.expectOne('/api/tracks');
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

    const req = httpMock.expectOne('/api/tracks');
    const body = req.request.body as FormData;
    expect(body.has('visibility')).toBe(false);
    expect(body.has('bpm')).toBe(false);

    req.flush({});
  });
});