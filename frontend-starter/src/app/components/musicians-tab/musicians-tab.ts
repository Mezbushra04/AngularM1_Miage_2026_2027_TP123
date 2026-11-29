import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { debounceTime } from 'rxjs';
import { Musician } from '../../shared/models/profile.model';
import { FriendService } from '../../shared/services/friend.service';
import { ProfileService } from '../../shared/services/profile.service';
import { AvatarComponent } from '../avatar/avatar';

/** Onglet « Musiciens » de Découvrir : trouver des membres, voir leur profil, les inviter en ami. */
@Component({
  selector: 'app-musicians-tab',
  imports: [ReactiveFormsModule, RouterLink, AvatarComponent],
  templateUrl: './musicians-tab.html',
  styleUrl: './musicians-tab.css',
})
export class MusiciansTabComponent implements OnInit {
  private readonly profiles = inject(ProfileService);
  private readonly friends = inject(FriendService);
  private readonly destroyRef = inject(DestroyRef);

  readonly q = new FormControl('', { nonNullable: true });
  readonly musicians = signal<Musician[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly busy = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
    this.q.valueChanges
      .pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.load());
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.profiles.musicians(this.q.value).subscribe({
      next: (r) => {
        this.musicians.set(r.items);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Impossible de charger les musiciens');
        this.loading.set(false);
      },
    });
  }

  invite(m: Musician): void {
    this.busy.set(m.id);
    this.error.set('');
    this.friends.invite(m.id).subscribe({
      next: () => {
        this.busy.set(null);
        this.musicians.update((list) => list.map((x) => (x.id === m.id ? { ...x, relation: 'sent' } : x)));
      },
      error: (err) => {
        this.busy.set(null);
        this.error.set(err?.error?.message ?? 'Invitation impossible');
      },
    });
  }
}
