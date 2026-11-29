import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { DrumsComponent } from './drums';
import { DrumsService } from '../../shared/audio/drums.service';

describe('DrumsComponent', () => {
  let synth: { hit: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.useFakeTimers();
    synth = { hit: vi.fn() };
    TestBed.configureTestingModule({ providers: [{ provide: DrumsService, useValue: synth }] });
  });

  afterEach(() => vi.useRealTimers());

  const keyDown = (code: string, extra: KeyboardEventInit = {}) =>
    document.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true, ...extra }));

  function create() {
    const fixture = TestBed.createComponent(DrumsComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('affiche les 8 pads avec leur touche', () => {
    const el: HTMLElement = create().nativeElement;
    expect(el.querySelectorAll('.pad').length).toBe(8);
    expect(el.querySelector('.pad .label')?.textContent?.trim()).toBe('A');
  });

  it('une touche du clavier frappe le bon pad et l\'allume', () => {
    const fixture = create();
    keyDown('KeyS');
    fixture.detectChanges();

    expect(synth.hit).toHaveBeenCalledWith('snare');
    expect(fixture.nativeElement.querySelector('.pad.active')?.getAttribute('data-pad')).toBe('snare');
  });

  it('le pad s\'éteint après un court instant', () => {
    const fixture = create();
    keyDown('KeyA');
    vi.advanceTimersByTime(200);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.pad.active')).toBeNull();
  });

  it('un clic de souris frappe le pad', () => {
    const fixture = create();
    const pad = fixture.nativeElement.querySelector('[data-pad="crash"]') as HTMLElement;
    pad.dispatchEvent(new Event('pointerdown'));

    expect(synth.hit).toHaveBeenCalledWith('crash');
  });

  it('ignore les touches inconnues, la répétition et les raccourcis Ctrl', () => {
    create();
    keyDown('KeyZ');
    keyDown('KeyA', { ctrlKey: true });
    keyDown('KeyA', { repeat: true });

    expect(synth.hit).not.toHaveBeenCalled();
  });

  it('dessine un vrai kit : grosse caisse, fûts et cymbales', () => {
    const el: HTMLElement = create().nativeElement;
    expect(el.querySelector('svg.kit')).not.toBeNull();
    expect(el.querySelectorAll('.pad.kick').length).toBe(1);
    expect(el.querySelectorAll('.pad.drum').length).toBe(4);
    expect(el.querySelectorAll('.pad.cymbal').length).toBe(3);
  });

  it('chaque élément du kit écrit son nom', () => {
    const el: HTMLElement = create().nativeElement;
    const names = [...el.querySelectorAll('.pad-name')].map((n) => n.textContent?.trim());
    expect(names).toContain('Grosse caisse');
    expect(names).toContain('Caisse claire');
    expect(names).toContain('Cymbale');
  });

  it('frapper un tom à la souris joue ce tom', () => {
    const fixture = create();
    (fixture.nativeElement.querySelector('[data-pad="tom2"]') as Element).dispatchEvent(new Event('pointerdown'));
    expect(synth.hit).toHaveBeenCalledWith('tom2');
  });
});
