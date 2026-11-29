import { Injectable, signal } from '@angular/core';
import { InstrumentId } from './instruments';

/** Instrument que je joue, et instrument déjà pris par mon partenaire (jam à deux). */
@Injectable({ providedIn: 'root' })
export class InstrumentService {
  readonly selected = signal<InstrumentId>('piano');
  readonly taken = signal<InstrumentId | null>(null);

  isTaken(id: InstrumentId): boolean {
    return this.taken() === id;
  }

  /** Choisit un instrument ; refusé s'il est déjà pris par le partenaire. */
  select(id: InstrumentId): boolean {
    if (this.isTaken(id)) return false;
    this.selected.set(id);
    return true;
  }
}
