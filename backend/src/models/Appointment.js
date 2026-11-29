import mongoose from "mongoose";

/**
 * Demande de rendez-vous pour un cours : un élève propose un créneau à un professeur,
 * qui l'accepte ou le refuse. Pas de paiement ni de calendrier : c'est une prise de contact.
 */
const schema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    instrument: { type: String, enum: ["piano", "guitar", "drums"], required: true },
    start: { type: Date, required: true },
    durationMin: { type: Number, enum: [30, 45, 60, 90], required: true },
    message: { type: String, trim: true, maxlength: 300, default: "" },
    status: {
      type: String,
      enum: ["pending", "accepted", "declined", "cancelled"],
      default: "pending",
    },
    // Réponse facultative du professeur (« Plutôt à 15 h ? »).
    teacherNote: { type: String, trim: true, maxlength: 200, default: "" },
  },
  { timestamps: true },
);

schema.index({ teacher: 1, start: 1 });
schema.index({ student: 1, start: 1 });

export const Appointment = mongoose.model("Appointment", schema);
