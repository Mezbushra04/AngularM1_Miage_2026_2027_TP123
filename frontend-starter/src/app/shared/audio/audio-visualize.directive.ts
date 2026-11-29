import { DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';
import { AudioVisualizerService } from './audio-visualizer.service';

/**
 * À ajouter sur une balise <audio> : `[appVisualize]="titre"`.
 * Au démarrage d'une piste, la scène plein écran s'ouvre avec ce titre, et
 * le son fait danser les ondes.
 */
@Directive({
  selector: 'audio[appVisualize]',
  host: {
    '(play)': 'onPlay()',
    '(pause)': 'onPause()',
    '(ended)': 'onPause()',
    '(timeupdate)': 'sync()',
    '(durationchange)': 'sync()',
    '(loadedmetadata)': 'sync()',
  },
})
export class AudioVisualizeDirective {
  private readonly element = inject<ElementRef<HTMLAudioElement>>(ElementRef);
  private readonly visualizer = inject(AudioVisualizerService);

  /** Titre affiché dans la scène. */
  readonly label = input('', { alias: 'appVisualize' });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.visualizer.release(this.element.nativeElement));
  }

  onPlay(): void {
    this.visualizer.attach(this.element.nativeElement);
    this.visualizer.begin(this.element.nativeElement, this.label());
  }

  onPause(): void {
    this.visualizer.stop();
    this.sync();
  }

  sync(): void {
    this.visualizer.sync(this.element.nativeElement);
  }
}
