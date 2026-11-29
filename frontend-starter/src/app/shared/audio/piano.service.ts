import { inject, Injectable } from '@angular/core';
import { AudioVisualizerService } from './audio-visualizer.service';
import { MelodicInstrument } from './instruments';
import { noteFrequency } from './piano-keys';

interface Source {
  stop(when?: number): void;
}

interface Voice {
  gain: GainNode;
  sources: Source[];
  /** Constante de temps du fondu à la relâche, et délai avant l'arrêt des sources. */
  release: { fade: number; stopAfter: number };
}

/**
 * Synthétiseur des instruments à notes : piano et guitare, tous
 * fabriqués avec Web Audio (aucun fichier son). Le son passe par l'analyseur
 * du visualiseur, donc les ondes de la scène réagissent à ce qu'on joue.
 * Une même note peut sonner sur deux instruments à la fois (jam à deux).
 */
@Injectable({ providedIn: 'root' })
export class PianoService {
  private readonly visualizer = inject(AudioVisualizerService);
  private readonly voices = new Map<string, Voice>();
  private readonly strings = new Map<number, AudioBuffer>();

  private static id(midi: number, instrument: MelodicInstrument): string {
    return `${instrument}:${midi}`;
  }

  /** Notes (numéros MIDI) actuellement jouées. */
  get playing(): number[] {
    return [...this.voices.keys()].map((id) => Number(id.split(':')[1]));
  }

  /** Démarre une note ; sans effet si la note sonne déjà ou sans Web Audio. */
  noteOn(midi: number, instrument: MelodicInstrument = 'piano'): void {
    const id = PianoService.id(midi, instrument);
    if (this.voices.has(id)) return;
    const audio = this.visualizer.ensureAudio();
    if (!audio) return;

    const { context, analyser } = audio;
    const frequency = noteFrequency(midi);
    const voice =
      instrument === 'guitar'
        ? this.guitar(context, analyser, frequency, midi)
        : this.piano(context, analyser, frequency);
    this.voices.set(id, voice);
  }

  /**
   * Pince une corde de guitare. Une corde déjà en train de vibrer est
   * relancée ; la voix est oubliée une fois le son éteint.
   */
  pluck(midi: number): void {
    const audio = this.visualizer.ensureAudio();
    if (!audio) return;
    this.noteOff(midi, 'guitar');
    this.noteOn(midi, 'guitar');
    const id = PianoService.id(midi, 'guitar');
    const voice = this.voices.get(id);
    setTimeout(() => {
      if (this.voices.get(id) === voice) this.voices.delete(id);
    }, 2200);
  }

  /** Relâche une note : fondu puis arrêt des sources. */
  noteOff(midi: number, instrument: MelodicInstrument = 'piano'): void {
    const id = PianoService.id(midi, instrument);
    const voice = this.voices.get(id);
    const audio = this.visualizer.ensureAudio();
    if (!voice || !audio) return;

    const now = audio.context.currentTime;
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setTargetAtTime(0, now, voice.release.fade);
    voice.sources.forEach((source) => source.stop(now + voice.release.stopAfter));
    this.voices.delete(id);
  }

  releaseAll(): void {
    [...this.voices.keys()].forEach((id) => {
      const [instrument, midi] = id.split(':');
      this.noteOff(Number(midi), instrument as MelodicInstrument);
    });
  }

  /** Piano : trois oscillateurs (note + harmoniques) qui décroissent comme une corde. */
  private piano(context: AudioContext, out: AudioNode, frequency: number): Voice {
    const now = context.currentTime;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.01); // attaque rapide
    gain.gain.setTargetAtTime(0.06, now + 0.02, 0.9); // la note s'éteint doucement
    gain.connect(out);

    const sources = ([
      ['triangle', 1, 1],
      ['sine', 2, 0.35],
      ['sine', 3, 0.12],
    ] as [OscillatorType, number, number][]).map(([type, multiple, level]) => {
      const osc = context.createOscillator();
      osc.type = type;
      osc.frequency.value = frequency * multiple;
      const partial = context.createGain();
      partial.gain.value = level;
      osc.connect(partial);
      partial.connect(gain);
      osc.start(now);
      return osc;
    });
    return { gain, sources, release: { fade: 0.08, stopAfter: 0.5 } };
  }

  /** Guitare : corde pincée (algorithme de Karplus-Strong), la note décroît seule. */
  private guitar(context: AudioContext, out: AudioNode, frequency: number, midi: number): Voice {
    const now = context.currentTime;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.35, now); // plusieurs cordes à la fois : on garde de la marge
    gain.connect(out);

    const source = context.createBufferSource();
    source.buffer = this.stringBuffer(context, frequency, midi);
    source.connect(gain);
    source.start(now);
    return { gain, sources: [source], release: { fade: 0.25, stopAfter: 1.5 } };
  }

  /** Calcule (une fois par note) deux secondes de corde pincée. */
  private stringBuffer(context: AudioContext, frequency: number, midi: number): AudioBuffer {
    const cached = this.strings.get(midi);
    if (cached) return cached;

    const rate = context.sampleRate;
    const length = Math.max(2, Math.floor(rate * 2));
    const period = Math.max(2, Math.round(rate / frequency));
    const buffer = context.createBuffer(1, length, rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < period; i++) data[i] = Math.random() * 2 - 1; // le « pincement »
    for (let i = 1; i < period; i++) data[i] = 0.5 * (data[i] + data[i - 1]); // un son moins agressif
    // Chaque échantillon est la moyenne des deux précédents d'une période : la corde s'adoucit et s'éteint.
    for (let i = period; i < length; i++) {
      data[i] = 0.996 * 0.5 * (data[i - period] + data[i - period + 1]);
    }
    this.strings.set(midi, buffer);
    return buffer;
  }
}
