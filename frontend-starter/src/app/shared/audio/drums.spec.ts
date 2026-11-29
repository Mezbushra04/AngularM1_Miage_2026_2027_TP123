import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { DRUM_DRAW_ORDER, DRUM_KIT, DRUM_PADS, isDrumPadId } from './drum-pads';
import { AudioVisualizerService } from './audio-visualizer.service';
import { DrumsService } from './drums.service';
import { InstrumentService } from './instrument.service';
import { INSTRUMENTS, instrumentInfo, isInstrumentId, isMelodic } from './instruments';

describe('drum-pads et instruments', () => {
  it('les 8 pads ont un id et une touche uniques', () => {
    expect(DRUM_PADS.length).toBe(8);
    expect(new Set(DRUM_PADS.map((p) => p.id)).size).toBe(8);
    expect(new Set(DRUM_PADS.map((p) => p.code)).size).toBe(8);
  });

  it('chaque pad a sa place sur le dessin du kit, dessiné une seule fois, cymbales en dernier', () => {
    expect(Object.keys(DRUM_KIT).sort()).toEqual(DRUM_PADS.map((p) => p.id).sort());
    expect([...DRUM_DRAW_ORDER].sort()).toEqual(DRUM_PADS.map((p) => p.id).sort());
    const kinds = DRUM_DRAW_ORDER.map((id) => DRUM_KIT[id].kind);
    expect(kinds[0]).toBe('kick');
    expect(kinds.slice(-3).every((kind) => kind === 'cymbal')).toBe(true);
  });

  it('isDrumPadId et isInstrumentId rejettent les valeurs inconnues', () => {
    expect(isDrumPadId('kick')).toBe(true);
    expect(isDrumPadId('banjo')).toBe(false);
    expect(isInstrumentId('piano')).toBe(true);
    expect(isInstrumentId('guitar')).toBe(true);
    expect(isInstrumentId('trumpet')).toBe(false);
    expect(isInstrumentId('banjo')).toBe(false);
    expect(INSTRUMENTS.length).toBe(3);
  });

  it('isMelodic distingue les instruments à notes de la batterie', () => {
    expect(isMelodic('piano')).toBe(true);
    expect(isMelodic('guitar')).toBe(true);
    expect(isMelodic('trumpet')).toBe(false);
    expect(isMelodic('drums')).toBe(false);
  });

  it('instrumentInfo retrouve le libellé et l\'emoji', () => {
    expect(instrumentInfo('guitar')).toEqual({ id: 'guitar', label: 'Guitare', emoji: '🎸' });
    expect(instrumentInfo('drums').emoji).toBe('🥁');
  });
});

describe('InstrumentService', () => {
  it('commence au piano et change d\'instrument', () => {
    const service = TestBed.inject(InstrumentService);
    expect(service.selected()).toBe('piano');
    expect(service.select('drums')).toBe(true);
    expect(service.selected()).toBe('drums');
  });

  it('refuse un instrument déjà pris par le partenaire', () => {
    const service = TestBed.inject(InstrumentService);
    service.taken.set('drums');

    expect(service.isTaken('drums')).toBe(true);
    expect(service.select('drums')).toBe(false);
    expect(service.selected()).toBe('piano');
  });
});

function fakeContext() {
  const created = { oscillators: 0, sources: 0, filters: [] as { type: string; frequency: { value: number } }[] };
  const gains: { gain: { setTargetAtTime: ReturnType<typeof vi.fn> } }[] = [];
  const param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
  });
  const node = () => ({ connect: vi.fn() });
  const context = {
    currentTime: 2,
    sampleRate: 100,
    createBuffer: (_c: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
    createOscillator: () => {
      created.oscillators++;
      return { ...node(), type: '', frequency: param(), start: vi.fn(), stop: vi.fn() };
    },
    createBufferSource: () => {
      created.sources++;
      return { ...node(), buffer: null, start: vi.fn(), stop: vi.fn() };
    },
    createBiquadFilter: () => {
      const f = { ...node(), type: '', frequency: { value: 0 } };
      created.filters.push(f);
      return f;
    },
    createGain: () => {
      const g = { ...node(), gain: param() };
      gains.push(g);
      return g;
    },
  };
  return { context, created, gains };
}

describe('DrumsService', () => {
  let drums: DrumsService;
  let fake: ReturnType<typeof fakeContext>;
  let visualizer: AudioVisualizerService;

  beforeEach(() => {
    visualizer = TestBed.inject(AudioVisualizerService);
    fake = fakeContext();
    vi.spyOn(visualizer, 'ensureAudio').mockReturnValue({
      context: fake.context as unknown as AudioContext,
      analyser: {} as AnalyserNode,
    });
    drums = TestBed.inject(DrumsService);
  });

  it('la grosse caisse est un oscillateur qui descend en fréquence', () => {
    drums.hit('kick');
    expect(fake.created.oscillators).toBe(1);
    expect(fake.created.sources).toBe(0);
  });

  it('la caisse claire mélange un ton et du bruit', () => {
    drums.hit('snare');
    expect(fake.created.oscillators).toBe(1);
    expect(fake.created.sources).toBe(1);
  });

  it('charleston et cymbale sont du bruit filtré dans les aigus', () => {
    drums.hit('hihat');
    drums.hit('crash');
    expect(fake.created.sources).toBe(2);
    expect(fake.created.filters.every((f) => f.type === 'highpass')).toBe(true);
  });

  it('les trois toms sont des oscillateurs', () => {
    (['tom1', 'tom2', 'tom3'] as const).forEach((id) => drums.hit(id));
    expect(fake.created.oscillators).toBe(3);
  });

  it('un charleston fermé coupe le charleston ouvert', () => {
    drums.hit('openhat');
    const openGain = fake.gains[fake.gains.length - 1];
    drums.hit('hihat');

    expect(openGain.gain.setTargetAtTime).toHaveBeenCalledWith(0, 2, 0.01);
  });

  it('le bruit n\'est créé qu\'une seule fois', () => {
    const spy = vi.spyOn(fake.context, 'createBuffer');
    drums.hit('snare');
    drums.hit('crash');
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('sans Web Audio, rien ne plante', () => {
    vi.spyOn(visualizer, 'ensureAudio').mockReturnValue(null);
    expect(() => drums.hit('kick')).not.toThrow();
  });
});
