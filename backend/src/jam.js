import crypto from "node:crypto";

export const INSTRUMENTS = ["piano", "drums", "guitar"];
/** Instruments à notes (numéro MIDI) : piano et guitare ; la batterie envoie un nom de pad. */
const MELODIC = ["piano", "guitar"];
/** Une invitation sans réponse expire au bout d'une minute. */
export const INVITE_TTL_MS = 60_000;

/**
 * Cœur du "jam à deux" : salles en mémoire, sans base de données.
 * Une salle relie deux amis ; chacun joue un instrument différent (l'inviteur choisit le sien, l'invité prend un des instruments libres) et chaque
 * note jouée est relayée à l'autre. Le réseau est injecté (`send`), ce qui
 * permet de tester toute la logique sans WebSocket.
 *
 * Dépendances injectées :
 *  - areFriends(a, b) : promesse -> booléen (vraies amitiés en production)
 *  - getName(id)      : promesse -> nom affiché
 *  - now()            : horloge (pour tester l'expiration)
 */
export class JamHub {
  constructor({ areFriends, getName, now = () => Date.now() }) {
    this.areFriends = areFriends;
    this.getName = getName;
    this.now = now;
    this.clients = new Map(); // userId -> send
    this.rooms = new Map(); // roomId -> room
    this.roomOf = new Map(); // userId -> roomId
  }

  isOnline(userId) {
    return this.clients.has(String(userId));
  }

  connect(userId, send) {
    this.clients.set(String(userId), send);
  }

  /** Appelé à la fermeture d'une connexion ; ignoré si une connexion plus récente existe. */
  disconnect(userId, send) {
    const id = String(userId);
    if (this.clients.get(id) !== send) return;
    this.clients.delete(id);
    this.leave(id, "disconnected");
  }

  send(userId, message) {
    this.clients.get(String(userId))?.(message);
  }

  error(userId, code, message) {
    this.send(userId, { type: "error", code, message });
  }

  /** Supprime la salle de `userId` si c'est une invitation expirée. */
  purgeExpired(userId) {
    const room = this.rooms.get(this.roomOf.get(String(userId)));
    if (room && room.status === "pending" && this.now() - room.createdAt > INVITE_TTL_MS) {
      this.closeRoom(room);
      this.send(room.host, { type: "declined", roomId: room.id, reason: "expired" });
      this.send(room.guest, { type: "declined", roomId: room.id, reason: "expired" });
    }
  }

  closeRoom(room) {
    this.rooms.delete(room.id);
    this.roomOf.delete(room.host);
    this.roomOf.delete(room.guest);
  }

  /** Point d'entrée : traite un message JSON reçu de `userId`. */
  async handle(userId, message) {
    const id = String(userId);
    if (!message || typeof message !== "object") {
      return this.error(id, "bad-message", "Message invalide");
    }
    switch (message.type) {
      case "invite":
        return this.invite(id, message);
      case "accept":
        return this.accept(id, message);
      case "decline":
        return this.decline(id, message);
      case "note":
        return this.note(id, message);
      case "leave":
        return this.leave(id, "left");
      default:
        return this.error(id, "bad-message", "Message inconnu");
    }
  }

  async invite(id, { to, instrument }) {
    if (typeof to !== "string" || to === id) {
      return this.error(id, "bad-target", "Ami invalide");
    }
    if (!INSTRUMENTS.includes(instrument)) {
      return this.error(id, "bad-instrument", "Instrument invalide");
    }
    this.purgeExpired(id);
    this.purgeExpired(to);
    if (this.roomOf.has(id)) return this.error(id, "busy", "Vous êtes déjà dans un jam");
    if (this.roomOf.has(to)) return this.error(id, "partner-busy", "Cet ami est déjà dans un jam");
    if (!(await this.areFriends(id, to))) {
      return this.error(id, "not-friends", "Vous pouvez seulement inviter vos amis");
    }
    if (!this.isOnline(to)) return this.error(id, "offline", "Cet ami n'est pas connecté");
    // Les deux invitations simultanées peuvent se croiser pendant l'attente ci-dessus.
    if (this.roomOf.has(id) || this.roomOf.has(to)) {
      return this.error(id, "busy", "Un jam est déjà en cours");
    }

    const [hostName, guestName] = await Promise.all([this.getName(id), this.getName(to)]);
    const room = {
      id: crypto.randomUUID(),
      host: id,
      guest: to,
      hostName,
      guestName,
      // L'instrument de l'invité est choisi à l'acceptation.
      instruments: { [id]: instrument },
      status: "pending",
      createdAt: this.now(),
    };
    this.rooms.set(room.id, room);
    this.roomOf.set(id, room.id);
    this.roomOf.set(to, room.id);

    this.send(id, { type: "invite-sent", roomId: room.id, to: { id: to, name: guestName } });
    this.send(to, {
      type: "invited",
      roomId: room.id,
      from: { id, name: hostName },
      hostInstrument: instrument,
    });
  }

  accept(id, { roomId, instrument }) {
    const room = this.rooms.get(roomId);
    if (!room || room.status !== "pending" || room.guest !== id) {
      return this.error(id, "no-invite", "Cette invitation n'existe plus");
    }
    if (!INSTRUMENTS.includes(instrument)) {
      return this.error(id, "bad-instrument", "Instrument invalide");
    }
    if (instrument === room.instruments[room.host]) {
      return this.error(id, "taken", "Cet instrument est déjà pris, choisissez-en un autre");
    }
    room.instruments[id] = instrument;
    room.status = "active";
    for (const [me, partner, partnerName] of [
      [room.host, room.guest, room.guestName],
      [room.guest, room.host, room.hostName],
    ]) {
      this.send(me, {
        type: "joined",
        roomId: room.id,
        partner: { id: partner, name: partnerName },
        instrument: room.instruments[me],
        partnerInstrument: room.instruments[partner],
      });
    }
  }

  decline(id, { roomId }) {
    const room = this.rooms.get(roomId);
    if (!room || room.status !== "pending" || (room.guest !== id && room.host !== id)) {
      return this.error(id, "no-invite", "Cette invitation n'existe plus");
    }
    this.closeRoom(room);
    const peer = room.host === id ? room.guest : room.host;
    this.send(peer, { type: "declined", roomId, reason: "declined" });
  }

  note(id, { instrument, note, on }) {
    const room = this.rooms.get(this.roomOf.get(id));
    if (!room || room.status !== "active") return; // pas de jam : on ignore
    // On ne peut jouer que son propre instrument.
    if (instrument !== room.instruments[id]) return;
    const valid =
      (MELODIC.includes(instrument) && Number.isInteger(note) && note >= 0 && note <= 127) ||
      (instrument === "drums" && typeof note === "string" && note.length <= 12);
    if (!valid) return;
    const peer = room.host === id ? room.guest : room.host;
    this.send(peer, { type: "note", instrument, note, on: on !== false });
  }

  /** Quitte la salle (ou annule l'invitation) et prévient l'autre. */
  leave(id, reason = "left") {
    const room = this.rooms.get(this.roomOf.get(id));
    if (!room) return;
    this.closeRoom(room);
    const peer = room.host === id ? room.guest : room.host;
    if (room.status === "pending") {
      this.send(peer, { type: "declined", roomId: room.id, reason });
    } else {
      this.send(peer, { type: "partner-left", roomId: room.id, reason });
    }
  }
}
