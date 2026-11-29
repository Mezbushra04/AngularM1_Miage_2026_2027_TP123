import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { AudioVisualizeDirective } from '../../shared/audio/audio-visualize.directive';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { HttpEventType } from '@angular/common/http';
import { Track, Visibility } from '../../shared/models/track.model';
import { TrackService } from '../../shared/services/track.service';
import { FriendService } from '../../shared/services/friend.service';
import { FriendItem } from '../../shared/models/friend.model';
import { coverGradient, styleLook } from '../discover-page/discover-style';
import { SnackbarService } from '../../shared/services/snackbar.service';

const MAX_SIZE_BYTES = 25 * 1024 * 1024;
const ACCEPTED_TYPES = ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/x-m4a', 'audio/mp4'];

@Component({
  imports: [ReactiveFormsModule, AudioVisualizeDirective],
  templateUrl: './tracks-page.html',
  styleUrl: './tracks-page.css',
})
export class TracksPageComponent implements OnDestroy {
  private readonly service = inject(TrackService);
  private readonly snackbar = inject(SnackbarService);
  private readonly friendsApi = inject(FriendService);

  readonly tracks = signal<Track[]>([]);
  readonly bars = Array.from({ length: 40 }, (_, i) => i);
  readonly publicCount = computed(() => this.tracks().filter((t) => t.visibility === 'public').length);
  look = (t: Track) => styleLook(t.style);
  cover = (t: Track) => coverGradient(t.style);
  readonly searchTerm = signal('');
  readonly searchResults = signal<Track[] | null>(null);
  readonly searching = signal(false);

  readonly filteredTracks = computed(() => {
    const results = this.searchResults();
    return results !== null ? results : this.tracks();
  });

  readonly isSearching = computed(() => this.searchTerm().trim().length > 0);

  readonly page = signal(1);
  readonly pages = signal(1);
  readonly loading = signal(false);
  readonly error = signal('');

  readonly uploading = signal(false);
  readonly uploadProgress = signal(0);
  readonly uploadError = signal('');
  readonly uploadSuccess = signal('');

  readonly deletingIds = signal<ReadonlySet<string>>(new Set());

  readonly audioUrl = signal('');
  readonly nowPlaying = signal<Track | null>(null);
  readonly audioError = signal('');

  readonly title = new FormControl('', { nonNullable: true });
  // TP4 : visibilité et métadonnées musicales choisies avant l'envoi.
  readonly visibility = new FormControl<Visibility>('private', { nonNullable: true });
  readonly style = new FormControl('', { nonNullable: true });
  readonly bpm = new FormControl<number | null>(null);
  readonly key = new FormControl('', { nonNullable: true });
  // TP4 : panneau de partage d'une piste avec des amis.
  readonly sharingTrack = signal<Track | null>(null);
  readonly shareFriends = signal<FriendItem[]>([]);
  readonly shareSelection = signal<ReadonlySet<string>>(new Set());
  readonly shareLoading = signal(false);
  readonly shareSaving = signal(false);
  readonly togglingIds = signal<ReadonlySet<string>>(new Set());
  readonly search = new FormControl('', { nonNullable: true });
  file?: File;

  constructor() {
    this.load();

    this.search.valueChanges.subscribe((value) => {
      const term = value.trim();
      this.searchTerm.set(term);

      if (!term) {
        this.searchResults.set(null);
        return;
      }

      this.searching.set(true);
      this.service.list(1, 1000).subscribe({
        next: (response) => {
          const lower = term.toLowerCase();
          this.searchResults.set(
            response.items.filter((track) => track.title.toLowerCase().includes(lower)),
          );
          this.searching.set(false);
        },
        error: (error: { error?: { message?: string } }) => {
          console.error('[TracksPage] Recherche impossible', error);
          this.searching.set(false);
        },
      });
    });
  }

  ngOnDestroy(): void {
    const url = this.audioUrl();
    if (url) URL.revokeObjectURL(url);
  }

  choose(event: Event): void {
    const selected = (event.target as HTMLInputElement).files?.[0];
    this.uploadError.set('');
    this.uploadSuccess.set('');

    if (!selected) {
      this.file = undefined;
      return;
    }

    if (!ACCEPTED_TYPES.includes(selected.type)) {
      this.uploadError.set('Format non supporté. Utilisez MP3, WAV, OGG ou M4A.');
      this.file = undefined;
      return;
    }

    if (selected.size > MAX_SIZE_BYTES) {
      this.uploadError.set('Le fichier dépasse la taille maximale de 25 Mo.');
      this.file = undefined;
      return;
    }

    this.file = selected;
    console.debug('[TracksPage] Fichier sélectionné', this.file.name);
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.service.list(this.page()).subscribe({
      next: (response) => {
        console.debug('[TracksPage] Pistes chargées', response.items.length);
        this.tracks.set(response.items);
        this.pages.set(response.pages);
        this.loading.set(false);
      },
      error: (error: { error?: { message?: string } }) => {
        console.error('[TracksPage] Chargement impossible', error);
        this.error.set(error.error?.message ?? 'Erreur de chargement des pistes');
        this.loading.set(false);
      },
    });
  }

  go(page: number): void {
    this.page.set(page);
    this.load();
  }

  upload(): void {
    if (!this.file || this.uploading()) return;

    this.uploading.set(true);
    this.uploadProgress.set(0);
    this.uploadError.set('');
    this.uploadSuccess.set('');

    const meta = {
      visibility: this.visibility.value,
      style: this.style.value,
      bpm: this.bpm.value,
      key: this.key.value,
    };

    this.service.upload(this.file, this.title.value || this.file.name, meta).subscribe({
      next: (event) => {
        if (event.type === HttpEventType.UploadProgress) {
          if (event.total) {
            const percent = Math.round((event.loaded / event.total) * 100);
            this.uploadProgress.set(percent);
            console.debug('[TracksPage] Progression upload', percent, '%');
          }
          return;
        }

        if (event.type === HttpEventType.Response) {
          const track = event.body as Track;
          console.debug('[TracksPage] Piste envoyée', track.id);
          this.uploading.set(false);
          this.uploadProgress.set(0);
          this.uploadSuccess.set(`« ${track.title} » envoyé avec succès.`);
          this.title.setValue('');
          this.style.setValue('');
          this.bpm.setValue(null);
          this.key.setValue('');
          this.visibility.setValue('private');
          this.file = undefined;
          this.page.set(1);
          this.load();
        }
      },
      error: (error: { error?: { message?: string } }) => {
        console.error('[TracksPage] Envoi impossible', error);
        this.uploading.set(false);
        this.uploadProgress.set(0);
        this.uploadError.set(error.error?.message ?? "Erreur lors de l'envoi");
      },
    });
  }

  play(track: Track): void {
    this.audioError.set('');
    this.service.audio(track.id).subscribe({
      next: (blob) => {
        console.debug('[TracksPage] Audio chargé', track.id);
        const previousUrl = this.audioUrl();
        if (previousUrl) URL.revokeObjectURL(previousUrl);
        this.audioUrl.set(URL.createObjectURL(blob));
        this.nowPlaying.set(track);
      },
      error: (error: { error?: { message?: string } }) => {
        console.error('[TracksPage] Lecture impossible', error);
        this.audioError.set(error.error?.message ?? 'Erreur de lecture audio');
      },
    });
  }

  formatBadge(mimeType: string): string {
    const map: Record<string, string> = {
      'audio/mpeg': 'MP3',
      'audio/wav': 'WAV',
      'audio/ogg': 'OGG',
      'audio/x-m4a': 'M4A',
      'audio/mp4': 'M4A',
    };
    return map[mimeType] ?? mimeType.replace('audio/', '').toUpperCase();
  }

  /** Ouvre le panneau de partage : charge les amis et coche ceux déjà choisis. */
  openShare(track: Track): void {
    this.sharingTrack.set(track);
    this.shareSelection.set(new Set(track.sharedWith ?? []));
    this.shareLoading.set(true);

    this.friendsApi.overview().subscribe({
      next: (overview) => {
        this.shareFriends.set(overview.friends);
        this.shareLoading.set(false);
      },
      error: (error: { error?: { message?: string } }) => {
        console.error('[TracksPage] Amis indisponibles', error);
        this.shareLoading.set(false);
        this.snackbar.show(error.error?.message ?? 'Impossible de charger vos amis.', 'error');
      },
    });
  }

  closeShare(): void {
    this.sharingTrack.set(null);
  }

  toggleShareFriend(friendId: string): void {
    this.shareSelection.update((set) => {
      const next = new Set(set);
      if (next.has(friendId)) next.delete(friendId);
      else next.add(friendId);
      return next;
    });
  }

  saveShares(): void {
    const track = this.sharingTrack();
    if (!track || this.shareSaving()) return;

    this.shareSaving.set(true);
    this.friendsApi.setShares(track.id, [...this.shareSelection()]).subscribe({
      next: (updated) => {
        const replace = (list: Track[]) => list.map((t) => (t.id === updated.id ? updated : t));
        this.tracks.update(replace);
        this.searchResults.update((list) => (list ? replace(list) : list));
        this.shareSaving.set(false);
        this.sharingTrack.set(null);
        this.snackbar.show('Partage mis à jour.', 'success');
      },
      error: (error: { error?: { message?: string } }) => {
        console.error('[TracksPage] Partage impossible', error);
        this.shareSaving.set(false);
        this.snackbar.show(error.error?.message ?? 'Partage impossible.', 'error');
      },
    });
  }

  isToggling(id: string): boolean {
    return this.togglingIds().has(id);
  }

  /** TP4 : bascule une piste entre privée et publique via PATCH. */
  toggleVisibility(track: Track): void {
    if (this.isToggling(track.id)) return;

    const next: Visibility = track.visibility === 'public' ? 'private' : 'public';
    this.togglingIds.update((set) => new Set(set).add(track.id));

    this.service.update(track.id, { visibility: next }).subscribe({
      next: (updated) => {
        const replace = (list: Track[]) => list.map((t) => (t.id === updated.id ? updated : t));
        this.tracks.update(replace);
        this.searchResults.update((list) => (list ? replace(list) : list));
        this.finishToggle(track.id);
        this.snackbar.show(
          next === 'public'
            ? `« ${track.title} » est maintenant public.`
            : `« ${track.title} » est maintenant privé.`,
          'success',
        );
      },
      error: (error: { error?: { message?: string } }) => {
        console.error('[TracksPage] Changement de visibilité impossible', error);
        this.finishToggle(track.id);
        this.snackbar.show(error.error?.message ?? 'Modification impossible.', 'error');
      },
    });
  }

  private finishToggle(id: string): void {
    this.togglingIds.update((set) => {
      const next = new Set(set);
      next.delete(id);
      return next;
    });
  }

  isDeleting(id: string): boolean {
    return this.deletingIds().has(id);
  }

  remove(track: Track): void {
    if (this.isDeleting(track.id)) return;

    const confirmed = confirm(`Supprimer « ${track.title} » ? Cette action est définitive.`);
    if (!confirmed) return;

    this.deletingIds.update((set) => new Set(set).add(track.id));

    this.service.delete(track.id).subscribe({
      next: () => {
        console.debug('[TracksPage] Piste supprimée', track.id);
        this.deletingIds.update((set) => {
          const next = new Set(set);
          next.delete(track.id);
          return next;
        });
        this.snackbar.show(`« ${track.title} » supprimé.`, 'success');
        this.load();
      },
      error: (error: { status: number; error?: { message?: string } }) => {
        console.error('[TracksPage] Suppression impossible', error);
        this.deletingIds.update((set) => {
          const next = new Set(set);
          next.delete(track.id);
          return next;
        });

        if (error.status === 404) {
          this.snackbar.show('Cette piste a déjà été supprimée.', 'error');
          this.load();
          return;
        }

        if (error.status === 403) {
          this.snackbar.show("Vous n'êtes pas le propriétaire de cette piste.", 'error');
          return;
        }

        this.snackbar.show(error.error?.message ?? 'Suppression impossible.', 'error');
      },
    });
  }
}