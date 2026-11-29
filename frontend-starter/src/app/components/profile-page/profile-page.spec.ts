import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ProfilePageComponent } from './profile-page';
import { Profile } from '../../shared/models/profile.model';
import { AuthService } from '../../shared/services/auth.service';

const profile: Profile = {
  id: 'u1', name: 'Mez', bio: 'Batteur', avatar: '', email: 'm@x.fr', memberSince: '2026-01-01T00:00:00Z',
  relation: 'self',
  stats: { friends: 4, publicTracks: 2, recordings: 7 },
};

describe('ProfilePageComponent', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => localStorage.clear());

  function create() {
    const f = TestBed.createComponent(ProfilePageComponent);
    f.detectChanges();
    http.expectOne('/api/profile').flush(profile);
    f.detectChanges();
    return f;
  }
  const q = (f: any, sel: string): HTMLElement | null => f.nativeElement.querySelector(sel);

  it('affiche amis, bio et enregistrements', () => {
    const f = create();
    expect(q(f, '[data-stat-friends]')?.textContent).toContain('4');
    expect(q(f, '[data-stat-recordings]')?.textContent).toContain('7');
    expect(q(f, '[data-bio]')?.textContent).toContain('Batteur');
  });

  it('pré-remplit le formulaire', () => {
    const f = create();
    expect(f.componentInstance.profileForm.getRawValue()).toEqual({ name: 'Mez', bio: 'Batteur' });
  });

  it('enregistre la bio et met à jour le nom connecté', () => {
    const f = create();
    const auth = TestBed.inject(AuthService);
    auth.currentUser.set({ id: 'u1', name: 'Mez', email: 'm@x.fr', createdAt: '' });
    f.componentInstance.profileForm.patchValue({ name: 'Mezz', bio: 'Nouvelle bio' });
    f.componentInstance.saveProfile();
    const req = http.expectOne('/api/profile');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ name: 'Mezz', bio: 'Nouvelle bio' });
    req.flush({ ...profile, name: 'Mezz', bio: 'Nouvelle bio' });
    expect(auth.currentUser()?.name).toBe('Mezz');
    expect(f.componentInstance.message()).toContain('Profil enregistré');
  });

  it('affiche l\'erreur du serveur', () => {
    const f = create();
    f.componentInstance.saveProfile();
    http.expectOne('/api/profile').flush({ message: 'Nom invalide' }, { status: 400, statusText: 'Bad' });
    expect(f.componentInstance.error()).toBe('Nom invalide');
  });

  it('l\'onglet Cours gratuits affiche les cours à apprendre, sans formulaire d\'enseignant', () => {
    const f = create();
    expect(q(f, '[data-profile-form]')).not.toBeNull();
    (q(f, '[data-tab="lessons"]') as HTMLButtonElement).click();
    f.detectChanges();
    expect(q(f, 'app-lessons-guide')).not.toBeNull();
    expect(q(f, '[data-profile-form]')).toBeNull();
    expect(q(f, '[data-lessons-form]')).toBeNull();
    expect(f.nativeElement.textContent).not.toContain('Donner des cours');
  });

  it('ouvre le panneau « Gérer mes rendez-vous »', () => {
    const f = create();
    (q(f, '[data-manage]') as HTMLButtonElement).click();
    f.detectChanges();
    http.expectOne('/api/appointments').flush({ asTeacher: [], asStudent: [], pendingCount: 0 });
    f.detectChanges();
    expect(q(f, 'app-appointments-panel')).not.toBeNull();
    expect(q(f, '[data-empty-teacher]')).not.toBeNull();
  });
});
