# Contrat HTTP - TP1

Base : `/api`. Sauf inscription et connexion, envoyer `Authorization: Bearer <token>`.

Le contrat HTTP ne dépend pas du choix de persistance : le backend fourni utilise Mongoose et MongoDB. MongoDB conserve les utilisateurs et métadonnées ; les octets des fichiers audio restent sur le disque du serveur.

| Méthode | Route | Requête | Réponse principale |
|---|---|---|---|
| GET | `/health` | - | `{ "status": "ok" }` |
| POST | `/auth/register` | `{name,email,password}` | `201 {token,user}` |
| POST | `/auth/login` | `{email,password}` | `200 {token,user}` |
| GET | `/users/me` | JWT | `200 User` |
| PUT | `/users/me` | `{name}` + JWT | `200 User` |
| GET | `/tracks?page=1&limit=5` | JWT | `Page<Track>` |
| POST | `/tracks` | multipart : `audio`, `title` | `201 Track` |
| GET | `/tracks/:id/audio` | JWT | flux audio |
| DELETE | `/tracks/:id` | JWT | `204` (bonus) |

`Page<Track>` contient `items`, `page`, `limit`, `total` et `pages`. Formats acceptés : MP3, WAV, OGG et M4A, 25 Mo maximum.

Erreurs courantes : `400` validation, `401` authentification, `404` ressource, `409` email déjà utilisé.

---

# Contrat HTTP - TP4 (ajouts)

Toutes les routes ci-dessous exigent `Authorization: Bearer <token>`.

## Pistes publiques, likes, lectures

| Méthode | Route | Requête | Réponse principale |
|---|---|---|---|
| GET | `/tracks/public?q=&style=&key=&bpmMin=&bpmMax=&sort=recent\|popular\|trending&page=&limit=` | - | `Page<Track>` avec `likeCount`, `plays`, `liked` ; jamais `sharedWith`, `storedName` ni email |
| PATCH | `/tracks/:id` | `{visibility?, style?, bpm?, key?}` | `200 Track` (un enregistrement ne peut pas devenir public) |
| POST | `/tracks/:id/like` | - | `200 {liked, likeCount}` (bascule ; pistes publiques non-enregistrement uniquement) |
| POST | `/tracks/:id/play` | - | `200 {plays}` (non compté pour ses propres pistes) |
| GET | `/musicians?q=` | - | `200 Musician[]` (18 max : nom, avatar, bio, pistes publiques, relation `self\|friend\|none`) |

## Amis, partage, notifications

| Méthode | Route | Requête | Réponse principale |
|---|---|---|---|
| GET | `/users/search?q=` | - | `200 User[]` (nom + relation) |
| GET | `/friends` | - | `200 {friends, incoming, outgoing}` |
| POST | `/friends/requests` | `{userId}` | `201 {friendshipId, status:"pending"}` (`200 accepted` si l'autre avait déjà invité) |
| POST | `/friends/requests/:id/accept` | - | `200 {friendshipId, status:"accepted"}` |
| DELETE | `/friends/:id` | - | `204` (retire l'ami ou annule/refuse l'invitation) |
| PUT | `/tracks/:id/shares` | `{userIds: string[]}` | `200 Track` (partage de pistes privées avec des amis uniquement) |
| GET | `/tracks/shared?page=&limit=` | - | `200 Page<Track>` pistes privées partagées avec moi |
| GET | `/friends/activity` | - | `200 {items: Track[]}` pistes publiques récentes des amis |
| GET | `/notifications` | - | `200 {invitations, events, pendingAppointments}` |
| GET | `/recordings` | - | `200 {mine, shared}` enregistrements de jam |

## Profil

| Méthode | Route | Requête | Réponse principale |
|---|---|---|---|
| GET | `/profile` | - | `200 Profile` (email et nombre d'enregistrements visibles par soi uniquement) |
| PUT | `/profile` | `{name?, bio? (≤300), avatar? (data URL image)}` | `200 Profile` |
| GET | `/users/:id/profile` | - | `200 Profile` d'un autre utilisateur + `relation` |

## Rendez-vous (cours entre amis)

| Méthode | Route | Requête | Réponse principale |
|---|---|---|---|
| POST | `/appointments` | `{teacherId, instrument: piano\|guitar\|drums, start, durationMin: 30\|45\|60\|90, message?}` | `201 Appointment` ; `403` si pas amis |
| GET | `/appointments` | - | `200 {asTeacher, asStudent, pendingCount}` |
| POST | `/appointments/:id/respond` | `{action: accept\|decline, note?}` | `200 Appointment` ; `409` si chevauchement |
| POST | `/appointments/:id/cancel` | - | `200 Appointment` |

## Temps réel

WebSocket `/api/jam?token=<JWT>` : salle de jam à deux (messages de notes, présence). Les salles sont gardées en mémoire du serveur.

Erreurs supplémentaires : `403` action interdite (pas amis, piste d'un autre), `409` conflit (créneau déjà pris, invitation déjà envoyée).
