import { inject, Injectable, signal } from '@angular/core';
import { RecorderService } from '../audio/recorder.service';
import { recordingTitle } from '../models/recording.model';
import { JamPerson, JamService } from './jam.service';
import { RecordingService } from './recording.service';

export type RecordingStatus = 'idle' | 'recording' | 'saving';

/** Durée maximale d'un enregistrement (le serveur refuse les fichiers de plus de 25 Mo). */
export const MAX_RECORDING_SECONDS = 600;

/**
 * Une session d'enregistrement de bout en bout : démarrer, arrêter, envoyer au serveur,
 * et partager avec mon partenaire de jam si je l'ai choisi.
 */
@Injectable({ providedIn: 'root' })
export class RecordingSessionService {
  private readonly recorder = inject(RecorderService);
  private readonly recordings = inject(RecordingService);
  private readonly jam = inject(JamService);

  readonly status = signal<RecordingStatus>('idle');
  readonly elapsed = this.recorder.elapsed;
  /** Partager l'enregistrement avec le partenaire du jam (coché par défaut). */
  readonly shareWithPartner = signal(true);
  /** Message affiché après la sauvegarde ou en cas de problème. */
  readonly message = signal<{ text: string; kind: 'ok' | 'error' } | null>(null);

  private startPartner: JamPerson | null = null;
  private limitTimer?: ReturnType<typeof setTimeout>;
  private messageTimer?: ReturnType<typeof setTimeout>;

  get supported(): boolean {
    return this.recorder.supported;
  }

  toggle(): void {
    if (this.status() === 'idle') this.start();
    else if (this.status() === 'recording') void this.finish();
  }

  start(): void {
    if (this.status() !== 'idle') return;
    this.message.set(null);
    if (!this.recorder.start()) {
      this.show("Votre navigateur ne permet pas d'enregistrer le son.", 'error');
      return;
    }
    this.startPartner = this.jam.partner();
    this.status.set('recording');
    this.limitTimer = setTimeout(() => void this.finish(), MAX_RECORDING_SECONDS * 1000);
  }

  /** Arrête, envoie, et prévient l'utilisateur. */
  async finish(): Promise<void> {
    if (this.status() !== 'recording') return;
    clearTimeout(this.limitTimer);
    this.status.set('saving');

    const clip = await this.recorder.stop();
    if (!clip || clip.blob.size === 0) {
      this.status.set('idle');
      this.show('Rien à enregistrer : aucun son n\'a été capté.', 'error');
      return;
    }

    const partner = this.jam.partner() ?? this.startPartner;
    const shareWith = this.shareWithPartner() && partner ? partner.id : null;
    this.recordings.upload(clip, recordingTitle(new Date(), partner?.name), shareWith).subscribe({
      next: () => {
        this.status.set('idle');
        this.show(
          shareWith && partner
            ? `Enregistrement sauvegardé et partagé avec ${partner.name}.`
            : 'Enregistrement sauvegardé.',
          'ok',
        );
      },
      error: (error: { error?: { message?: string } }) => {
        console.error("[Recording] Envoi de l'enregistrement impossible", error);
        this.status.set('idle');
        this.show(error.error?.message ?? "L'enregistrement n'a pas pu être envoyé.", 'error');
      },
    });
  }

  clearMessage(): void {
    this.message.set(null);
  }

  private show(text: string, kind: 'ok' | 'error'): void {
    this.message.set({ text, kind });
    clearTimeout(this.messageTimer);
    this.messageTimer = setTimeout(() => this.message.set(null), 8000);
  }
}
