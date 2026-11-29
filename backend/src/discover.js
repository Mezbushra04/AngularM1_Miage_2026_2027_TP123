import mongoose from "mongoose";
import { Track } from "./models/Track.js";
import { User } from "./models/User.js";
import { Friendship } from "./models/Friendship.js";
import { relationFor } from "./friends.js";

export const SORTS = ["recent", "trending"];

/** Tri Mongo demandé par la page Découvrir ; une valeur inconnue donne « récents ». */
export function sortSpecFor(sort) {
  if (sort === "trending") return { likeCount: -1, plays: -1, createdAt: -1 };
  return { createdAt: -1 };
}

/** Piste publique pour la grille : likes et écoutes, sans exposer qui a aimé. */
export function toDiscoverTrack(track, meId) {
  const { likes, storedName, sharedWith, _id, ...rest } = track;
  return {
    ...rest,
    id: String(_id),
    ownerId: String(track.ownerId?._id ?? track.ownerId),
    ownerName: track.ownerId?.name ?? "Inconnu",
    likeCount: track.likeCount ?? 0,
    plays: track.plays ?? 0,
    liked: (likes ?? []).some((id) => String(id) === String(meId)),
  };
}

function escapeRegex(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Carte d'un musicien : jamais d'email ; la bio est raccourcie. */
export function toMusicianCard(user, relation) {
  return {
    id: String(user._id),
    name: user.name,
    bio: (user.bio ?? "").slice(0, 120),
    avatar: user.avatar ?? "",
    relation,
  };
}

const PUBLIC_TRACK = { visibility: "public", kind: { $ne: "recording" } };

export function registerDiscoverRoutes(app, auth) {
  /** Aimer / ne plus aimer une piste publique (un seul like par personne). */
  app.post("/api/tracks/:id/like", auth, async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ message: "Identifiant invalide" });
      }
      const me = req.auth.sub;
      const already = await Track.exists({ _id: req.params.id, ...PUBLIC_TRACK, likes: me });
      const update = already
        ? { $pull: { likes: me }, $inc: { likeCount: -1 } }
        : { $addToSet: { likes: me }, $inc: { likeCount: 1 } };
      const track = await Track.findOneAndUpdate(
        { _id: req.params.id, ...PUBLIC_TRACK, likes: already ? me : { $ne: me } },
        update,
        { new: true },
      )
        .select("likeCount")
        .lean();
      if (!track) return res.status(404).json({ message: "Piste publique introuvable" });
      res.json({ liked: !already, likeCount: Math.max(0, track.likeCount) });
    } catch (error) {
      console.error("[discover] Erreur de like", error);
      next(error);
    }
  });

  /** Compte une écoute d'une piste publique (pas celles de son propre auteur). */
  app.post("/api/tracks/:id/play", auth, async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ message: "Identifiant invalide" });
      }
      const track = await Track.findOneAndUpdate(
        { _id: req.params.id, ...PUBLIC_TRACK, ownerId: { $ne: req.auth.sub } },
        { $inc: { plays: 1 } },
        { new: true },
      )
        .select("plays")
        .lean();
      res.json({ plays: track?.plays ?? null });
    } catch (error) {
      console.error("[discover] Erreur de comptage d'écoute", error);
      next(error);
    }
  });

  /** Musiciens à découvrir : les plus récents, ou recherche par nom. */
  app.get("/api/musicians", auth, async (req, res, next) => {
    try {
      const me = req.auth.sub;
      const q = String(req.query.q ?? "").trim().slice(0, 40);
      const filter = { _id: { $ne: me } };
      if (q) filter.name = { $regex: escapeRegex(q), $options: "i" };

      const users = await User.find(filter)
        .select("name bio avatar createdAt")
        .sort(q ? { name: 1 } : { createdAt: -1 })
        .limit(18)
        .lean();
      // select("+avatar") ne se combine pas avec lean/select ci-dessus : on lit l'avatar à part.
      const withAvatar = await User.find({ _id: { $in: users.map((u) => u._id) } })
        .select("+avatar")
        .lean();
      const avatars = new Map(withAvatar.map((u) => [String(u._id), u.avatar ?? ""]));

      const friendships = await Friendship.find({ $or: [{ requester: me }, { recipient: me }] }).lean();
      res.json({
        items: users.map((u) =>
          toMusicianCard({ ...u, avatar: avatars.get(String(u._id)) }, relationFor(friendships, me, u._id)),
        ),
      });
    } catch (error) {
      console.error("[discover] Erreur de lecture des musiciens", error);
      next(error);
    }
  });
}
