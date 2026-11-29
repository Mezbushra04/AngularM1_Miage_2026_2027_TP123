import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { JamBannerComponent } from './jam-banner';
import { AudioVisualizerService } from '../../shared/audio/audio-visualizer.service';
import { JamService } from '../../shared/services/jam.service';
import { RecordingSessionService } from '../../shared/services/recording-session.service';

describe('JamBannerComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'recordings', children: [] }])] }));

  function create() {
    const fixture = TestBed.createComponent(JamBannerComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('n\'affiche rien sans invitation ni jam', () => {
    const el: HTMLElement = create().nativeElement;
    expect(el.querySelector('.jam-banner')).toBeNull();
  });

  it('affiche l\'invitation avec l\'instrument de l\'inviteur et propose les autres', () => {
    const jam = TestBed.inject(JamService);
    jam.incoming.set({ roomId: 'r', from: { id: 'A', name: 'Alice' }, hostInstrument: 'drums' });
    const el: HTMLElement = create().nativeElement;

    expect(el.textContent).toContain('Alice');
    expect(el.textContent).toContain('Batterie');
    const choices = [...el.querySelectorAll<HTMLElement>('[data-choice]')].map((b) => b.dataset['choice']);
    expect(choices).toEqual(['piano', 'guitar']);
  });

  it('choisir un instrument accepte avec cet instrument, Refuser décline', () => {
    const jam = TestBed.inject(JamService);
    const accept = vi.spyOn(jam, 'accept').mockImplementation(() => undefined);
    const decline = vi.spyOn(jam, 'decline').mockImplementation(() => undefined);
    jam.incoming.set({ roomId: 'r', from: { id: 'A', name: 'Alice' }, hostInstrument: 'piano' });
    const el: HTMLElement = create().nativeElement;

    expect(el.querySelector('[data-choice="piano"]')).toBeNull();
    (el.querySelector('[data-choice="guitar"]') as HTMLButtonElement).click();
    (el.querySelector('.no') as HTMLButtonElement).click();

    expect(accept).toHaveBeenCalledWith('guitar');
    expect(decline).toHaveBeenCalled();
  });

  it('affiche l\'attente après l\'envoi d\'une invitation', () => {
    TestBed.inject(JamService).status.set('inviting');
    expect(create().nativeElement.textContent).toContain('en attente');
  });

  it('pendant un jam, propose de rouvrir la scène fermée', () => {
    const jam = TestBed.inject(JamService);
    const visualizer = TestBed.inject(AudioVisualizerService);
    jam.status.set('connected');
    jam.partner.set({ id: 'B', name: 'Léa' });
    const fixture = create();

    expect(fixture.nativeElement.textContent).toContain('Léa');
    (fixture.nativeElement.querySelector('.yes') as HTMLButtonElement).click();
    expect(visualizer.sceneOpen()).toBe(true);

    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.jam-banner')).toBeNull();
  });

  it('affiche les messages d\'information', () => {
    TestBed.inject(JamService).notice.set('Léa a quitté le jam.');
    expect(create().nativeElement.querySelector('.notice')?.textContent).toContain('Léa a quitté');
  });

  it('signale un enregistrement en cours quand la scène est fermée et permet de le terminer', () => {
    const session = TestBed.inject(RecordingSessionService);
    const toggle = vi.spyOn(session, 'toggle').mockImplementation(() => undefined);
    session.status.set('recording');
    const el: HTMLElement = create().nativeElement;

    expect(el.querySelector('.jam-banner.rec')?.textContent).toContain('Enregistrement en cours');
    (el.querySelector('[data-rec-stop]') as HTMLButtonElement).click();
    expect(toggle).toHaveBeenCalled();
  });

  it('n\'affiche pas l\'indicateur quand la scène est ouverte (elle a ses propres boutons)', () => {
    TestBed.inject(RecordingSessionService).status.set('recording');
    TestBed.inject(AudioVisualizerService).sceneOpen.set(true);
    expect(create().nativeElement.querySelector('.jam-banner.rec')).toBeNull();
  });

  it('après une sauvegarde, propose de voir mes enregistrements', () => {
    const session = TestBed.inject(RecordingSessionService);
    const visualizer = TestBed.inject(AudioVisualizerService);
    session.message.set({ text: 'Enregistrement sauvegardé.', kind: 'ok' });
    visualizer.sceneOpen.set(true);
    const fixture = create();

    expect(fixture.nativeElement.textContent).toContain('Enregistrement sauvegardé.');
    (fixture.nativeElement.querySelector('[data-see]') as HTMLButtonElement).click();

    expect(visualizer.sceneOpen()).toBe(false);
    expect(session.message()).toBeNull();
  });

  it('une erreur d\'enregistrement s\'affiche sans bouton de redirection', () => {
    TestBed.inject(RecordingSessionService).message.set({ text: 'Format audio non accepté', kind: 'error' });
    const el: HTMLElement = create().nativeElement;

    expect(el.textContent).toContain('Format audio non accepté');
    expect(el.querySelector('[data-see]')).toBeNull();
  });
});
