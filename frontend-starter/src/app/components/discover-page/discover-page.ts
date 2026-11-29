import { EqualizerComponent } from '../../shared/ui/equalizer';
import { Component, DestroyRef, inject, OnDestroy, signal } from '@angular/core';
import { AudioVisualizeDirective } from '../../shared/audio/audio-visualize.directive';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { debounceTime } from 'rxjs';
import { PublicFilters, Track } from '../../shared/models/track.model';
import { TrackService } from '../../shared/services/track.service';
import { MusiciansTabComponent } from '../musicians-tab/musicians-tab';
import { coverGradient, shortCount, styleLook } from './discover-style';

export const STYLES = ['Blues', 'Rock', 'Jazz', 'Funk', 'Metal', 'Pop', 'Reggae', 'Country'];
export const KEYS = ['C', 'Cm', 'D', 'Dm', 'E', 'Em', 'F', 'Fm', 'G', 'Gm', 'A', 'Am', 'B', 'Bm'];

/** Page "Découvrir" : pistes publiques récentes + recherche + filtres. */
@Component({
  imports: [EqualizerComponent, ReactiveFormsModule, RouterLink, AudioVisualizeDirective, MusiciansTabComponent],
  templateUrl: './discover-page.html',
  styleUrl: './discover-page.css',
})
export class DiscoverPageComponent implements OnDestroy {
  private readonly service = inject(TrackService);
  private readonly destroyRef = inject(DestroyRef);

  readonly styles = STYLES;
  readonly keys = KEYS;

  readonly tab = signal<'tracks' | 'musicians'>('tracks');
  readonly sort = signal<'recent' | 'trending'>('recent');
  readonly showFilters = signal(false);
  /** Les pistes les plus aimées / écoutées, affichées en haut quand on ne filtre pas. */
  readonly trending = signal<Track[]>([]);

  readonly cover = coverGradient;
  readonly look = styleLook;
  readonly short = shortCount;

  readonly tracks = signal<Track[]>([]);
  readonly page = signal(1);
  readonly pages = signal(1);
  readonly total = signal(0);
  readonly loading = signal(false);
  readonly error = signal('');

  readonly audioUrl = signal('');
  readonly nowPlaying = signal<Track | null>(null);
  readonly audioError = signal('');

  readonly filters = new FormGroup({
    q: new FormControl('', { nonNullable: true }),
    style: new FormControl('', { nonNullable: true }),
    key: new FormControl('', { nonNullable: true }),
    bpmMin: new FormControl<number | null>(null),
    bpmMax: new FormControl<number | null>(null),
  });

  constructor() {
    this.load();
    this.loadTrending();

    // Un nouveau filtre revient à la page 1 ; le délai évite un appel par frappe.
    this.filters.valueChanges
      .pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.page.set(1);
        this.load();
      });
  }

  ngOnDestroy(): void {
    const url = this.audioUrl();
    if (url) URL.revokeObjectURL(url);
  }

  currentFilters(): PublicFilters {
    return { ...this.filters.getRawValue(), sort: this.sort() };
  }

  hasFilters(): boolean {
    const f = this.currentFilters();
    return !!(f.q?.trim() || f.style || f.key || f.bpmMin != null || f.bpmMax != null);
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.service.listPublic(this.page(), 6, this.currentFilters()).subscribe({
      next: (response) => {
        this.tracks.set(response.items);
        this.pages.set(response.pages);
        this.total.set(response.total);
        this.loading.set(false);
      },
      error: (error: { error?: { message?: string } }) => {
        console.error('[DiscoverPage] Chargement impossible', error);
        this.error.set(error.error?.message ?? 'Erreur de chargement des pistes publiques');
        this.loading.set(false);
      },
    });
  }

  /** Les 4 pistes les plus populaires (au moins un like ou une écoute). */
  loadTrending(): void {
    this.service.listPublic(1, 4, { sort: 'trending' }).subscribe({
      next: (r) => this.trending.set(r.items.filter((t) => (t.likeCount ?? 0) + (t.plays ?? 0) > 0)),
      error: (error) => console.error('[DiscoverPage] Tendances indisponibles', error),
    });
  }

  setSort(sort: 'recent' | 'trending'): void {
    this.sort.set(sort);
    this.page.set(1);
    this.load();
  }

  pickStyle(style: string): void {
    this.filters.controls.style.setValue(style === this.filters.controls.style.value ? '' : style);
  }

  /** Aime / n'aime plus ; le compteur est mis à jour partout où la piste apparaît. */
  like(track: Track): void {
    this.service.like(track.id).subscribe({
      next: (r) => this.patchTrack(track.id, { liked: r.liked, likeCount: r.likeCount }),
      error: (error: { error?: { message?: string } }) =>
        this.error.set(error.error?.message ?? 'Impossible d\'aimer cette piste'),
    });
  }

  private patchTrack(id: string, changes: Partial<Track>): void {
    const apply = (list: Track[]) => list.map((t) => (t.id === id ? { ...t, ...changes } : t));
    this.tracks.update(apply);
    this.trending.update(apply);
  }

  go(page: number): void {
    this.page.set(page);
    this.load();
  }

  reset(): void {
    this.filters.reset({ q: '', style: '', key: '', bpmMin: null, bpmMax: null }, { emitEvent: false });
    this.sort.set('recent');
    this.page.set(1);
    this.load();
  }

  play(track: Track): void {
    this.audioError.set('');
    this.service.audio(track.id).subscribe({
      next: (blob) => {
        const previousUrl = this.audioUrl();
        if (previousUrl) URL.revokeObjectURL(previousUrl);
        this.audioUrl.set(URL.createObjectURL(blob));
        this.nowPlaying.set(track);
        this.service.countPlay(track.id).subscribe({
          next: (r) => {
            if (r.plays !== null) this.patchTrack(track.id, { plays: r.plays });
          },
          error: () => undefined,
        });
      },
      error: (error: { error?: { message?: string } }) => {
        console.error('[DiscoverPage] Lecture impossible', error);
        this.audioError.set(error.error?.message ?? 'Erreur de lecture audio');
      },
    });
  }
}
