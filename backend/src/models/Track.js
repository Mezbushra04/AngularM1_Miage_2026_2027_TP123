import mongoose from "mongoose";

/*
 * Ce schéma conserve les métadonnées d'une piste. Le fichier audio lui-même
 * reste sur le disque ; storedName contient le nom technique utilisé côté
 * serveur et n'est jamais exposé par toPublic().
 */
const schema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true },
    originalName: { type: String, required: true },
    storedName: { type: String, required: true, select: false },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true, min: 0 },
    // TP4 : une piste est privée par défaut ; seule une piste publique est
    // visible (et écoutable) par les autres utilisateurs.
    visibility: {
      type: String,
      enum: ["public", "private"],
      default: "private",
      index: true,
    },
    // TP4 : amis avec qui une piste PRIVÉE est partagée (écoute seulement).
    sharedWith: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    // TP4 : date du dernier ajout d'un ami au partage (sert aux notifications).
    sharedAt: { type: Date, default: null },
    // TP4 : métadonnées musicales utilisées par la recherche "Découvrir".
    style: { type: String, trim: true, maxlength: 40, default: "" },
    bpm: { type: Number, min: 20, max: 300, default: null },
    key: { type: String, trim: true, maxlength: 10, default: "" },
    // TP4 : « track » = morceau déposé, « recording » = enregistrement d'une
    // session de jeu (musique + instruments). Un enregistrement reste privé :
    // il n'apparaît que dans « Mes enregistrements », chez moi et chez mes invités.
    kind: { type: String, enum: ["track", "recording"], default: "track", index: true },
    durationSec: { type: Number, min: 0, default: null },
    // TP4 : page Découvrir. `likes` = utilisateurs qui aiment la piste (un like par personne),
    // `likeCount` en est une copie pour pouvoir trier sans tout recompter, `plays` = écoutes.
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    likeCount: { type: Number, min: 0, default: 0 },
    plays: { type: Number, min: 0, default: 0 },
  },
  { timestamps: true },
);

// Cet index accélère la liste des pistes d'un utilisateur triées par date.
schema.index({ ownerId: 1, createdAt: -1 });
// Cet index accélère la liste des pistes publiques les plus récentes.
schema.index({ visibility: 1, createdAt: -1 });
// Cet index accélère le classement « Tendances ».
schema.index({ visibility: 1, likeCount: -1, plays: -1 });
// Cet index accélère la liste des pistes partagées avec un utilisateur.
schema.index({ sharedWith: 1, createdAt: -1 });

/**
 * Convertit un document Mongoose en objet sûr pour le frontend.
 * L'identifiant MongoDB devient la propriété simple `id` attendue par Angular.
 */
schema.methods.toPublic = function () {
  console.debug(`[track-model] Préparation de la piste publique ${this.id}`);
  return {
    id: this.id,
    ownerId: String(this.ownerId),
    title: this.title,
    originalName: this.originalName,
    mimeType: this.mimeType,
    size: this.size,
    visibility: this.visibility,
    sharedWith: (this.sharedWith || []).map(String),
    style: this.style,
    bpm: this.bpm,
    key: this.key,
    kind: this.kind ?? "track",
    durationSec: this.durationSec ?? null,
    likeCount: this.likeCount ?? 0,
    plays: this.plays ?? 0,
    createdAt: this.createdAt,
  };
};

export const Track = mongoose.model("Track", schema);
