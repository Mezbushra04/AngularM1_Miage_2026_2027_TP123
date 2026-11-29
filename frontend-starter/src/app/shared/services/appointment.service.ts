import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Appointment, AppointmentRequest, AppointmentsResponse } from '../models/profile.model';

@Injectable({ providedIn: 'root' })
export class AppointmentService {
  private readonly http = inject(HttpClient);

  request(body: AppointmentRequest) {
    return this.http.post<Appointment>('/api/appointments', body);
  }

  list() {
    return this.http.get<AppointmentsResponse>('/api/appointments');
  }

  respond(id: string, action: 'accept' | 'decline', note = '') {
    return this.http.post<Appointment>(`/api/appointments/${encodeURIComponent(id)}/respond`, { action, note });
  }

  cancel(id: string) {
    return this.http.post<Appointment>(`/api/appointments/${encodeURIComponent(id)}/cancel`, {});
  }
}
