import { inject, Injectable, InjectionToken, signal } from '@angular/core';
import { AudioVisualizerService } from './audio-visualizer.service';

/** Le MediaRecorder du navigateur (remplaçable dans les tests, absent sur certains navigateurs). */
export const MEDIA_RECORDER = new InjectionToken<typeof MediaRecorder | undefined>('MEDIA_RECORDER', {
  providedIn: 'root',
  factory: () => (typeof MediaRecorder === 'undefined' ? undefined : MediaRecorder),
});

export interface RecordedClip {
  blob: Blob;
  durationSec: number;
  mimeType: string;
}

/** Formats essayés dans l'ordre ; tous sont acceptés par le serveur. */
const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];

/**
 * Enregistre tout ce qu'on entend : la musique de fond, mes instruments et ceux de
 * mon partenaire. Le son est capturé juste avant les haut-parleurs (voir
 * AudioVisualizerService.recordingStream), pas avec un micro : pas d'écho ni de bruit.
 */
@Injectable({ providedIn: 'root' })
export class RecorderService {
  private readonly visualizer = inject(AudioVisualizerService);
  private readonly Recorder = inject(MEDIA_RECORDER);

  readonly recording = signal(false);
  /** Secondes écoulées depuis le début de l'enregistrement. */
  readonly elapsed = signal(0);

  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private startedAt = 0;
  private ticker?: ReturnType<typeof setInterval>;

  get supported(): boolean {
    return this.Recorder !== undefined;
  }

  /** Démarre l'enregistrement ; retourne false si le navigateur ne sait pas le faire. */
  start(): boolean {
    if (this.recorder || !this.Recorder) return false;
    const stream = this.visualizer.recordingStream();
    if (!stream) return false;

    const mimeType = MIME_CANDIDATES.find((type) => this.Recorder?.isTypeSupported?.(type));
    try {
      this.recorder = new this.Recorder(stream, mimeType ? { mimeType } : undefined);
    } catch (error) {
      console.error("[Recorder] Impossible de démarrer l'enregistrement", error);
      return false;
    }

    this.chunks = [];
    this.recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) this.chunks.push(event.data);
    };
    this.recorder.onerror = (event) => console.error("[Recorder] Erreur d'enregistrement", event);
    this.recorder.start(1000);

    this.startedAt = Date.now();
    this.elapsed.set(0);
    this.recording.set(true);
    this.ticker = setInterval(() => this.elapsed.set(Math.floor((Date.now() - this.startedAt) / 1000)), 250);
    return true;
  }

  /** Arrête l'enregistrement et retourne le son obtenu (null si rien n'était en cours). */
  stop(): Promise<RecordedClip | null> {
    const recorder = this.recorder;
    if (!recorder) return Promise.resolve(null);

    return new Promise((resolve) => {
      recorder.onstop = () => {
        const mimeType = (recorder.mimeType || 'audio/webm').split(';')[0];
        const durationSec = Math.max(1, Math.round((Date.now() - this.startedAt) / 1000));
        resolve({ blob: new Blob(this.chunks, { type: mimeType }), durationSec, mimeType });
      };
      clearInterval(this.ticker);
      this.recorder = null;
      this.recording.set(false);
      try {
        recorder.stop();
      } catch (error) {
        console.error("[Recorder] Arrêt impossible", error);
        resolve(null);
      }
    });
  }
}
