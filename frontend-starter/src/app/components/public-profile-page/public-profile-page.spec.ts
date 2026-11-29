import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicProfilePageComponent } from './public-profile-page';
import { Profile } from '../../shared/models/profile.model';

const friend: Profile = {
  id: 't1', name: 'Léa', bio: 'Prof de piano', avatar: '', memberSince: '2026-02-03T00:00:00Z', relation: 'friend',
  stats: { friends: 9, publicTracks: 1 },
};

describe('PublicProfilePageComponent', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: new Map([['id', 't1']]) } } }],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function create(p: Profile = friend) {
    const f = TestBed.createComponent(PublicProfilePageComponent);
    f.detectChanges();
    http.expectOne('/api/users/t1/profile').flush(p);
    f.detectChanges();
    return f;
  }
  const q = (f: any, sel: string) => f.nativeElement.querySelector(sel) as HTMLElement | null;
  const openLessons = (f: any) => {
    (q(f, '[data-tab="lessons"]') as HTMLButtonElement).click();
    f.detectChanges();
  };

  it('affiche le profil sans email ni enregistrements', () => {
    const f = create();
    expect(q(f, '[data-bio]')?.textContent).toContain('Prof de piano');
    expect(q(f, '[data-friend]')).not.toBeNull();
    expect(q(f, '[data-stat-recordings]')).toBeNull();
    expect(f.nativeElement.textContent).not.toContain('@');
  });

  it('un ami voit les trois instruments (sans trompette) et le formulaire', () => {
    const f = create();
    openLessons(f);
    const choices = Array.from(f.nativeElement.querySelectorAll('[data-choice]')).map((e: any) => e.dataset.choice);
    expect(choices).toEqual(['piano', 'guitar', 'drums']);
    expect(q(f, '[data-booking-form]')).not.toBeNull();
  });

  it('choisir un instrument change le cours demandé', () => {
    const f = create();
    openLessons(f);
    (q(f, '[data-choice="guitar"]') as HTMLButtonElement).click();
    f.detectChanges();
    expect(f.componentInstance.form.controls.instrument.value).toBe('guitar');
    expect(q(f, '[data-booking-form]')?.textContent).toContain('Guitare');
  });

  it('un non-ami ne peut pas demander de cours', () => {
    const f = create({ ...friend, relation: 'none' });
    openLessons(f);
    expect(q(f, '[data-not-friend]')).not.toBeNull();
    expect(q(f, '[data-booking-form]')).toBeNull();
  });

  it('envoie la demande de rendez-vous', () => {
    const f = create();
    f.componentInstance.pick('drums');
    f.componentInstance.form.patchValue({ start: '2099-03-04T15:30', durationMin: 45, message: 'Hello' });
    f.componentInstance.book();
    const req = http.expectOne('/api/appointments');
    expect(req.request.body.teacherId).toBe('t1');
    expect(req.request.body.instrument).toBe('drums');
    expect(req.request.body.durationMin).toBe(45);
    expect(req.request.body.start).toBe(new Date('2099-03-04T15:30').toISOString());
    req.flush({});
    expect(f.componentInstance.sent()).toBe(true);
  });

  it('n\'envoie rien sans date', () => {
    const f = create();
    f.componentInstance.book();
    http.expectNone('/api/appointments');
  });

  it('montre le message du serveur en cas de refus', () => {
    const f = create();
    f.componentInstance.form.patchValue({ start: '2099-03-04T15:30' });
    f.componentInstance.book();
    http.expectOne('/api/appointments').flush({ message: 'Déjà demandé' }, { status: 409, statusText: 'Conflict' });
    expect(f.componentInstance.error()).toBe('Déjà demandé');
    expect(f.componentInstance.sent()).toBe(false);
  });

  it('redirige vers « Mon profil » quand c\'est le sien', () => {
    const f = TestBed.createComponent(PublicProfilePageComponent);
    const nav = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    f.detectChanges();
    http.expectOne('/api/users/t1/profile').flush({ ...friend, relation: 'self' });
    expect(nav).toHaveBeenCalledWith('/profile', { replaceUrl: true });
  });

  it('gère un profil inconnu', () => {
    const f = TestBed.createComponent(PublicProfilePageComponent);
    f.detectChanges();
    http.expectOne('/api/users/t1/profile').flush({ message: 'x' }, { status: 404, statusText: 'NF' });
    expect(f.componentInstance.error()).toContain('n\'existe pas');
  });
});
