import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { MusicVisualizerComponent } from './music-visualizer';
import { AudioVisualizerService } from '../../shared/audio/audio-visualizer.service';

describe('MusicVisualizerComponent : scène plein écran', () => {
  let service: AudioVisualizerService;

  beforeEach(() => {
    // jsdom n'implémente pas le canvas : on évite le message d'erreur.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    service = TestBed.inject(AudioVisualizerService);
  });

  afterEach(() => vi.restoreAllMocks());

  function create() {
    const fixture = TestBed.createComponent(MusicVisualizerComponent);
    fixture.detectChanges();
    return fixture;
  }

  it("n'affiche aucune interface quand la scène est fermée", () => {
    const fixture = create();
    expect(fixture.nativeElement.querySelector('.scene-panel')).toBeNull();
    expect(fixture.nativeElement.querySelector('.scene-close')).toBeNull();
  });

  it('affiche le titre, la croix et les commandes quand la scène est ouverte', () => {
    const fixture = create();
    service.label.set('Fi leila · par Alice');
    service.hasTrack.set(true);
    service.sceneOpen.set(true);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.scene-title')?.textContent).toContain('Fi leila · par Alice');
    expect(el.querySelector('.scene-close')).not.toBeNull();
    expect(el.querySelector('.scene-play')).not.toBeNull();
    expect(el.querySelector('.scene-seek')).not.toBeNull();
    expect(el.classList.contains('scene-open')).toBe(true);
  });

  it("sans piste (jam entre amis), la scène n'affiche ni lecteur ni barre de progression", () => {
    const fixture = create();
    service.openScene('Jam avec Alice');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.scene-title')?.textContent).toContain('Jam avec Alice');
    expect(el.querySelector('.scene-eyebrow')?.textContent).toContain('Jam Room');
    expect(el.querySelector('.scene-play')).toBeNull();
    expect(el.querySelector('app-jam-stage')).not.toBeNull();
  });

  it('la croix referme la scène', () => {
    const fixture = create();
    service.sceneOpen.set(true);
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.scene-close') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(service.sceneOpen()).toBe(false);
    expect(fixture.nativeElement.querySelector('.scene-panel')).toBeNull();
  });

  it('Échap referme la scène seulement quand elle est ouverte', () => {
    const fixture = create();
    fixture.componentInstance.onEscape(); // fermée : rien ne se passe
    expect(service.sceneOpen()).toBe(false);

    service.sceneOpen.set(true);
    fixture.componentInstance.onEscape();
    expect(service.sceneOpen()).toBe(false);
  });

  it('le bouton affiche pause pendant la lecture et lecture quand elle est en pause', () => {
    const fixture = create();
    service.hasTrack.set(true);
    service.sceneOpen.set(true);
    service.paused.set(false);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('.scene-play') as HTMLButtonElement;
    expect(button.getAttribute('aria-label')).toBe('Pause');

    service.paused.set(true);
    fixture.detectChanges();
    expect(button.getAttribute('aria-label')).toBe('Lecture');
  });

  it('format affiche les secondes en minutes:secondes', () => {
    const fixture = create();
    expect(fixture.componentInstance.format(83)).toBe('1:23');
    expect(fixture.componentInstance.format(5)).toBe('0:05');
    expect(fixture.componentInstance.format(Number.NaN)).toBe('0:00');
  });

  it('la barre de progression déplace la lecture', () => {
    const fixture = create();
    const seek = vi.spyOn(service, 'seek');

    fixture.componentInstance.onSeek({ target: { value: '37.5' } } as unknown as Event);

    expect(seek).toHaveBeenCalledWith(37.5);
  });

  it("bloque le défilement de la page pendant que la scène est ouverte", () => {
    const fixture = create();
    service.sceneOpen.set(true);
    fixture.detectChanges();
    TestBed.tick();
    expect(document.documentElement.classList.contains('scene-lock')).toBe(true);

    service.sceneOpen.set(false);
    fixture.detectChanges();
    TestBed.tick();
    expect(document.documentElement.classList.contains('scene-lock')).toBe(false);
  });
});
