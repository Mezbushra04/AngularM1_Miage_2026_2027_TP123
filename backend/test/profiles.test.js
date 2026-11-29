import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { parseProfileUpdate, toProfile, MAX_AVATAR_CHARS } from "../src/profiles.js";
import { parseAppointmentRequest, parseResponse, overlaps, toAppointmentView } from "../src/appointments.js";
import { User } from "../src/models/User.js";
import { Appointment } from "../src/models/Appointment.js";
import { createApp } from "../src/app.js";

const PNG = "data:image/png;base64,iVBORw0KGgo=";
const now = new Date("2026-11-28T10:00:00Z");
const teacherId = new mongoose.Types.ObjectId().toString();
const inDays = (d) => new Date(now.getTime() + d * 86400000).toISOString();

test("profil : mise à jour valide et partielle", () => {
  assert.deepEqual(parseProfileUpdate({ bio: "  Salut  " }).data, { bio: "Salut" });
  assert.equal(parseProfileUpdate({}).error, "Aucune modification reçue");
});

test("profil : nom, bio et photo refusés si invalides", () => {
  assert.ok(parseProfileUpdate({ name: "A" }).error);
  assert.ok(parseProfileUpdate({ bio: "x".repeat(301) }).error);
  assert.ok(parseProfileUpdate({ avatar: "data:text/html;base64,AAAA" }).error);
  assert.ok(parseProfileUpdate({ avatar: "http://evil/x.png" }).error);
  assert.ok(parseProfileUpdate({ avatar: "data:image/png;base64," + "A".repeat(MAX_AVATAR_CHARS) }).error);
  assert.equal(parseProfileUpdate({ avatar: PNG }).data.avatar, PNG);
  assert.equal(parseProfileUpdate({ avatar: "" }).data.avatar, "");
});

test("toProfile : l'email et les enregistrements ne sont visibles que par soi", () => {
  const user = { _id: "u1", name: "Léa", email: "lea@x.fr", bio: "b", avatar: "" };
  const stats = { friends: 3, publicTracks: 2, recordings: 5 };
  const self = toProfile(user, stats, "self");
  assert.equal(self.email, "lea@x.fr");
  assert.equal(self.stats.recordings, 5);
  const other = toProfile(user, stats, "none");
  assert.equal(other.email, undefined);
  assert.equal(other.stats.recordings, undefined);
  assert.equal(other.stats.friends, 3);
});

test("User : la bio est limitée à 300 caractères et l'avatar n'est pas lu par défaut", () => {
  const base = { name: "Léa", email: "l@x.fr", passwordHash: "h" };
  assert.ok(new User({ ...base, bio: "x".repeat(301) }).validateSync()?.errors.bio);
  assert.equal(new User({ ...base, bio: "ok" }).validateSync(), undefined);
  assert.equal(User.schema.path("avatar").options.select, false);
  assert.equal(User.schema.path("lessons"), undefined);
});

test("rendez-vous : demande valide", () => {
  const r = parseAppointmentRequest({ teacherId, instrument: "piano", start: inDays(2), durationMin: 60, message: " Hello " }, now);
  assert.equal(r.data.message, "Hello");
  assert.equal(r.data.durationMin, 60);
});

test("rendez-vous : refus des demandes invalides", () => {
  const good = { teacherId, instrument: "piano", start: inDays(2), durationMin: 60 };
  assert.ok(parseAppointmentRequest({ ...good, teacherId: "zz" }, now).error);
  assert.ok(parseAppointmentRequest({ ...good, instrument: "trumpet" }, now).error);
  assert.ok(parseAppointmentRequest({ ...good, start: "nope" }, now).error);
  assert.ok(parseAppointmentRequest({ ...good, start: inDays(-1) }, now).error);
  assert.ok(parseAppointmentRequest({ ...good, start: inDays(400) }, now).error);
  assert.ok(parseAppointmentRequest({ ...good, durationMin: 20 }, now).error);
  assert.ok(parseAppointmentRequest({ ...good, message: "x".repeat(301) }, now).error);
});

test("rendez-vous : chevauchement de créneaux", () => {
  const t = "2026-12-01T10:00:00Z";
  assert.equal(overlaps(t, 60, "2026-12-01T10:30:00Z", 30), true);
  assert.equal(overlaps(t, 60, "2026-12-01T11:00:00Z", 30), false);
  assert.equal(overlaps(t, 60, "2026-12-01T09:00:00Z", 60), false);
});

test("rendez-vous : réponse du professeur", () => {
  assert.equal(parseResponse({ action: "accept", note: " ok " }).data.note, "ok");
  assert.ok(parseResponse({ action: "maybe" }).error);
  assert.ok(parseResponse({ action: "decline", note: "x".repeat(201) }).error);
});

test("rendez-vous : vue sans email, avec drapeau « passé »", () => {
  const a = new Appointment({ student: new mongoose.Types.ObjectId(), teacher: new mongoose.Types.ObjectId(), instrument: "drums", start: new Date("2026-01-01"), durationMin: 30 });
  assert.equal(a.validateSync(), undefined);
  const view = toAppointmentView({ ...a.toObject(), student: { _id: a.student, name: "Eli", email: "no@x" } }, now);
  assert.equal(view.past, true);
  assert.equal(view.studentName, "Eli");
  assert.equal(JSON.stringify(view).includes("no@x"), false);
  assert.ok(new Appointment({ ...a.toObject(), durationMin: 20 }).validateSync());
});

test("routes profil / rendez-vous : 401 sans jeton", async () => {
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address();
  try {
    for (const [m, path] of [["GET", "/api/profile"], ["PUT", "/api/profile"], ["GET", `/api/users/${teacherId}/profile`], ["POST", "/api/appointments"], ["GET", "/api/appointments"], ["POST", `/api/appointments/${teacherId}/respond`], ["POST", `/api/appointments/${teacherId}/cancel`]]) {
      const res = await fetch(`http://127.0.0.1:${port}${path}`, { method: m, headers: { "content-type": "application/json" }, body: m === "GET" ? undefined : "{}" });
      assert.equal(res.status, 401, `${m} ${path}`);
    }
  } finally {
    server.close();
  }
});
