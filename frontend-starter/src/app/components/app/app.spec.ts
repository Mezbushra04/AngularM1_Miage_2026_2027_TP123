import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppComponent } from './app';
import { AuthService } from '../../shared/services/auth.service';
import { JAM_SOCKET_FACTORY, JamService } from '../../shared/services/jam.service';

describe('AppComponent : bouton Connexion / Déconnexion', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'login', children: [] }]),
        { provide: JAM_SOCKET_FACTORY, useValue: () => ({ close: vi.fn(), send: vi.fn(), addEventListener: vi.fn() }) },
      ],
    });
  });

  const q = (f: any, sel: string) => f.nativeElement.querySelector(sel) as HTMLElement | null;

  it('affiche « Connexion » quand personne n\'est connecté', () => {
    const f = TestBed.createComponent(AppComponent);
    f.detectChanges();
    expect(q(f, '[data-login]')?.textContent).toContain('Connexion');
    expect(q(f, '[data-logout]')).toBeNull();
  });

  it('affiche « Déconnexion » quand on est connecté', () => {
    TestBed.inject(AuthService).token.set('jwt');
    const f = TestBed.createComponent(AppComponent);
    f.detectChanges();
    expect(q(f, '[data-logout]')?.textContent).toContain('Déconnexion');
    expect(q(f, '[data-login]')).toBeNull();
  });

  it('se déconnecter vide la session et ramène à la page de connexion', async () => {
    localStorage.setItem('gpc_token', 'jwt');
    const auth = TestBed.inject(AuthService);
    auth.token.set('jwt');
    const nav = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const f = TestBed.createComponent(AppComponent);
    f.detectChanges();

    (q(f, '[data-logout]') as HTMLButtonElement).click();
    f.detectChanges();

    expect(auth.token()).toBeNull();
    expect(localStorage.getItem('gpc_token')).toBeNull();
    expect(nav).toHaveBeenCalledWith('/login');
    expect(q(f, '[data-login]')).not.toBeNull();
  });

  it('le voyant du jam reflète l\'état de la connexion', () => {
    const f = TestBed.createComponent(AppComponent);
    f.detectChanges();
    const jam = TestBed.inject(JamService);
    const pilot = () => q(f, '[data-pilot]') as HTMLElement;

    expect(pilot().classList.contains('idle')).toBe(false);
    expect(pilot().getAttribute('aria-label')).toBe('Jam hors ligne');

    jam.status.set('idle');
    f.detectChanges();
    expect(pilot().classList.contains('idle')).toBe(true);
    expect(pilot().getAttribute('aria-label')).toContain('en ligne');

    jam.status.set('connected');
    f.detectChanges();
    expect(pilot().classList.contains('live')).toBe(true);
    expect(pilot().getAttribute('aria-label')).toBe('Jam en cours');
  });
});
