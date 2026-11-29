import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { FriendsPageComponent } from './friends-page';
import { FriendsOverview } from '../../shared/models/friend.model';
import { InstrumentService } from '../../shared/audio/instrument.service';
import { JamService } from '../../shared/services/jam.service';

const item = (over = {}) => ({
  friendshipId: 'f1',
  id: 'u1',
  name: 'Alice',
  createdAt: '2026-11-20T10:00:00Z',
  ...over,
});

describe('FriendsPageComponent', () => {
  let http: HttpTestingController;

  /** Crée la page et répond aux 3 appels de démarrage. */
  function create(overview: FriendsOverview = { friends: [], incoming: [], outgoing: [] }) {
    const component = TestBed.createComponent(FriendsPageComponent).componentInstance;
    http.expectOne('/api/friends').flush(overview);
    http.expectOne('/api/friends/activity').flush({ items: [] });
    http.expectOne((r) => r.url === '/api/tracks/shared').flush({ items: [], page: 1, limit: 20, total: 0, pages: 1 });
    return component;
  }

  /** Répond aux 3 appels déclenchés par refresh(). */
  function flushRefresh(overview: FriendsOverview = { friends: [], incoming: [], outgoing: [] }) {
    http.expectOne('/api/friends').flush(overview);
    http.expectOne('/api/friends/activity').flush({ items: [] });
    http.expectOne((r) => r.url === '/api/tracks/shared').flush({ items: [], page: 1, limit: 20, total: 0, pages: 1 });
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  it('charge amis, invitations, activité et pistes partagées au démarrage', () => {
    const component = create({ friends: [item()], incoming: [item({ friendshipId: 'f2', name: 'Bob' })], outgoing: [] });

    expect(component.overview().friends.length).toBe(1);
    expect(component.overview().incoming[0].name).toBe('Bob');
    expect(component.loading()).toBe(false);
  });

  it('affiche une erreur si le chargement des amis échoue', () => {
    const component = TestBed.createComponent(FriendsPageComponent).componentInstance;
    http.expectOne('/api/friends').flush({ message: 'Boom' }, { status: 500, statusText: 'Server Error' });
    http.expectOne('/api/friends/activity').flush({ items: [] });
    http.expectOne((r) => r.url === '/api/tracks/shared').flush({ items: [], page: 1, limit: 20, total: 0, pages: 1 });

    expect(component.error()).toBe('Boom');
  });

  it("n'appelle pas la recherche sous 2 caractères", () => {
    const component = create();
    component.search.setValue('a', { emitEvent: false });
    component.runSearch();

    http.expectNone((r) => r.url === '/api/users/search');
    expect(component.results()).toBeNull();
  });

  it('recherche des utilisateurs à partir de 2 caractères', () => {
    const component = create();
    component.search.setValue(' al ', { emitEvent: false });
    component.runSearch();

    const req = http.expectOne((r) => r.url === '/api/users/search');
    expect(req.request.params.get('q')).toBe('al');
    req.flush([{ id: 'u1', name: 'Alice', relation: 'none' }]);

    expect(component.results()?.[0].name).toBe('Alice');
  });

  it('invite un utilisateur puis recharge les données', () => {
    const component = create();
    component.invite({ id: 'u1', name: 'Alice', relation: 'none' });

    const req = http.expectOne('/api/friends/requests');
    expect(req.request.body).toEqual({ userId: 'u1' });
    req.flush({ friendshipId: 'f1', status: 'pending' }, { status: 201, statusText: 'Created' });

    flushRefresh({ friends: [], incoming: [], outgoing: [item()] });
    expect(component.overview().outgoing.length).toBe(1);
    expect(component.isBusy('u1')).toBe(false);
  });

  it('accepte une invitation reçue', () => {
    const component = create({ friends: [], incoming: [item()], outgoing: [] });
    component.accept('f1', 'Alice');

    http.expectOne('/api/friends/requests/f1/accept').flush({ friendshipId: 'f1', status: 'accepted' });
    flushRefresh({ friends: [item()], incoming: [], outgoing: [] });

    expect(component.overview().friends.length).toBe(1);
    expect(component.overview().incoming.length).toBe(0);
  });

  it('refuse une invitation avec DELETE', () => {
    const component = create({ friends: [], incoming: [item()], outgoing: [] });
    component.decline('f1');

    const req = http.expectOne('/api/friends/f1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
    flushRefresh();

    expect(component.overview().incoming.length).toBe(0);
  });

  it("recharge et libère le bouton quand une action échoue", () => {
    const component = create();
    component.invite({ id: 'u1', name: 'Alice', relation: 'none' });

    http.expectOne('/api/friends/requests').flush({ message: 'Invitation déjà envoyée' }, { status: 409, statusText: 'Conflict' });
    flushRefresh();

    expect(component.isBusy('u1')).toBe(false);
  });

  it('chaque ami a un lien vers son profil pour demander un cours', () => {
    const fixture = TestBed.createComponent(FriendsPageComponent);
    http.expectOne('/api/friends').flush({ friends: [item()], incoming: [], outgoing: [] });
    http.expectOne('/api/friends/activity').flush({ items: [] });
    http.expectOne((r) => r.url === '/api/tracks/shared').flush({ items: [], page: 1, limit: 20, total: 0, pages: 1 });
    fixture.detectChanges();

    const link = fixture.nativeElement.querySelector('.profile-link') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/profile/u1');
  });

  it('le bouton Jammer invite l\'ami avec son identifiant', () => {
    const jam = TestBed.inject(JamService);
    const invite = vi.spyOn(jam, 'invite').mockImplementation(() => undefined);
    jam.status.set('idle');
    const fixture = TestBed.createComponent(FriendsPageComponent);
    http.expectOne('/api/friends').flush({ friends: [item()], incoming: [], outgoing: [] });
    http.expectOne('/api/friends/activity').flush({ items: [] });
    http.expectOne((r) => r.url === '/api/tracks/shared').flush({ items: [], page: 1, limit: 20, total: 0, pages: 1 });
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.jam-btn') as HTMLButtonElement).click();

    expect(invite).toHaveBeenCalledWith({ id: 'u1', name: 'Alice' });
  });

  it('le bouton Jammer est désactivé sans connexion au jam', () => {
    const fixture = TestBed.createComponent(FriendsPageComponent);
    http.expectOne('/api/friends').flush({ friends: [item()], incoming: [], outgoing: [] });
    http.expectOne('/api/friends/activity').flush({ items: [] });
    http.expectOne((r) => r.url === '/api/tracks/shared').flush({ items: [], page: 1, limit: 20, total: 0, pages: 1 });
    fixture.detectChanges();

    expect((fixture.nativeElement.querySelector('.jam-btn') as HTMLButtonElement).disabled).toBe(true);
  });

  it('choisir la batterie dans la liste d\'amis change mon instrument', () => {
    const fixture = TestBed.createComponent(FriendsPageComponent);
    http.expectOne('/api/friends').flush({ friends: [], incoming: [], outgoing: [] });
    http.expectOne('/api/friends/activity').flush({ items: [] });
    http.expectOne((r) => r.url === '/api/tracks/shared').flush({ items: [], page: 1, limit: 20, total: 0, pages: 1 });
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('[data-pick="drums"]') as HTMLButtonElement).click();

    expect(TestBed.inject(InstrumentService).selected()).toBe('drums');
  });
});
