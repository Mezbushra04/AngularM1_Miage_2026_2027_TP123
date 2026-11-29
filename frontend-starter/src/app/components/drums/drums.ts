import { Component, HostListener, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { DRUM_DRAW_ORDER, DRUM_KIT, DRUM_PADS, DrumPad } from '../../shared/audio/drum-pads';
import { DrumsService } from '../../shared/audio/drums.service';
import { fallbackLabel } from '../../shared/audio/piano-keys';
import { JamService } from '../../shared/services/jam.service';

/** Batterie dessinée (grosse caisse, caisse claire, toms, charleston, cymbale) : on tape dessus à la souris, au doigt ou au clavier. */
@Component({
  selector: 'app-drums',
  templateUrl: './drums.html',
  styleUrl: './drums.css',
})
export class DrumsComponent implements OnInit, OnDestroy {
  private readonly synth = inject(DrumsService);
  private readonly jam = inject(JamService);

  readonly pads = DRUM_PADS;
  readonly kit = DRUM_KIT;
  /** Les éléments dans l'ordre de dessin (cymbales devant). */
  readonly drawn = DRUM_DRAW_ORDER.map((id) => DRUM_PADS.find((pad) => pad.id === id) as DrumPad);
  /** Pads allumés (enfoncés ou qui viennent d'être frappés). */
  readonly active = signal<ReadonlySet<string>>(new Set());
  readonly labels = signal<Record<string, string>>({});

  private readonly byCode = new Map(DRUM_PADS.map((pad) => [pad.code, pad]));
  private timers = new Set<ReturnType<typeof setTimeout>>();

  ngOnInit(): void {
    const labels: Record<string, string> = {};
    DRUM_PADS.forEach((pad) => (labels[pad.code] = fallbackLabel(pad.code)));
    this.labels.set(labels);

    const keyboard = (navigator as unknown as {
      keyboard?: { getLayoutMap?: () => Promise<Map<string, string>> };
    }).keyboard;
    keyboard?.getLayoutMap?.().then(
      (map) => {
        const real: Record<string, string> = {};
        DRUM_PADS.forEach((pad) => {
          const letter = map.get(pad.code);
          real[pad.code] = letter ? letter.toUpperCase() : fallbackLabel(pad.code);
        });
        this.labels.set(real);
      },
      () => undefined,
    );
  }

  ngOnDestroy(): void {
    this.timers.forEach((timer) => clearTimeout(timer));
    this.timers.clear();
  }

  isActive(pad: DrumPad): boolean {
    return this.active().has(pad.id);
  }

  /** Frappe un pad : son immédiat, pad allumé quelques instants. */
  hit(pad: DrumPad): void {
    this.synth.hit(pad.id);
    this.jam.sendNote('drums', pad.id);
    this.active.update((set) => new Set(set).add(pad.id));
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      this.active.update((set) => {
        const next = new Set(set);
        next.delete(pad.id);
        return next;
      });
    }, 120);
    this.timers.add(timer);
  }

  @HostListener('document:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    const pad = this.byCode.get(event.code);
    if (!pad || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    this.hit(pad);
  }
}
