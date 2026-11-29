import { EqualizerComponent } from '../../shared/ui/equalizer';
import { DatePipe } from '@angular/common';
import { Component, inject, OnDestroy, signal } from '@angular/core';
import { Recording, formatDuration } from '../../shared/models/recording.model';
import { RecordingService } from '../../shared/services/recording.service';

/** Page « Mes enregistrements » : mes sessions enregistrées et celles que des amis ont partagées avec moi. */
@Component({
  imports: [EqualizerComponent, DatePipe],
  templateUrl: './recordings-page.html',
  styleUrl: './recordings-page.css',
})
export class RecordingsPageComponent implements OnDestroy {
  private readonly api = inject(RecordingService);

  readonly mine = signal<Recording[]>([]);
  readonly shared = signal<Recording[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');

  readonly audioUrl = signal('');
  readonly nowPlaying = signal<Recording | null>(null);
  readonly audioError = signal('');
  /** Enregistrement dont la suppression attend une confirmation (deuxième clic). */
  readonly confirmingId = signal('');

  readonly format = formatDuration;

  constructor() {
    this.refresh();
  }

  ngOnDestroy(): void {
    this.revokeUrl();
  }

  refresh(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.list().subscribe({
      next: (response) => {
        this.mine.set(response.mine);
        this.shared.set(response.shared);
        this.loading.set(false);
      },
      error: (error: { error?: { message?: string } }) => {
        console.error('[RecordingsPage] Chargement impossible', error);
        this.error.set(error.error?.message ?? 'Erreur de chargement des enregistrements');
        this.loading.set(false);
      },
    });
  }

  /** Charge le son (le serveur vérifie que j'y ai droit) et le lance dans le lecteur. */
  play(recording: Recording): void {
    this.audioError.set('');
    this.api.audio(recording.id).subscribe({
      next: (blob) => {
        this.revokeUrl();
        this.audioUrl.set(URL.createObjectURL(blob));
        this.nowPlaying.set(recording);
      },
      error: (error) => {
        console.error('[RecordingsPage] Lecture impossible', error);
        this.audioError.set('Erreur de lecture audio');
      },
    });
  }

  /** Télécharge le fichier son pour le garder ou le publier ailleurs. */
  download(recording: Recording): void {
    this.api.audio(recording.id).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${recording.title}.${recording.mimeType.split('/')[1] ?? 'webm'}`;
        link.click();
        URL.revokeObjectURL(url);
      },
      error: (error) => {
        console.error('[RecordingsPage] Téléchargement impossible', error);
        this.audioError.set('Téléchargement impossible');
      },
    });
  }

  /** Premier clic : demande confirmation ; second clic : supprime. */
  remove(recording: Recording): void {
    if (this.confirmingId() !== recording.id) {
      this.confirmingId.set(recording.id);
      return;
    }
    this.confirmingId.set('');
    this.api.remove(recording.id).subscribe({
      next: () => {
        this.mine.update((list) => list.filter((item) => item.id !== recording.id));
        if (this.nowPlaying()?.id === recording.id) {
          this.revokeUrl();
          this.audioUrl.set('');
          this.nowPlaying.set(null);
        }
      },
      error: (error: { error?: { message?: string } }) => {
        console.error('[RecordingsPage] Suppression impossible', error);
        this.error.set(error.error?.message ?? 'Suppression impossible');
      },
    });
  }

  cancelRemove(): void {
    this.confirmingId.set('');
  }

  private revokeUrl(): void {
    const url = this.audioUrl();
    if (url) URL.revokeObjectURL(url);
  }
}
