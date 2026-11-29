import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ALL_KEYS, BLACK_KEYS, fallbackLabel, noteFrequency, noteName, WHITE_KEYS } from './piano-keys';
import { AudioVisualizerService } from './audio-visualizer.service';
import { PianoService } from './piano.service';

describe('piano-keys', () => {
  it('La4 vaut 440 Hz et une octave double la fréquence', () => {
    expect(noteFrequency(69)).toBeCloseTo(440);
    expect(noteFrequency(81)).toBeCloseTo(880);
    expect(noteFrequency(60)).toBeCloseTo(261.63, 1);
  });

  it('donne le nom français de la note avec son octave', () => {
    expect(noteName(60)).toBe('Do4');
    expect(noteName(61)).toBe('Do♯4');
    expect(noteName(69)).toBe('La4');
    expect(noteName(77)).toBe('Fa5');
  });

  it('le clavier a 11 touches blanches et 7 noires, sans doublon', () => {
    expect(WHITE_KEYS.length).toBe(11);
    expect(BLACK_KEYS.length).toBe(7);
    expect(new Set(ALL_KEYS.map((k) => k.midi)).size).toBe(18);
    expect(new Set(ALL_KEYS.map((k) => k.code)).size).toBe(18);
  });

  it('les touches blanches montent par ordre et sont toutes naturelles', () => {
    const midis = WHITE_KEYS.map((k) => k.midi);
    expect(midis).toEqual([...midis].sort((a, b) => a - b));
    expect(WHITE_KEYS.every((k) => !noteName(k.midi).includes('♯'))).toBe(true);
  });

  it('chaque touche noire est un dièse placé entre deux touches blanches voisines', () => {
    for (const black of BLACK_KEYS) {
      expect(noteName(black.midi)).toContain('♯');
      const left = WHITE_KEYS[black.afterWhite ?? -1];
      expect(black.midi).toBe(left.midi + 1);
    }
  });

  it('fallbackLabel donne une étiquette lisible', () => {
    expect(fallbackLabel('KeyA')).toBe('A');
    expect(fallbackLabel('Semicolon')).toBe(';');
    expect(fallbackLabel('Quote')).toBe("'");
  });
});

/** Faux Web Audio : enregistre les oscillateurs créés. */
function fakeAudio() {
  const oscillators: { frequency: { value: number }; detune: { value: number }; type: string; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; connect: ReturnType<typeof vi.fn> }[] = [];
  const param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  });
  const gains: { gain: ReturnType<typeof param>; connect: ReturnType<typeof vi.fn> }[] = [];
  const analyser = {};
  const sources: { buffer: { length: number } | null; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; connect: ReturnType<typeof vi.fn> }[] = [];
  const buffers: { length: number }[] = [];
  const filters: { type: string; Q: { value: number }; frequency: ReturnType<typeof param>; connect: ReturnType<typeof vi.fn> }[] = [];
  const context = {
    currentTime: 1,
    sampleRate: 1000,
    createBuffer: (_channels: number, length: number) => {
      const buffer = { length, getChannelData: () => new Float32Array(length) };
      buffers.push(buffer);
      return buffer;
    },
    createBufferSource: () => {
      const src = { buffer: null, start: vi.fn(), stop: vi.fn(), connect: vi.fn() };
      sources.push(src);
      return src;
    },
    createBiquadFilter: () => {
      const f = { type: '', Q: { value: 0 }, frequency: param(), connect: vi.fn() };
      filters.push(f);
      return f;
    },
    createOscillator: () => {
      const osc = { frequency: { value: 0 }, detune: { value: 0 }, type: '', start: vi.fn(), stop: vi.fn(), connect: vi.fn() };
      oscillators.push(osc);
      return osc;
    },
    createGain: () => {
      const g = { gain: param(), connect: vi.fn() };
      gains.push(g);
      return g;
    },
  };
  return { oscillators, gains, analyser, context, sources, buffers, filters };
}

describe('PianoService', () => {
  let service: PianoService;
  let audio: ReturnType<typeof fakeAudio>;
  let visualizer: AudioVisualizerService;

  beforeEach(() => {
    visualizer = TestBed.inject(AudioVisualizerService);
    audio = fakeAudio();
    vi.spyOn(visualizer, 'ensureAudio').mockReturnValue({
      context: audio.context as unknown as AudioContext,
      analyser: audio.analyser as unknown as AnalyserNode,
    });
    service = TestBed.inject(PianoService);
  });

  it('noteOn crée trois oscillateurs aux bonnes fréquences', () => {
    service.noteOn(69);

    expect(audio.oscillators.length).toBe(3);
    expect(audio.oscillators.map((o) => o.frequency.value)).toEqual([440, 880, 1320]);
    expect(audio.oscillators.every((o) => o.start.mock.calls.length === 1)).toBe(true);
    expect(service.playing).toEqual([69]);
  });

  it('noteOn branche le son sur l\'analyseur du visualiseur', () => {
    service.noteOn(60);

    const master = audio.gains[0];
    expect(master.connect).toHaveBeenCalledWith(audio.analyser);
  });

  it('une note déjà en cours ne démarre pas deux fois', () => {
    service.noteOn(60);
    service.noteOn(60);

    expect(audio.oscillators.length).toBe(3);
    expect(service.playing).toEqual([60]);
  });

  it('noteOff coupe la note en fondu et arrête les oscillateurs', () => {
    service.noteOn(64);
    service.noteOff(64);

    expect(audio.oscillators.every((o) => o.stop.mock.calls.length === 1)).toBe(true);
    expect(audio.gains[0].gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 1, 0.08);
    expect(service.playing).toEqual([]);
  });

  it('noteOff sur une note qui ne joue pas ne fait rien', () => {
    service.noteOff(72);
    expect(audio.oscillators.length).toBe(0);
  });

  it('releaseAll relâche toutes les notes', () => {
    service.noteOn(60);
    service.noteOn(64);
    service.releaseAll();

    expect(service.playing).toEqual([]);
  });

  it('sans Web Audio, rien ne plante et aucune note ne reste en cours', () => {
    vi.spyOn(visualizer, 'ensureAudio').mockReturnValue(null);

    service.noteOn(60);
    service.noteOff(60);

    expect(service.playing).toEqual([]);
  });

  it('guitare : une corde pincée calculée une seule fois par note', () => {
    service.noteOn(52, 'guitar');
    service.noteOff(52, 'guitar');
    service.noteOn(52, 'guitar');

    expect(audio.oscillators.length).toBe(0);
    expect(audio.sources.length).toBe(2);
    expect(audio.buffers.length).toBe(1);
    expect(audio.buffers[0].length).toBe(2000); // 2 secondes à 1000 Hz
    expect(audio.sources[0].start).toHaveBeenCalled();
  });

  it('guitare : relâcher fait un fondu plus long que le piano', () => {
    service.noteOn(52, 'guitar');
    service.noteOff(52, 'guitar');

    expect(audio.gains[0].gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 1, 0.25);
    expect(audio.sources[0].stop).toHaveBeenCalledWith(2.5);
  });

  it('pluck relance une corde déjà pincée avec un nouveau son', () => {
    vi.useFakeTimers();
    service.pluck(52);
    service.pluck(52);

    expect(audio.sources.length).toBe(2);
    expect(audio.sources[0].stop).toHaveBeenCalled(); // l'ancienne corde est étouffée
    expect(audio.buffers.length).toBe(1); // le son de la corde n'est calculé qu'une fois
    vi.useRealTimers();
  });

  it('pluck oublie la corde quand le son est éteint', () => {
    vi.useFakeTimers();
    service.pluck(52);
    expect(service.playing).toEqual([52]);

    vi.advanceTimersByTime(2300);
    expect(service.playing).toEqual([]);
    vi.useRealTimers();
  });

  it('pluck ne fait rien sans Web Audio', () => {
    vi.spyOn(visualizer, 'ensureAudio').mockReturnValue(null);
    service.pluck(52);
    expect(service.playing).toEqual([]);
  });

  it('la même note peut sonner sur deux instruments à la fois', () => {
    service.noteOn(60, 'piano');
    service.noteOn(60, 'guitar');
    expect(service.playing).toEqual([60, 60]);

    service.noteOff(60, 'guitar');
    expect(service.playing).toEqual([60]);
  });

  it('releaseAll relâche aussi la guitare', () => {
    service.noteOn(60, 'guitar');
    service.noteOn(62, 'piano');
    service.releaseAll();
    expect(service.playing).toEqual([]);
  });
});
