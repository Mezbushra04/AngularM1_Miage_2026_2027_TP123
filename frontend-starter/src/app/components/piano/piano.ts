import { Component, HostListener, inject, OnDestroy, OnInit, signal } from '@angular/core';
import {
  ALL_KEYS,
  BLACK_KEYS,
  fallbackLabel,
  PianoKey,
  WHITE_KEYS,
} from '../../shared/audio/piano-keys';
import { PianoService } from '../../shared/audio/piano.service';
import { JamService } from '../../shared/services/jam.service';

/** Piano de 11 touches blanches (Do4 à Fa5) jouable au clavier, à la souris ou au doigt. */
@Component({
  selector: 'app-piano',
  templateUrl: './piano.html',
  styleUrl: './piano.css',
})
export class PianoComponent implements OnInit, OnDestroy {
  private readonly synth = inject(PianoService);
  private readonly jam = inject(JamService);

  readonly whiteKeys = WHITE_KEYS;
  readonly blackKeys = BLACK_KEYS;
  /** Largeur d'une touche blanche, en pourcentage de la largeur du piano. */
  readonly whiteWidth = 100 / WHITE_KEYS.length;

  /** Notes MIDI actuellement enfoncées (pour l'affichage). */
  readonly active = signal<ReadonlySet<number>>(new Set());
  /** Étiquette affichée sur chaque touche, selon la vraie disposition du clavier. */
  readonly labels = signal<Record<string, string>>({});

  private readonly byCode = new Map(ALL_KEYS.map((key) => [key.code, key]));

  ngOnInit(): void {
    const labels: Record<string, string> = {};
    ALL_KEYS.forEach((key) => (labels[key.code] = fallbackLabel(key.code)));
    this.labels.set(labels);

    // Chrome sait donner la vraie lettre de chaque touche (AZERTY, QWERTY…).
    const keyboard = (navigator as unknown as {
      keyboard?: { getLayoutMap?: () => Promise<Map<string, string>> };
    }).keyboard;
    keyboard?.getLayoutMap?.().then(
      (map) => {
        const real: Record<string, string> = {};
        ALL_KEYS.forEach((key) => {
          const letter = map.get(key.code);
          real[key.code] = letter ? letter.toUpperCase() : fallbackLabel(key.code);
        });
        this.labels.set(real);
      },
      () => undefined,
    );
  }

  ngOnDestroy(): void {
    this.releaseAll();
  }

  press(key: PianoKey): void {
    if (this.active().has(key.midi)) return;
    this.synth.noteOn(key.midi, 'piano');
    this.jam.sendNote('piano', key.midi, true);
    this.active.update((set) => new Set(set).add(key.midi));
  }

  release(key: PianoKey): void {
    if (!this.active().has(key.midi)) return;
    this.synth.noteOff(key.midi, 'piano');
    this.jam.sendNote('piano', key.midi, false);
    this.active.update((set) => {
      const next = new Set(set);
      next.delete(key.midi);
      return next;
    });
  }

  isActive(key: PianoKey): boolean {
    return this.active().has(key.midi);
  }

  releaseAll(): void {
    this.synth.releaseAll();
    this.active.set(new Set());
  }

  @HostListener('document:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    const key = this.byCode.get(event.code);
    if (!key || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    this.press(key);
  }

  @HostListener('document:keyup', ['$event'])
  onKeyUp(event: KeyboardEvent): void {
    const key = this.byCode.get(event.code);
    if (key) this.release(key);
  }

  /** Si la fenêtre perd le focus, on relâche tout pour éviter une note qui reste coincée. */
  @HostListener('window:blur')
  onBlur(): void {
    this.releaseAll();
  }
}
