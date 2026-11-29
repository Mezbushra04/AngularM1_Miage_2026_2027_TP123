import mongoose from "mongoose";
import { User } from "./models/User.js";
import { Track } from "./models/Track.js";
import { Friendship } from "./models/Friendship.js";

export const LESSON_INSTRUMENTS = ["piano", "guitar", "drums"];
/** Taille maximale d'une photo de profil (data URL) : le navigateur la réduit à ~200 px avant l'envoi. */
export const MAX_AVATAR_CHARS = 60_000;
const AVATAR_PATTERN = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;

/**
 * Nettoie une modification de profil (nom, bio, photo). Les champs absents sont ignorés (mise à jour partielle).
 * Retourne { data } ou { error }.
 */
export function parseProfileUpdate(body = {}) {
  const data = {};

  if (body.name !== undefined) {
    const name = String(body.name).trim();
    if (name.length < 2 || name.length > 40) {
      return { error: "Le nom doit faire entre 2 et 40 caractères" };
    }
    data.name = name;
  }

  if (body.bio !== undefined) {
    const bio = String(body.bio).trim();
    if (bio.length > 300) return { error: "La bio ne peut pas dépasser 300 caractères" };
    data.bio = bio;
  }

  if (body.avatar !== undefined) {
    if (body.avatar === "" || body.avatar === null) {
      data.avatar = "";
    } else {
      const avatar = String(body.avatar);
      if (avatar.length > MAX_AVATAR_CHARS) return { error: "La photo est trop lourde" };
      if (!AVATAR_PATTERN.test(avatar)) {
        return { error: "La photo doit être une image JPEG, PNG ou WebP" };
      }
      data.avatar = avatar;
    }
  }

  if (Object.keys(data).length === 0) return { error: "Aucune modification reçue" };
  return { data };
}

/**
 * Profil renvoyé par l'API. L'email n'est JAMAIS exposé aux autres : seul `self` le reçoit.
 * `stats` : { friends, publicTracks, recordings } ; `relation` : self | friend | none.
 */
export function toProfile(user, stats, relation) {
  const profile = {
    id: String(user._id ?? user.id),
    name: user.name,
    bio: user.bio ?? "",
    avatar: user.avatar ?? "",
    memberSince: user.createdAt,
    relation,
    stats: {
      friends: stats.friends ?? 0,
      publicTracks: stats.publicTracks ?? 0,
      // Les enregistrements sont privés : leur nombre n'est donné qu'à leur auteur.
      ...(relation === "self" ? { recordings: stats.recordings ?? 0 } : {}),
    },
  };
  if (relation === "self") profile.email = user.email;
  return profile;
}

async function loadStats(userId) {
  const [friends, publicTracks, recordings] = await Promise.all([
    Friendship.countDocuments({
      status: "accepted",
      $or: [{ requester: userId }, { recipient: userId }],
    }),
    Track.countDocuments({ ownerId: userId, visibility: "public", kind: { $ne: "recording" } }),
    Track.countDocuments({ ownerId: userId, kind: "recording" }),
  ]);
  return { friends, publicTracks, recordings };
}

async function relationBetween(meId, otherId) {
  if (String(meId) === String(otherId)) return "self";
  const friend = await Friendship.exists({
    status: "accepted",
    $or: [
      { requester: meId, recipient: otherId },
      { requester: otherId, recipient: meId },
    ],
  });
  return friend ? "friend" : "none";
}

/** Routes du profil et du profil public d'un autre utilisateur. */
export function registerProfileRoutes(app, auth) {
  /** Mon profil complet. */
  app.get("/api/profile", auth, async (req, res, next) => {
    try {
      const user = await User.findById(req.auth.sub).select("+avatar").lean();
      if (!user) return res.status(404).json({ message: "Utilisateur inconnu" });
      res.json(toProfile(user, await loadStats(user._id), "self"));
    } catch (error) {
      console.error("[profile] Erreur de lecture", error);
      next(error);
    }
  });

  /** Modifie mon nom, ma bio, ma photo et mes cours. */
  app.put("/api/profile", auth, async (req, res, next) => {
    try {
      const parsed = parseProfileUpdate(req.body);
      if (parsed.error) return res.status(400).json({ message: parsed.error });

      const user = await User.findByIdAndUpdate(
        req.auth.sub,
        { $set: parsed.data },
        { new: true, runValidators: true },
      )
        .select("+avatar")
        .lean();
      if (!user) return res.status(404).json({ message: "Utilisateur inconnu" });

      console.log(`[profile] Profil mis à jour : ${user._id}`);
      res.json(toProfile(user, await loadStats(user._id), "self"));
    } catch (error) {
      console.error("[profile] Erreur de mise à jour", error);
      next(error);
    }
  });

  /** Profil public de quelqu'un d'autre (sans email), pour consulter ses cours et réserver. */
  app.get("/api/users/:id/profile", auth, async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ message: "Identifiant invalide" });
      }
      const user = await User.findById(req.params.id).select("+avatar").lean();
      if (!user) return res.status(404).json({ message: "Utilisateur inconnu" });

      const relation = await relationBetween(req.auth.sub, user._id);
      res.json(toProfile(user, await loadStats(user._id), relation));
    } catch (error) {
      console.error("[profile] Erreur de lecture du profil public", error);
      next(error);
    }
  });
}
