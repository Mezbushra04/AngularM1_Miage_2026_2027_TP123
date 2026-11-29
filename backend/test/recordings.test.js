import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { baseMimeType, createApp, isAllowedAudioType, parseRecordingMeta } from "../src/app.js";
import { buildNotificationEvents } from "../src/friends.js";
import { toRecordingItem } from "../src/recordings.js";
import { Track } from "../src/models/Track.js";

const ID_A = "64b000000000000000000001";
const ID_B = "64b000000000000000000002";

describe("Enregistrements : types audio", () => {
  it("accepte webm et ogg même avec des paramètres de codec", () => {
    assert.equal(isAllowedAudioType("audio/webm;codecs=opus"), true);
    assert.equal(isAllowedAudioType("audio/webm"), true);
    assert.equal(isAllowedAudioType("audio/ogg; codecs=opus"), true);
    assert.equal(isAllowedAudioType("audio/mpeg"), true);
  });

  it("refuse les autres types", () => {
    assert.equal(isAllowedAudioType("video/webm"), false);
    assert.equal(isAllowedAudioType("text/html"), false);
    assert.equal(isAllowedAudioType(undefined), false);
  });

  it("baseMimeType enlève les paramètres et met en minuscules", () => {
    assert.equal(baseMimeType("Audio/WebM;codecs=opus"), "audio/webm");
    assert.equal(baseMimeType(), "");
  });
});

describe("parseRecordingMeta", () => {
  it("sans kind, c'est un morceau normal", () => {
    assert.deepEqual(parseRecordingMeta({}), { kind: "track", durationSec: null, shareWith: null });
    assert.equal(parseRecordingMeta({ kind: "track" }).kind, "track");
  });

  it("lit la durée et l'ami d'un enregistrement", () => {
    const meta = parseRecordingMeta({ kind: "recording", durationSec: "42.6", shareWith: ID_B });
    assert.deepEqual(meta, { kind: "recording", durationSec: 43, shareWith: ID_B });
  });

  it("durée et partage sont facultatifs", () => {
    assert.deepEqual(parseRecordingMeta({ kind: "recording" }), {
      kind: "recording",
      durationSec: null,
      shareWith: null,
    });
    assert.equal(parseRecordingMeta({ kind: "recording", durationSec: "", shareWith: "" }).shareWith, null);
  });

  it("refuse un kind inconnu, une durée absurde ou un identifiant invalide", () => {
    assert.ok(parseRecordingMeta({ kind: "film" }).error);
    assert.ok(parseRecordingMeta({ kind: "recording", durationSec: -1 }).error);
    assert.ok(parseRecordingMeta({ kind: "recording", durationSec: 99999 }).error);
    assert.ok(parseRecordingMeta({ kind: "recording", durationSec: "abc" }).error);
    assert.ok(parseRecordingMeta({ kind: "recording", shareWith: "pas-un-id" }).error);
  });
});

describe("toRecordingItem", () => {
  const base = {
    _id: "64b0000000000000000000aa",
    title: "Jam du 27/11",
    mimeType: "audio/webm",
    size: 1234,
    durationSec: 61,
    createdAt: "2026-11-27T10:00:00Z",
    storedName: "secret.webm",
  };

  it("montre à l'auteur avec qui il a partagé, sans fuite du fichier interne", () => {
    const item = toRecordingItem(
      { ...base, ownerId: { _id: ID_A, name: "Alice" }, sharedWith: [{ _id: ID_B, name: "Léa" }] },
      ID_A,
    );
    assert.equal(item.mine, true);
    assert.deepEqual(item.sharedWithNames, ["Léa"]);
    assert.equal(item.durationSec, 61);
    assert.equal("storedName" in item, false);
  });

  it("pour l'invité, ne révèle pas la liste des autres personnes", () => {
    const item = toRecordingItem(
      { ...base, ownerId: { _id: ID_A, name: "Alice" }, sharedWith: [{ _id: ID_B, name: "Léa" }] },
      ID_B,
    );
    assert.equal(item.mine, false);
    assert.equal(item.ownerName, "Alice");
    assert.deepEqual(item.sharedWithNames, []);
  });

  it("gère un propriétaire non peuplé et une durée absente", () => {
    const item = toRecordingItem({ ...base, ownerId: ID_A, durationSec: undefined }, ID_A);
    assert.equal(item.ownerName, "Moi");
    assert.equal(item.durationSec, null);
  });
});

describe("Notifications : un enregistrement partagé est signalé comme tel", () => {
  it("garde le type de contenu dans l'événement", () => {
    const events = buildNotificationEvents({
      sharedTracks: [
        { _id: "r1", title: "Jam", kind: "recording", ownerId: { name: "Alice" }, createdAt: "2026-11-27T10:00:00Z" },
        { _id: "t1", title: "Blues", ownerId: { name: "Alice" }, createdAt: "2026-11-26T10:00:00Z" },
      ],
    });
    assert.equal(events.find((e) => e.trackId === "r1").kind, "recording");
    assert.equal(events.find((e) => e.trackId === "t1").kind, "track");
  });
});

describe("Modèle Track : enregistrements", () => {
  it("un morceau normal est « track » par défaut, un enregistrement garde sa durée", () => {
    const base = { ownerId: ID_A, title: "x", originalName: "x.webm", storedName: "s", mimeType: "audio/webm", size: 1 };
    const track = new Track(base);
    assert.equal(track.toPublic().kind, "track");
    assert.equal(track.toPublic().durationSec, null);

    const rec = new Track({ ...base, kind: "recording", durationSec: 30 });
    assert.equal(rec.validateSync(), undefined);
    assert.equal(rec.toPublic().kind, "recording");
    assert.equal(rec.toPublic().durationSec, 30);
  });

  it("refuse un kind inconnu et une durée négative", () => {
    const base = { ownerId: ID_A, title: "x", originalName: "x", storedName: "s", mimeType: "audio/webm", size: 1 };
    assert.ok(new Track({ ...base, kind: "film" }).validateSync());
    assert.ok(new Track({ ...base, durationSec: -3 }).validateSync());
  });
});

describe("API /api/recordings", () => {
  let server;
  let base;
  before(async () => {
    server = createApp().listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => server.close());

  it("exige d'être connecté", async () => {
    const response = await fetch(`${base}/api/recordings`);
    assert.equal(response.status, 401);
  });
});
