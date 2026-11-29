import { WebSocketServer } from "ws";
import { Friendship } from "./models/Friendship.js";
import { User } from "./models/User.js";
import { JamHub } from "./jam.js";

/** Hub branché sur les vraies amitiés et les vrais noms (MongoDB). */
export function createJamHub() {
  return new JamHub({
    areFriends: async (a, b) =>
      Boolean(
        await Friendship.exists({
          status: "accepted",
          $or: [
            { requester: a, recipient: b },
            { requester: b, recipient: a },
          ],
        }),
      ),
    getName: async (id) => (await User.findById(id).select("name").lean())?.name ?? "Ami",
  });
}

/**
 * Ajoute le WebSocket `/api/jam` au serveur HTTP. Le navigateur ne peut pas
 * envoyer d'en-tête Authorization sur un WebSocket : le JWT passe donc dans
 * l'URL (`?token=`) et est vérifié avant d'accepter la connexion.
 * `verifyToken(token)` retourne l'id utilisateur ou lève une erreur.
 */
export function attachJam(server, { hub, verifyToken }) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2048 });

  server.on("upgrade", (request, socket, head) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    if (url.pathname !== "/api/jam") {
      socket.destroy();
      return;
    }

    let userId;
    try {
      userId = String(verifyToken(url.searchParams.get("token") ?? ""));
    } catch {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      const send = (message) => {
        if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message));
      };
      let alive = true;
      ws.on("pong", () => (alive = true));
      const heartbeat = setInterval(() => {
        if (!alive) return ws.terminate();
        alive = false;
        ws.ping();
      }, 30_000);

      hub.connect(userId, send);
      ws.on("message", (raw) => {
        let message;
        try {
          message = JSON.parse(raw.toString());
        } catch {
          return send({ type: "error", code: "bad-message", message: "JSON invalide" });
        }
        hub.handle(userId, message).catch((error) => {
          console.error("[jam] Erreur de traitement", error);
          send({ type: "error", code: "server", message: "Erreur du serveur" });
        });
      });
      ws.on("close", () => {
        clearInterval(heartbeat);
        hub.disconnect(userId, send);
      });
      ws.on("error", (error) => console.error("[jam] Erreur WebSocket", error));
    });
  });

  return wss;
}
