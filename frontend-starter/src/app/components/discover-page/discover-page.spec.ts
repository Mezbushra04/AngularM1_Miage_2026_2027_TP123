import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { HttpRequest, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { DiscoverPageComponent } from './discover-page';
import { Track } from '../../shared/models/track.model';

const track = (over: Partial<Track> = {}): Track => ({
  id: '1',
  title: 'Blues in A',
  originalName: 'a.mp3',
  mimeType: 'audio/mpeg',
  size: 1000,
  createdAt: '2026-11-20T10:00:00Z',
  visibility: 'public',
  style: 'Blues',
  bpm: 90,
  key: 'Am',
  ownerName: 'Alice',
  ...over,
});

const main = (r: HttpRequest<unknown>) => r.url === '/api/tracks/public' && r.params.get('limit') === '6';
const strip = (r: HttpRequest<unknown>) => r.url === '/api/tracks/public' && r.params.get('limit') === '4';
const page = (items: Track[] = [], total = items.length, pages = 1, p = 1) => ({ items, page: p, limit: 6, total, pages });

describe('DiscoverPageComponent', () => {
  let http: HttpTestingController;

  function create() {
    const fixture = TestBed.createComponent(DiscoverPageComponent);
    const component = fixture.componentInstance;
    return { fixture, component };
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('charge les pistes publiques récentes au démarrage', () => {
    const { component } = create();

    http.expectOne(strip).flush(page());
    const req = http.expectOne(main);
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('sort')).toBe('recent');
    req.flush(page([track()]));

    expect(component.tracks().length).toBe(1);
    expect(component.total()).toBe(1);
    expect(component.loading()).toBe(false);
  });

  it('affiche une erreur si le chargement échoue', () => {
    const { component } = create();

    http.expectOne(strip).flush(page());
    http
      .expectOne(main)
      .flush({ message: 'Boom' }, { status: 500, statusText: 'Server Error' });

    expect(component.error()).toBe('Boom');
    expect(component.tracks()).toEqual([]);
  });

  it('hasFilters reflète les filtres saisis et reset les efface', () => {
    const { component } = create();
    http.expectOne(strip).flush(page());
    http.expectOne(main).flush(page());

    expect(component.hasFilters()).toBe(false);
    component.filters.patchValue({ style: 'Rock', bpmMin: 100 }, { emitEvent: false });
    expect(component.hasFilters()).toBe(true);

    component.reset();
    http.expectOne(main).flush(page());
    expect(component.hasFilters()).toBe(false);
    expect(component.page()).toBe(1);
  });

  it('envoie les filtres au serveur lors du rechargement', () => {
    const { component } = create();
    http.expectOne(strip).flush(page());
    http.expectOne(main).flush(page());

    component.filters.patchValue({ q: 'blues', style: 'Blues', bpmMax: 120 }, { emitEvent: false });
    component.load();

    const req = http.expectOne(main);
    expect(req.request.params.get('q')).toBe('blues');
    expect(req.request.params.get('style')).toBe('Blues');
    expect(req.request.params.get('bpmMax')).toBe('120');
    req.flush(page());
  });

  it('go() change de page et recharge', () => {
    const { component } = create();
    http.expectOne(strip).flush(page());
    http.expectOne(main).flush(page([], 20, 4));

    component.go(3);
    const req = http.expectOne(main);
    expect(req.request.params.get('page')).toBe('3');
    req.flush(page([], 20, 4, 3));
    expect(component.pages()).toBe(4);
  });

  it("signale une erreur de lecture quand l'audio est refusé", () => {
    const { component } = create();
    http.expectOne(strip).flush(page());
    http.expectOne(main).flush(page([track()]));

    component.play(track());
    // La réponse audio est un Blob : une erreur n'a donc pas de message JSON lisible.
    http.expectOne('/api/tracks/1/audio').flush(new Blob(), { status: 404, statusText: 'Not Found' });

    expect(component.audioError()).toBe('Erreur de lecture audio');
    expect(component.nowPlaying()).toBeNull();
  });

  function start(items: Track[] = [track()], trending: Track[] = []) {
    const { fixture, component } = create();
    fixture.detectChanges();
    http.expectOne(strip).flush(page(trending));
    http.expectOne(main).flush(page(items));
    fixture.detectChanges();
    return { fixture, component };
  }
  const q = (f: { nativeElement: HTMLElement }, sel: string) => f.nativeElement.querySelector(sel) as HTMLElement | null;

  it('affiche les pistes en cartes avec likes et écoutes', () => {
    const { fixture } = start([track({ likeCount: 12, plays: 1250, liked: true })]);
    const card = q(fixture, '[data-track]')!;
    expect(card.textContent).toContain('Blues in A');
    expect(card.textContent).toContain('12');
    expect(card.textContent).toContain('1,2 k');
    expect(q(fixture, '[data-like="1"]')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('n\'affiche la rubrique Tendances que s\'il y a des pistes populaires', () => {
    expect(q(start().fixture, '[data-trending]')).toBeNull();
  });

  it('affiche la rubrique Tendances sans les pistes jamais aimées ni écoutées', () => {
    const { fixture, component } = create();
    fixture.detectChanges();
    http.expectOne(strip).flush(page([track({ id: 'a', likeCount: 3 }), track({ id: 'b', likeCount: 0, plays: 0 })]));
    http.expectOne(main).flush(page());
    fixture.detectChanges();
    expect(component.trending().map((t) => t.id)).toEqual(['a']);
    expect(q(fixture, '[data-trending]')).not.toBeNull();
  });

  it('aimer une piste met à jour le compteur partout', () => {
    const { fixture, component } = start([track({ likeCount: 1 })], [track({ likeCount: 1 })]);
    (q(fixture, '[data-like="1"]') as HTMLButtonElement).click();
    const req = http.expectOne('/api/tracks/1/like');
    expect(req.request.method).toBe('POST');
    req.flush({ liked: true, likeCount: 2 });
    expect(component.tracks()[0].likeCount).toBe(2);
    expect(component.tracks()[0].liked).toBe(true);
    expect(component.trending()[0].likeCount).toBe(2);
  });

  it('affiche l\'erreur si le like est refusé', () => {
    const { component } = start();
    component.like(track());
    http.expectOne('/api/tracks/1/like').flush({ message: 'Piste publique introuvable' }, { status: 404, statusText: 'NF' });
    expect(component.error()).toBe('Piste publique introuvable');
  });

  it('le tri « Populaires » recharge avec sort=trending', () => {
    const { fixture, component } = start();
    (q(fixture, '[data-sort="trending"]') as HTMLButtonElement).click();
    const req = http.expectOne(main);
    expect(req.request.params.get('sort')).toBe('trending');
    req.flush(page());
    expect(component.sort()).toBe('trending');
  });

  it('un chip de style filtre puis se désactive au second clic', () => {
    const { fixture, component } = start();
    vi.useFakeTimers();
    (q(fixture, '[data-style="Rock"]') as HTMLButtonElement).click();
    expect(component.filters.controls.style.value).toBe('Rock');
    (q(fixture, '[data-style="Rock"]') as HTMLButtonElement).click();
    expect(component.filters.controls.style.value).toBe('');
    vi.advanceTimersByTime(400);
    vi.useRealTimers();
    http.match(main).forEach((r) => r.flush(page()));
  });

  it('les filtres tonalité / BPM sont repliés par défaut', () => {
    const { fixture } = start();
    expect(q(fixture, '.filters')).toBeNull();
    (q(fixture, '[data-toggle-filters]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(q(fixture, '.filters')).not.toBeNull();
  });

  it('jouer une piste compte une écoute et met à jour le compteur', () => {
    URL.createObjectURL = () => 'blob:test';
    URL.revokeObjectURL = () => undefined;
    const { component } = start([track({ plays: 4 })]);
    component.play(track({ plays: 4 }));
    http.expectOne('/api/tracks/1/audio').flush(new Blob(['x']));
    http.expectOne('/api/tracks/1/play').flush({ plays: 5 });
    expect(component.tracks()[0].plays).toBe(5);
  });

  it('bascule sur l\'onglet Musiciens', () => {
    const { fixture } = start();
    (q(fixture, '[data-tab="musicians"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    http.expectOne((r) => r.url === '/api/musicians').flush({ items: [] });
    fixture.detectChanges();
    expect(q(fixture, 'app-musicians-tab')).not.toBeNull();
    expect(q(fixture, '[data-track]')).toBeNull();
  });
});
