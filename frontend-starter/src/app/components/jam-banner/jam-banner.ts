import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AudioVisualizerService } from '../../shared/audio/audio-visualizer.service';
import { INSTRUMENTS, InstrumentId, instrumentInfo } from '../../shared/audio/instruments';
import { formatDuration } from '../../shared/models/recording.model';
import { JamService } from '../../shared/services/jam.service';
import { RecordingSessionService } from '../../shared/services/recording-session.service';

/**
 * Bandeau flottant visible sur toutes les pages : invitation reçue (avec le
 * choix de l'instrument), invitation envoyée en attente, jam en cours
 * (scène fermée) et messages.
 */
@Component({
  selector: 'app-jam-banner',
  template: `
    @if (jam.incoming(); as invitation) {
      <div class="jam-banner" role="alert">
        <span>
          🎶 <b>{{ invitation.from.name }}</b> vous invite à jouer ensemble et prend
          <b>{{ label(invitation.hostInstrument) }}</b>. Avec quel instrument voulez-vous jouer ?
        </span>
        <div class="choices">
          @for (instrument of freeInstruments(invitation.hostInstrument); track instrument.id) {
            <button type="button" class="yes" [attr.data-choice]="instrument.id" (click)="jam.accept(instrument.id)">
              {{ instrument.emoji }} {{ instrument.label }}
            </button>
          }
          <button type="button" class="no" (click)="jam.decline()">Refuser</button>
        </div>
      </div>
    } @else if (jam.status() === 'inviting') {
      <div class="jam-banner" role="status">
        <span>⏳ Invitation envoyée, en attente de la réponse de votre ami…</span>
        <button type="button" class="no" (click)="jam.decline()">Annuler</button>
      </div>
    } @else if (jam.status() === 'connected' && !visualizer.sceneOpen()) {
      <div class="jam-banner" role="status">
        <span>🎶 Jam en cours avec <b>{{ jam.partner()?.name }}</b></span>
        <button type="button" class="yes" (click)="visualizer.openScene('Jam avec ' + jam.partner()?.name)">
          Ouvrir
        </button>
        <button type="button" class="no" (click)="jam.leave()">Quitter</button>
      </div>
    }

    @if (recording.status() === 'recording' && !visualizer.sceneOpen()) {
      <div class="jam-banner rec" role="status">
        <span>🔴 Enregistrement en cours · {{ format(recording.elapsed()) }}</span>
        <button type="button" class="yes" data-rec-stop (click)="recording.toggle()">⏹ Terminer</button>
        <button type="button" class="no" (click)="visualizer.openScene(visualizer.label() || 'Jam Room')">Ouvrir la scène</button>
      </div>
    }

    @if (recording.message(); as message) {
      <div class="jam-banner notice" [class.bad]="message.kind === 'error'" role="status">
        <span>{{ message.kind === 'ok' ? '✅' : '⚠️' }} {{ message.text }}</span>
        @if (message.kind === 'ok') {
          <button type="button" class="yes" data-see (click)="seeRecordings()">Voir mes enregistrements</button>
        }
      </div>
    }

    @if (jam.notice(); as notice) {
      <div class="jam-banner notice" role="status">{{ notice }}</div>
    }
  `,
  styles: `
    :host {
      position: fixed;
      top: 0.75rem;
      left: 50%;
      z-index: 3000;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      align-items: center;
      width: min(600px, 94vw);
      transform: translateX(-50%);
    }
    .jam-banner {
      display: flex;
      flex-wrap: wrap;
      gap: 0.6rem;
      align-items: center;
      justify-content: center;
      padding: 0.7rem 1rem;
      border-radius: 14px;
      background: #1d1a15;
      color: #f3ead7;
      text-align: center;
      box-shadow: 0 10px 30px rgb(0 0 0 / 0.45), 0 0 0 1px #b58f3a;
      font-size: 0.9rem;
    }
    .choices { display: flex; flex-wrap: wrap; gap: 0.5rem; justify-content: center; }
    .jam-banner.notice { font-size: 0.85rem; }
    .jam-banner.bad { box-shadow: 0 10px 30px rgb(0 0 0 / 0.45), 0 0 0 1px #ff5646; }
    .jam-banner.rec { box-shadow: 0 10px 30px rgb(0 0 0 / 0.45), 0 0 0 1px #ff5646; }
    button {
      padding: 0.35rem 0.9rem;
      border: 0;
      border-radius: 999px;
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    .yes { background: #ffb02e; color: #1f1405; }
    .no { background: #3a342a; color: #f3ead7; }
  `,
})
export class JamBannerComponent {
  readonly jam = inject(JamService);
  readonly visualizer = inject(AudioVisualizerService);
  readonly recording = inject(RecordingSessionService);
  private readonly router = inject(Router);
  readonly format = formatDuration;

  /** Les instruments que l'invité peut prendre : tous sauf celui de l'inviteur. */
  freeInstruments(taken: InstrumentId) {
    return INSTRUMENTS.filter((instrument) => instrument.id !== taken);
  }

  label(id: InstrumentId): string {
    const { emoji, label } = instrumentInfo(id);
    return `${emoji} ${label}`;
  }

  /** Ferme la scène (elle recouvre la page) et ouvre « Mes enregistrements ». */
  seeRecordings(): void {
    this.recording.clearMessage();
    this.visualizer.closeScene();
    void this.router.navigateByUrl('/recordings');
  }
}
