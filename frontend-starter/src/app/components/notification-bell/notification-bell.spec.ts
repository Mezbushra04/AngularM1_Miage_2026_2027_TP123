import { beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { NotificationBellComponent } from './notification-bell';
import { FriendsBadgeComponent } from '../friends-badge/friends-badge';
import { AuthService } from '../../shared/services/auth.service';
import { NotificationService } from '../../shared/services/notification.service';

describe('NotificationBellComponent et FriendsBadgeComponent', () => {
  let notifications: NotificationService;
  let auth: AuthService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    notifications = TestBed.inject(NotificationService);
    auth = TestBed.inject(AuthService);
  });

  function data() {
    notifications.data.set({
      invitations: [{ friendshipId: 'f1', userId: 'u1', name: 'Alice', at: '2026-11-21T08:00:00Z' }],
      events: [
        { type: 'shared', trackId: 't1', title: 'Secret', ownerName: 'Bob', at: '2026-11-21T10:00:00Z' },
        { type: 'public', trackId: 't2', title: 'Pub', ownerName: 'Bob', at: '2026-11-20T10:00:00Z' },
      ],
    });
  }

  it('la cloche est cachée quand on est déconnecté', () => {
    auth.token.set(null);
    const fixture = TestBed.createComponent(NotificationBellComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.bell-btn')).toBeNull();
  });

  it('la cloche affiche le nombre de notifications', () => {
    auth.token.set('fake');
    data();
    const fixture = TestBed.createComponent(NotificationBellComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.bell-btn .count').textContent.trim()).toBe('3');
  });

  it('ouvrir la cloche liste les notifications puis remet le compteur à l\'invitation seule', () => {
    auth.token.set('fake');
    data();
    const fixture = TestBed.createComponent(NotificationBellComponent);
    fixture.detectChanges();

    fixture.nativeElement.querySelector('.bell-btn').click();
    fixture.detectChanges();

    const text = fixture.nativeElement.querySelector('.panel').textContent;
    expect(text).toContain('Alice');
    expect(text).toContain('a partagé « Secret » avec vous');
    expect(text).toContain('a ajouté « Pub » en public');
    expect(fixture.componentInstance.open()).toBe(true);
    expect(notifications.total()).toBe(1);
  });

  it('les nouveautés sont surlignées à l\'ouverture seulement', () => {
    auth.token.set('fake');
    data();
    const fixture = TestBed.createComponent(NotificationBellComponent);
    fixture.detectChanges();

    fixture.componentInstance.toggle();
    expect(fixture.componentInstance.isNew('2026-11-21T10:00:00Z')).toBe(true);

    fixture.componentInstance.toggle(); // ferme
    fixture.componentInstance.toggle(); // rouvre : tout est déjà lu
    expect(fixture.componentInstance.isNew('2026-11-21T10:00:00Z')).toBe(false);
  });

  it('affiche un message quand il n\'y a rien de neuf', () => {
    auth.token.set('fake');
    const fixture = TestBed.createComponent(NotificationBellComponent);
    fixture.detectChanges();
    fixture.componentInstance.toggle();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.panel').textContent).toContain('Rien de neuf');
  });

  it('Escape et un clic extérieur ferment la cloche', () => {
    auth.token.set('fake');
    const fixture = TestBed.createComponent(NotificationBellComponent);
    fixture.detectChanges();

    fixture.componentInstance.toggle();
    fixture.componentInstance.onEscape();
    expect(fixture.componentInstance.open()).toBe(false);

    fixture.componentInstance.toggle();
    fixture.componentInstance.onDocumentClick({ target: document.body } as unknown as Event);
    expect(fixture.componentInstance.open()).toBe(false);
  });

  it('le badge Amis affiche uniquement les invitations en attente', () => {
    auth.token.set('fake');
    data();
    const fixture = TestBed.createComponent(FriendsBadgeComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.count').textContent.trim()).toBe('1');

    notifications.data.set({ invitations: [], events: [] });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.count')).toBeNull();
  });

  it('un enregistrement partagé a son propre texte et mène à « Mes enregistrements »', () => {
    notifications.data.set({
      invitations: [],
      events: [{ type: 'shared', kind: 'recording', trackId: 'r1', title: 'Jam du 27/11', ownerName: 'Alice', at: '2026-11-27T10:00:00Z' }],
    });
    auth.token.set('fake');
    const fixture = TestBed.createComponent(NotificationBellComponent);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.bell-btn') as HTMLButtonElement).click();
    fixture.detectChanges();

    const item = fixture.nativeElement.querySelector('.item') as HTMLAnchorElement;
    expect(item.textContent).toContain('a partagé l\'enregistrement « Jam du 27/11 » avec vous');
    expect(item.getAttribute('href')).toBe('/recordings');
  });
});
