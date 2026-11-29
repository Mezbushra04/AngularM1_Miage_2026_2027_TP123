import mongoose from "mongoose";
import { Appointment } from "./models/Appointment.js";
import { User } from "./models/User.js";
import { Friendship } from "./models/Friendship.js";

/** Chaque membre peut donner des cours gratuits de ces trois instruments à ses amis. */
export const LESSON_INSTRUMENTS = ["piano", "guitar", "drums"];

export const DURATIONS = [30, 45, 60, 90];
/** Un élève ne peut pas avoir plus de demandes en attente auprès d'un même professeur. */
export const MAX_PENDING_PER_TEACHER = 3;
const MIN_NOTICE_MS = 30 * 60 * 1000;
const MAX_ADVANCE_MS = 365 * 24 * 3600 * 1000;

/** Valide une demande de rendez-vous. `now` est injectable pour les tests. */
export function parseAppointmentRequest(body = {}, now = new Date()) {
  if (!mongoose.isValidObjectId(String(body.teacherId ?? ""))) {
    return { error: "teacherId doit être un identifiant de professeur valide" };
  }
  if (!LESSON_INSTRUMENTS.includes(body.instrument)) {
    return { error: "Instrument invalide" };
  }
  const start = new Date(body.start);
  if (Number.isNaN(start.getTime())) return { error: "Date de rendez-vous invalide" };
  if (start.getTime() < now.getTime() + MIN_NOTICE_MS) {
    return { error: "Le rendez-vous doit être au moins 30 minutes dans le futur" };
  }
  if (start.getTime() > now.getTime() + MAX_ADVANCE_MS) {
    return { error: "Le rendez-vous ne peut pas être à plus d'un an" };
  }
  const durationMin = Number(body.durationMin);
  if (!DURATIONS.includes(durationMin)) {
    return { error: `La durée doit valoir ${DURATIONS.join(", ")} minutes` };
  }
  const message = String(body.message ?? "").trim();
  if (message.length > 300) return { error: "Le message ne peut pas dépasser 300 caractères" };

  return {
    data: { teacherId: String(body.teacherId), instrument: body.instrument, start, durationMin, message },
  };
}

/** Deux créneaux se chevauchent-ils ? (début, durée en minutes) */
export function overlaps(startA, durationA, startB, durationB) {
  const a0 = new Date(startA).getTime();
  const a1 = a0 + durationA * 60_000;
  const b0 = new Date(startB).getTime();
  const b1 = b0 + durationB * 60_000;
  return a0 < b1 && b0 < a1;
}

/** Valide la réponse d'un professeur. */
export function parseResponse(body = {}) {
  if (!["accept", "decline"].includes(body.action)) {
    return { error: "action doit valoir accept ou decline" };
  }
  const note = String(body.note ?? "").trim();
  if (note.length > 200) return { error: "La note ne peut pas dépasser 200 caractères" };
  return { data: { action: body.action, note } };
}

/** Rendez-vous renvoyé par l'API (noms des deux personnes, jamais d'email). */
export function toAppointmentView(appointment, now = new Date()) {
  const student = appointment.student;
  const teacher = appointment.teacher;
  return {
    id: String(appointment._id),
    instrument: appointment.instrument,
    start: new Date(appointment.start).toISOString(),
    durationMin: appointment.durationMin,
    message: appointment.message ?? "",
    status: appointment.status,
    teacherNote: appointment.teacherNote ?? "",
    past: new Date(appointment.start).getTime() < now.getTime(),
    studentId: String(student?._id ?? student),
    studentName: student?.name ?? "Inconnu",
    teacherId: String(teacher?._id ?? teacher),
    teacherName: teacher?.name ?? "Inconnu",
    createdAt: appointment.createdAt,
  };
}

export function registerAppointmentRoutes(app, auth) {
  /** Un élève demande un rendez-vous à un professeur. */
  app.post("/api/appointments", auth, async (req, res, next) => {
    try {
      const parsed = parseAppointmentRequest(req.body);
      if (parsed.error) return res.status(400).json({ message: parsed.error });
      const { teacherId, instrument, start, durationMin, message } = parsed.data;

      if (teacherId === String(req.auth.sub)) {
        return res.status(400).json({ message: "Vous ne pouvez pas réserver un cours avec vous-même" });
      }
      const teacher = await User.findById(teacherId).select("name").lean();
      if (!teacher) return res.status(404).json({ message: "Professeur inconnu" });

      // Seuls les amis peuvent demander un cours (vérifié côté serveur).
      const friends = await Friendship.exists({
        status: "accepted",
        $or: [
          { requester: req.auth.sub, recipient: teacherId },
          { requester: teacherId, recipient: req.auth.sub },
        ],
      });
      if (!friends) {
        return res.status(403).json({ message: "Vous devez être amis pour demander un cours" });
      }

      const pending = await Appointment.countDocuments({
        student: req.auth.sub,
        teacher: teacherId,
        status: "pending",
      });
      if (pending >= MAX_PENDING_PER_TEACHER) {
        return res.status(409).json({
          message: "Vous avez déjà plusieurs demandes en attente auprès de ce professeur",
        });
      }
      const duplicate = await Appointment.exists({
        student: req.auth.sub,
        teacher: teacherId,
        start,
        status: { $in: ["pending", "accepted"] },
      });
      if (duplicate) {
        return res.status(409).json({ message: "Vous avez déjà demandé ce créneau" });
      }

      const created = await Appointment.create({
        student: req.auth.sub,
        teacher: teacherId,
        instrument,
        start,
        durationMin,
        message,
      });
      console.log(`[appointments] Demande ${created.id} : ${req.auth.sub} -> ${teacherId}`);
      const me = await User.findById(req.auth.sub).select("name").lean();
      res.status(201).json(
        toAppointmentView({ ...created.toObject(), student: me, teacher: { _id: teacherId, name: teacher.name } }),
      );
    } catch (error) {
      console.error("[appointments] Erreur de création", error);
      next(error);
    }
  });

  /** Mes rendez-vous : ceux que je donne (professeur) et ceux que j'ai demandés (élève). */
  app.get("/api/appointments", auth, async (req, res, next) => {
    try {
      const me = req.auth.sub;
      const [asTeacher, asStudent] = await Promise.all([
        Appointment.find({ teacher: me }).sort({ start: 1 }).limit(100).populate("student", "name").populate("teacher", "name").lean(),
        Appointment.find({ student: me }).sort({ start: 1 }).limit(100).populate("student", "name").populate("teacher", "name").lean(),
      ]);
      const now = new Date();
      const teaching = asTeacher.map((a) => toAppointmentView(a, now));
      res.json({
        asTeacher: teaching,
        asStudent: asStudent.map((a) => toAppointmentView(a, now)),
        pendingCount: teaching.filter((a) => a.status === "pending" && !a.past).length,
      });
    } catch (error) {
      console.error("[appointments] Erreur de lecture", error);
      next(error);
    }
  });

  /** Le professeur accepte ou refuse une demande en attente. */
  app.post("/api/appointments/:id/respond", auth, async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ message: "Identifiant invalide" });
      }
      const parsed = parseResponse(req.body);
      if (parsed.error) return res.status(400).json({ message: parsed.error });

      const appointment = await Appointment.findOne({ _id: req.params.id, teacher: req.auth.sub });
      if (!appointment) return res.status(404).json({ message: "Rendez-vous inconnu" });
      if (appointment.status !== "pending") {
        return res.status(409).json({ message: "Cette demande a déjà été traitée" });
      }
      if (appointment.start.getTime() < Date.now()) {
        return res.status(409).json({ message: "Cette date est déjà passée" });
      }

      if (parsed.data.action === "accept") {
        const others = await Appointment.find({
          teacher: req.auth.sub,
          status: "accepted",
          _id: { $ne: appointment._id },
        })
          .select("start durationMin")
          .lean();
        if (others.some((o) => overlaps(o.start, o.durationMin, appointment.start, appointment.durationMin))) {
          return res.status(409).json({ message: "Vous avez déjà un rendez-vous accepté à cette heure" });
        }
      }

      appointment.status = parsed.data.action === "accept" ? "accepted" : "declined";
      appointment.teacherNote = parsed.data.note;
      await appointment.save();

      const full = await Appointment.findById(appointment._id).populate("student", "name").populate("teacher", "name").lean();
      res.json(toAppointmentView(full));
    } catch (error) {
      console.error("[appointments] Erreur de réponse", error);
      next(error);
    }
  });

  /** L'élève ou le professeur annule un rendez-vous à venir. */
  app.post("/api/appointments/:id/cancel", auth, async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ message: "Identifiant invalide" });
      }
      const appointment = await Appointment.findOne({
        _id: req.params.id,
        $or: [{ student: req.auth.sub }, { teacher: req.auth.sub }],
      });
      if (!appointment) return res.status(404).json({ message: "Rendez-vous inconnu" });
      if (!["pending", "accepted"].includes(appointment.status)) {
        return res.status(409).json({ message: "Ce rendez-vous ne peut plus être annulé" });
      }
      if (appointment.start.getTime() < Date.now()) {
        return res.status(409).json({ message: "Ce rendez-vous est déjà passé" });
      }
      appointment.status = "cancelled";
      await appointment.save();

      const full = await Appointment.findById(appointment._id).populate("student", "name").populate("teacher", "name").lean();
      res.json(toAppointmentView(full));
    } catch (error) {
      console.error("[appointments] Erreur d'annulation", error);
      next(error);
    }
  });
}
