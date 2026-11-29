import {
  afterNextRender,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  HostListener,
  inject,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import { averageLevel, computeBars, envelopeAt } from '../../shared/audio/audio-bars';
import { AudioVisualizerService } from '../../shared/audio/audio-visualizer.service';
import { JamStageComponent } from '../jam-stage/jam-stage';

const BAR_COUNT = 64;
const NEON_BARS = 96;
const STRANDS = 22;
const POINTS = 140;

/** Dégradé de gauche à droite : turquoise, ambre, rouge, laiton clair (les couleurs de l'ampli). */
const COLOR_STOPS: [number, string][] = [
  [0, '53, 208, 192'],
  [0.35, '255, 176, 46'],
  [0.68, '255, 86, 70'],
  [1, '255, 214, 120'],
];

function colorAt(x: number): string {
  for (let i = 1; i < COLOR_STOPS.length; i++) {
    if (x <= COLOR_STOPS[i][0]) {
      const [x0, c0] = COLOR_STOPS[i - 1];
      const [x1, c1] = COLOR_STOPS[i];
      const f = (x - x0) / (x1 - x0);
      const a = c0.split(',').map(Number);
      const b = c1.split(',').map(Number);
      return a.map((v, k) => Math.round(v + (b[k] - v) * f)).join(', ');
    }
  }
  return COLOR_STOPS[COLOR_STOPS.length - 1][1];
}

/**
 * « Mode scène » : quand une piste démarre, une page plein écran s'ouvre avec
 * des rubans néon qui ondulent au rythme du son, le titre du morceau, un
 * bouton pause/lecture et une barre de progression. La croix (ou Échap)
 * revient à la playlist ; la musique continue.
 * Fermée, la scène laisse un fond animé derrière le contenu (z-index -1).
 * Publie aussi --beat (0 à 1) et la classe `stage-on` sur <html>.
 */
@Component({
  selector: 'app-music-visualizer',
  imports: [JamStageComponent],
  template: `
    <canvas #canvas aria-hidden="true"></canvas>

    @if (visualizer.sceneOpen()) {
      <button
        type="button"
        class="scene-close"
        (click)="visualizer.closeScene()"
        aria-label="Fermer la scène et revenir à la playlist"
        title="Revenir à la playlist (Échap)"
      >
        ✕
      </button>

      <section class="scene-panel" aria-label="Lecteur plein écran">
        <p class="scene-eyebrow">{{ visualizer.hasTrack() ? '🎧 En lecture' : '🎶 Jam Room' }}</p>
        <h2 class="scene-title">{{ visualizer.label() || 'Lecture en cours' }}</h2>

        @if (visualizer.hasTrack()) {
        <div class="scene-controls">
          <button
            type="button"
            class="scene-play"
            (click)="visualizer.togglePlay()"
            [attr.aria-label]="visualizer.paused() ? 'Lecture' : 'Pause'"
          >
            {{ visualizer.paused() ? '▶' : '⏸' }}
          </button>
          <span class="scene-time">{{ format(visualizer.currentTime()) }}</span>
          <input
            class="scene-seek"
            type="range"
            min="0"
            step="0.1"
            [max]="visualizer.duration()"
            [value]="visualizer.currentTime()"
            (input)="onSeek($event)"
            aria-label="Position dans la piste"
          />
          <span class="scene-time">{{ format(visualizer.duration()) }}</span>
        </div>
        }

        <app-jam-stage />

        <p class="scene-hint">Échap ou ✕ pour revenir à la playlist · la musique continue</p>
      </section>
    }
  `,
  host: { '[class.scene-open]': 'visualizer.sceneOpen()' },
  // Styles globaux (ViewEncapsulation.None) : les règles sur <html> et <body> en ont besoin.
  encapsulation: ViewEncapsulation.None,
  styles: `
    app-music-visualizer {
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: -1;
    }
    app-music-visualizer canvas { display: block; width: 100%; height: 100%; }
    /* Le canvas est derrière le contenu : le fond du <body> ne doit pas le cacher. */
    html.stage-on body { background: transparent; }

    /* Scène plein écran : recouvre la page, la playlist disparaît. */
    app-music-visualizer.scene-open {
      z-index: 1000;
      pointer-events: auto;
      background: #0d0a07;
      animation: scene-in 0.45s ease both;
    }
    html.scene-lock { overflow: hidden; }
    @keyframes scene-in { from { opacity: 0; } to { opacity: 1; } }

    .scene-close {
      position: absolute;
      top: 1.2rem;
      right: 1.2rem;
      width: 2.8rem;
      height: 2.8rem;
      padding: 0;
      border: 1px solid rgb(255 255 255 / 0.25);
      border-radius: 50%;
      background: rgb(20 14 8 / 0.6);
      color: #fff;
      font-size: 1.1rem;
      cursor: pointer;
      backdrop-filter: blur(8px);
    }
    .scene-close:hover { background: rgb(255 176 46 / 0.5); }

    .scene-panel {
      position: absolute;
      left: 50%;
      bottom: 3vh;
      transform: translateX(-50%);
      width: min(680px, 94vw);
      max-height: 94vh;
      overflow-y: auto;
      padding: 1.2rem 1.5rem 1rem;
      border: 1px solid rgb(255 255 255 / 0.16);
      border-radius: 22px;
      background: rgb(20 14 8 / 0.62);
      color: #fff;
      text-align: center;
      backdrop-filter: blur(14px);
      box-shadow: 0 10px 50px rgb(255 176 46 / 0.25);
    }
    .scene-eyebrow { margin: 0; font-size: 0.8rem; color: #ffb02e; font-weight: 600; }
    .scene-title {
      margin: 0.3rem 0 0.9rem;
      font-size: clamp(1.2rem, 3.2vw, 1.9rem);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      text-shadow: 0 0 18px rgb(255 176 46 / 0.6);
    }
    .scene-controls { display: flex; align-items: center; gap: 0.8rem; }
    .scene-play {
      flex: none;
      width: 3.2rem;
      height: 3.2rem;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: linear-gradient(135deg, #ffc25a, #ff8f1f);
      color: #1f1405;
      font-size: 1.2rem;
      cursor: pointer;
      box-shadow: 0 0 22px rgb(255 176 46 / 0.55);
    }
    .scene-time { flex: none; min-width: 2.6rem; font-variant-numeric: tabular-nums; font-size: 0.85rem; color: #f3ead7; }
    .scene-seek { flex: 1 1 auto; min-width: 0; accent-color: #ffb02e; cursor: pointer; }
    .scene-hint { margin: 0.8rem 0 0; font-size: 0.75rem; color: #c9bfa8; }
  `,
})
export class MusicVisualizerComponent {
  readonly visualizer = inject(AudioVisualizerService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  private readonly heights = new Float32Array(BAR_COUNT);
  private stage = 0; // 0 = page normale, 1 = scène complète
  private level = 0;
  private time = 0;

  constructor() {
    afterNextRender(() => this.start());

    // Bloque le défilement de la page pendant que la scène est ouverte.
    effect(() => {
      document.documentElement.classList.toggle('scene-lock', this.visualizer.sceneOpen());
    });
    this.destroyRef.onDestroy(() => document.documentElement.classList.remove('scene-lock'));
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.visualizer.sceneOpen()) this.visualizer.closeScene();
  }

  onSeek(event: Event): void {
    this.visualizer.seek(Number((event.target as HTMLInputElement).value));
  }

  /** 83 secondes → « 1:23 ». */
  format(seconds: number): string {
    const total = Math.max(0, Math.floor(seconds || 0));
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  }

  private start(): void {
    // Respecte le réglage « réduire les animations » du système.
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = this.canvas().nativeElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let frame = 0;
    const loop = () => {
      this.draw(canvas, ctx);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    this.destroyRef.onDestroy(() => {
      cancelAnimationFrame(frame);
      document.documentElement.style.removeProperty('--beat');
      document.documentElement.classList.remove('stage-on');
    });
  }

  private draw(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): void {
    const playing = this.visualizer.playing();
    // En scène, on lit aussi le spectre pendant une pause : le piano y est branché.
    const data = playing || this.visualizer.sceneOpen() ? this.visualizer.readData() : null;
    const targets = data ? computeBars(data, BAR_COUNT) : new Array<number>(BAR_COUNT).fill(0);

    // Montée rapide, descente douce : l'animation paraît fluide.
    let peak = 0;
    for (let i = 0; i < BAR_COUNT; i++) {
      const diff = targets[i] - this.heights[i];
      this.heights[i] += diff * (diff > 0 ? 0.4 : 0.1);
      peak = Math.max(peak, this.heights[i]);
    }

    const instant = data ? averageLevel(data) : 0;
    this.level += (instant - this.level) * (instant > this.level ? 0.35 : 0.08);
    const scene = this.visualizer.sceneOpen();
    this.stage += ((playing || scene ? 1 : 0) - this.stage) * 0.06;
    this.time += 0.012 + this.level * 0.05;

    const root = document.documentElement;
    root.style.setProperty('--beat', this.level.toFixed(3));
    root.classList.toggle('stage-on', this.stage > 0.05);

    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(canvas.clientWidth * ratio);
    const height = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, width, height);
    if (this.stage < 0.01 && peak < 0.01) return; // rien à montrer : on économise le processeur

    this.drawBackdrop(ctx, width, height);
    ctx.globalCompositeOperation = 'lighter';
    this.drawNeonBars(ctx, width, height, ratio);
    this.drawRibbons(ctx, width, height, ratio);
    ctx.globalCompositeOperation = 'source-over';
  }

  /** Fond noir chaud qui apparaît et disparaît en douceur. */
  private drawBackdrop(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const glow = 0.14 + this.level * 0.5;
    const gradient = ctx.createRadialGradient(
      width / 2, height * 0.55, 0, width / 2, height * 0.55, Math.max(width, height) * 0.75,
    );
    gradient.addColorStop(0, `rgba(${34 + glow * 120}, ${20 + glow * 60}, ${10 + glow * 18}, ${0.97 * this.stage})`);
    gradient.addColorStop(1, `rgba(13, 10, 7, ${0.98 * this.stage})`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
  }

  /** Fines barres verticales lumineuses, symétriques autour de la ligne centrale. */
  private drawNeonBars(ctx: CanvasRenderingContext2D, width: number, height: number, ratio: number): void {
    const centerY = height * 0.52;
    const slot = width / NEON_BARS;

    for (let i = 0; i < NEON_BARS; i++) {
      const x01 = i / (NEON_BARS - 1);
      const h = envelopeAt(this.heights, x01) * height * 0.34 * this.stage + 2 * ratio;
      const color = colorAt(x01);
      const x = i * slot + slot / 2;

      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(${color}, ${0.1 * this.stage})`;
      ctx.lineWidth = slot * 0.9;
      ctx.beginPath();
      ctx.moveTo(x, centerY - h);
      ctx.lineTo(x, centerY + h);
      ctx.stroke();

      ctx.strokeStyle = `rgba(${color}, ${0.55 * this.stage})`;
      ctx.lineWidth = Math.max(1.5 * ratio, slot * 0.28);
      ctx.beginPath();
      ctx.moveTo(x, centerY - h);
      ctx.lineTo(x, centerY + h);
      ctx.stroke();
    }
  }

  /** Rubans de lignes fines qui se croisent et ondulent avec le spectre. */
  private drawRibbons(ctx: CanvasRenderingContext2D, width: number, height: number, ratio: number): void {
    const centerY = height * 0.52;
    const maxAmp = height * 0.36;
    ctx.lineJoin = 'round';

    for (let s = 0; s < STRANDS; s++) {
      const offset = s / (STRANDS - 1) - 0.5; // -0.5 à 0.5
      const points: [number, number][] = [];

      for (let p = 0; p <= POINTS; p++) {
        const x01 = p / POINTS;
        const envelope = 0.05 + envelopeAt(this.heights, x01) * 1.15 + this.level * 0.3;
        const wave =
          Math.sin(x01 * 9 + this.time * 1.7 + offset * 3.2) *
          Math.cos(x01 * 4.5 - this.time * 1.1 + offset * 2);
        const y = centerY + wave * envelope * maxAmp * (0.55 + 0.9 * Math.abs(offset + 0.15)) * this.stage;
        points.push([x01 * width, y]);
      }

      const hue = colorAt((s / (STRANDS - 1) + this.time * 0.03) % 1);
      const trace = () => {
        ctx.beginPath();
        points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.stroke();
      };

      ctx.strokeStyle = `rgba(${hue}, ${0.07 * this.stage})`;
      ctx.lineWidth = 6 * ratio;
      trace();
      ctx.strokeStyle = `rgba(${hue}, ${0.65 * this.stage})`;
      ctx.lineWidth = 1.1 * ratio;
      trace();
    }
  }
}
