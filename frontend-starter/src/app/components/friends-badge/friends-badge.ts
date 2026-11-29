import { Component, inject } from '@angular/core';
import { NotificationService } from '../../shared/services/notification.service';

/** Pastille avec le nombre d'invitations reçues, à placer dans le lien « Amis ». */
@Component({
  selector: 'app-friends-badge',
  template: `
    @if (notifications.invitationCount() > 0) {
      <span class="count" [attr.aria-label]="notifications.invitationCount() + ' invitation(s) en attente'">
        {{ notifications.invitationCount() }}
      </span>
    }
  `,
  styles: `
    .count {
      display: inline-block;
      min-width: 1.2rem;
      padding: 0 0.35rem;
      margin-left: 0.3rem;
      border-radius: 999px;
      background: #ff5646;
      color: #fff;
      font-size: 0.75rem;
      font-weight: 700;
      line-height: 1.2rem;
      text-align: center;
      text-decoration: none;
    }
  `,
})
export class FriendsBadgeComponent {
  readonly notifications = inject(NotificationService);
}
