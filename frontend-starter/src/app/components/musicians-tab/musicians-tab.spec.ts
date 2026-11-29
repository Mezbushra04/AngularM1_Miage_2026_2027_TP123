import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MusiciansTabComponent } from './musicians-tab';
import { Musician } from '../../shared/models/profile.model';

const m = (over: Partial<Musician> = {}): Musician => ({ id: 'u1', name: 'Léa', bio: 'Pianiste', avatar: '', relation: 'none', ...over });

describe('MusiciansTabComponent', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function create(items: Musician[]) {
    const f = TestBed.createComponent(MusiciansTabComponent);
    f.detectChanges();
    http.expectOne((r) => r.url === '/api/musicians').flush({ items });
    f.detectChanges();
    return f;
  }
  const all = (f: any, sel: string): HTMLElement[] => Array.from(f.nativeElement.querySelectorAll(sel));
  const q = (f: any, sel: string) => f.nativeElement.querySelector(sel) as HTMLElement | null;

  it('affiche les cartes avec bio et lien vers le profil', () => {
    const f = create([m(), m({ id: 'u2', name: 'Eli', bio: '' })]);
    expect(all(f, '[data-musician]').length).toBe(2);
    expect(f.nativeElement.textContent).toContain('Pianiste');
    expect(f.nativeElement.textContent).toContain('Pas encore de bio');
    expect(q(f, '.name a')?.getAttribute('href')).toBe('/profile/u1');
  });

  it('montre l\'état de chaque relation', () => {
    const f = create([m({ id: 'a', relation: 'friends' }), m({ id: 'b', relation: 'sent' }), m({ id: 'c', relation: 'received' }), m({ id: 'd', relation: 'none' })]);
    expect(q(f, '[data-state="friends"]')).not.toBeNull();
    expect(q(f, '[data-state="sent"]')).not.toBeNull();
    expect(q(f, '[data-state="received"]')).not.toBeNull();
    expect(all(f, '[data-invite]').length).toBe(1);
  });

  it('invite un musicien en ami puis affiche « Invitation envoyée »', () => {
    const f = create([m()]);
    (q(f, '[data-invite]') as HTMLButtonElement).click();
    const req = http.expectOne('/api/friends/requests');
    expect(req.request.body).toEqual({ userId: 'u1' });
    req.flush({ friendshipId: 'f1', status: 'pending' });
    f.detectChanges();
    expect(q(f, '[data-invite]')).toBeNull();
    expect(q(f, '[data-state="sent"]')).not.toBeNull();
  });

  it('affiche l\'erreur d\'invitation', () => {
    const f = create([m()]);
    f.componentInstance.invite(m());
    http.expectOne('/api/friends/requests').flush({ message: 'Déjà invité' }, { status: 409, statusText: 'C' });
    expect(f.componentInstance.error()).toBe('Déjà invité');
  });

  it('recherche par nom avec un délai', () => {
    vi.useFakeTimers();
    const f = create([]);
    expect(q(f, '[data-empty]')).not.toBeNull();
    f.componentInstance.q.setValue('  Lé ');
    vi.advanceTimersByTime(400);
    vi.useRealTimers();
    const req = http.expectOne((r) => r.url === '/api/musicians');
    expect(req.request.params.get('q')).toBe('Lé');
    req.flush({ items: [m()] });
    expect(f.componentInstance.musicians().length).toBe(1);
  });

  it('affiche une erreur si le chargement échoue', () => {
    const f = TestBed.createComponent(MusiciansTabComponent);
    f.detectChanges();
    http.expectOne((r) => r.url === '/api/musicians').flush({}, { status: 500, statusText: 'x' });
    expect(f.componentInstance.error()).toContain('Impossible');
  });
});
