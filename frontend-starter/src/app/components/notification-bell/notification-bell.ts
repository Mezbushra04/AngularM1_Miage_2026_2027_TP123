import { DatePipe } from '@angular/common';
import { Component, ElementRef, HostListener, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../shared/services/auth.service';
import { NotificationService } from '../../shared/services/notification.service';

/** Cloche du menu : invitations reçues et activité récente des amis. */
@Component({
  selector: 'app-notification-bell',
  imports: [RouterLink, DatePipe],
  templateUrl: './notification-bell.html',
  styleUrl: './notification-bell.css',
})
export class NotificationBellComponent {
  readonly notifications = inject(NotificationService);
  readonly auth = inject(AuthService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly open = signal(false);
  /** Dernier horodatage « vu » avant l'ouverture : sert à surligner les nouveautés. */
  readonly seenBefore = signal(0);

  toggle(): void {
    if (this.open()) {
      this.open.set(false);
      return;
    }
    this.seenBefore.set(this.notifications.seenAt());
    this.open.set(true);
    this.notifications.markSeen();
  }

  close(): void {
    this.open.set(false);
  }

  isNew(at: string): boolean {
    return Date.parse(at) > this.seenBefore();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.open.set(false);
  }
}
