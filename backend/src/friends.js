import { Appointment } from "./models/Appointment.js";
import mongoose from "mongoose";
import { User } from "./models/User.js";
import { Track } from "./models/Track.js";
import { Friendship } from "./models/Friendship.js";

/** Échappe une saisie utilisateur avant de l'utiliser dans une RegExp. */
function escapeRegex(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Relation entre l'utilisateur `meId` et `otherId`, vue depuis `meId`.
 * Retourne "friends", "sent" (invitation envoyée), "received" (invitation
 * reçue) ou "none". `friendships` est la liste des amitiés qui concernent me.
 */
export function relationFor(friendships, meId, otherId) {
  const me = String(meId);
  const other = String(otherId);
  for (const f of friendships) {
    const a = String(f.requester?._id ?? f.requester);
    const b = String(f.recipient?._id ?? f.recipient);
    const isPair = (a === me && b === other) || (a === other && b === me);
    if (!isPair) continue;
    if (f.status === "accepted") return "friends";
    return a === me ? "sent" : "received";
  }
  return "none";
}

/**
 * Valide la liste d'identifiants du partage : tableau d'ids MongoDB valides,
 * sans doublon, tous présents dans `friendIds`. Retourne { ids } ou { error }.
 */
export function parseShareIds(value, friendIds) {
  if (!Array.isArray(value)) return { error: "userIds doit être un tableau" };
  const unique = [...new Set(value.map(String))];
  if (!unique.every((id) => mongoose.isValidObjectId(id))) {
    return { error: "Identifiant d'utilisateur invalide" };
  }
  const allowed = new Set(friendIds.map(String));
  if (!unique.every((id) => allowed.has(id))) {
    return { error: "Vous ne pouvez partager qu'avec vos amis" };
  }
  return { ids: unique };
}

/**
 * Construit la liste des notifications d'activité à partir des pistes
 * publiques des amis et des pistes partagées avec moi. Une piste présente
 * dans les deux listes compte une seule fois, comme « partagée ». Résultat
 * trié du plus récent au plus ancien et limité à `limit` éléments.
 */
export function buildNotificationEvents({ publicTracks = [], sharedTracks = [] }, limit = 20) {
  const byId = new Map();

  for (const t of publicTracks) {
    byId.set(String(t._id), {
      type: "public",
      trackId: String(t._id),
      title: t.title,
      ownerName: t.ownerId?.name ?? "Inconnu",
      at: new Date(t.createdAt).toISOString(),
    });
  }
  for (const t of sharedTracks) {
    byId.set(String(t._id), {
      type: "shared",
      kind: t.kind === "recording" ? "recording" : "track",
      trackId: String(t._id),
      title: t.title,
      ownerName: t.ownerId?.name ?? "Inconnu",
      at: new Date(t.sharedAt ?? t.createdAt).toISOString(),
    });
  }

  return [...byId.values()]
    .sort((a, b) => new Date(b.at) - new Date(a.at))
    .slice(0, limit);
}

/** Identifiants des amis acceptés de `meId`. */
async function friendIdsOf(meId) {
  const accepted = await Friendship.find({
    status: "accepted",
    $or: [{ requester: meId }, { recipient: meId }],
  }).lean();
  return accepted.map((f) =>
    String(f.requester) === String(meId) ? String(f.recipient) : String(f.requester),
  );
}

/** Convertit une piste (lean + populate) en objet sûr pour l'API. */
function publicTrack(track, meId) {
  const sharedWithMe = (track.sharedWith || []).some((id) => String(id) === String(meId));
  return {
    ...track,
    id: String(track._id),
    _id: undefined,
    sharedWith: undefined,
    ownerId: String(track.ownerId?._id ?? track.ownerId),
    ownerName: track.ownerId?.name ?? "Inconnu",
    sharedWithMe,
  };
}

/** Enregistre toutes les routes « amis » et « partage » sur l'application. */
export function registerFriendRoutes(app, auth) {
  /** Recherche d'utilisateurs par nom pour les inviter (jamais d'email exposé). */
  app.get("/api/users/search", auth, async (req, res, next) => {
    try {
      const q = String(req.query.q || "").trim();
      if (q.length < 2) {
        return res.status(400).json({ message: "Saisissez au moins 2 caractères" });
      }

      const users = await User.find({
        _id: { $ne: req.auth.sub },
        name: { $regex: escapeRegex(q), $options: "i" },
      })
        .select("name")
        .limit(10)
        .lean();

      const friendships = await Friendship.find({
        $or: [{ requester: req.auth.sub }, { recipient: req.auth.sub }],
      }).lean();

      res.json(
        users.map((u) => ({
          id: String(u._id),
          name: u.name,
          relation: relationFor(friendships, req.auth.sub, u._id),
        })),
      );
    } catch (error) {
      console.error("[friends] Erreur de recherche d'utilisateurs", error);
      next(error);
    }
  });

  /** Amis, invitations reçues et invitations envoyées. */
  app.get("/api/friends", auth, async (req, res, next) => {
    try {
      const me = req.auth.sub;
      const all = await Friendship.find({ $or: [{ requester: me }, { recipient: me }] })
        .populate("requester", "name")
        .populate("recipient", "name")
        .sort({ createdAt: -1 })
        .lean();

      const friends = [];
      const incoming = [];
      const outgoing = [];

      for (const f of all) {
        if (!f.requester || !f.recipient) continue; // compte supprimé
        const iAmRequester = String(f.requester._id) === String(me);
        const other = iAmRequester ? f.recipient : f.requester;
        const item = {
          friendshipId: String(f._id),
          id: String(other._id),
          name: other.name,
          createdAt: f.createdAt,
        };
        if (f.status === "accepted") friends.push(item);
        else if (iAmRequester) outgoing.push(item);
        else incoming.push(item);
      }

      res.json({ friends, incoming, outgoing });
    } catch (error) {
      console.error("[friends] Erreur de lecture des amis", error);
      next(error);
    }
  });

  /** Envoie une invitation (ou accepte directement si l'autre nous avait invité). */
  app.post("/api/friends/requests", auth, async (req, res, next) => {
    try {
      const me = req.auth.sub;
      const other = req.body?.userId;

      if (!mongoose.isValidObjectId(other)) {
        return res.status(400).json({ message: "userId invalide" });
      }
      if (String(other) === String(me)) {
        return res.status(400).json({ message: "Vous ne pouvez pas vous inviter vous-même" });
      }
      if (!(await User.exists({ _id: other }))) {
        return res.status(404).json({ message: "Utilisateur inconnu" });
      }

      const existing = await Friendship.findOne({
        $or: [
          { requester: me, recipient: other },
          { requester: other, recipient: me },
        ],
      });

      if (existing) {
        if (existing.status === "accepted") {
          return res.status(409).json({ message: "Vous êtes déjà amis" });
        }
        if (String(existing.requester) === String(me)) {
          return res.status(409).json({ message: "Invitation déjà envoyée" });
        }
        // L'autre personne nous avait déjà invité : on accepte directement.
        existing.status = "accepted";
        await existing.save();
        return res.json({ friendshipId: existing.id, status: "accepted" });
      }

      const friendship = await Friendship.create({ requester: me, recipient: other });
      console.log(`[friends] Invitation ${friendship.id} : ${me} -> ${other}`);
      res.status(201).json({ friendshipId: friendship.id, status: "pending" });
    } catch (error) {
      if (error?.code === 11000) {
        return res.status(409).json({ message: "Invitation déjà envoyée" });
      }
      console.error("[friends] Erreur d'invitation", error);
      next(error);
    }
  });

  /** Accepte une invitation reçue (seul le destinataire peut le faire). */
  app.post("/api/friends/requests/:id/accept", auth, async (req, res, next) => {
    try {
      const friendship = await Friendship.findOneAndUpdate(
        { _id: req.params.id, recipient: req.auth.sub, status: "pending" },
        { $set: { status: "accepted" } },
        { new: true },
      );
      if (!friendship) return res.status(404).json({ message: "Invitation inconnue" });

      console.log(`[friends] Invitation acceptée : ${friendship.id}`);
      res.json({ friendshipId: friendship.id, status: "accepted" });
    } catch (error) {
      console.error("[friends] Erreur d'acceptation", error);
      next(error);
    }
  });

  /**
   * Refuse une invitation, annule une invitation envoyée ou retire un ami.
   * Retirer un ami arrête aussi tous les partages entre les deux personnes.
   */
  app.delete("/api/friends/:id", auth, async (req, res, next) => {
    try {
      const me = req.auth.sub;
      const friendship = await Friendship.findOneAndDelete({
        _id: req.params.id,
        $or: [{ requester: me }, { recipient: me }],
      });
      if (!friendship) return res.status(404).json({ message: "Relation inconnue" });

      if (friendship.status === "accepted") {
        const other =
          String(friendship.requester) === String(me) ? friendship.recipient : friendship.requester;
        await Promise.all([
          Track.updateMany({ ownerId: me, sharedWith: other }, { $pull: { sharedWith: other } }),
          Track.updateMany({ ownerId: other, sharedWith: me }, { $pull: { sharedWith: me } }),
        ]);
      }

      console.log(`[friends] Relation supprimée : ${friendship.id}`);
      res.status(204).end();
    } catch (error) {
      console.error("[friends] Erreur de suppression", error);
      next(error);
    }
  });

  /** Remplace la liste des amis avec qui une piste est partagée (propriétaire seul). */
  app.put("/api/tracks/:id/shares", auth, async (req, res, next) => {
    try {
      const parsed = parseShareIds(req.body?.userIds, await friendIdsOf(req.auth.sub));
      if (parsed.error) return res.status(400).json({ message: parsed.error });

      const current = await Track.findOne({
        _id: req.params.id,
        ownerId: req.auth.sub,
      }).select("sharedWith");
      if (!current) return res.status(404).json({ message: "Piste inconnue" });

      // sharedAt n'est mis à jour que si un NOUVEL ami est ajouté : retirer un
      // ami ne doit notifier personne.
      const before = new Set(current.sharedWith.map(String));
      const hasNewFriend = parsed.ids.some((id) => !before.has(id));
      const changes = { sharedWith: parsed.ids };
      if (hasNewFriend) changes.sharedAt = new Date();

      const track = await Track.findByIdAndUpdate(current._id, { $set: changes }, { new: true });

      console.log(`[friends] Partage mis à jour : ${track.id} (${parsed.ids.length} ami(s))`);
      res.json(track.toPublic());
    } catch (error) {
      console.error("[friends] Erreur de partage", error);
      next(error);
    }
  });

  /** Pistes que d'autres utilisateurs ont partagées avec moi. */
  app.get("/api/tracks/shared", auth, async (req, res, next) => {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(20, Math.max(1, Number(req.query.limit) || 6));
      // Les enregistrements partagés ont leur propre page (« Mes enregistrements »).
      const filter = { sharedWith: req.auth.sub, kind: { $ne: "recording" } };

      const [items, total] = await Promise.all([
        Track.find(filter)
          .sort({ createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .select("-storedName")
          .populate("ownerId", "name")
          .lean(),
        Track.countDocuments(filter),
      ]);

      res.json({
        items: items.map((t) => publicTrack(t, req.auth.sub)),
        page,
        limit,
        total,
        pages: Math.max(1, Math.ceil(total / limit)),
      });
    } catch (error) {
      console.error("[friends] Erreur des pistes partagées", error);
      next(error);
    }
  });

  /** Activité des amis : leurs dernières pistes publiques ou partagées avec moi. */
  app.get("/api/friends/activity", auth, async (req, res, next) => {
    try {
      const friendIds = await friendIdsOf(req.auth.sub);
      if (friendIds.length === 0) return res.json({ items: [] });

      const items = await Track.find({
        ownerId: { $in: friendIds },
        kind: { $ne: "recording" },
        $or: [{ visibility: "public" }, { sharedWith: req.auth.sub }],
      })
        .sort({ createdAt: -1 })
        .limit(10)
        .select("-storedName")
        .populate("ownerId", "name")
        .lean();

      res.json({ items: items.map((t) => publicTrack(t, req.auth.sub)) });
    } catch (error) {
      console.error("[friends] Erreur d'activité", error);
      next(error);
    }
  });

  /**
   * Notifications : invitations reçues en attente + activité récente des amis
   * (pistes publiques déposées, pistes partagées avec moi). Le « lu / non lu »
   * est géré côté navigateur à partir des dates renvoyées ici.
   */
  app.get("/api/notifications", auth, async (req, res, next) => {
    try {
      const me = req.auth.sub;
      const friendIds = await friendIdsOf(me);

      const invitations = (
        await Friendship.find({ recipient: me, status: "pending" })
          .populate("requester", "name")
          .sort({ createdAt: -1 })
          .lean()
      )
        .filter((f) => f.requester)
        .map((f) => ({
          friendshipId: String(f._id),
          userId: String(f.requester._id),
          name: f.requester.name,
          at: new Date(f.createdAt).toISOString(),
        }));

      let events = [];
      if (friendIds.length > 0) {
        const [publicTracks, sharedTracks] = await Promise.all([
          Track.find({ ownerId: { $in: friendIds }, visibility: "public", kind: { $ne: "recording" } })
            .sort({ createdAt: -1 })
            .limit(20)
            .select("title ownerId createdAt")
            .populate("ownerId", "name")
            .lean(),
          Track.find({ sharedWith: me, ownerId: { $in: friendIds } })
            .sort({ sharedAt: -1, createdAt: -1 })
            .limit(20)
            .select("title ownerId createdAt sharedAt kind")
            .populate("ownerId", "name")
            .lean(),
        ]);
        events = buildNotificationEvents({ publicTracks, sharedTracks });
      }

      const pendingAppointments = await Appointment.countDocuments({
        teacher: me,
        status: "pending",
        start: { $gte: new Date() },
      });

      res.json({ invitations, events, pendingAppointments });
    } catch (error) {
      console.error("[friends] Erreur des notifications", error);
      next(error);
    }
  });
}
