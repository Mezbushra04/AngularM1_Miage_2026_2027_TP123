import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Component, ElementRef, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { averageLevel, computeBars, envelopeAt } from './audio-bars';
import { AudioVisualizeDirective } from './audio-visualize.directive';
import { AudioVisualizerService } from './audio-visualizer.service';

describe('computeBars / averageLevel', () => {
  it('retourne le nombre de barres demandé, entre 0 et 1', () => {
    const data = new Uint8Array(128).fill(255);
    const bars = computeBars(data, 16);

    expect(bars.length).toBe(16);
    expect(bars.every((b) => b >= 0 && b <= 1)).toBe(true);
    expect(bars[0]).toBe(1);
  });

  it('un silence donne des barres à zéro', () => {
    const bars = computeBars(new Uint8Array(128), 8);
    expect(bars.every((b) => b === 0)).toBe(true);
    expect(averageLevel(new Uint8Array(128))).toBe(0);
  });

  it('chaque barre regroupe des fréquences voisines', () => {
    const data = new Uint8Array(100);
    data.fill(255, 0, 15); // seules les premières fréquences sont fortes
    const bars = computeBars(data, 4);

    expect(bars[0]).toBeGreaterThan(0.9);
    expect(bars[3]).toBe(0);
  });

  it('averageLevel reste entre 0 et 1', () => {
    const level = averageLevel(new Uint8Array(64).fill(128));
    expect(level).toBeGreaterThan(0.45);
    expect(level).toBeLessThan(0.55);
  });

  it("ne plante pas avec peu de données ou pas de données", () => {
    expect(computeBars([], 4)).toEqual([0, 0, 0, 0]);
    expect(averageLevel([])).toBe(0);
  });
});

describe('envelopeAt', () => {
  it('renvoie les valeurs aux extrémités', () => {
    const heights = [0.2, 0.8, 0.4];
    expect(envelopeAt(heights, 0)).toBeCloseTo(0.2);
    expect(envelopeAt(heights, 1)).toBeCloseTo(0.4);
  });

  it('interpole entre deux barres', () => {
    expect(envelopeAt([0, 1], 0.5)).toBeCloseTo(0.5);
    expect(envelopeAt([0, 1, 0], 0.25)).toBeCloseTo(0.5);
  });

  it('borne x entre 0 et 1 et gère un tableau vide', () => {
    expect(envelopeAt([0.3, 0.9], -2)).toBeCloseTo(0.3);
    expect(envelopeAt([0.3, 0.9], 5)).toBeCloseTo(0.9);
    expect(envelopeAt([], 0.5)).toBe(0);
  });
});

describe('AudioVisualizerService', () => {
  const original = window.AudioContext;

  afterEach(() => {
    window.AudioContext = original;
  });

  it("ne plante pas quand le navigateur n'a pas Web Audio", () => {
    (window as unknown as { AudioContext?: unknown }).AudioContext = undefined;
    const service = TestBed.inject(AudioVisualizerService);

    service.attach(document.createElement('audio'));

    expect(service.playing()).toBe(false);
    expect(service.readData()).toBeNull();
  });

  it("branche l'élément audio sur l'analyseur et passe en lecture", () => {
    const connect = vi.fn();
    const createMediaElementSource = vi.fn(() => ({ connect }));
    const analyser = {
      fftSize: 0,
      smoothingTimeConstant: 0,
      frequencyBinCount: 16,
      connect: vi.fn(),
      getByteFrequencyData: vi.fn(),
    };
    class FakeContext {
      destination = {};
      createAnalyser() {
        return analyser;
      }
      createMediaElementSource = createMediaElementSource;
      resume() {
        return Promise.resolve();
      }
    }
    window.AudioContext = FakeContext as unknown as typeof AudioContext;

    const service = TestBed.inject(AudioVisualizerService);
    const element = document.createElement('audio');
    service.attach(element);
    service.attach(element); // un même élément ne doit être branché qu'une fois

    expect(service.playing()).toBe(true);
    expect(createMediaElementSource).toHaveBeenCalledTimes(1);
    expect(analyser.connect).toHaveBeenCalledTimes(1);
    expect(service.readData()?.length).toBe(16);

    service.stop();
    expect(service.playing()).toBe(false);
  });
});


/** Faux élément audio : seulement ce que le service lit et modifie. */
function fakeAudio(src = 'blob:a', over: Partial<HTMLAudioElement> = {}) {
  const audio = document.createElement('audio');
  Object.defineProperty(audio, 'currentSrc', { value: src, configurable: true });
  Object.defineProperty(audio, 'duration', { value: 200, configurable: true });
  Object.defineProperty(audio, 'paused', { value: false, configurable: true, writable: true });
  audio.currentTime = 0;
  Object.assign(audio, over);
  return audio;
}

describe('AudioVisualizerService : mode scène', () => {
  let service: AudioVisualizerService;

  beforeEach(() => {
    service = TestBed.inject(AudioVisualizerService);
  });

  it("begin ouvre la scène avec le titre quand une piste démarre", () => {
    service.begin(fakeAudio('blob:a'), 'Fi leila · par Alice');

    expect(service.sceneOpen()).toBe(true);
    expect(service.label()).toBe('Fi leila · par Alice');
    expect(service.duration()).toBe(200);
  });

  it('la même piste qui reprend après une pause ne rouvre pas la scène', () => {
    const audio = fakeAudio('blob:a');
    service.begin(audio, 'Titre');
    service.closeScene();

    service.begin(audio, 'Titre'); // reprise de la même piste
    expect(service.sceneOpen()).toBe(false);

    const next = fakeAudio('blob:b'); // une autre piste démarre
    service.begin(next, 'Autre');
    expect(service.sceneOpen()).toBe(true);
  });

  it("sync recopie le temps, la durée et l'état pause, mais ignore un autre élément", () => {
    const audio = fakeAudio('blob:a');
    service.begin(audio, 'T');

    audio.currentTime = 42;
    (audio as unknown as { paused: boolean }).paused = true;
    service.sync(audio);
    expect(service.currentTime()).toBe(42);
    expect(service.paused()).toBe(true);

    const other = fakeAudio('blob:z');
    other.currentTime = 99;
    service.sync(other);
    expect(service.currentTime()).toBe(42);
  });

  it('togglePlay met en pause une lecture en cours et relance une piste en pause', () => {
    const audio = fakeAudio('blob:a');
    audio.pause = vi.fn();
    audio.play = vi.fn(() => Promise.resolve());
    service.begin(audio, 'T');

    service.togglePlay();
    expect(audio.pause).toHaveBeenCalled();

    (audio as unknown as { paused: boolean }).paused = true;
    service.togglePlay();
    expect(audio.play).toHaveBeenCalled();
  });

  it('seek déplace la lecture et refuse une valeur invalide', () => {
    const audio = fakeAudio('blob:a');
    service.begin(audio, 'T');

    service.seek(75);
    expect(audio.currentTime).toBe(75);
    expect(service.currentTime()).toBe(75);

    service.seek(Number.NaN);
    expect(audio.currentTime).toBe(75);
  });

  it("release referme la scène quand l'élément audio disparaît", () => {
    const audio = fakeAudio('blob:a');
    service.begin(audio, 'T');

    service.release(fakeAudio('blob:autre')); // un autre élément : rien ne change
    expect(service.sceneOpen()).toBe(true);

    service.release(audio);
    expect(service.sceneOpen()).toBe(false);
    expect(service.duration()).toBe(0);
    expect(service.paused()).toBe(true);
  });
});

@Component({
  imports: [AudioVisualizeDirective],
  template: '<audio [appVisualize]="title()" #player></audio>',
})
class HostComponent {
  readonly title = signal('Mon titre');
  readonly player = viewChild.required<ElementRef<HTMLAudioElement>>('player');
}

describe('AudioVisualizeDirective', () => {
  let service: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    service = {
      attach: vi.fn(),
      begin: vi.fn(),
      stop: vi.fn(),
      sync: vi.fn(),
      release: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: AudioVisualizerService, useValue: service }],
    });
  });

  it("démarre l'analyse et la scène, avec le titre, quand la lecture commence", () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const audio = fixture.componentInstance.player().nativeElement;

    audio.dispatchEvent(new Event('play'));

    expect(service['attach']).toHaveBeenCalledWith(audio);
    expect(service['begin']).toHaveBeenCalledWith(audio, 'Mon titre');
  });

  it("arrête l'animation à la pause et à la fin", () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const audio = fixture.componentInstance.player().nativeElement;

    audio.dispatchEvent(new Event('pause'));
    audio.dispatchEvent(new Event('ended'));

    expect(service['stop']).toHaveBeenCalledTimes(2);
  });

  it('synchronise le temps pendant la lecture', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const audio = fixture.componentInstance.player().nativeElement;

    audio.dispatchEvent(new Event('timeupdate'));
    audio.dispatchEvent(new Event('durationchange'));

    expect(service['sync']).toHaveBeenCalledWith(audio);
    expect(service['sync']).toHaveBeenCalledTimes(2);
  });

  it("libère la scène quand l'élément audio est détruit", () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const audio = fixture.componentInstance.player().nativeElement;

    fixture.destroy();

    expect(service['release']).toHaveBeenCalledWith(audio);
  });
});

describe('AudioVisualizerService : flux d\'enregistrement', () => {
  it('branche l\'analyseur sur un flux enregistrable, créé une seule fois', () => {
    const service = TestBed.inject(AudioVisualizerService);
    const stream = {} as MediaStream;
    const analyser = { connect: vi.fn() };
    const createMediaStreamDestination = vi.fn(() => ({ stream }));
    vi.spyOn(service, 'ensureAudio').mockReturnValue({
      context: { createMediaStreamDestination } as unknown as AudioContext,
      analyser: analyser as unknown as AnalyserNode,
    });

    expect(service.recordingStream()).toBe(stream);
    expect(service.recordingStream()).toBe(stream);

    expect(createMediaStreamDestination).toHaveBeenCalledTimes(1);
    expect(analyser.connect).toHaveBeenCalledTimes(1);
  });

  it('retourne null sans Web Audio', () => {
    const service = TestBed.inject(AudioVisualizerService);
    vi.spyOn(service, 'ensureAudio').mockReturnValue(null);
    expect(service.recordingStream()).toBeNull();
  });

  it('retourne null si le navigateur refuse de créer le flux', () => {
    const service = TestBed.inject(AudioVisualizerService);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(service, 'ensureAudio').mockReturnValue({
      context: { createMediaStreamDestination: () => { throw new Error('non'); } } as unknown as AudioContext,
      analyser: { connect: vi.fn() } as unknown as AnalyserNode,
    });
    expect(service.recordingStream()).toBeNull();
  });
});
