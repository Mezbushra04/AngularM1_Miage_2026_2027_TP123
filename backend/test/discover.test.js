import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { sortSpecFor, toDiscoverTrack, toMusicianCard } from "../src/discover.js";
import { Track } from "../src/models/Track.js";
import { createApp } from "../src/app.js";

const me = new mongoose.Types.ObjectId();
const other = new mongoose.Types.ObjectId();

test("tri : tendances = likes puis écoutes ; sinon les plus récents", () => {
  assert.deepEqual(sortSpecFor("trending"), { likeCount: -1, plays: -1, createdAt: -1 });
  assert.deepEqual(sortSpecFor("recent"), { createdAt: -1 });
  assert.deepEqual(sortSpecFor("n'importe quoi"), { createdAt: -1 });
  assert.deepEqual(sortSpecFor(undefined), { createdAt: -1 });
});

test("piste de la grille : like perso, compteurs, sans liste des personnes qui ont aimé", () => {
  const track = {
    _id: new mongoose.Types.ObjectId(), title: "Blues", ownerId: { _id: other, name: "Léa" },
    likes: [me, other], likeCount: 2, plays: 5, storedName: "secret.mp3", sharedWith: [me],
  };
  const card = toDiscoverTrack(track, String(me));
  assert.equal(card.liked, true);
  assert.equal(card.likeCount, 2);
  assert.equal(card.plays, 5);
  assert.equal(card.ownerName, "Léa");
  assert.equal(card.ownerId, String(other));
  for (const hidden of ["likes", "storedName", "sharedWith", "_id"]) assert.equal(hidden in card, false, hidden);
  assert.equal(toDiscoverTrack(track, String(new mongoose.Types.ObjectId())).liked, false);
});

test("piste ancienne sans compteurs : valeurs à 0", () => {
  const card = toDiscoverTrack({ _id: new mongoose.Types.ObjectId(), ownerId: other }, String(me));
  assert.equal(card.likeCount, 0);
  assert.equal(card.plays, 0);
  assert.equal(card.liked, false);
  assert.equal(card.ownerName, "Inconnu");
});

test("carte musicien : bio raccourcie, jamais d'email", () => {
  const card = toMusicianCard({ _id: other, name: "Léa", email: "l@x.fr", bio: "x".repeat(300), avatar: "" }, "friends");
  assert.equal(card.bio.length, 120);
  assert.equal(card.relation, "friends");
  assert.equal("email" in card, false);
});

test("Track : likes, likeCount et plays par défaut", () => {
  const t = new Track({ ownerId: me, title: "t", originalName: "t.mp3", storedName: "s", mimeType: "audio/mpeg", size: 1 });
  assert.equal(t.validateSync(), undefined);
  assert.equal(t.likeCount, 0);
  assert.equal(t.plays, 0);
  assert.deepEqual([...t.likes], []);
  assert.equal(t.toPublic().likeCount, 0);
  assert.equal("likes" in t.toPublic(), false);
  assert.ok(new Track({ ownerId: me, title: "t", originalName: "t", storedName: "s", mimeType: "a", size: 1, likeCount: -1 }).validateSync());
});

test("routes découvrir : 401 sans jeton", async () => {
  const server = createApp().listen(0);
  const { port } = server.address();
  try {
    for (const [m, path] of [["POST", `/api/tracks/${me}/like`], ["POST", `/api/tracks/${me}/play`], ["GET", "/api/musicians"]]) {
      const res = await fetch(`http://127.0.0.1:${port}${path}`, { method: m });
      assert.equal(res.status, 401, `${m} ${path}`);
    }
  } finally {
    server.close();
  }
});
