import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { GuitarComponent } from './guitar';
import { PianoService } from '../../shared/audio/piano.service';
import { JamService } from '../../shared/services/jam.service';

describe('GuitarComponent', () => {
  let synth: { pluck: ReturnType<typeof vi.fn> };
  let send: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.useFakeTimers();
    synth = { pluck: vi.fn() };
    TestBed.configureTestingModule({ providers: [{ provide: PianoService, useValue: synth }] });
    send = vi.spyOn(TestBed.inject(JamService), 'sendNote');
  });

  afterEach(() => vi.useRealTimers());

  function create() {
    const fixture = TestBed.createComponent(GuitarComponent);
    fixture.detectChanges();
    return fixture;
  }

  const keyDown = (code: string, extra: KeyboardEventInit = {}) =>
    document.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true, ...extra }));
  const cell = (fixture: ReturnType<typeof create>, string: number, fret: number) =>
    fixture.nativeElement.querySelector(`[data-string="${string}"][data-fret="${fret}"]`) as HTMLElement;

  it('dessine 6 cordes et 7 cases par corde', () => {
    const el: HTMLElement = create().nativeElement;
    expect(el.querySelectorAll('.string-row').length).toBe(6);
    expect(el.querySelectorAll('.cell').length).toBe(42);
  });

  it('cliquer sur une case pince la corde à cette case', () => {
    const fixture = create();
    cell(fixture, 0, 3).dispatchEvent(new Event('pointerdown')); // Mi aigu, case 3 = Sol4

    expect(synth.pluck).toHaveBeenCalledWith(67);
    expect(send).toHaveBeenCalledWith('guitar', 67, true);
  });

  it('la corde pincée vibre un instant puis se calme', () => {
    const fixture = create();
    cell(fixture, 2, 0).dispatchEvent(new Event('pointerdown'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.string-row.vibrating').length).toBe(1);

    vi.advanceTimersByTime(500);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.string-row.vibrating').length).toBe(0);
  });

  it('glisser la souris sur d\'autres cordes les pince chacune une fois (grattage)', () => {
    const fixture = create();
    cell(fixture, 0, 1).dispatchEvent(new Event('pointerdown'));
    const move = (string: number, buttons: number) => {
      const event = new Event('pointerenter') as Event & { buttons: number };
      Object.defineProperty(event, 'buttons', { value: buttons });
      cell(fixture, string, 1).dispatchEvent(event);
    };

    move(0, 1); // même corde : rien de plus
    move(1, 1);
    move(2, 1);
    move(3, 0); // bouton relâché : rien

    expect(synth.pluck).toHaveBeenCalledTimes(3);
  });

  it('relâcher le bouton arrête le grattage', () => {
    const fixture = create();
    cell(fixture, 0, 1).dispatchEvent(new Event('pointerdown'));
    document.dispatchEvent(new Event('pointerup'));

    const event = new Event('pointerenter') as Event & { buttons: number };
    Object.defineProperty(event, 'buttons', { value: 1 });
    cell(fixture, 1, 1).dispatchEvent(event);
    expect(synth.pluck).toHaveBeenCalledTimes(2); // le glisser après relâche repart de zéro, comme un nouveau grattage
  });

  it('Mi mineur est choisi au départ et affiche ses points sur le manche', () => {
    const fixture = create();
    expect(fixture.componentInstance.chord().id).toBe('Em');
    // Em : cases 2 sur les cordes La (index 4) et Ré (index 3).
    expect(fixture.nativeElement.querySelectorAll('.finger').length).toBe(2);
  });

  it('choisir un accord change les points et la sonorité', () => {
    const fixture = create();
    (fixture.nativeElement.querySelector('[data-chord="C"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(fixture.componentInstance.chord().id).toBe('C');
    expect(fixture.nativeElement.querySelector('[data-chord="C"]').classList.contains('on')).toBe(true);
    expect(fixture.nativeElement.querySelectorAll('.finger').length).toBe(3);
    expect(fixture.nativeElement.querySelectorAll('.mute').length).toBe(1);
  });

  it('gratter vers le bas pince les cordes une par une, de la grave à l\'aiguë', () => {
    const fixture = create();
    (fixture.nativeElement.querySelector('[data-strum="down"]') as HTMLButtonElement).click();
    expect(synth.pluck).toHaveBeenCalledTimes(1); // la première corde part tout de suite

    vi.advanceTimersByTime(400);
    expect(synth.pluck.mock.calls.map((c) => c[0])).toEqual([40, 47, 52, 55, 59, 64]); // Em
  });

  it('gratter vers le haut part de la corde aiguë', () => {
    const fixture = create();
    (fixture.nativeElement.querySelector('[data-strum="up"]') as HTMLButtonElement).click();
    vi.advanceTimersByTime(400);

    expect(synth.pluck.mock.calls.map((c) => c[0])).toEqual([64, 59, 55, 52, 47, 40]);
  });

  it('Espace gratte, flèche haut gratte vers le haut', () => {
    create();
    keyDown('Space');
    vi.advanceTimersByTime(400);
    expect(synth.pluck.mock.calls[0][0]).toBe(40);

    synth.pluck.mockClear();
    keyDown('ArrowUp');
    vi.advanceTimersByTime(400);
    expect(synth.pluck.mock.calls[0][0]).toBe(64);
  });

  it('les chiffres 1 à 6 choisissent un accord', () => {
    const fixture = create();
    keyDown('Digit4');
    expect(fixture.componentInstance.chord().id).toBe('G');
  });

  it('A S D F G H pincent une corde avec la forme de l\'accord (arpège)', () => {
    create();
    keyDown('KeyD'); // corde de Ré, case 2 dans Em = Mi3
    expect(synth.pluck).toHaveBeenCalledWith(52);
  });

  it('une corde non jouée dans l\'accord reste muette', () => {
    const fixture = create();
    keyDown('Digit2'); // La mineur : Mi grave non jouée
    keyDown('KeyA');
    expect(synth.pluck).not.toHaveBeenCalled();
    expect(fixture.componentInstance.isMuted(5)).toBe(true);
  });

  it('ignore la répétition automatique, les raccourcis Ctrl et les autres touches', () => {
    create();
    keyDown('KeyD', { repeat: true });
    keyDown('Space', { ctrlKey: true });
    keyDown('KeyZ');
    vi.advanceTimersByTime(400);
    expect(synth.pluck).not.toHaveBeenCalled();
  });
});
