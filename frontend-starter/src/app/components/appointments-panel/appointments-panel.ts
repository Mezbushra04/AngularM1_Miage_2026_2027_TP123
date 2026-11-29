import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Appointment, AppointmentsResponse, lessonInfo, STATUS_LABELS } from '../../shared/models/profile.model';
import { AppointmentService } from '../../shared/services/appointment.service';
import { NotificationService } from '../../shared/services/notification.service';

/** « Gérer mes rendez-vous » : demandes reçues (professeur) et demandes envoyées (élève). */
@Component({
  selector: 'app-appointments-panel',
  imports: [DatePipe, FormsModule, RouterLink],
  templateUrl: './appointments-panel.html',
  styleUrl: './appointments-panel.css',
})
export class AppointmentsPanelComponent implements OnInit {
  private readonly api = inject(AppointmentService);
  private readonly notifications = inject(NotificationService);

  readonly data = signal<AppointmentsResponse>({ asTeacher: [], asStudent: [], pendingCount: 0 });
  readonly loading = signal(true);
  readonly error = signal('');
  readonly notes = signal<Partial<Record<string, string>>>({});
  readonly changed = output<number>();

  readonly label = STATUS_LABELS;
  readonly info = lessonInfo;

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    this.loading.set(true);
    this.api.list().subscribe({
      next: (data) => {
        this.data.set(data);
        this.loading.set(false);
        this.changed.emit(data.pendingCount);
      },
      error: () => {
        this.error.set('Impossible de charger les rendez-vous');
        this.loading.set(false);
      },
    });
  }

  setNote(id: string, value: string): void {
    this.notes.update((n) => ({ ...n, [id]: value }));
  }

  respond(a: Appointment, action: 'accept' | 'decline'): void {
    this.error.set('');
    this.api.respond(a.id, action, this.notes()[a.id] ?? '').subscribe({
      next: () => {
        this.reload();
        this.notifications.refresh();
      },
      error: (err) => this.error.set(err?.error?.message ?? 'Action impossible'),
    });
  }

  cancel(a: Appointment): void {
    this.error.set('');
    this.api.cancel(a.id).subscribe({
      next: () => {
        this.reload();
        this.notifications.refresh();
      },
      error: (err) => this.error.set(err?.error?.message ?? 'Annulation impossible'),
    });
  }
}
