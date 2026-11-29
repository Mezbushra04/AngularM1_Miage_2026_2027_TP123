import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import jwt from "jsonwebtoken";
import WebSocket from "ws";
import { INVITE_TTL_MS, JamHub } from "../src/jam.js";
import { attachJam } from "../src/jam-server.js";
import { verifyToken } from "../src/app.js";

/** Hub de test : A et B sont amis, C n'est l'ami de personne. */
function makeHub(extra = {}) {
  const friends = new Set(["A-B", "B-A"]);
  const hub = new JamHub({
    areFriends: async (a, b) => friends.has(`${a}-${b}`),
    getName: async (id) => `Nom-${id}`,
    ...extra,
  });
  const inbox = { A: [], B: [], C: [] };
  const sends = {};
  for (const id of Object.keys(inbox)) {
    sends[id] = (m) => inbox[id].push(m);
    hub.connect(id, sends[id]);
  }
  const last = (id) => inbox[id][inbox[id].length - 1];
  return { hub, inbox, sends, last };
}

async function startJam(h) {
  await h.hub.handle("A", { type: "invite", to: "B", instrument: "piano" });
  const roomId = h.inbox.B.find((m) => m.type === "invited").roomId;
  await h.hub.handle("B", { type: "accept", roomId, instrument: "drums" });
  return roomId;
}

describe("JamHub : invitations", () => {
  it("invite un ami : l'invité voit l'instrument de l'inviteur", async () => {
    const h = makeHub();
    await h.hub.handle("A", { type: "invite", to: "B", instrument: "piano" });

    assert.equal(h.last("A").type, "invite-sent");
    const invited = h.last("B");
    assert.equal(invited.type, "invited");
    assert.equal(invited.from.name, "Nom-A");
    assert.equal(invited.hostInstrument, "piano");
  });

  it("refuse d'inviter quelqu'un qui n'est pas un ami", async () => {
    const h = makeHub();
    await h.hub.handle("A", { type: "invite", to: "C", instrument: "piano" });
    assert.equal(h.last("A").code, "not-friends");
    assert.equal(h.inbox.C.length, 0);
  });

  it("refuse si l'ami n'est pas connecté", async () => {
    const h = makeHub();
    h.hub.disconnect("B", h.sends.B);
    await h.hub.handle("A", { type: "invite", to: "B", instrument: "piano" });
    assert.equal(h.last("A").code, "offline");
  });

  it("refuse de s'inviter soi-même, un instrument inconnu ou un message invalide", async () => {
    const h = makeHub();
    await h.hub.handle("A", { type: "invite", to: "A", instrument: "piano" });
    assert.equal(h.last("A").code, "bad-target");
    await h.hub.handle("A", { type: "invite", to: "B", instrument: "banjo" });
    assert.equal(h.last("A").code, "bad-instrument");
    await h.hub.handle("A", null);
    assert.equal(h.last("A").code, "bad-message");
    await h.hub.handle("A", { type: "nimportequoi" });
    assert.equal(h.last("A").code, "bad-message");
  });

  it("refuse une seconde invitation tant qu'un jam est en cours", async () => {
    const h = makeHub();
    await h.hub.handle("A", { type: "invite", to: "B", instrument: "piano" });
    await h.hub.handle("A", { type: "invite", to: "B", instrument: "drums" });
    assert.equal(h.last("A").code, "busy");
  });

  it("l'invité déjà occupé ne peut pas être réinvité", async () => {
    const h = makeHub({ areFriends: async () => true });
    await h.hub.handle("A", { type: "invite", to: "B", instrument: "piano" });
    await h.hub.handle("C", { type: "invite", to: "B", instrument: "piano" });
    assert.equal(h.last("C").code, "partner-busy");
  });

  it("accepter démarre le jam des deux côtés avec les bons instruments", async () => {
    const h = makeHub();
    await startJam(h);

    assert.deepEqual(
      [h.last("A").type, h.last("A").instrument, h.last("A").partnerInstrument, h.last("A").partner.name],
      ["joined", "piano", "drums", "Nom-B"],
    );
    assert.deepEqual(
      [h.last("B").type, h.last("B").instrument, h.last("B").partnerInstrument, h.last("B").partner.name],
      ["joined", "drums", "piano", "Nom-A"],
    );
  });

  it("seul l'invité peut accepter, et une invitation inconnue est refusée", async () => {
    const h = makeHub();
    await h.hub.handle("A", { type: "invite", to: "B", instrument: "piano" });
    const roomId = h.last("B").roomId;

    await h.hub.handle("A", { type: "accept", roomId, instrument: "drums" });
    assert.equal(h.last("A").code, "no-invite");
    await h.hub.handle("B", { type: "accept", roomId: "inconnue", instrument: "drums" });
    assert.equal(h.last("B").code, "no-invite");
  });

  it("l'invité choisit parmi les instruments libres : guitare ou batterie possibles", async () => {
    for (const choice of ["guitar", "drums"]) {
      const h = makeHub();
      await h.hub.handle("A", { type: "invite", to: "B", instrument: "piano" });
      await h.hub.handle("B", { type: "accept", roomId: h.last("B").roomId, instrument: choice });
      assert.equal(h.last("B").instrument, choice);
      assert.equal(h.last("A").partnerInstrument, choice);
    }
  });

  it("refuse l'instrument déjà pris par l'inviteur ou un instrument inconnu", async () => {
    const h = makeHub();
    await h.hub.handle("A", { type: "invite", to: "B", instrument: "guitar" });
    const roomId = h.last("B").roomId;

    await h.hub.handle("B", { type: "accept", roomId, instrument: "guitar" });
    assert.equal(h.last("B").code, "taken");
    await h.hub.handle("B", { type: "accept", roomId, instrument: "banjo" });
    assert.equal(h.last("B").code, "bad-instrument");
    await h.hub.handle("B", { type: "accept", roomId });
    assert.equal(h.last("B").code, "bad-instrument");

    // L'invitation reste valable après ces refus.
    await h.hub.handle("B", { type: "accept", roomId, instrument: "trumpet" });
    assert.equal(h.last("B").code, "bad-instrument");
    await h.hub.handle("B", { type: "accept", roomId, instrument: "drums" });
    assert.equal(h.last("B").type, "joined");
  });

  it("refuser prévient l'inviteur et libère les deux joueurs", async () => {
    const h = makeHub();
    await h.hub.handle("A", { type: "invite", to: "B", instrument: "piano" });
    await h.hub.handle("B", { type: "decline", roomId: h.last("B").roomId });

    assert.equal(h.last("A").type, "declined");
    await h.hub.handle("A", { type: "invite", to: "B", instrument: "piano" });
    assert.equal(h.last("A").type, "invite-sent");
  });

  it("l'inviteur peut annuler sa propre invitation", async () => {
    const h = makeHub();
    await h.hub.handle("A", { type: "invite", to: "B", instrument: "piano" });
    await h.hub.handle("A", { type: "decline", roomId: h.last("A").roomId });
    assert.equal(h.last("B").type, "declined");
  });

  it("une invitation sans réponse expire", async () => {
    let time = 1000;
    const h = makeHub({ now: () => time });
    await h.hub.handle("A", { type: "invite", to: "B", instrument: "piano" });

    time += INVITE_TTL_MS + 1;
    await h.hub.handle("A", { type: "invite", to: "B", instrument: "drums" });

    assert.ok(h.inbox.B.some((m) => m.type === "declined" && m.reason === "expired"));
    assert.equal(h.last("A").type, "invite-sent");
  });
});

describe("JamHub : jouer ensemble", () => {
  it("relaie les notes de piano à l'autre joueur", async () => {
    const h = makeHub();
    await startJam(h);
    await h.hub.handle("A", { type: "note", instrument: "piano", note: 60, on: true });
    assert.deepEqual(h.last("B"), { type: "note", instrument: "piano", note: 60, on: true });

    await h.hub.handle("A", { type: "note", instrument: "piano", note: 60, on: false });
    assert.equal(h.last("B").on, false);
  });

  it("relaie les notes de guitare (numéro MIDI)", async () => {
    const h = makeHub();
    await h.hub.handle("A", { type: "invite", to: "B", instrument: "guitar" });
    await h.hub.handle("B", { type: "accept", roomId: h.last("B").roomId, instrument: "piano" });

    await h.hub.handle("A", { type: "note", instrument: "guitar", note: 52, on: true });
    assert.deepEqual(h.last("B"), { type: "note", instrument: "guitar", note: 52, on: true });
  });

  it("une note de guitare doit être un numéro MIDI valide", async () => {
    const h = makeHub();
    await h.hub.handle("A", { type: "invite", to: "B", instrument: "guitar" });
    await h.hub.handle("B", { type: "accept", roomId: h.last("B").roomId, instrument: "piano" });
    const before = h.inbox.B.length;

    await h.hub.handle("A", { type: "note", instrument: "guitar", note: "mi" });
    await h.hub.handle("A", { type: "note", instrument: "guitar", note: -1 });
    assert.equal(h.inbox.B.length, before);
  });

  it("relaie les coups de batterie", async () => {
    const h = makeHub();
    await startJam(h);
    await h.hub.handle("B", { type: "note", instrument: "drums", note: "kick" });
    assert.deepEqual(h.last("A"), { type: "note", instrument: "drums", note: "kick", on: true });
  });

  it("ignore un instrument qui n'est pas le sien", async () => {
    const h = makeHub();
    await startJam(h);
    const before = h.inbox.B.length;
    await h.hub.handle("A", { type: "note", instrument: "drums", note: "kick" });
    assert.equal(h.inbox.B.length, before);
  });

  it("ignore les notes invalides ou hors jam", async () => {
    const h = makeHub();
    await h.hub.handle("C", { type: "note", instrument: "piano", note: 60 });
    assert.equal(h.inbox.C.length, 0);

    await startJam(h);
    const before = h.inbox.B.length;
    await h.hub.handle("A", { type: "note", instrument: "piano", note: 999 });
    await h.hub.handle("A", { type: "note", instrument: "piano", note: "do" });
    assert.equal(h.inbox.B.length, before);
  });

  it("quitter prévient le partenaire et libère la salle", async () => {
    const h = makeHub();
    await startJam(h);
    await h.hub.handle("A", { type: "leave" });

    assert.equal(h.last("B").type, "partner-left");
    await h.hub.handle("B", { type: "invite", to: "A", instrument: "drums" });
    assert.equal(h.last("B").type, "invite-sent");
  });

  it("une déconnexion équivaut à quitter", async () => {
    const h = makeHub();
    await startJam(h);
    h.hub.disconnect("B", h.sends.B);

    assert.equal(h.last("A").type, "partner-left");
    assert.equal(h.hub.isOnline("B"), false);
  });

  it("une ancienne connexion qui se ferme ne coupe pas la nouvelle", async () => {
    const h = makeHub();
    await startJam(h);
    const fresh = () => undefined;
    h.hub.connect("B", fresh);
    h.hub.disconnect("B", h.sends.B);

    assert.equal(h.hub.isOnline("B"), true);
    assert.equal(h.inbox.A.at(-1).type, "joined");
  });
});

describe("Jam : WebSocket réel /api/jam", () => {
  let server;
  let port;
  const tokenFor = (id) => jwt.sign({ sub: id }, process.env.JWT_SECRET || "tp1-development-secret");

  before(async () => {
    const h = makeHub();
    server = http.createServer();
    attachJam(server, { hub: h.hub, verifyToken });
    server.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    port = server.address().port;
  });

  after(() => {
    server.closeAllConnections?.();
    server.close();
  });

  const open = (id, token = tokenFor(id)) =>
    new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/api/jam?token=${token}`);
      ws.messages = [];
      ws.on("message", (raw) => ws.messages.push(JSON.parse(raw.toString())));
      ws.once("open", () => resolve(ws));
      ws.once("error", reject);
      ws.once("unexpected-response", (_req, res) => reject(new Error(`HTTP ${res.statusCode}`)));
    });
  const waitFor = async (ws, type) => {
    for (let i = 0; i < 100; i++) {
      const found = ws.messages.find((m) => m.type === type);
      if (found) return found;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error(`Message ${type} jamais reçu`);
  };

  it("refuse la connexion sans jeton valide", async () => {
    await assert.rejects(open("A", "pasunjeton"), /401/);
  });

  it("deux amis s'invitent, jouent et se quittent", async () => {
    const a = await open("A");
    const b = await open("B");

    a.send(JSON.stringify({ type: "invite", to: "B", instrument: "drums" }));
    const invited = await waitFor(b, "invited");
    assert.equal(invited.hostInstrument, "drums");

    b.send(JSON.stringify({ type: "accept", roomId: invited.roomId, instrument: "piano" }));
    assert.equal((await waitFor(a, "joined")).partnerInstrument, "piano");

    b.send(JSON.stringify({ type: "note", instrument: "piano", note: 64, on: true }));
    const note = await waitFor(a, "note");
    assert.equal(note.note, 64);

    a.send("pas du json");
    assert.equal((await waitFor(a, "error")).code, "bad-message");

    a.close();
    assert.equal((await waitFor(b, "partner-left")).type, "partner-left");
    b.close();
  });
});
