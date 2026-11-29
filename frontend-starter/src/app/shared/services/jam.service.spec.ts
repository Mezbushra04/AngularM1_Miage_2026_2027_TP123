import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { AudioVisualizerService } from '../audio/audio-visualizer.service';
import { DrumsService } from '../audio/drums.service';
import { InstrumentService } from '../audio/instrument.service';
import { PianoService } from '../audio/piano.service';
import { JAM_SOCKET_FACTORY, JamService } from './jam.service';

class FakeSocket {
  static instances: FakeSocket[] = [];
  readyState = 1;
  sent: Record<string, unknown>[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public url: string) {
    FakeSocket.instances.push(this);
  }
  send(data: string): void {
    this.sent.push(JSON.parse(data));
  }
  close(): void {
    this.readyState = 3;
  }
  // Aides de test
  open(): void {
    this.onopen?.();
  }
  receive(message: object): void {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
  drop(): void {
    this.readyState = 3;
    this.onclose?.();
  }
}

describe('JamService', () => {
  let jam: JamService;
  let piano: { noteOn: ReturnType<typeof vi.fn>; noteOff: ReturnType<typeof vi.fn>; pluck: ReturnType<typeof vi.fn>; releaseAll: ReturnType<typeof vi.fn> };
  let drums: { hit: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.useFakeTimers();
    FakeSocket.instances = [];
    piano = { noteOn: vi.fn(), noteOff: vi.fn(), pluck: vi.fn(), releaseAll: vi.fn() };
    drums = { hit: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: JAM_SOCKET_FACTORY, useValue: (url: string) => new FakeSocket(url) },
        { provide: PianoService, useValue: piano },
        { provide: DrumsService, useValue: drums },
      ],
    });
    jam = TestBed.inject(JamService);
  });

  afterEach(() => vi.useRealTimers());

  const socket = () => FakeSocket.instances[FakeSocket.instances.length - 1];

  function connected() {
    jam.connect('jeton');
    socket().open();
  }

  function joined(mine = 'piano', theirs = 'drums') {
    connected();
    socket().receive({
      type: 'joined',
      roomId: 'r1',
      partner: { id: 'B', name: 'Léa' },
      instrument: mine,
      partnerInstrument: theirs,
    });
  }

  it('se connecte avec le jeton dans l\'URL et passe en ligne', () => {
    expect(jam.status()).toBe('offline');
    jam.connect('a b');

    expect(socket().url).toContain('/api/jam?token=a%20b');
    socket().open();
    expect(jam.status()).toBe('idle');
  });

  it('ne crée pas une deuxième connexion avec le même jeton', () => {
    jam.connect('jeton');
    jam.connect('jeton');
    expect(FakeSocket.instances.length).toBe(1);
  });

  it('disconnect ferme tout et repasse hors ligne sans reconnecter', () => {
    connected();
    jam.disconnect();
    vi.advanceTimersByTime(10_000);

    expect(jam.status()).toBe('offline');
    expect(FakeSocket.instances.length).toBe(1);
  });

  it('se reconnecte automatiquement après une coupure', () => {
    connected();
    socket().drop();
    expect(jam.status()).toBe('offline');

    vi.advanceTimersByTime(3000);
    expect(FakeSocket.instances.length).toBe(2);
  });

  it('invite un ami avec l\'instrument que je joue', () => {
    connected();
    TestBed.inject(InstrumentService).selected.set('drums');
    jam.invite({ id: 'B', name: 'Léa' });

    expect(socket().sent).toEqual([{ type: 'invite', to: 'B', instrument: 'drums' }]);
  });

  it('n\'invite pas hors connexion et prévient l\'utilisateur', () => {
    jam.invite({ id: 'B', name: 'Léa' });
    expect(FakeSocket.instances.length).toBe(0);
    expect(jam.status()).toBe('offline');
  });

  it('passe en attente après invite-sent et annule avec decline', () => {
    connected();
    jam.invite({ id: 'B', name: 'Léa' });
    socket().receive({ type: 'invite-sent', roomId: 'r1', to: { id: 'B', name: 'Léa' } });
    expect(jam.status()).toBe('inviting');

    jam.decline();
    expect(socket().sent.at(-1)).toEqual({ type: 'decline', roomId: 'r1' });
    expect(jam.status()).toBe('idle');
  });

  it('mémorise une invitation reçue puis l\'accepte', () => {
    connected();
    socket().receive({ type: 'invited', roomId: 'r9', from: { id: 'A', name: 'Alice' }, hostInstrument: 'drums' });
    expect(jam.incoming()?.from.name).toBe('Alice');
    expect(jam.incoming()?.hostInstrument).toBe('drums');

    jam.accept('guitar');
    expect(socket().sent.at(-1)).toEqual({ type: 'accept', roomId: 'r9', instrument: 'guitar' });
    expect(jam.incoming()).toBeNull();
  });

  it('refuser une invitation reçue prévient le serveur', () => {
    connected();
    socket().receive({ type: 'invited', roomId: 'r9', from: { id: 'A', name: 'Alice' }, hostInstrument: 'drums' });
    jam.decline();

    expect(socket().sent.at(-1)).toEqual({ type: 'decline', roomId: 'r9' });
    expect(jam.incoming()).toBeNull();
  });

  it('n\'accepte pas avec le même instrument que l\'inviteur', () => {
    connected();
    socket().receive({ type: 'invited', roomId: 'r9', from: { id: 'A', name: 'Alice' }, hostInstrument: 'piano' });
    jam.accept('piano');

    expect(socket().sent).toEqual([]);
    expect(jam.incoming()).not.toBeNull();
  });

  it('ignore une invitation avec un instrument inconnu', () => {
    connected();
    socket().receive({ type: 'invited', roomId: 'r9', from: { id: 'A', name: 'Alice' }, hostInstrument: 'banjo' });
    expect(jam.incoming()).toBeNull();
  });

  it('quand le jam démarre : instrument imposé, celui du partenaire est pris, scène ouverte', () => {
    joined('drums', 'piano');
    const instruments = TestBed.inject(InstrumentService);

    expect(jam.status()).toBe('connected');
    expect(jam.partner()?.name).toBe('Léa');
    expect(instruments.selected()).toBe('drums');
    expect(instruments.isTaken('piano')).toBe(true);
    expect(TestBed.inject(AudioVisualizerService).sceneOpen()).toBe(true);
    expect(TestBed.inject(AudioVisualizerService).label()).toBe('Jam avec Léa');
  });

  it('envoie mes notes au partenaire seulement pendant un jam', () => {
    connected();
    jam.sendNote('piano', 60, true);
    expect(socket().sent).toEqual([]);

    socket().receive({ type: 'joined', roomId: 'r1', partner: { id: 'B', name: 'Léa' }, instrument: 'piano', partnerInstrument: 'drums' });
    jam.sendNote('piano', 60, true);
    jam.sendNote('piano', 60, false);
    expect(socket().sent).toEqual([
      { type: 'note', instrument: 'piano', note: 60, on: true },
      { type: 'note', instrument: 'piano', note: 60, on: false },
    ]);
  });

  it('joue les notes de piano reçues et les relâche', () => {
    joined('drums', 'piano');
    socket().receive({ type: 'note', instrument: 'piano', note: 64, on: true });
    socket().receive({ type: 'note', instrument: 'piano', note: 64, on: false });

    expect(piano.noteOn).toHaveBeenCalledWith(64, 'piano');
    expect(piano.noteOff).toHaveBeenCalledWith(64, 'piano');
    expect(jam.partnerLast()).toBe('Mi4');
  });

  it('joue les coups de batterie reçus et allume l\'indicateur un instant', () => {
    joined('piano', 'drums');
    socket().receive({ type: 'note', instrument: 'drums', note: 'snare' });

    expect(drums.hit).toHaveBeenCalledWith('snare');
    expect(jam.partnerLast()).toBe('Caisse claire');
    expect(jam.partnerPlaying()).toBe(true);
    vi.advanceTimersByTime(200);
    expect(jam.partnerPlaying()).toBe(false);
  });

  it('une corde de guitare reçue est pincée, sans attendre de relâche', () => {
    joined('piano', 'guitar');
    socket().receive({ type: 'note', instrument: 'guitar', note: 52, on: true });
    socket().receive({ type: 'note', instrument: 'guitar', note: 52, on: false });

    expect(piano.pluck).toHaveBeenCalledTimes(1);
    expect(piano.pluck).toHaveBeenCalledWith(52);
    expect(jam.partnerLast()).toBe('Mi3');
  });

  it('ignore un instrument inconnu (trompette supprimée)', () => {
    joined('piano', 'guitar');
    socket().receive({ type: 'note', instrument: 'trumpet', note: 67, on: true });
    expect(piano.noteOn).not.toHaveBeenCalled();
    expect(piano.pluck).not.toHaveBeenCalled();
  });

  it('ignore une note inconnue ou reçue hors jam', () => {
    connected();
    socket().receive({ type: 'note', instrument: 'drums', note: 'kick' });
    expect(drums.hit).not.toHaveBeenCalled();

    joined('piano', 'drums');
    socket().receive({ type: 'note', instrument: 'drums', note: 'banjo' });
    expect(drums.hit).not.toHaveBeenCalled();
  });

  it('quand le partenaire part, le jam s\'arrête avec un message', () => {
    joined();
    socket().receive({ type: 'partner-left', roomId: 'r1' });

    expect(jam.status()).toBe('idle');
    expect(jam.partner()).toBeNull();
    expect(TestBed.inject(InstrumentService).taken()).toBeNull();
    expect(jam.notice()).toContain('Léa');
    expect(piano.releaseAll).toHaveBeenCalled();
  });

  it('quitter envoie leave et libère les instruments', () => {
    joined();
    jam.leave();

    expect(socket().sent.at(-1)).toEqual({ type: 'leave' });
    expect(jam.status()).toBe('idle');
    expect(TestBed.inject(InstrumentService).taken()).toBeNull();
  });

  it('une invitation expirée ou refusée affiche un message et libère l\'attente', () => {
    connected();
    jam.invite({ id: 'B', name: 'Léa' });
    socket().receive({ type: 'invite-sent', roomId: 'r1', to: { id: 'B', name: 'Léa' } });
    socket().receive({ type: 'declined', roomId: 'r1', reason: 'expired' });

    expect(jam.status()).toBe('idle');
    expect(jam.notice()).toContain('expiré');
    vi.advanceTimersByTime(6000);
    expect(jam.notice()).toBe('');
  });

  it('affiche les erreurs envoyées par le serveur', () => {
    connected();
    socket().receive({ type: 'error', code: 'offline', message: "Cet ami n'est pas connecté" });
    expect(jam.notice()).toBe("Cet ami n'est pas connecté");
  });

  it('survit à un message illisible', () => {
    connected();
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    socket().onmessage?.({ data: 'pas du json' });

    expect(error).toHaveBeenCalled();
    expect(jam.status()).toBe('idle');
  });

  it('une coupure pendant un jam le termine proprement', () => {
    joined();
    socket().drop();

    expect(jam.status()).toBe('offline');
    expect(jam.partner()).toBeNull();
    expect(TestBed.inject(InstrumentService).taken()).toBeNull();
  });
});
