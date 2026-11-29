import { EqualizerComponent } from '../../shared/ui/equalizer';
import { Component, DestroyRef, inject, OnDestroy, signal } from '@angular/core';
import { AudioVisualizeDirective } from '../../shared/audio/audio-visualize.directive';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { debounceTime, Observable } from 'rxjs';
import { FriendsOverview, UserSearchResult } from '../../shared/models/friend.model';
import { Track } from '../../shared/models/track.model';
import { FriendService } from '../../shared/services/friend.service';
import { NotificationService } from '../../shared/services/notification.service';
import { SnackbarService } from '../../shared/services/snackbar.service';
import { TrackService } from '../../shared/services/track.service';
import { JamService } from '../../shared/services/jam.service';
import { InstrumentService } from '../../shared/audio/instrument.service';
import { INSTRUMENTS } from '../../shared/audio/instruments';

/** Page "Amis" : invitations, liste d'amis, activité et pistes partagées. */
@Component({
  imports: [EqualizerComponent, ReactiveFormsModule, RouterLink, AudioVisualizeDirective],
  templateUrl: './friends-page.html',
  styleUrl: './friends-page.css',
})
export class FriendsPageComponent implements OnDestroy {
  private readonly friendsApi = inject(FriendService);
  private readonly tracksApi = inject(TrackService);
  private readonly snackbar = inject(SnackbarService);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);
  readonly jam = inject(JamService);
  readonly instrumentService = inject(InstrumentService);
  readonly instruments = INSTRUMENTS;

  readonly overview = signal<FriendsOverview>({ friends: [], incoming: [], outgoing: [] });
  readonly results = signal<UserSearchResult[] | null>(null);
  readonly activity = signal<Track[]>([]);
  readonly shared = signal<Track[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly busyIds = signal<ReadonlySet<string>>(new Set());

  readonly audioUrl = signal('');
  readonly nowPlaying = signal<Track | null>(null);
  readonly audioError = signal('');

  readonly search = new FormControl('', { nonNullable: true });

  constructor() {
    this.refresh();

    this.search.valueChanges
      .pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.runSearch());
  }

  ngOnDestroy(): void {
    const url = this.audioUrl();
    if (url) URL.revokeObjectURL(url);
  }

  /** Recharge amis, invitations, activité et pistes partagées. */
  refresh(): void {
    this.loading.set(true);
    this.error.set('');

    // Met à jour tout de suite le badge « Amis » et la cloche du menu.
    this.notifications.refresh();

    this.friendsApi.overview().subscribe({
      next: (overview) => {
        this.overview.set(overview);
        this.loading.set(false);
      },
      error: (error: { error?: { message?: string } }) => {
        console.error('[FriendsPage] Chargement impossible', error);
        this.error.set(error.error?.message ?? 'Erreur de chargement des amis');
        this.loading.set(false);
      },
    });
    this.friendsApi.activity().subscribe({
      next: (response) => this.activity.set(response.items),
      error: (error) => console.error('[FriendsPage] Activité impossible', error),
    });
    this.friendsApi.shared(1, 20).subscribe({
      next: (response) => this.shared.set(response.items),
      error: (error) => console.error('[FriendsPage] Pistes partagées impossibles', error),
    });
  }

  runSearch(): void {
    const q = this.search.value.trim();
    if (q.length < 2) {
      this.results.set(null);
      return;
    }
    this.friendsApi.searchUsers(q).subscribe({
      next: (users) => this.results.set(users),
      error: (error: { error?: { message?: string } }) => {
        console.error('[FriendsPage] Recherche impossible', error);
        this.snackbar.show(error.error?.message ?? 'Recherche impossible.', 'error');
      },
    });
  }

  isBusy(id: string): boolean {
    return this.busyIds().has(id);
  }

  invite(user: UserSearchResult): void {
    this.act(user.id, this.friendsApi.invite(user.id), `Invitation envoyée à ${user.name}.`, () =>
      this.runSearch(),
    );
  }

  accept(friendshipId: string, name: string): void {
    this.act(friendshipId, this.friendsApi.accept(friendshipId), `${name} est maintenant votre ami.`);
  }

  /** Refuse une invitation reçue ou annule une invitation envoyée. */
  decline(friendshipId: string): void {
    this.act(friendshipId, this.friendsApi.remove(friendshipId), 'Invitation supprimée.');
  }

  removeFriend(friendshipId: string, name: string): void {
    if (!confirm(`Retirer ${name} de vos amis ? Les partages entre vous seront arrêtés.`)) return;
    this.act(friendshipId, this.friendsApi.remove(friendshipId), `${name} a été retiré de vos amis.`);
  }

  private act(
    key: string,
    request: Observable<unknown>,
    successMessage: string,
    after?: () => void,
  ): void {
    if (this.isBusy(key)) return;
    this.busyIds.update((set) => new Set(set).add(key));

    request.subscribe({
      next: () => {
        this.endBusy(key);
        this.snackbar.show(successMessage, 'success');
        this.refresh();
        after?.();
      },
      error: (error: { error?: { message?: string } }) => {
        console.error('[FriendsPage] Action impossible', error);
        this.endBusy(key);
        this.snackbar.show(error.error?.message ?? 'Action impossible.', 'error');
        this.refresh();
      },
    });
  }

  private endBusy(key: string): void {
    this.busyIds.update((set) => {
      const next = new Set(set);
      next.delete(key);
      return next;
    });
  }

  play(track: Track): void {
    this.audioError.set('');
    this.tracksApi.audio(track.id).subscribe({
      next: (blob) => {
        const previousUrl = this.audioUrl();
        if (previousUrl) URL.revokeObjectURL(previousUrl);
        this.audioUrl.set(URL.createObjectURL(blob));
        this.nowPlaying.set(track);
      },
      error: (error: { error?: { message?: string } }) => {
        console.error('[FriendsPage] Lecture impossible', error);
        this.audioError.set(error.error?.message ?? 'Erreur de lecture audio');
      },
    });
  }
}
