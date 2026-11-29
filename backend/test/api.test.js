import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { createApp, parseTrackMeta } from "../src/app.js";
import { User } from "../src/models/User.js";
import { Track } from "../src/models/Track.js";
import { Friendship } from "../src/models/Friendship.js";
import { relationFor, parseShareIds, buildNotificationEvents } from "../src/friends.js";

let server, base;

test.before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => server.close());

test("health sans dépendre de MongoDB", async () => {
  const r = await fetch(base + "/api/health");
  assert.equal(r.status, 200);
  assert.equal((await r.json()).status, "ok");
});

test("schémas Mongoose et relation", () => {
  const u = new User({
    name: "Test",
    email: "TEST@example.com",
    password: "12345678",
  });

  assert.equal(u.email, "test@example.com");
  const t = new Track({
    ownerId: new mongoose.Types.ObjectId(),
    title: "Blues",
    originalName: "b.mp3",
    storedName: "x.mp3",
    mimeType: "audio/mpeg",
    size: 42,
  });
  
  assert.equal(t.title, "Blues");
  assert.equal(Track.schema.path("ownerId").options.ref, "User");
});

// ---------- TP4 : visibilité et métadonnées ----------

test("une piste est privée par défaut avec des métadonnées vides", () => {
  const t = new Track({
    ownerId: new mongoose.Types.ObjectId(),
    title: "Backing",
    originalName: "a.mp3",
    storedName: "a.mp3",
    mimeType: "audio/mpeg",
    size: 1,
  });
  assert.equal(t.visibility, "private");
  assert.equal(t.style, "");
  assert.equal(t.bpm, null);
  assert.equal(t.toPublic().visibility, "private");
});

test("le schéma refuse une visibilité inconnue et un BPM hors limites", () => {
  const t = new Track({
    ownerId: new mongoose.Types.ObjectId(),
    title: "X",
    originalName: "x.mp3",
    storedName: "x.mp3",
    mimeType: "audio/mpeg",
    size: 1,
    visibility: "secret",
    bpm: 999,
  });
  const err = t.validateSync();
  assert.ok(err.errors.visibility);
  assert.ok(err.errors.bpm);
});

test("parseTrackMeta accepte des métadonnées valides", () => {
  const { data, error } = parseTrackMeta({
    visibility: "public",
    style: "  Blues ",
    bpm: "92.4",
    key: "Am",
  });
  assert.equal(error, undefined);
  assert.deepEqual(data, { visibility: "public", style: "Blues", bpm: 92, key: "Am" });
});

test("parseTrackMeta refuse les valeurs invalides", () => {
  assert.ok(parseTrackMeta({ visibility: "amis" }).error);
  assert.ok(parseTrackMeta({ bpm: 5 }).error);
  assert.ok(parseTrackMeta({ bpm: "abc" }).error);
  assert.ok(parseTrackMeta({ title: "   " }).error);
});

test("parseTrackMeta ignore les champs absents (PATCH partiel)", () => {
  assert.deepEqual(parseTrackMeta({}).data, {});
  assert.equal(parseTrackMeta({ bpm: "" }).data.bpm, null);
});

test("les nouvelles routes TP4 exigent une authentification", async () => {
  const pub = await fetch(base + "/api/tracks/public");
  assert.equal(pub.status, 401);
  const patch = await fetch(base + "/api/tracks/abc", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ visibility: "public" }),
  });
  assert.equal(patch.status, 401);
});

// ---------- TP4 : amis et partage ----------

const id = () => new mongoose.Types.ObjectId();

test("une invitation est en attente par défaut", () => {
  const f = new Friendship({ requester: id(), recipient: id() });
  assert.equal(f.status, "pending");
  assert.equal(f.validateSync(), undefined);
});

test("on ne peut pas s'inviter soi-même ni utiliser un statut inconnu", async () => {
  const me = id();
  const self = new Friendship({ requester: me, recipient: me });
  await assert.rejects(() => self.validate(), (e) => Boolean(e.errors.recipient));

  const bad = new Friendship({ requester: id(), recipient: id(), status: "blocked" });
  await assert.rejects(() => bad.validate(), (e) => Boolean(e.errors.status));
});

test("une piste n'est partagée avec personne par défaut", () => {
  const t = new Track({
    ownerId: id(),
    title: "T",
    originalName: "t.mp3",
    storedName: "t.mp3",
    mimeType: "audio/mpeg",
    size: 1,
  });
  assert.deepEqual(t.toPublic().sharedWith, []);

  const friend = id();
  t.sharedWith.push(friend);
  assert.deepEqual(t.toPublic().sharedWith, [String(friend)]);
});

test("relationFor détecte amis, invitation envoyée, reçue ou aucune", () => {
  const me = id();
  const a = id();
  const b = id();
  const c = id();
  const d = id();
  const list = [
    { requester: me, recipient: a, status: "accepted" },
    { requester: b, recipient: me, status: "accepted" },
    { requester: me, recipient: c, status: "pending" },
    { requester: d, recipient: me, status: "pending" },
  ];

  assert.equal(relationFor(list, me, a), "friends");
  assert.equal(relationFor(list, me, b), "friends");
  assert.equal(relationFor(list, me, c), "sent");
  assert.equal(relationFor(list, me, d), "received");
  assert.equal(relationFor(list, me, id()), "none");
});

test("parseShareIds accepte uniquement des amis, sans doublon", () => {
  const f1 = String(id());
  const f2 = String(id());

  assert.deepEqual(parseShareIds([f1, f1, f2], [f1, f2]).ids, [f1, f2]);
  assert.deepEqual(parseShareIds([], [f1]).ids, []);
});

test("parseShareIds refuse un non-ami, un id invalide ou un non-tableau", () => {
  const friend = String(id());
  const stranger = String(id());

  assert.ok(parseShareIds([stranger], [friend]).error);
  assert.ok(parseShareIds(["pas-un-id"], [friend]).error);
  assert.ok(parseShareIds("abc", [friend]).error);
  assert.ok(parseShareIds(undefined, [friend]).error);
});

test("toutes les routes amis et partage exigent une authentification", async () => {
  const someId = String(id());
  const routes = [
    ["GET", "/api/users/search?q=al"],
    ["GET", "/api/friends"],
    ["POST", "/api/friends/requests"],
    ["POST", `/api/friends/requests/${someId}/accept`],
    ["DELETE", `/api/friends/${someId}`],
    ["PUT", `/api/tracks/${someId}/shares`],
    ["GET", "/api/tracks/shared"],
    ["GET", "/api/friends/activity"],
  ];

  for (const [method, url] of routes) {
    const r = await fetch(base + url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: method === "GET" || method === "DELETE" ? undefined : "{}",
    });
    assert.equal(r.status, 401, `${method} ${url} doit renvoyer 401`);
  }
});

// ---------- TP4 : notifications ----------

test("buildNotificationEvents mélange pistes publiques et partagées, plus récentes d'abord", () => {
  const owner = { _id: id(), name: "Alice" };
  const pub = { _id: id(), title: "Pub", ownerId: owner, createdAt: "2026-11-20T10:00:00Z" };
  const shared = {
    _id: id(),
    title: "Secret",
    ownerId: owner,
    createdAt: "2026-11-01T10:00:00Z",
    sharedAt: "2026-11-21T09:00:00Z",
  };

  const events = buildNotificationEvents({ publicTracks: [pub], sharedTracks: [shared] });

  assert.equal(events.length, 2);
  assert.equal(events[0].type, "shared");
  assert.equal(events[0].title, "Secret");
  assert.equal(events[0].ownerName, "Alice");
  assert.equal(events[0].at, "2026-11-21T09:00:00.000Z");
  assert.equal(events[1].type, "public");
});

test("buildNotificationEvents compte une piste publique et partagée une seule fois", () => {
  const owner = { _id: id(), name: "Alice" };
  const trackId = id();
  const both = {
    _id: trackId,
    title: "Les deux",
    ownerId: owner,
    createdAt: "2026-11-10T10:00:00Z",
    sharedAt: "2026-11-12T10:00:00Z",
  };

  const events = buildNotificationEvents({ publicTracks: [both], sharedTracks: [both] });

  assert.equal(events.length, 1);
  assert.equal(events[0].type, "shared");
});

test("buildNotificationEvents utilise createdAt sans sharedAt et respecte la limite", () => {
  const owner = { _id: id(), name: "Bob" };
  const tracks = Array.from({ length: 5 }, (_, i) => ({
    _id: id(),
    title: `T${i}`,
    ownerId: owner,
    createdAt: `2026-11-0${i + 1}T10:00:00Z`,
  }));

  const events = buildNotificationEvents({ sharedTracks: tracks }, 3);

  assert.equal(events.length, 3);
  assert.equal(events[0].title, "T4");
  assert.equal(events[0].at, "2026-11-05T10:00:00.000Z");
  assert.deepEqual(buildNotificationEvents({}), []);
});

test("la route des notifications exige une authentification", async () => {
  const r = await fetch(base + "/api/notifications");
  assert.equal(r.status, 401);
});

test("une piste n'a pas de date de partage par défaut", () => {
  const t = new Track({
    ownerId: id(),
    title: "T",
    originalName: "t.mp3",
    storedName: "t.mp3",
    mimeType: "audio/mpeg",
    size: 1,
  });
  assert.equal(t.sharedAt, null);
});
