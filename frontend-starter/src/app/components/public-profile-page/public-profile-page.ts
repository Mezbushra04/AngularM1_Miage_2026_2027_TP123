import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { DURATIONS, LESSON_INSTRUMENTS, lessonInfo, LessonInstrument, Profile } from '../../shared/models/profile.model';
import { AppointmentService } from '../../shared/services/appointment.service';
import { AuthService } from '../../shared/services/auth.service';
import { ProfileService } from '../../shared/services/profile.service';
import { AvatarComponent } from '../avatar/avatar';

/** Profil d'un autre membre : bio, cours proposés et formulaire de demande de rendez-vous. */
@Component({
  selector: 'app-public-profile-page',
  imports: [ReactiveFormsModule, RouterLink, AvatarComponent],
  templateUrl: './public-profile-page.html',
  styleUrl: './public-profile-page.css',
})
export class PublicProfilePageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ProfileService);
  private readonly appointments = inject(AppointmentService);
  private readonly auth = inject(AuthService);

  readonly profile = signal<Profile | null>(null);
  readonly tab = signal<'profile' | 'lessons'>('profile');
  readonly error = signal('');
  readonly sent = signal(false);
  readonly sending = signal(false);

  readonly durations = DURATIONS;
  readonly instruments = LESSON_INSTRUMENTS;
  readonly info = lessonInfo;

  readonly form = new FormGroup({
    instrument: new FormControl<LessonInstrument>('piano', { nonNullable: true, validators: [Validators.required] }),
    start: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    durationMin: new FormControl(60, { nonNullable: true }),
    message: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(300)] }),
  });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    // Mon propre profil : on bascule sur la page « Mon profil » (édition).
    if (id && id === this.auth.currentUser()?.id) {
      void this.router.navigateByUrl('/profile', { replaceUrl: true });
      return;
    }
    this.api.of(id).subscribe({
      next: (profile) => {
        if (profile.relation === 'self') {
          void this.router.navigateByUrl('/profile', { replaceUrl: true });
          return;
        }
        this.profile.set(profile);
      },
      error: (err) => this.error.set(err?.status === 404 ? 'Ce profil n\'existe pas' : 'Impossible de charger ce profil'),
    });
  }

  /** Plus petit créneau réservable (dans 1 h), au format du champ datetime-local. */
  minStart(): string {
    const d = new Date(Date.now() + 3600_000);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  }

  pick(instrument: LessonInstrument): void {
    this.form.controls.instrument.setValue(instrument);
    this.sent.set(false);
    this.error.set('');
  }

  book(): void {
    const p = this.profile();
    if (!p || this.form.invalid) return;
    const value = this.form.getRawValue();
    const start = new Date(value.start);
    if (Number.isNaN(start.getTime())) {
      this.error.set('Date invalide');
      return;
    }
    this.sending.set(true);
    this.error.set('');
    this.appointments
      .request({
        teacherId: p.id,
        instrument: value.instrument,
        start: start.toISOString(),
        durationMin: Number(value.durationMin),
        message: value.message,
      })
      .subscribe({
        next: () => {
          this.sending.set(false);
          this.sent.set(true);
          this.form.controls.message.reset('');
        },
        error: (err) => {
          this.sending.set(false);
          this.error.set(err?.error?.message ?? 'Demande impossible');
        },
      });
  }
}
