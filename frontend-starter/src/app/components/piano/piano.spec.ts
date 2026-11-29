import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { PianoComponent } from './piano';
import { ALL_KEYS, BLACK_KEYS, WHITE_KEYS } from '../../shared/audio/piano-keys';
import { PianoService } from '../../shared/audio/piano.service';
import { JamService } from '../../shared/services/jam.service';

describe('PianoComponent', () => {
  let synth: { noteOn: ReturnType<typeof vi.fn>; noteOff: ReturnType<typeof vi.fn>; releaseAll: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    synth = { noteOn: vi.fn(), noteOff: vi.fn(), releaseAll: vi.fn() };
    TestBed.configureTestingModule({
      providers: [{ provide: PianoService, useValue: synth }],
    });
  });

  function create() {
    const fixture = TestBed.createComponent(PianoComponent);
    fixture.detectChanges();
    return fixture;
  }

  const keyDown = (code: string, extra: KeyboardEventInit = {}) =>
    document.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true, ...extra }));
  const keyUp = (code: string) => document.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));

  it('affiche 11 touches blanches et 7 touches noires avec leur lettre', () => {
    const fixture = create();
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelectorAll('.key.white').length).toBe(WHITE_KEYS.length);
    expect(el.querySelectorAll('.key.black').length).toBe(BLACK_KEYS.length);
    expect(el.querySelector('.key.white .label')?.textContent?.trim()).toBe('A');
  });

  it('appuyer sur une touche du clavier joue la note et allume la touche', () => {
    const fixture = create();

    keyDown('KeyA');
    fixture.detectChanges();

    expect(synth.noteOn).toHaveBeenCalledWith(60, 'piano');
    expect(fixture.nativeElement.querySelector('.key.white.active')).not.toBeNull();
  });

  it('relâcher la touche arrête la note', () => {
    const fixture = create();

    keyDown('KeyD');
    keyUp('KeyD');
    fixture.detectChanges();

    expect(synth.noteOff).toHaveBeenCalledWith(64, 'piano');
    expect(fixture.nativeElement.querySelector('.key.active')).toBeNull();
  });

  it('la répétition automatique du clavier ne rejoue pas la note', () => {
    create();

    keyDown('KeyG');
    keyDown('KeyG', { repeat: true });

    expect(synth.noteOn).toHaveBeenCalledTimes(1);
  });

  it('ignore les touches inconnues et les raccourcis avec Ctrl', () => {
    create();

    keyDown('KeyZ');
    keyDown('KeyA', { ctrlKey: true });

    expect(synth.noteOn).not.toHaveBeenCalled();
  });

  it('les touches noires se jouent avec W, E, T, Y, U, O, P', () => {
    create();

    keyDown('KeyW');
    expect(synth.noteOn).toHaveBeenCalledWith(61, 'piano');
    keyDown('KeyP');
    expect(synth.noteOn).toHaveBeenCalledWith(75, 'piano');
  });

  it('un clic de souris joue la note puis la relâche', () => {
    const fixture = create();
    const keys = fixture.nativeElement.querySelectorAll('.key.white') as NodeListOf<HTMLElement>;

    keys[3].dispatchEvent(new Event('pointerdown'));
    expect(synth.noteOn).toHaveBeenCalledWith(WHITE_KEYS[3].midi, 'piano');

    keys[3].dispatchEvent(new Event('pointerup'));
    expect(synth.noteOff).toHaveBeenCalledWith(WHITE_KEYS[3].midi, 'piano');
  });

  it('relâche tout quand la fenêtre perd le focus et à la destruction', () => {
    const fixture = create();
    keyDown('KeyA');
    keyDown('KeyS');

    fixture.componentInstance.onBlur();
    expect(fixture.componentInstance.active().size).toBe(0);
    expect(synth.releaseAll).toHaveBeenCalled();

    synth.releaseAll.mockClear();
    fixture.destroy();
    expect(synth.releaseAll).toHaveBeenCalled();
  });

  it('envoie chaque note jouée au partenaire du jam, avec l\'instrument piano', () => {
    create();
    const send = vi.spyOn(TestBed.inject(JamService), 'sendNote');

    keyDown('KeyA');
    keyUp('KeyA');

    expect(send).toHaveBeenCalledWith('piano', 60, true);
    expect(send).toHaveBeenCalledWith('piano', 60, false);
  });

  it('chaque touche du clavier est reliée à une note différente', () => {
    expect(new Set(ALL_KEYS.map((k) => k.code)).size).toBe(ALL_KEYS.length);
  });
});
