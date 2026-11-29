import { Track } from "./models/Track.js";

/**
 * Convertit un enregistrement (lean + populate) en objet sûr pour l'API.
 * `mine` dit si je suis l'auteur ; `sharedWithNames` ne sert qu'à l'auteur
 * (pour afficher « Partagé avec Léa »), jamais d'email ni de nom de fichier interne.
 */
export function toRecordingItem(track, meId) {
  const owner = track.ownerId?._id ?? track.ownerId;
  const mine = String(owner) === String(meId);
  return {
    id: String(track._id),
    title: track.title,
    mimeType: track.mimeType,
    size: track.size,
    durationSec: track.durationSec ?? null,
    createdAt: track.createdAt,
    ownerId: String(owner),
    ownerName: track.ownerId?.name ?? (mine ? "Moi" : "Inconnu"),
    mine,
    sharedWithNames: mine ? (track.sharedWith || []).map((u) => u?.name).filter(Boolean) : [],
  };
}

/** Routes de « Mes enregistrements ». L'écoute, la suppression et le partage réutilisent celles des pistes. */
export function registerRecordingRoutes(app, auth) {
  /** Mes enregistrements, et ceux que d'autres ont partagés avec moi. */
  app.get("/api/recordings", auth, async (req, res, next) => {
    try {
      const me = req.auth.sub;
      const [mine, shared] = await Promise.all([
        Track.find({ ownerId: me, kind: "recording" })
          .sort({ createdAt: -1 })
          .limit(100)
          .select("-storedName")
          .populate("ownerId", "name")
          .populate("sharedWith", "name")
          .lean(),
        Track.find({ sharedWith: me, kind: "recording" })
          .sort({ createdAt: -1 })
          .limit(100)
          .select("-storedName")
          .populate("ownerId", "name")
          .lean(),
      ]);

      res.json({
        mine: mine.map((t) => toRecordingItem(t, me)),
        shared: shared.map((t) => toRecordingItem(t, me)),
      });
    } catch (error) {
      console.error("[recordings] Erreur de lecture", error);
      next(error);
    }
  });
}
