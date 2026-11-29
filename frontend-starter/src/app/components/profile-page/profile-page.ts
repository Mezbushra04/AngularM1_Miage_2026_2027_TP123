import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { resizeToAvatar } from '../../shared/image-resize';
import { Profile } from '../../shared/models/profile.model';
import { AuthService } from '../../shared/services/auth.service';
import { NotificationService } from '../../shared/services/notification.service';
import { ProfileService } from '../../shared/services/profile.service';
import { AppointmentsPanelComponent } from '../appointments-panel/appointments-panel';
import { AvatarComponent } from '../avatar/avatar';
import { LessonsGuideComponent } from '../lessons-guide/lessons-guide';

/** « Mon profil » façon réseau social : photo, amis, bio, onglets Profil / Cours. */
@Component({
  selector: 'app-profile-page',
  imports: [ReactiveFormsModule, DatePipe, AvatarComponent, AppointmentsPanelComponent, LessonsGuideComponent],
  templateUrl: './profile-page.html',
  styleUrl: './profile-page.css',
})
export class ProfilePageComponent implements OnInit {
  private readonly api = inject(ProfileService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  readonly notifications = inject(NotificationService);

  readonly profile = signal<Profile | null>(null);
  readonly tab = signal<'profile' | 'lessons'>('profile');
  readonly showAppointments = signal(false);
  readonly message = signal('');
  readonly error = signal('');
  readonly saving = signal(false);

  readonly pending = computed(() => this.notifications.pendingAppointments());

  readonly profileForm = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(2), Validators.maxLength(40)] }),
    bio: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(300)] }),
  });

  ngOnInit(): void {
    if (this.route.snapshot.queryParamMap.get('rdv')) this.showAppointments.set(true);
    this.load();
  }

  load(): void {
    this.api.me().subscribe({
      next: (profile) => this.apply(profile),
      error: () => this.error.set('Impossible de charger votre profil'),
    });
  }

  private apply(profile: Profile): void {
    this.profile.set(profile);
    this.profileForm.reset({ name: profile.name, bio: profile.bio });
  }

  private saveChanges(changes: Parameters<ProfileService['update']>[0], done: string): void {
    this.saving.set(true);
    this.message.set('');
    this.error.set('');
    this.api.update(changes).subscribe({
      next: (profile) => {
        this.apply(profile);
        const current = this.auth.currentUser();
        if (current) this.auth.currentUser.set({ ...current, name: profile.name });
        this.saving.set(false);
        this.message.set(done);
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(err?.error?.message ?? 'Enregistrement impossible');
      },
    });
  }

  saveProfile(): void {
    if (this.profileForm.invalid) return;
    this.saveChanges(this.profileForm.getRawValue(), 'Profil enregistré ✔');
  }

  async onPhoto(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const avatar = await resizeToAvatar(file);
      this.saveChanges({ avatar }, 'Photo mise à jour ✔');
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Photo illisible');
    }
  }

  removePhoto(): void {
    this.saveChanges({ avatar: '' }, 'Photo supprimée');
  }

  toggleAppointments(): void {
    this.showAppointments.update((v) => !v);
  }

  bioLength(): number {
    return this.profileForm.controls.bio.value.length;
  }
}
