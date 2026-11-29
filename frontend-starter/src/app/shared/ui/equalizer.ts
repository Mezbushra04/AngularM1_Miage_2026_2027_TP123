import { Component } from '@angular/core';

/** Égaliseur décoratif animé (les barres sont stylées dans styles.css : .eq). */
@Component({
  selector: 'app-equalizer',
  template: `<div class="eq eq-hero" aria-hidden="true">
    @for (b of bars; track b) {
      <i [style.--i]="b"></i>
    }
  </div>`,
  styles: [':host { display: contents; }'],
})
export class EqualizerComponent {
  readonly bars = Array.from({ length: 40 }, (_, i) => i);
}
