import { Component, computed, input } from '@angular/core';
import { initials } from '../../shared/models/profile.model';

/** Photo de profil ronde, ou les initiales du nom quand il n'y a pas de photo. */
@Component({
  selector: 'app-avatar',
  template: `
    @if (src()) {
      <img [src]="src()" [alt]="'Photo de ' + name()" [style.width.px]="size()" [style.height.px]="size()" />
    } @else {
      <span
        class="fallback"
        [style.width.px]="size()"
        [style.height.px]="size()"
        [style.font-size.px]="size() / 2.6"
        aria-hidden="true"
        >{{ letters() }}</span
      >
    }
  `,
  styles: `
    :host { display: inline-block; line-height: 0; }
    img, .fallback { border-radius: 50%; object-fit: cover; display: inline-flex; }
    .fallback { align-items: center; justify-content: center; background: #4338ca; color: #fff; font-weight: 700; line-height: 1; }
  `,
})
export class AvatarComponent {
  readonly src = input<string>('');
  readonly name = input<string>('');
  readonly size = input<number>(48);
  readonly letters = computed(() => initials(this.name()));
}
