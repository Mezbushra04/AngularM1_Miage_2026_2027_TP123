import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { NotificationsResponse } from '../models/notification.model';
import { AuthService } from './auth.service';
import { FriendService } from './friend.service';

const POLL_MS = 30_000;
const EMPTY: NotificationsResponse = { invitations: [], events: [], pendingAppointments: 0 };

/**
 * Notifications de l'utilisateur connecté : invitations reçues et activité des
 * amis. Les données sont rechargées toutes les 30 s tant qu'on est connecté.
 * Le « lu / non lu » est mémorisé dans le navigateur (localStorage).
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly api = inject(FriendService);
  private readonly auth = inject(AuthService);

  readonly data = signal<NotificationsResponse>(EMPTY);
  /** Horodatage (ms) du dernier événement vu dans la cloche. */
  readonly seenAt = signal(0);

  readonly invitationCount = computed(() => this.data().invitations.length);
  readonly unreadEvents = computed(() =>
    this.data().events.filter((event) => Date.parse(event.at) > this.seenAt()),
  );
  /** Nombre affiché sur la cloche : invitations + événements non lus. */
  readonly pendingAppointments = computed(() => this.data().pendingAppointments ?? 0);
  readonly total = computed(
    () => this.invitationCount() + this.unreadEvents().length + this.pendingAppointments(),
  );

  constructor() {
    // Charge l'état « lu » propre à l'utilisateur connecté.
    effect(() => {
      const userId = this.auth.currentUser()?.id;
      this.seenAt.set(userId ? this.readSeen(userId) : 0);
    });

    // Interroge le serveur quand on est connecté, et s'arrête à la déconnexion.
    effect((onCleanup) => {
      if (!this.auth.token()) {
        this.data.set(EMPTY);
        return;
      }
      this.refresh();
      const timer = setInterval(() => this.refresh(), POLL_MS);
      onCleanup(() => clearInterval(timer));
    });
  }

  /** Recharge les notifications (sans effet si personne n'est connecté). */
  refresh(): void {
    if (!this.auth.token()) return;

    this.api.notifications().subscribe({
      next: (response) => this.data.set(response),
      error: (error) => console.error('[Notifications] Chargement impossible', error),
    });
  }

  /** Marque tous les événements actuels comme lus. */
  markSeen(): void {
    const latest = Math.max(this.seenAt(), ...this.data().events.map((e) => Date.parse(e.at)));
    this.seenAt.set(latest);

    const userId = this.auth.currentUser()?.id;
    if (!userId) return;
    try {
      localStorage.setItem(`gpc_notif_seen_${userId}`, String(latest));
    } catch (error) {
      console.error('[Notifications] Impossible de mémoriser la lecture', error);
    }
  }

  private readSeen(userId: string): number {
    try {
      return Number(localStorage.getItem(`gpc_notif_seen_${userId}`)) || 0;
    } catch {
      return 0;
    }
  }
}
