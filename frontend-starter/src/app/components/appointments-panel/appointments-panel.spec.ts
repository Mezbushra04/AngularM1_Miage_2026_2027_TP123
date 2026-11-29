import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppointmentsPanelComponent } from './appointments-panel';
import { Appointment } from '../../shared/models/profile.model';

const base: Appointment = {
  id: 'a1', instrument: 'piano', start: '2099-01-01T10:00:00Z', durationMin: 60, message: 'Bonjour', status: 'pending',
  teacherNote: '', past: false, studentId: 's1', studentName: 'Eli', teacherId: 't1', teacherName: 'Prof',
};

describe('AppointmentsPanelComponent', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function create(data: object) {
    const f = TestBed.createComponent(AppointmentsPanelComponent);
    f.detectChanges();
    http.expectOne('/api/appointments').flush(data);
    f.detectChanges();
    return f;
  }
  const q = (f: any, sel: string) => f.nativeElement.querySelector(sel) as HTMLElement | null;

  it('liste les demandes reçues avec Accepter / Refuser', () => {
    const f = create({ asTeacher: [base], asStudent: [], pendingCount: 1 });
    expect(q(f, '[data-teacher-item]')?.textContent).toContain('Eli');
    expect(q(f, '[data-accept]')).not.toBeNull();
    expect(q(f, '[data-decline]')).not.toBeNull();
  });

  it('accepte une demande avec un message puis recharge', () => {
    const f = create({ asTeacher: [base], asStudent: [], pendingCount: 1 });
    f.componentInstance.setNote('a1', 'À jeudi');
    (q(f, '[data-accept]') as HTMLButtonElement).click();
    const req = http.expectOne('/api/appointments/a1/respond');
    expect(req.request.body).toEqual({ action: 'accept', note: 'À jeudi' });
    req.flush({ ...base, status: 'accepted' });
    http.expectOne('/api/appointments').flush({ asTeacher: [{ ...base, status: 'accepted' }], asStudent: [], pendingCount: 0 });
    f.detectChanges();
    expect(q(f, '[data-accept]')).toBeNull();
    expect(q(f, '[data-teacher-item]')?.textContent).toContain('Accepté');
  });

  it('affiche l\'erreur quand la réponse est refusée par le serveur', () => {
    const f = create({ asTeacher: [base], asStudent: [], pendingCount: 1 });
    (q(f, '[data-decline]') as HTMLButtonElement).click();
    http.expectOne('/api/appointments/a1/respond').flush({ message: 'Déjà traitée' }, { status: 409, statusText: 'Conflict' });
    expect(f.componentInstance.error()).toBe('Déjà traitée');
  });

  it('permet à l\'élève d\'annuler sa demande', () => {
    const f = create({ asTeacher: [], asStudent: [base], pendingCount: 0 });
    expect(q(f, '[data-empty-teacher]')).not.toBeNull();
    (q(f, '[data-student-item] [data-cancel]') as HTMLButtonElement).click();
    http.expectOne('/api/appointments/a1/cancel').flush({ ...base, status: 'cancelled' });
    http.expectOne('/api/appointments').flush({ asTeacher: [], asStudent: [{ ...base, status: 'cancelled' }], pendingCount: 0 });
    f.detectChanges();
    expect(q(f, '[data-student-item] [data-cancel]')).toBeNull();
  });

  it('ne propose pas d\'action sur un rendez-vous passé', () => {
    const f = create({ asTeacher: [{ ...base, past: true }], asStudent: [], pendingCount: 0 });
    expect(q(f, '[data-accept]')).toBeNull();
  });
});
