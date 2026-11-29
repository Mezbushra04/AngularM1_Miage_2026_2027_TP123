import { beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { RecordingService } from './recording.service';

describe('RecordingService', () => {
  let service: RecordingService;
  let http: HttpTestingController;
  const clip = { blob: new Blob(['son']), durationSec: 42, mimeType: 'audio/webm' };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(RecordingService);
    http = TestBed.inject(HttpTestingController);
  });

  it('list lit /api/recordings', () => {
    let result: unknown;
    service.list().subscribe((r) => (result = r));
    http.expectOne('/api/recordings').flush({ mine: [], shared: [] });
    expect(result).toEqual({ mine: [], shared: [] });
  });

  it('upload envoie le son, le titre, le type « recording » et la durée', () => {
    service.upload(clip, 'Jam du 27/11', null).subscribe();
    const req = http.expectOne('/api/tracks');
    const body = req.request.body as FormData;

    expect(req.request.method).toBe('POST');
    expect((body.get('audio') as File).name).toBe('jam.webm');
    expect((body.get('audio') as File).type).toBe('audio/webm');
    expect(body.get('title')).toBe('Jam du 27/11');
    expect(body.get('kind')).toBe('recording');
    expect(body.get('durationSec')).toBe('42');
    expect(body.has('shareWith')).toBe(false);
    req.flush({});
  });

  it('upload partage avec l\'ami choisi', () => {
    service.upload(clip, 'Jam', 'u42').subscribe();
    const req = http.expectOne('/api/tracks');
    expect((req.request.body as FormData).get('shareWith')).toBe('u42');
    req.flush({});
  });

  it('upload choisit la bonne extension selon le format', () => {
    service.upload({ ...clip, mimeType: 'audio/mp4' }, 'Jam').subscribe();
    const req = http.expectOne('/api/tracks');
    expect(((req.request.body as FormData).get('audio') as File).name).toBe('jam.m4a');
    req.flush({});
  });

  it('audio télécharge le son en blob', () => {
    service.audio('r1').subscribe();
    const req = http.expectOne('/api/tracks/r1/audio');
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['x']));
  });

  it('remove supprime par identifiant', () => {
    service.remove('r1').subscribe();
    const req = http.expectOne('/api/tracks/r1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });
});
