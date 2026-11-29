import { Component, inject } from '@angular/core';
import { formatDuration } from '../../shared/models/recording.model';
import { JamService } from '../../shared/services/jam.service';
import { RecordingSessionService } from '../../shared/services/recording-session.service';

/** Bouton d'enregistrement de la scène : ⏺ Enregistrer / ⏹ Terminer, et partage avec le partenaire. */
@Component({
  selector: 'app-recorder-bar',
  template: `
    <div class="recorder" [class.live]="session.status() === 'recording'">
      @switch (session.status()) {
        @case ('recording') {
          <button type="button" class="rec stop" (click)="session.toggle()">⏹ Terminer</button>
          <span class="live-dot" aria-hidden="true"></span>
          <span class="time" aria-live="off">{{ format(session.elapsed()) }}</span>
        }
        @case ('saving') {
          <span class="saving">💾 Sauvegarde en cours…</span>
        }
        @default {
          <button type="button" class="rec" (click)="session.toggle()" [disabled]="!session.supported">
            ⏺ Enregistrer
          </button>
          @if (!session.supported) {
            <small>Non disponible sur ce navigateur</small>
          } @else {
            <small>musique + instruments</small>
          }
        }
      }

      @if (jam.partner(); as partner) {
        <label class="share">
          <input
            type="checkbox"
            [checked]="session.shareWithPartner()"
            [disabled]="session.status() === 'saving'"
            (change)="session.shareWithPartner.set($any($event.target).checked)"
          />
          Partager avec {{ partner.name }}
        </label>
      }
    </div>
  `,
  styles: `
    :host { display: block; margin-top: 0.8rem; }
    .recorder {
      display: flex;
      flex-wrap: wrap;
      gap: 0.6rem;
      align-items: center;
      padding: 0.45rem 0.7rem;
      border: 1px solid #6a5c42;
      border-radius: 8px;
      font-size: 0.85rem;
    }
    .recorder.live { border-color: #ff5646; background: rgb(255 86 70 / 0.12); }
    .rec {
      padding: 0.35rem 0.9rem;
      border: 0;
      border-radius: 999px;
      background: #ff5646;
      color: #fff;
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    .rec.stop { background: #f3ead7; color: #8f2219; }
    .rec:disabled { opacity: 0.5; cursor: not-allowed; }
    .live-dot {
      width: 10px; height: 10px; border-radius: 50%; background: #ff5646;
      box-shadow: 0 0 8px #ff5646; animation: blink 1s ease-in-out infinite;
    }
    @keyframes blink { 50% { opacity: 0.25; } }
    .time { font-variant-numeric: tabular-nums; font-weight: 700; }
    small { opacity: 0.75; }
    .share { display: flex; gap: 0.4rem; align-items: center; margin-left: auto; cursor: pointer; }
    @media (prefers-reduced-motion: reduce) { .live-dot { animation: none; } }
  `,
})
export class RecorderBarComponent {
  readonly session = inject(RecordingSessionService);
  readonly jam = inject(JamService);
  readonly format = formatDuration;
}
