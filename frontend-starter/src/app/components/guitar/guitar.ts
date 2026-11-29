import { Component, HostListener, inject, OnDestroy, OnInit, signal } from '@angular/core';
import {
  chordStrings,
  GUITAR_CHORDS,
  GUITAR_FRETS,
  GUITAR_STRINGS,
  GuitarChord,
  stringNote,
} from '../../shared/audio/guitar-strings';
import { fallbackLabel } from '../../shared/audio/piano-keys';
import { PianoService } from '../../shared/audio/piano.service';
import { JamService } from '../../shared/services/jam.service';

const STRUM_DELAY_MS = 28;

/**
 * Manche de guitare : on pince une corde en cliquant (ou en touchant) une case,
 * on gratte en glissant sur plusieurs cordes. Un accord choisi se joue au clavier :
 * Espace ou flèche bas = coup vers le bas, flèche haut = vers le haut,
 * A S D F G H = une corde à la fois (arpège).
 */
@Component({
  selector: 'app-guitar',
  templateUrl: './guitar.html',
  styleUrl: './guitar.css',
})
export class GuitarComponent implements OnInit, OnDestroy {
  private readonly synth = inject(PianoService);
  private readonly jam = inject(JamService);

  readonly strings = GUITAR_STRINGS;
  readonly frets = GUITAR_FRETS;
  readonly chords = GUITAR_CHORDS;

  readonly chord = signal<GuitarChord>(GUITAR_CHORDS[0]);
  /** Cordes qui vibrent en ce moment (animation). */
  readonly vibrating = signal<ReadonlySet<number>>(new Set());
  readonly labels = signal<Record<string, string>>({});

  private readonly byCode = new Map(GUITAR_STRINGS.map((string, index) => [string.code, index]));
  private lastDragged = -1;
  private timers = new Set<ReturnType<typeof setTimeout>>();

  ngOnInit(): void {
    const codes = GUITAR_STRINGS.map((string) => string.code);
    const labels: Record<string, string> = {};
    codes.forEach((code) => (labels[code] = fallbackLabel(code)));
    this.labels.set(labels);

    // Chrome donne la vraie lettre de chaque touche (AZERTY, QWERTY…).
    const keyboard = (navigator as unknown as {
      keyboard?: { getLayoutMap?: () => Promise<Map<string, string>> };
    }).keyboard;
    keyboard?.getLayoutMap?.().then(
      (map) => {
        const real: Record<string, string> = {};
        codes.forEach((code) => {
          const letter = map.get(code);
          real[code] = letter ? letter.toUpperCase() : fallbackLabel(code);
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

  /** Pince la corde `stringIndex` à la case `fret`. */
  pluck(stringIndex: number, fret: number): void {
    const midi = stringNote(stringIndex, fret);
    this.synth.pluck(midi);
    this.jam.sendNote('guitar', midi, true);

    this.vibrating.update((set) => new Set(set).add(stringIndex));
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      this.vibrating.update((set) => {
        const next = new Set(set);
        next.delete(stringIndex);
        return next;
      });
    }, 450);
    this.timers.add(timer);
  }

  chooseChord(chord: GuitarChord): void {
    this.chord.set(chord);
  }

  /** Gratte l'accord choisi : les cordes sont pincées l'une après l'autre. */
  strum(direction: 'down' | 'up'): void {
    chordStrings(this.chord(), direction).forEach((item, order) => {
      if (order === 0) {
        this.pluck(item.string, item.fret); // la première corde part tout de suite
        return;
      }
      const timer = setTimeout(() => {
        this.timers.delete(timer);
        this.pluck(item.string, item.fret);
      }, order * STRUM_DELAY_MS);
      this.timers.add(timer);
    });
  }

  isVibrating(stringIndex: number): boolean {
    return this.vibrating().has(stringIndex);
  }

  /** La case est-elle une case de l'accord choisi ? (point affiché sur le manche) */
  inChord(stringIndex: number, fret: number): boolean {
    return fret > 0 && this.chord().frets[stringIndex] === fret;
  }

  isMuted(stringIndex: number): boolean {
    return this.chord().frets[stringIndex] === -1;
  }

  // --- Souris et doigt ---

  cellDown(event: PointerEvent, stringIndex: number, fret: number): void {
    // Au doigt, le navigateur « capture » le pointeur : on le libère pour pouvoir glisser sur les autres cordes.
    const target = event.target as Element | null;
    if (event.pointerId !== undefined) target?.releasePointerCapture?.(event.pointerId);
    this.lastDragged = stringIndex;
    this.pluck(stringIndex, fret);
  }

  /** Bouton enfoncé + glisser sur une autre corde = grattage. */
  cellEnter(event: PointerEvent, stringIndex: number, fret: number): void {
    if (event.buttons !== 1 || stringIndex === this.lastDragged) return;
    this.lastDragged = stringIndex;
    this.pluck(stringIndex, fret);
  }

  @HostListener('document:pointerup')
  onPointerUp(): void {
    this.lastDragged = -1;
  }

  // --- Clavier ---

  @HostListener('document:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.altKey || event.metaKey) return;

    const chord = this.chords.find((item) => item.code === event.code);
    if (chord) {
      event.preventDefault();
      this.chooseChord(chord);
      return;
    }
    if (event.code === 'Space' || event.code === 'ArrowDown' || event.code === 'ArrowUp') {
      event.preventDefault();
      if (!event.repeat) this.strum(event.code === 'ArrowUp' ? 'up' : 'down');
      return;
    }
    const stringIndex = this.byCode.get(event.code);
    if (stringIndex === undefined || event.repeat) return;
    event.preventDefault();
    const fret = this.chord().frets[stringIndex];
    if (fret >= 0) this.pluck(stringIndex, fret);
  }
}
