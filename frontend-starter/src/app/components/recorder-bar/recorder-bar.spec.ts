import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { RecorderBarComponent } from './recorder-bar';
import { MEDIA_RECORDER } from '../../shared/audio/recorder.service';
import { JamService } from '../../shared/services/jam.service';
import { RecordingSessionService } from '../../shared/services/recording-session.service';

describe('RecorderBarComponent', () => {
  // jsdom n'a pas de MediaRecorder : on en déclare un pour que le bouton soit actif.
  beforeEach(() => TestBed.configureTestingModule({ providers: [{ provide: MEDIA_RECORDER, useValue: class {} }] }));

  function create() {
    const fixture = TestBed.createComponent(RecorderBarComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('propose d\'enregistrer au repos', () => {
    const el: HTMLElement = create().nativeElement;
    expect(el.querySelector('.rec')?.textContent).toContain('Enregistrer');
  });

  it('cliquer lance l\'enregistrement', () => {
    const session = TestBed.inject(RecordingSessionService);
    const toggle = vi.spyOn(session, 'toggle').mockImplementation(() => undefined);
    (create().nativeElement.querySelector('.rec') as HTMLButtonElement).click();
    expect(toggle).toHaveBeenCalled();
  });

  it('pendant l\'enregistrement, affiche Terminer et le chronomètre', () => {
    const session = TestBed.inject(RecordingSessionService);
    session.status.set('recording');
    (session.elapsed as unknown as { set(v: number): void }).set(75);
    const fixture = create();

    expect(fixture.nativeElement.querySelector('.rec.stop').textContent).toContain('Terminer');
    expect(fixture.nativeElement.querySelector('.time').textContent).toContain('1:15');
    expect(fixture.nativeElement.querySelector('.recorder.live')).not.toBeNull();
  });

  it('pendant la sauvegarde, affiche un message d\'attente', () => {
    TestBed.inject(RecordingSessionService).status.set('saving');
    expect(create().nativeElement.textContent).toContain('Sauvegarde en cours');
  });

  it('propose de partager avec le partenaire du jam et mémorise le choix', () => {
    TestBed.inject(JamService).partner.set({ id: 'u1', name: 'Léa' });
    const session = TestBed.inject(RecordingSessionService);
    const fixture = create();
    const box = fixture.nativeElement.querySelector('.share input') as HTMLInputElement;

    expect(fixture.nativeElement.querySelector('.share').textContent).toContain('Partager avec Léa');
    expect(box.checked).toBe(true);
    box.checked = false;
    box.dispatchEvent(new Event('change'));
    expect(session.shareWithPartner()).toBe(false);
  });

  it('sans jam, pas de case de partage', () => {
    expect(create().nativeElement.querySelector('.share')).toBeNull();
  });

  it('le bouton est grisé quand le navigateur ne sait pas enregistrer', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: MEDIA_RECORDER, useValue: undefined }] });
    const el: HTMLElement = create().nativeElement;

    expect((el.querySelector('.rec') as HTMLButtonElement).disabled).toBe(true);
    expect(el.textContent).toContain('Non disponible');
  });
});
