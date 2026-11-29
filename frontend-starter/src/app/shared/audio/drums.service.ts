import { inject, Injectable } from '@angular/core';
import { AudioVisualizerService } from './audio-visualizer.service';
import { DrumPadId } from './drum-pads';

/**
 * Batterie synthétisée avec Web Audio (aucun fichier son) :
 * oscillateurs qui descendent en fréquence pour les grosses caisses et toms,
 * bruit filtré pour la caisse claire, le charleston et la cymbale.
 */
@Injectable({ providedIn: 'root' })
export class DrumsService {
  private readonly visualizer = inject(AudioVisualizerService);
  private noise: AudioBuffer | null = null;
  private openHat: GainNode | null = null;

  hit(id: DrumPadId): void {
    const audio = this.visualizer.ensureAudio();
    if (!audio) return;
    const { context, analyser } = audio;
    const t = context.currentTime;

    switch (id) {
      case 'kick':
        this.tone(context, analyser, t, { from: 150, to: 45, dur: 0.35, level: 1, type: 'sine' });
        break;
      case 'snare':
        this.tone(context, analyser, t, { from: 220, to: 140, dur: 0.12, level: 0.5, type: 'triangle' });
        this.noiseBurst(context, analyser, t, { dur: 0.2, level: 0.7, filter: 'highpass', freq: 1500 });
        break;
      case 'hihat':
        this.chokeOpenHat(t);
        this.noiseBurst(context, analyser, t, { dur: 0.06, level: 0.45, filter: 'highpass', freq: 7000 });
        break;
      case 'openhat':
        this.chokeOpenHat(t);
        this.openHat = this.noiseBurst(context, analyser, t, { dur: 0.45, level: 0.4, filter: 'highpass', freq: 7000 });
        break;
      case 'tom1':
        this.tone(context, analyser, t, { from: 260, to: 150, dur: 0.3, level: 0.8, type: 'sine' });
        break;
      case 'tom2':
        this.tone(context, analyser, t, { from: 190, to: 110, dur: 0.35, level: 0.8, type: 'sine' });
        break;
      case 'tom3':
        this.tone(context, analyser, t, { from: 140, to: 80, dur: 0.42, level: 0.85, type: 'sine' });
        break;
      case 'crash':
        this.noiseBurst(context, analyser, t, { dur: 1.3, level: 0.5, filter: 'highpass', freq: 4500 });
        break;
    }
  }

  /** Un charleston fermé coupe le charleston ouvert, comme sur une vraie batterie. */
  private chokeOpenHat(t: number): void {
    this.openHat?.gain.setTargetAtTime(0, t, 0.01);
    this.openHat = null;
  }

  private tone(
    context: AudioContext,
    out: AudioNode,
    t: number,
    o: { from: number; to: number; dur: number; level: number; type: OscillatorType },
  ): void {
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = o.type;
    osc.frequency.setValueAtTime(o.from, t);
    osc.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
    gain.gain.setValueAtTime(o.level, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + o.dur);
    osc.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + o.dur + 0.05);
  }

  private noiseBurst(
    context: AudioContext,
    out: AudioNode,
    t: number,
    o: { dur: number; level: number; filter: BiquadFilterType; freq: number },
  ): GainNode {
    const source = context.createBufferSource();
    source.buffer = this.noiseBuffer(context);
    const filter = context.createBiquadFilter();
    filter.type = o.filter;
    filter.frequency.value = o.freq;
    const gain = context.createGain();
    gain.gain.setValueAtTime(o.level, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + o.dur);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    source.start(t);
    source.stop(t + o.dur + 0.05);
    return gain;
  }

  /** Une seconde de bruit blanc, créée une seule fois. */
  private noiseBuffer(context: AudioContext): AudioBuffer {
    if (!this.noise) {
      const length = Math.max(1, Math.floor(context.sampleRate));
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      this.noise = buffer;
    }
    return this.noise;
  }
}
