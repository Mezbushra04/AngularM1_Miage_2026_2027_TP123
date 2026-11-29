import { describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { JamStageComponent } from './jam-stage';
import { InstrumentService } from '../../shared/audio/instrument.service';
import { JamService } from '../../shared/services/jam.service';

describe('JamStageComponent', () => {
  function create() {
    const fixture = TestBed.createComponent(JamStageComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('affiche le piano par défaut', () => {
    const el: HTMLElement = create().nativeElement;
    expect(el.querySelector('app-piano')).not.toBeNull();
    expect(el.querySelector('app-drums')).toBeNull();
  });

  it('cliquer sur Batterie remplace le piano par la batterie', () => {
    const fixture = create();
    (fixture.nativeElement.querySelector('[data-instrument="drums"]') as HTMLElement).click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-drums')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-piano')).toBeNull();
  });

  it('l\'instrument pris par le partenaire est désactivé', () => {
    TestBed.inject(InstrumentService).taken.set('drums');
    const fixture = create();
    const button = fixture.nativeElement.querySelector('[data-instrument="drums"]') as HTMLButtonElement;

    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain('pris');
  });

  it('pendant un jam, affiche le partenaire et verrouille le choix d\'instrument', () => {
    const jam = TestBed.inject(JamService);
    jam.status.set('connected');
    jam.partner.set({ id: 'B', name: 'Léa' });
    jam.partnerInstrument.set('drums');
    TestBed.inject(InstrumentService).taken.set('drums');
    const fixture = create();
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('.partner')?.textContent).toContain('Léa');
    expect(el.querySelector('.partner')?.textContent).toContain('batterie');
    el.querySelectorAll<HTMLButtonElement>('.instrument-tab').forEach((tab) => expect(tab.disabled).toBe(true));
  });

  it('allume l\'indicateur quand le partenaire joue', () => {
    const jam = TestBed.inject(JamService);
    jam.partner.set({ id: 'B', name: 'Léa' });
    jam.partnerPlaying.set(true);
    const fixture = create();

    expect(fixture.nativeElement.querySelector('.partner.hit')).not.toBeNull();
  });

  it('Quitter le jam appelle le service', () => {
    const jam = TestBed.inject(JamService);
    const leave = vi.spyOn(jam, 'leave').mockImplementation(() => undefined);
    jam.partner.set({ id: 'B', name: 'Léa' });
    const fixture = create();

    (fixture.nativeElement.querySelector('.leave') as HTMLButtonElement).click();
    expect(leave).toHaveBeenCalled();
  });

  it('propose les trois instruments : piano, guitare, batterie', () => {
    const tabs = [...create().nativeElement.querySelectorAll('.instrument-tab')] as HTMLElement[];
    expect(tabs.map((t) => t.dataset['instrument'])).toEqual(['piano', 'guitar', 'drums']);
  });

  it('Guitare affiche le manche à cordes, pas le clavier de piano', () => {
    const fixture = create();
    (fixture.nativeElement.querySelector('[data-instrument="guitar"]') as HTMLElement).click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-guitar')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-piano')).toBeNull();
  });

  it('annonce l\'instrument du partenaire avec le bon article', () => {
    const jam = TestBed.inject(JamService);
    jam.partner.set({ id: 'B', name: 'Léa' });
    jam.partnerInstrument.set('guitar');
    const fixture = create();
    expect(fixture.nativeElement.querySelector('.partner').textContent).toContain('de la 🎸 guitare');

    jam.partnerInstrument.set('piano');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.partner').textContent).toContain('du 🎹 piano');
  });

  it('affiche le bouton d\'enregistrement au-dessus des instruments', () => {
    const el: HTMLElement = create().nativeElement;
    expect(el.querySelector('app-recorder-bar')).not.toBeNull();
    expect(el.querySelector('app-recorder-bar .rec')?.textContent).toContain('Enregistrer');
  });
});
