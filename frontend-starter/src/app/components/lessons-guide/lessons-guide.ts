import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { chordStrings, GUITAR_CHORDS, GUITAR_STRINGS, stringNote } from '../../shared/audio/guitar-strings';
import { DrumsService } from '../../shared/audio/drums.service';
import { DRUM_PADS, DrumPadId } from '../../shared/audio/drum-pads';
import { PianoService } from '../../shared/audio/piano.service';
import { noteName } from '../../shared/audio/piano-keys';
import { LESSON_INSTRUMENTS, LessonInstrument } from '../../shared/models/profile.model';
import {
  BEAT_COUNTS, FIRST_SONG, LESSON_STEPS, LessonStep, OCTAVE_KEYS, OCTAVE_WHITE_COUNT, padsAtStep, ROCK_BEAT,
  songSchedule, STAFF_NOTES,
} from './lesson-content';

/** « Apprendre » : de petits cours interactifs de piano, guitare et batterie, avec le son. */
@Component({
  selector: 'app-lessons-guide',
  templateUrl: './lessons-guide.html',
  styleUrl: './lessons-guide.css',
})
export class LessonsGuideComponent {
  private readonly piano = inject(PianoService);
  private readonly drums = inject(DrumsService);
  private timers: ReturnType<typeof setTimeout>[] = [];

  readonly instruments = LESSON_INSTRUMENTS;
  readonly selected = signal<LessonInstrument | null>(null);
  readonly stepIndex = signal(0);
  readonly steps = computed(() => (this.selected() ? LESSON_STEPS[this.selected()!] : []));
  readonly step = computed<LessonStep | null>(() => this.steps()[this.stepIndex()] ?? null);

  readonly octave = OCTAVE_KEYS;
  readonly whiteCount = OCTAVE_WHITE_COUNT;
  readonly staffNotes = STAFF_NOTES;
  readonly strings = GUITAR_STRINGS;
  readonly frets = [0, 1, 2, 3, 4, 5];
  readonly chord = GUITAR_CHORDS[0];
  readonly pads = DRUM_PADS;
  readonly beat = ROCK_BEAT;
  readonly counts = BEAT_COUNTS;
  readonly noteName = noteName;

  readonly playing = signal(false);
  readonly highlight = signal(-1);
  readonly lastNote = signal('');
  readonly bpm = signal(80);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  choose(id: LessonInstrument): void {
    this.stop();
    this.selected.set(id);
    this.stepIndex.set(0);
    this.lastNote.set('');
  }

  goTo(index: number): void {
    this.stop();
    this.stepIndex.set(Math.max(0, Math.min(index, this.steps().length - 1)));
    this.lastNote.set('');
  }

  isLast(): boolean {
    return this.stepIndex() >= this.steps().length - 1;
  }

  /** Touche de piano cliquée. */
  pressKey(midi: number): void {
    this.piano.noteOn(midi, 'piano');
    this.lastNote.set(noteName(midi));
    this.later(() => this.piano.noteOff(midi, 'piano'), 450);
  }

  /** Corde / case de guitare cliquée. */
  pluck(stringIndex: number, fret: number): void {
    const midi = stringNote(stringIndex, fret);
    this.piano.pluck(midi);
    this.lastNote.set(`${GUITAR_STRINGS[stringIndex].name} · case ${fret} → ${noteName(midi)}`);
  }

  strumChord(): void {
    chordStrings(this.chord, 'down').forEach((s, i) => {
      this.later(() => this.piano.pluck(stringNote(s.string, s.fret)), i * 45);
    });
  }

  hit(pad: DrumPadId): void {
    this.drums.hit(pad);
    this.lastNote.set(DRUM_PADS.find((p) => p.id === pad)?.name ?? '');
  }

  /** Joue la mélodie d'exemple au piano. */
  playSong(): void {
    this.stop();
    this.playing.set(true);
    const plan = songSchedule(FIRST_SONG, this.bpm());
    plan.forEach((n, i) => {
      this.later(() => {
        this.highlight.set(i);
        this.piano.noteOn(n.midi, 'piano');
        this.later(() => this.piano.noteOff(n.midi, 'piano'), Math.max(120, n.length - 60));
      }, n.at);
    });
    const end = plan[plan.length - 1];
    this.later(() => this.stop(), end.at + end.length);
  }

  /** Joue deux mesures du rythme de base. */
  playBeat(): void {
    this.stop();
    this.playing.set(true);
    const stepMs = 60_000 / this.bpm() / 2;
    for (let i = 0; i < 16; i++) {
      this.later(() => {
        this.highlight.set(i % 8);
        padsAtStep(i % 8).forEach((p) => this.drums.hit(p));
      }, i * stepMs);
    }
    this.later(() => this.stop(), 16 * stepMs);
  }

  stop(): void {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.playing.set(false);
    this.highlight.set(-1);
  }

  private later(fn: () => void, ms: number): void {
    this.timers.push(setTimeout(fn, ms));
  }

  /** Position verticale (px) d'une note sur la portée : le Do central est sous la portée. */
  staffY(step: number): number {
    return 118 - step * 9;
  }
}
