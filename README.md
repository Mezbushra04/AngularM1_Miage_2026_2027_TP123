# Guitar Practice Cloud — Jam Room

Application web pour guitaristes et musiciens : déposer ses backing tracks (privés ou publics), les partager avec des amis, découvrir la scène publique, jouer à deux en temps réel, s'enregistrer et suivre des cours gratuits.

Ce dépôt contient `backend/` (Express, MongoDB) et `frontend-starter/` (Angular 22), ainsi que les sujets et documents des TP.

- Version `v1.0` : rendu TP1 à TP3.
- Version `v2.0` : mini-projet TP4 (voir ci-dessous).

## Prérequis

- Node.js 22 ou plus récent ;
- un compte MongoDB Atlas par binôme ;
- Git et un navigateur récent.
- Un IDE de qualité

Consulter [ATLAS_SETUP.md](ATLAS_SETUP.md) pour créer la base de données.

## Démarrer le backend

```bash
cd backend
cp .env.example .env
```

Renseigner dans `.env` l’URI MongoDB Atlas et le secret JWT. Ne jamais publier
ce fichier ni copier un secret dans le code Angular.

```bash
npm install
npm start
```

Le backend écoute normalement sur `http://localhost:3000`.

## Démarrer le frontend

Dans un autre terminal :

```bash
cd frontend-starter
npm install
npm start
```

Ouvrir `http://localhost:4200`. Le compte de démonstration est
`demo@example.com` / `Demo1234!`.

## Vidéo de démonstration

▶️ **Lien de la vidéo : https://youtu.be/hynmOIJgqDs**

## Points les plus originaux

- **Jam à deux en temps réel** : deux musiciens jouent ensemble (piano, batterie, guitare) dans le navigateur, avec un instrument synthétisé en Web Audio et des notes échangées par WebSocket ; la session peut être enregistrée (MediaRecorder) puis partagée.
- **Cours gratuits interactifs** : portée et clé de sol, clavier, cordes et frettes de guitare, kit de batterie avec grille rythmique, tous jouables directement dans la page.
- **Rendez-vous entre amis** : un ami réserve un cours (instrument, date, durée) et le musicien accepte ou refuse, avec détection des chevauchements ; la réservation est réservée aux amis côté serveur.
- **Découvrir comme un réseau social** : tendances, likes, compteur d'écoutes, pochettes colorées par style et annuaire de musiciens avec invitation.
- **Visualiseur audio** plein écran réagissant à la musique, et **design « ampli de scène »** entièrement réalisé en CSS (laiton brossé, voyants, égaliseurs animés), sans bibliothèque d'interface.
- **Confidentialité par conception** : pistes privées, partage choisi ami par ami, e-mail visible uniquement par son propriétaire.

## TP4 : fonctionnalités ajoutées

- **Profil** : photo, bio, nombre d'amis, pistes publiques ; page publique d'un musicien (`/profile/:id`).
- **Découvrir** : pistes publiques (recherche, style, tonalité, BPM, tendances, likes, écoutes) et musiciens (recherche, invitation).
- **Amis** : inviter, accepter, retirer, activité des amis, partage de pistes privées, notifications.
- **Jam** : salle à deux en temps réel (WebSocket), piano, batterie, guitare, visualiseur ; enregistrement des sessions (page « Mes enregistrements »).
- **Cours gratuits** : piano, guitare et batterie interactifs ; **rendez-vous** demandés par les amis et acceptés ou refusés depuis le profil.
- **Design** : thème « ampli de scène » (laiton, voyants, égaliseurs animés).

Tests : `cd backend && npm test` (74 tests) et `cd frontend-starter && npx ng test --watch=false` (327 tests). Le détail du travail, des choix techniques et des résultats est dans [REPORT.md](REPORT.md).

> Après un `git pull`, relancer `npm install` dans `backend/` (dépendance `ws` pour le jam).

## Documents de travail

- [SUJET_ETUDIANT_TP1.md](SUJET_ETUDIANT_TP1.md), [SUJET_ETUDIANT_TP2.md](SUJET_ETUDIANT_TP2.md) et [SUJET_ETUDIANT_TP3.md](SUJET_ETUDIANT_TP3.md) : missions des trois séances ;
- [API_CONTRACT.md](API_CONTRACT.md) : endpoints (TP1 à TP4), authentification et formats échangés ;
- [REPORT.md](REPORT.md) : rapport du TP4 ;
- [RAPPORT_IA_MODELE.md](RAPPORT_IA_MODELE.md) : modèle de compte rendu.
- [CONSEILS_POUR_UTIISER_ASSISTANT_AI.md](CONSEILS_POUR_UTIISER_ASSISTANT_AI.md) : utiliser correctement un assistant IA, quel que soit l’outil choisi.

Le backend contient également ses propres consignes pour les assistants :
[`backend/AGENTS.md`](backend/AGENTS.md), [`backend/CLAUDE.md`](backend/CLAUDE.md),
[`backend/GEMINI.md`](backend/GEMINI.md) et
[`backend/best-practices.md`](backend/best-practices.md). Elles couvrent
Node.js, Express, Mongoose, MongoDB, l’authentification, Multer, les uploads,
les logs et les tests.

Seuls deux petits fichiers audio de test (`song1.mp3`, `song2.mp3`) sont versionnés dans
`frontend-starter/fichiers-audio-de-test/` ; les autres fichiers de ce dossier sont ignorés par Git. Aucun fichier uploadé, dossier de
dépendances (`node_modules`), fichier `.env` ou identifiant local n’est inclus.
