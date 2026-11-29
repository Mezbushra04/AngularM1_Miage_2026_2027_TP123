import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DrumsService } from '../../shared/audio/drums.service';
import { PianoService } from '../../shared/audio/piano.service';
import { LessonsGuideComponent } from './lessons-guide';

describe('LessonsGuideComponent', () => {
  const piano = { noteOn: vi.fn(), noteOff: vi.fn(), pluck: vi.fn() };
  const drums = { hit: vi.fn() };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: PianoService, useValue: piano }, { provide: DrumsService, useValue: drums }],
    });
  });
  afterEach(() => vi.useRealTimers());

  function create() {
    const f = TestBed.createComponent(LessonsGuideComponent);
    f.detectChanges();
    return f;
  }
  const el = (f: any, sel: string) => f.nativeElement.querySelector(sel) as HTMLElement | null;
  const click = (f: any, sel: string) => {
    (el(f, sel) as HTMLElement).click();
    f.detectChanges();
  };

  it('propose trois cours et aucun n\'est ouvert au départ', () => {
    const f = create();
    expect(f.nativeElement.querySelectorAll('[data-course]').length).toBe(3);
    expect(el(f, '[data-course-view]')).toBeNull();
  });

  it('ouvre le cours de piano sur la clé de sol', () => {
    const f = create();
    click(f, '[data-course="piano"]');
    expect(el(f, '[data-course-view]')).not.toBeNull();
    expect(f.nativeElement.textContent).toContain('clé de sol');
    el(f, '[data-staff-note="Mi64"]')!.dispatchEvent(new Event('click'));
    f.detectChanges();
    expect(piano.noteOn).toHaveBeenCalledWith(64, 'piano');
    expect(el(f, '[data-last-note]')?.textContent).toContain('Mi4');
  });

  it('relâche la touche après un court instant', () => {
    const f = create();
    f.componentInstance.pressKey(60);
    expect(piano.noteOff).not.toHaveBeenCalled();
    vi.advanceTimersByTime(500);
    expect(piano.noteOff).toHaveBeenCalledWith(60, 'piano');
  });

  it('navigue entre les étapes avec Suivant / Précédent', () => {
    const f = create();
    click(f, '[data-course="piano"]');
    expect((el(f, '[data-prev]') as HTMLButtonElement).disabled).toBe(true);
    click(f, '[data-next]');
    expect(f.nativeElement.textContent).toContain('touches noires');
    expect(f.nativeElement.querySelectorAll('[data-key]').length).toBe(13);
    click(f, '[data-next]');
    expect(el(f, '[data-done]')).not.toBeNull();
    expect(el(f, '[data-next]')).toBeNull();
  });

  it('joue la mélodie note par note puis s\'arrête', () => {
    const f = create();
    click(f, '[data-course="piano"]');
    click(f, '[data-step="song"]');
    click(f, '[data-play-song]');
    expect(f.componentInstance.playing()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(piano.noteOn).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_000);
    expect(piano.noteOn).toHaveBeenCalledTimes(11);
    expect(f.componentInstance.playing()).toBe(false);
  });

  it('arrête la lecture quand on change d\'étape', () => {
    const f = create();
    click(f, '[data-course="piano"]');
    click(f, '[data-step="song"]');
    click(f, '[data-play-song]');
    vi.advanceTimersByTime(1);
    f.componentInstance.goTo(0);
    vi.advanceTimersByTime(60_000);
    expect(piano.noteOn).toHaveBeenCalledTimes(1);
    expect(f.componentInstance.playing()).toBe(false);
  });

  it('guitare : pince une corde à vide et une case du manche', () => {
    const f = create();
    click(f, '[data-course="guitar"]');
    expect(f.nativeElement.querySelectorAll('[data-string]').length).toBe(6);
    (el(f, '[data-string="5"]') as HTMLElement).dispatchEvent(new Event('pointerdown'));
    expect(piano.pluck).toHaveBeenLastCalledWith(40);
    click(f, '[data-step="frets"]');
    (el(f, '[data-fret="1-2"]') as HTMLElement).dispatchEvent(new Event('pointerdown'));
    expect(piano.pluck).toHaveBeenLastCalledWith(61);
  });

  it('guitare : gratte l\'accord de Mi mineur (6 cordes)', () => {
    const f = create();
    click(f, '[data-course="guitar"]');
    click(f, '[data-step="chord"]');
    click(f, '[data-strum]');
    vi.advanceTimersByTime(1000);
    expect(piano.pluck).toHaveBeenCalledTimes(6);
  });

  it('batterie : frappe un élément et joue le rythme de base', () => {
    const f = create();
    click(f, '[data-course="drums"]');
    (el(f, '[data-pad="snare"]') as HTMLElement).dispatchEvent(new Event('pointerdown'));
    expect(drums.hit).toHaveBeenCalledWith('snare');
    click(f, '[data-step="beat"]');
    click(f, '[data-play-beat]');
    vi.advanceTimersByTime(60_000);
    // 2 mesures : 16 charlestons + 4 grosses caisses + 4 caisses claires
    expect(drums.hit).toHaveBeenCalledTimes(1 + 16 + 4 + 4);
  });

  it('changer d\'instrument remet le cours à la première étape', () => {
    const f = create();
    click(f, '[data-course="piano"]');
    click(f, '[data-next]');
    click(f, '[data-course="guitar"]');
    expect(f.componentInstance.stepIndex()).toBe(0);
    expect(f.nativeElement.textContent).toContain('6 cordes');
  });
});
