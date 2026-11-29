import { Component, effect, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../shared/services/auth.service';
import { SnackbarComponent } from '../snackbar/snackbar';
import { NotificationBellComponent } from '../notification-bell/notification-bell';
import { FriendsBadgeComponent } from '../friends-badge/friends-badge';
import { MusicVisualizerComponent } from '../music-visualizer/music-visualizer';
import { JamBannerComponent } from '../jam-banner/jam-banner';
import { JamService } from '../../shared/services/jam.service';

@Component({
  selector: 'app-root',
  imports: [
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    SnackbarComponent,
    NotificationBellComponent,
    FriendsBadgeComponent,
    MusicVisualizerComponent,
    JamBannerComponent,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class AppComponent {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly jam = inject(JamService);

  constructor() {
    // Connecté : on ouvre le temps réel du jam ; déconnecté : on le ferme.
    effect(() => {
      const token = this.auth.token();
      if (token) this.jam.connect(token);
      else this.jam.disconnect();
    });
  }

  /** Texte du voyant du jam (lu par les lecteurs d'écran et affiché en info-bulle). */
  pilotLabel(): string {
    switch (this.jam.status()) {
      case 'idle':
        return 'Jam en ligne : vos amis peuvent vous inviter';
      case 'inviting':
      case 'connected':
        return 'Jam en cours';
      default:
        return 'Jam hors ligne';
    }
  }

  logout(): void {
    this.auth.logout();
    void this.router.navigateByUrl('/login');
  }
}
