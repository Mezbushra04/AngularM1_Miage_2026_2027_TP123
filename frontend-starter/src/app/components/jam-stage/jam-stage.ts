import { Component, inject } from '@angular/core';
import { DrumsComponent } from '../drums/drums';
import { GuitarComponent } from '../guitar/guitar';
import { RecorderBarComponent } from '../recorder-bar/recorder-bar';
import { PianoComponent } from '../piano/piano';
import { InstrumentService } from '../../shared/audio/instrument.service';
import { INSTRUMENTS, instrumentInfo } from '../../shared/audio/instruments';
import { JamService } from '../../shared/services/jam.service';

/** Choix de l'instrument + instrument affiché (un seul à la fois, pour éviter les conflits de touches). */
@Component({
  selector: 'app-jam-stage',
  imports: [PianoComponent, DrumsComponent, GuitarComponent, RecorderBarComponent],
  template: `
    @if (jam.partner(); as partner) {
      <div class="partner" [class.hit]="jam.partnerPlaying()">
        <span class="dot"></span>
        <span>
          <b>{{ partner.name }}</b> joue {{ partnerLabel() }}
          @if (jam.partnerLast()) { <small>· {{ jam.partnerLast() }}</small> }
        </span>
        <button type="button" class="leave" (click)="jam.leave()">Quitter le jam</button>
      </div>
    }

    <app-recorder-bar />

    <div class="instrument-tabs" role="tablist" aria-label="Choisir son instrument">
      @for (instrument of instruments; track instrument.id) {
        <button
          type="button"
          role="tab"
          class="instrument-tab"
          [class.on]="instrumentService.selected() === instrument.id"
          [attr.aria-selected]="instrumentService.selected() === instrument.id"
          [disabled]="instrumentService.isTaken(instrument.id) || jam.status() === 'connected'"
          [attr.data-instrument]="instrument.id"
          (click)="instrumentService.select(instrument.id)"
        >
          {{ instrument.emoji }} {{ instrument.label }}
          @if (instrumentService.isTaken(instrument.id)) {
            <small>pris</small>
          }
        </button>
      }
    </div>

    @switch (instrumentService.selected()) {
      @case ('drums') { <app-drums /> }
      @case ('guitar') { <app-guitar /> }
      @default { <app-piano /> }
    }
  `,
  styles: `
    :host { display: block; margin-top: 0.8rem; }
    .partner {
      display: flex;
      gap: 0.6rem;
      align-items: center;
      margin-bottom: 0.7rem;
      padding: 0.5rem 0.8rem;
      border: 1px solid #b58f3a;
      border-radius: 8px;
      background: rgb(255 176 46 / 0.1);
      font-size: 0.85rem;
      transition: box-shadow 0.1s, background 0.1s;
    }
    .partner.hit { background: rgb(255 176 46 / 0.3); box-shadow: 0 0 18px rgb(255 176 46 / 0.7); }
    .dot { width: 10px; height: 10px; border-radius: 50%; background: #35d0c0; box-shadow: 0 0 8px #35d0c0; }
    .partner small { opacity: 0.75; }
    .leave {
      margin-left: auto;
      padding: 0.25rem 0.7rem;
      border: 1px solid #6a5c42;
      border-radius: 999px;
      background: transparent;
      color: #f3ead7;
      font: inherit;
      font-size: 0.75rem;
      cursor: pointer;
    }
    .instrument-tabs { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.8rem; }
    .instrument-tab {
      flex: 1 1 110px;
      padding: 0.45rem 0.6rem;
      border: 1px solid #6a5c42;
      border-radius: 999px;
      background: transparent;
      color: #f3ead7;
      font: inherit;
      font-size: 0.85rem;
      cursor: pointer;
    }
    .instrument-tab.on { background: #ffb02e; color: #1f1405; border-color: #ffb02e; }
    .instrument-tab:disabled:not(.on) { opacity: 0.45; cursor: not-allowed; }
    .instrument-tab.on:disabled { cursor: default; color: #1f1405; }
    .instrument-tab small { margin-left: 0.3rem; font-size: 0.7rem; }
  `,
})
export class JamStageComponent {
  readonly instrumentService = inject(InstrumentService);
  readonly jam = inject(JamService);
  readonly instruments = INSTRUMENTS;

  /** « joue 🎸 de la guitare » : l'instrument du partenaire avec son article. */
  partnerLabel(): string {
    const id = this.jam.partnerInstrument();
    if (!id) return '';
    const { emoji, label } = instrumentInfo(id);
    const article = id === 'piano' ? 'du' : 'de la';
    return `${article} ${emoji} ${label.toLowerCase()}`;
  }
}
