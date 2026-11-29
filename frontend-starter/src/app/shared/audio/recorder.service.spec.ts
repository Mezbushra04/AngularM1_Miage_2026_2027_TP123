import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { AudioVisualizerService } from './audio-visualizer.service';
import { MEDIA_RECORDER, RecorderService } from './recorder.service';

/** Faux MediaRecorder : on déclenche à la main les données et l'arrêt. */
class FakeRecorder {
  static supported = ['audio/webm;codecs=opus', 'audio/webm'];
  static last: FakeRecorder;
  static isTypeSupported = (type: string) => FakeRecorder.supported.includes(type);
  mimeType: string;
  state = 'inactive';
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  startedWith?: number;
  constructor(public stream: unknown, public options?: { mimeType?: string }) {
    this.mimeType = options?.mimeType ?? '';
    FakeRecorder.last = this;
  }
  start(timeslice?: number) {
    this.startedWith = timeslice;
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
    this.onstop?.();
  }
  emit(text: string) {
    this.ondataavailable?.({ data: new Blob([text]) });
  }
}

describe('RecorderService', () => {
  let recorder: RecorderService;
  let visualizer: AudioVisualizerService;

  beforeEach(() => {
    vi.useFakeTimers();
    FakeRecorder.supported = ['audio/webm;codecs=opus', 'audio/webm'];
    TestBed.configureTestingModule({
      providers: [{ provide: MEDIA_RECORDER, useValue: FakeRecorder }],
    });
    visualizer = TestBed.inject(AudioVisualizerService);
    vi.spyOn(visualizer, 'recordingStream').mockReturnValue({} as MediaStream);
    recorder = TestBed.inject(RecorderService);
  });

  afterEach(() => vi.useRealTimers());

  it('démarre et passe en mode enregistrement avec le meilleur format disponible', () => {
    expect(recorder.start()).toBe(true);

    expect(recorder.recording()).toBe(true);
    expect(FakeRecorder.last.options?.mimeType).toBe('audio/webm;codecs=opus');
    expect(FakeRecorder.last.startedWith).toBe(1000);
  });

  it('choisit un autre format si le premier n\'est pas géré', () => {
    FakeRecorder.supported = ['audio/ogg;codecs=opus'];
    recorder.start();
    expect(FakeRecorder.last.options?.mimeType).toBe('audio/ogg;codecs=opus');
  });

  it('laisse le navigateur choisir si aucun format de la liste n\'est géré', () => {
    FakeRecorder.supported = [];
    recorder.start();
    expect(FakeRecorder.last.options).toBeUndefined();
  });

  it('compte les secondes écoulées', () => {
    recorder.start();
    vi.advanceTimersByTime(3200);
    expect(recorder.elapsed()).toBe(3);
  });

  it('stop retourne le son enregistré avec sa durée et son type sans paramètres', async () => {
    recorder.start();
    FakeRecorder.last.emit('abc');
    FakeRecorder.last.emit('def');
    vi.advanceTimersByTime(4000);

    const clip = await recorder.stop();

    expect(clip?.blob.size).toBe(6);
    expect(clip?.mimeType).toBe('audio/webm');
    expect(clip?.durationSec).toBe(4);
    expect(recorder.recording()).toBe(false);
  });

  it('ignore les morceaux de données vides', async () => {
    recorder.start();
    FakeRecorder.last.ondataavailable?.({ data: new Blob([]) });
    const clip = await recorder.stop();
    expect(clip?.blob.size).toBe(0);
  });

  it('stop sans enregistrement en cours retourne null', async () => {
    expect(await recorder.stop()).toBeNull();
  });

  it('ne démarre pas deux fois', () => {
    recorder.start();
    const first = FakeRecorder.last;
    expect(recorder.start()).toBe(false);
    expect(FakeRecorder.last).toBe(first);
  });

  it('refuse de démarrer sans flux audio', () => {
    vi.spyOn(visualizer, 'recordingStream').mockReturnValue(null);
    expect(recorder.start()).toBe(false);
    expect(recorder.recording()).toBe(false);
  });

  it('un nouvel enregistrement est possible après stop', async () => {
    recorder.start();
    await recorder.stop();
    expect(recorder.start()).toBe(true);
  });
});

describe('RecorderService sans MediaRecorder', () => {
  it('indique que ce n\'est pas pris en charge', () => {
    TestBed.configureTestingModule({ providers: [{ provide: MEDIA_RECORDER, useValue: undefined }] });
    const recorder = TestBed.inject(RecorderService);

    expect(recorder.supported).toBe(false);
    expect(recorder.start()).toBe(false);
  });
});
