import { inject, Injectable, InjectionToken, signal } from '@angular/core';
import { AudioVisualizerService } from '../audio/audio-visualizer.service';
import { DrumsService } from '../audio/drums.service';
import { DRUM_PADS, isDrumPadId } from '../audio/drum-pads';
import { InstrumentService } from '../audio/instrument.service';
import { InstrumentId, isInstrumentId } from '../audio/instruments';
import { noteName } from '../audio/piano-keys';
import { PianoService } from '../audio/piano.service';

/** Fabrique de WebSocket, remplaçable dans les tests. */
export const JAM_SOCKET_FACTORY = new InjectionToken<(url: string) => WebSocket>('JAM_SOCKET_FACTORY', {
  providedIn: 'root',
  factory: () => (url: string) => new WebSocket(url),
});

export type JamStatus = 'offline' | 'idle' | 'inviting' | 'connected';

export interface JamPerson {
  id: string;
  name: string;
}

export interface JamInvitation {
  roomId: string;
  from: JamPerson;
  /** L'instrument de la personne qui m'invite (je dois en prendre un autre). */
  hostInstrument: InstrumentId;
}

const RECONNECT_DELAY_MS = 3000;

/**
 * Jam à deux en temps réel, via le WebSocket `/api/jam` du backend :
 * invitation d'un ami, choix automatique de l'instrument qui reste, puis
 * échange des notes jouées. Les notes reçues sont jouées sur place.
 */
@Injectable({ providedIn: 'root' })
export class JamService {
  private readonly createSocket = inject(JAM_SOCKET_FACTORY);
  private readonly piano = inject(PianoService);
  private readonly drums = inject(DrumsService);
  private readonly instruments = inject(InstrumentService);
  private readonly visualizer = inject(AudioVisualizerService);

  readonly status = signal<JamStatus>('offline');
  readonly incoming = signal<JamInvitation | null>(null);
  readonly partner = signal<JamPerson | null>(null);
  readonly partnerInstrument = signal<InstrumentId | null>(null);
  /** Dernière note du partenaire (texte) et vrai pendant un instant après chaque note. */
  readonly partnerLast = signal('');
  readonly partnerPlaying = signal(false);
  readonly notice = signal('');

  private socket: WebSocket | null = null;
  private token: string | null = null;
  private roomId: string | null = null;
  private noticeTimer?: ReturnType<typeof setTimeout>;
  private playingTimer?: ReturnType<typeof setTimeout>;
  private reconnectTimer?: ReturnType<typeof setTimeout>;

  /** Ouvre la connexion temps réel (appelé quand l'utilisateur est connecté). */
  connect(token: string): void {
    if (this.socket && this.token === token) return;
    this.close();
    this.token = token;
    this.open();
  }

  /** Ferme la connexion (déconnexion de l'utilisateur). */
  disconnect(): void {
    this.token = null;
    this.close();
  }

  private open(): void {
    if (!this.token) return;
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
    const url = `${scheme}://${location.host}/api/jam?token=${encodeURIComponent(this.token)}`;
    let socket: WebSocket;
    try {
      socket = this.createSocket(url);
    } catch (error) {
      console.error('[Jam] Connexion impossible', error);
      return;
    }
    this.socket = socket;
    socket.onopen = () => this.status.set('idle');
    socket.onmessage = (event) => {
      try {
        this.onMessage(JSON.parse(String(event.data)));
      } catch (error) {
        console.error('[Jam] Message illisible', error);
      }
    };
    socket.onclose = () => {
      if (this.socket !== socket) return; // fermeture voulue
      this.socket = null;
      this.resetJam();
      this.status.set('offline');
      if (this.token) {
        this.reconnectTimer = setTimeout(() => this.open(), RECONNECT_DELAY_MS);
      }
    };
    socket.onerror = () => undefined; // onclose suit toujours
  }

  private close(): void {
    clearTimeout(this.reconnectTimer);
    const socket = this.socket;
    this.socket = null;
    socket?.close();
    this.resetJam();
    this.status.set('offline');
  }

  private resetJam(): void {
    this.roomId = null;
    this.incoming.set(null);
    this.partner.set(null);
    this.partnerInstrument.set(null);
    this.partnerLast.set('');
    this.partnerPlaying.set(false);
    this.instruments.taken.set(null);
    this.piano.releaseAll();
  }

  private send(message: object): boolean {
    if (!this.socket || this.socket.readyState !== 1) return false;
    this.socket.send(JSON.stringify(message));
    return true;
  }

  // --- Actions de l'utilisateur ---

  /** Invite un ami à jouer ; je jouerai l'instrument actuellement choisi. */
  invite(friend: JamPerson): void {
    if (this.status() !== 'idle') return;
    if (!this.send({ type: 'invite', to: friend.id, instrument: this.instruments.selected() })) {
      this.showNotice('Connexion au jam indisponible, réessayez dans un instant.');
    }
  }

  /** Accepte l'invitation en choisissant mon instrument (différent de celui de l'inviteur). */
  accept(instrument: InstrumentId): void {
    const invitation = this.incoming();
    if (!invitation || instrument === invitation.hostInstrument) return;
    this.send({ type: 'accept', roomId: invitation.roomId, instrument });
    this.incoming.set(null);
  }

  decline(): void {
    const roomId = this.incoming()?.roomId ?? this.roomId;
    if (roomId) this.send({ type: 'decline', roomId });
    this.incoming.set(null);
    if (this.status() === 'inviting') {
      this.roomId = null;
      this.status.set('idle');
    }
  }

  /** Quitte le jam en cours. */
  leave(): void {
    this.send({ type: 'leave' });
    this.endJam();
  }

  /** Envoie une note jouée localement au partenaire (sans effet hors jam). */
  sendNote(instrument: InstrumentId, note: number | string, on = true): void {
    if (this.status() !== 'connected') return;
    this.send({ type: 'note', instrument, note, on });
  }

  // --- Messages du serveur ---

  private onMessage(message: Record<string, unknown>): void {
    switch (message['type']) {
      case 'invite-sent':
        this.roomId = String(message['roomId']);
        this.status.set('inviting');
        break;
      case 'invited': {
        const from = message['from'] as JamPerson;
        const hostInstrument = message['hostInstrument'];
        if (from && isInstrumentId(hostInstrument)) {
          this.incoming.set({ roomId: String(message['roomId']), from, hostInstrument });
        }
        break;
      }
      case 'joined': {
        const mine = message['instrument'];
        const theirs = message['partnerInstrument'];
        if (!isInstrumentId(mine) || !isInstrumentId(theirs)) return;
        const partner = message['partner'] as JamPerson;
        this.roomId = String(message['roomId']);
        this.incoming.set(null);
        this.partner.set(partner);
        this.partnerInstrument.set(theirs);
        this.instruments.taken.set(theirs);
        this.instruments.selected.set(mine);
        this.status.set('connected');
        this.visualizer.openScene(`Jam avec ${partner.name}`);
        break;
      }
      case 'note':
        this.playRemote(message);
        break;
      case 'partner-left': {
        const name = this.partner()?.name ?? 'Votre ami';
        this.endJam();
        this.showNotice(`${name} a quitté le jam.`);
        break;
      }
      case 'declined':
        this.incoming.set(null);
        this.roomId = null;
        if (this.status() === 'inviting') this.status.set('idle');
        this.showNotice(
          message['reason'] === 'expired' ? "L'invitation a expiré." : "L'invitation n'a pas abouti.",
        );
        break;
      case 'error':
        this.showNotice(String(message['message'] ?? 'Erreur du jam'));
        break;
    }
  }

  private playRemote(message: Record<string, unknown>): void {
    const instrument = message['instrument'];
    const note = message['note'];
    if (this.status() !== 'connected') return;
    if (instrument === 'piano' && typeof note === 'number') {
      if (message['on'] === false) this.piano.noteOff(note, 'piano');
      else {
        this.piano.noteOn(note, 'piano');
        this.flash(noteName(note));
      }
    } else if (instrument === 'guitar' && typeof note === 'number') {
      // Une corde pincée s'éteint toute seule : seul le « pincement » est utile.
      if (message['on'] !== false) {
        this.piano.pluck(note);
        this.flash(noteName(note));
      }
    } else if (instrument === 'drums' && isDrumPadId(note)) {
      this.drums.hit(note);
      this.flash(DRUM_PADS.find((pad) => pad.id === note)?.name ?? '');
    }
  }

  private flash(label: string): void {
    this.partnerLast.set(label);
    this.partnerPlaying.set(true);
    clearTimeout(this.playingTimer);
    this.playingTimer = setTimeout(() => this.partnerPlaying.set(false), 150);
  }

  /** Fin du jam : on revient à l'état « connecté, disponible ». */
  private endJam(): void {
    this.resetJam();
    if (this.socket) this.status.set('idle');
  }

  private showNotice(text: string): void {
    this.notice.set(text);
    clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => this.notice.set(''), 5000);
  }
}
