import { Injectable, signal } from '@angular/core';

/**
 * Analyse en direct le son joué par les balises <audio> grâce à l'API Web
 * Audio. Le fond animé (MusicVisualizerComponent) lit ces données.
 */
@Injectable({ providedIn: 'root' })
export class AudioVisualizerService {
  /** Vrai tant qu'une piste est en lecture. */
  readonly playing = signal(false);

  // --- Mode scène (plein écran) ---
  /** Vrai quand la page plein écran avec les ondes est affichée. */
  readonly sceneOpen = signal(false);
  /** Titre affiché dans la scène. */
  readonly label = signal('');
  readonly currentTime = signal(0);
  readonly duration = signal(0);
  readonly paused = signal(true);
  /** Vrai quand une piste est chargée (sinon la scène sert uniquement à jouer en jam). */
  readonly hasTrack = signal(false);

  private current?: HTMLAudioElement;
  private lastSrc = '';

  private context?: AudioContext;
  private analyser?: AnalyserNode;
  private data?: Uint8Array<ArrayBuffer>;
  private readonly sources = new WeakMap<HTMLAudioElement, MediaElementAudioSourceNode>();
  private recordDestination?: MediaStreamAudioDestinationNode;

  /**
   * Crée (une seule fois) le contexte audio et l'analyseur, ou les retrouve.
   * Retourne null si le navigateur n'a pas Web Audio. Le piano s'y branche
   * aussi, pour que les ondes réagissent à ce qu'on joue.
   */
  ensureAudio(): { context: AudioContext; analyser: AnalyserNode } | null {
    const Ctor: typeof AudioContext | undefined =
      typeof window === 'undefined'
        ? undefined
        : (window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
    if (!Ctor) return null;

    try {
      if (!this.context || !this.analyser) {
        this.context = new Ctor();
        this.analyser = this.context.createAnalyser();
        this.analyser.fftSize = 256;
        this.analyser.smoothingTimeConstant = 0.8;
        // Sans cette connexion, le son ne sortirait plus des haut-parleurs.
        this.analyser.connect(this.context.destination);
        this.data = new Uint8Array(this.analyser.frequencyBinCount);
      }
      void this.context.resume();
      return { context: this.context, analyser: this.analyser };
    } catch (error) {
      console.error("[Visualizer] Impossible d'initialiser le son", error);
      return null;
    }
  }

  /**
   * Flux audio de tout ce qui sort des haut-parleurs : la piste en lecture, mes instruments
   * et ceux de mon partenaire. C'est ce flux que l'enregistreur capture.
   */
  recordingStream(): MediaStream | null {
    const audio = this.ensureAudio();
    if (!audio) return null;
    try {
      if (!this.recordDestination) {
        this.recordDestination = audio.context.createMediaStreamDestination();
        audio.analyser.connect(this.recordDestination);
      }
      return this.recordDestination.stream;
    } catch (error) {
      console.error("[Visualizer] Impossible de préparer l'enregistrement", error);
      return null;
    }
  }

  /** Branche un élément <audio> sur l'analyseur et démarre l'animation. */
  attach(element: HTMLAudioElement): void {
    const audio = this.ensureAudio();
    if (!audio) return; // navigateur sans Web Audio : la lecture normale continue

    try {
      // createMediaElementSource ne peut être appelé qu'une fois par élément.
      if (!this.sources.has(element)) {
        const source = audio.context.createMediaElementSource(element);
        source.connect(audio.analyser);
        this.sources.set(element, source);
      }
      this.playing.set(true);
    } catch (error) {
      console.error("[Visualizer] Impossible d'analyser le son", error);
    }
  }

  /**
   * Une piste démarre : on mémorise l'élément et son titre, et on ouvre la
   * scène plein écran — sauf si c'est la même piste qui reprend après une
   * pause (sinon la scène se rouvrirait toute seule).
   */
  begin(element: HTMLAudioElement, label: string): void {
    this.current = element;
    this.hasTrack.set(true);
    this.label.set(label);
    if (element.currentSrc !== this.lastSrc) {
      this.lastSrc = element.currentSrc;
      this.sceneOpen.set(true);
    }
    this.sync(element);
  }

  /** Recopie l'état de l'élément audio (temps, durée, pause) dans les signaux. */
  sync(element: HTMLAudioElement): void {
    if (element !== this.current) return;
    this.currentTime.set(element.currentTime || 0);
    this.duration.set(Number.isFinite(element.duration) ? element.duration : 0);
    this.paused.set(element.paused);
  }

  /** Pause ou reprise depuis la scène. */
  togglePlay(): void {
    const element = this.current;
    if (!element) return;
    if (element.paused) {
      void element.play().catch((error) => console.error('[Visualizer] Lecture impossible', error));
    } else {
      element.pause();
    }
  }

  /** Déplace la lecture à `seconds`. */
  seek(seconds: number): void {
    if (!this.current || !Number.isFinite(seconds)) return;
    this.current.currentTime = seconds;
    this.sync(this.current);
  }

  /** Ouvre la scène sans piste (jam entre amis). */
  openScene(label: string): void {
    if (!this.hasTrack()) this.label.set(label);
    this.sceneOpen.set(true);
  }

  closeScene(): void {
    this.sceneOpen.set(false);
  }

  /** L'élément audio disparaît (changement de page) : on referme tout. */
  release(element: HTMLAudioElement): void {
    if (element !== this.current) return;
    this.current = undefined;
    this.lastSrc = '';
    this.hasTrack.set(false);
    this.playing.set(false);
    this.sceneOpen.set(false);
    this.paused.set(true);
    this.currentTime.set(0);
    this.duration.set(0);
  }

  /** Arrête l'animation (pause ou fin de piste). */
  stop(): void {
    this.playing.set(false);
  }

  /** Lit le spectre actuel, ou null si rien n'est branché. */
  readData(): Uint8Array | null {
    if (!this.analyser || !this.data) return null;
    this.analyser.getByteFrequencyData(this.data);
    return this.data;
  }
}
