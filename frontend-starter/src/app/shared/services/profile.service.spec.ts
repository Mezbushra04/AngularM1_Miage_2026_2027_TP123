import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ProfileService } from './profile.service';
import { AppointmentService } from './appointment.service';

describe('ProfileService et AppointmentService', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('lit et modifie mon profil', () => {
    const s = TestBed.inject(ProfileService);
    s.me().subscribe();
    http.expectOne('/api/profile').flush({});
    s.update({ bio: 'Salut' }).subscribe();
    const req = http.expectOne('/api/profile');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ bio: 'Salut' });
    req.flush({});
  });

  it('lit le profil public d\'un autre membre', () => {
    TestBed.inject(ProfileService).of('a b').subscribe();
    http.expectOne('/api/users/a%20b/profile').flush({});
  });

  it('cherche des musiciens', () => {
    TestBed.inject(ProfileService).musicians(' Léa ').subscribe();
    const req = http.expectOne((r) => r.url === '/api/musicians');
    expect(req.request.params.get('q')).toBe('Léa');
    req.flush({ items: [] });
    TestBed.inject(ProfileService).musicians().subscribe();
    expect(http.expectOne((r) => r.url === '/api/musicians').request.params.has('q')).toBe(false);
  });

  it('crée, liste, répond et annule des rendez-vous', () => {
    const s = TestBed.inject(AppointmentService);
    s.request({ teacherId: 't', instrument: 'piano', start: '2026-12-01T10:00:00Z', durationMin: 60, message: '' }).subscribe();
    expect(http.expectOne('/api/appointments').request.method).toBe('POST');
    s.list().subscribe();
    http.expectOne('/api/appointments').flush({});
    s.respond('x1', 'accept', 'ok').subscribe();
    const r = http.expectOne('/api/appointments/x1/respond');
    expect(r.request.body).toEqual({ action: 'accept', note: 'ok' });
    s.cancel('x1').subscribe();
    expect(http.expectOne('/api/appointments/x1/cancel').request.method).toBe('POST');
  });
});
