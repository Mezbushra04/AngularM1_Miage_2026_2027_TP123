import { beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { RecordingsPageComponent } from './recordings-page';
import { Recording } from '../../shared/models/recording.model';

const rec = (over: Partial<Recording> = {}): Recording => ({
  id: 'r1',
  title: 'Jam du 27/11 à 11:49 avec Léa',
  mimeType: 'audio/webm',
  size: 1000,
  durationSec: 75,
  createdAt: '2026-11-27T10:49:00Z',
  ownerId: 'me',
  ownerName: 'Moi',
  mine: true,
  sharedWithNames: ['Léa'],
  ...over,
});

describe('RecordingsPageComponent', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    URL.createObjectURL = () => 'blob:fake';
    URL.revokeObjectURL = () => undefined;
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  function create(response = { mine: [rec()], shared: [rec({ id: 'r2', mine: false, ownerName: 'Alice', title: 'Jam avec Alice', sharedWithNames: [] })] }) {
    const fixture = TestBed.createComponent(RecordingsPageComponent);
    http.expectOne('/api/recordings').flush(response);
    fixture.detectChanges();
    return fixture;
  }

  it('charge et affiche mes enregistrements avec durée et partage', () => {
    const el: HTMLElement = create().nativeElement;
    const first = el.querySelector('.card .row-item') as HTMLElement;

    expect(first.textContent).toContain('Jam du 27/11 à 11:49 avec Léa');
    expect(first.textContent).toContain('1:15');
    expect(first.textContent).toContain('partagé avec Léa');
  });

  it('un enregistrement non partagé est marqué privé', () => {
    const el: HTMLElement = create({ mine: [rec({ sharedWithNames: [] })], shared: [] }).nativeElement;
    expect(el.textContent).toContain('privé');
  });

  it('affiche aussi ceux que des amis ont partagés avec moi, avec le nom de l\'auteur', () => {
    const cards = create().nativeElement.querySelectorAll('.card');
    expect(cards[1].textContent).toContain('Jam avec Alice');
    expect(cards[1].textContent).toContain('de Alice');
  });

  it('affiche un message quand il n\'y a rien', () => {
    const el: HTMLElement = create({ mine: [], shared: [] }).nativeElement;
    expect(el.textContent).toContain('Aucun enregistrement pour l\'instant');
    expect(el.textContent).toContain('Personne n\'a encore partagé');
  });

  it('affiche une erreur si le chargement échoue', () => {
    const fixture = TestBed.createComponent(RecordingsPageComponent);
    http.expectOne('/api/recordings').flush({ message: 'Boum' }, { status: 500, statusText: 'KO' });
    fixture.detectChanges();

    expect(fixture.componentInstance.error()).toBe('Boum');
    expect(fixture.nativeElement.querySelector('.error')?.textContent).toContain('Boum');
  });

  it('écouter charge le son et affiche le lecteur', () => {
    const fixture = create();
    (fixture.nativeElement.querySelector('.play') as HTMLButtonElement).click();
    http.expectOne('/api/tracks/r1/audio').flush(new Blob(['x']));
    fixture.detectChanges();

    expect(fixture.componentInstance.nowPlaying()?.id).toBe('r1');
    expect(fixture.nativeElement.querySelector('audio')).not.toBeNull();
  });

  it('une erreur de lecture est signalée', () => {
    const fixture = create();
    (fixture.nativeElement.querySelector('.play') as HTMLButtonElement).click();
    http.expectOne('/api/tracks/r1/audio').flush(new Blob(['x']), { status: 404, statusText: 'KO' });

    expect(fixture.componentInstance.audioError()).toBe('Erreur de lecture audio');
  });

  it('supprimer demande d\'abord confirmation, puis supprime', () => {
    const fixture = create();
    (fixture.nativeElement.querySelector('[data-remove]') as HTMLButtonElement).click();
    fixture.detectChanges();
    http.expectNone('/api/tracks/r1');
    expect(fixture.nativeElement.querySelector('[data-confirm]')).not.toBeNull();

    (fixture.nativeElement.querySelector('[data-confirm]') as HTMLButtonElement).click();
    http.expectOne('/api/tracks/r1').flush(null);
    fixture.detectChanges();

    expect(fixture.componentInstance.mine().length).toBe(0);
  });

  it('on peut annuler la suppression', () => {
    const fixture = create();
    fixture.componentInstance.remove(rec());
    fixture.componentInstance.cancelRemove();
    expect(fixture.componentInstance.confirmingId()).toBe('');
    http.expectNone('/api/tracks/r1');
  });

  it('supprimer l\'enregistrement en cours d\'écoute ferme le lecteur', () => {
    const fixture = create();
    fixture.componentInstance.play(rec());
    http.expectOne('/api/tracks/r1/audio').flush(new Blob(['x']));
    fixture.componentInstance.remove(rec());
    fixture.componentInstance.remove(rec());
    http.expectOne('/api/tracks/r1').flush(null);

    expect(fixture.componentInstance.nowPlaying()).toBeNull();
    expect(fixture.componentInstance.audioUrl()).toBe('');
  });

  it('seuls mes enregistrements ont un bouton supprimer', () => {
    const cards = create().nativeElement.querySelectorAll('.card');
    expect(cards[0].querySelector('[data-remove]')).not.toBeNull();
    expect(cards[1].querySelector('[data-remove]')).toBeNull();
  });

  it('le téléchargement demande le son au serveur', () => {
    const fixture = create();
    fixture.componentInstance.download(rec());
    http.expectOne('/api/tracks/r1/audio').flush(new Blob(['x']));
  });
});
