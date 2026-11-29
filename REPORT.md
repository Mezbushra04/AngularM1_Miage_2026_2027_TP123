# REPORT – TP4 « Guitar Practice Cloud / Jam Room »

Projet réalisé en monôme, avec l'assistant IA Claude (Anthropic) pour la conception, le code, les tests et la rédaction de ce rapport. Il s'appuie sur les TP1 à TP3 (version `v1.0`).

## 1. Ce que demandait le sujet
Un projet plus libre : gestion des utilisateurs, dépôt/téléchargement de fichiers publics ou privés, recherche publique et « récemment ajoutés », amis (inviter, accepter, retirer, activité, gestion du partage, recherche), discussion des fonctionnalités avec l'IA avant implémentation, tests unitaires pour chaque nouveauté, et ce rapport.

## 2. Travail réalisé

| Domaine | Fonctionnalités |
|---|---|
| Utilisateurs | Inscription, connexion JWT, déconnexion, profil (nom, bio ≤ 300 caractères, photo recadrée et réduite côté navigateur) |
| Pistes | Dépôt audio (MP3/WAV/OGG/M4A, 25 Mo), métadonnées (style, BPM, tonalité), visibilité privée/publique, écoute, suppression, recherche par titre |
| Découvrir | Onglet Pistes (filtres par style, tonalité, BPM ; tri récents/populaires/tendances ; likes ; compteur d'écoutes) et onglet Musiciens (recherche, invitation) |
| Amis | Invitation, acceptation, retrait, recherche d'utilisateurs, partage de pistes privées avec des amis choisis, activité récente des amis, notifications (cloche) |
| Jam | Salle de jam à deux en temps réel (WebSocket), piano/batterie/guitare via Web Audio, enregistrement (MediaRecorder) puis page « Mes enregistrements » avec partage |
| Cours | Cours gratuits interactifs (piano : portée, clé de sol, clavier ; guitare : cordes, frettes, accord ; batterie : kit et rythme rock) |
| Rendez-vous | Un ami réserve un cours (instrument, date, durée, message) ; le profil reçoit la demande et l'accepte ou la refuse (contrôle des chevauchements) |
| Design | Refonte complète « ampli de scène » : façade laiton, voyants, fond tolex, boutons ambre, pochettes colorées par style, égaliseurs animés (respect de `prefers-reduced-motion`) |

Les routes sont décrites dans `API_CONTRACT.md` (section TP4).

## 3. Choix techniques
- **Angular 22**, composants standalone, signaux (`signal`, `computed`, `effect`), `input()`/`output()`, formulaires réactifs, `HttpClient`, nouvelle syntaxe `@if/@for/@switch`.
- **Backend** Express + Mongoose + MongoDB Atlas ; JWT ; fichiers audio sur le disque du serveur, métadonnées en base.
- **Confidentialité** : les réponses publiques ne contiennent jamais l'email, la liste de partage ni le nom de stockage ; l'email n'est visible que par soi ; un enregistrement ne peut pas devenir public.
- **Règles métier testables** isolées dans des fonctions pures (`parseProfileUpdate`, `parseAppointmentRequest`, `overlaps`, `sortSpecFor`, `toDiscoverTrack`…), pour les tester sans base de données.
- **Rendez-vous réservés aux amis** : contrôle côté serveur (`403`), pas seulement côté interface.
- **Design** : variables CSS dans `styles.css`, police Archivo embarquée (aucune dépendance à Google Fonts au build), animations CSS pures.
- **Cours** : contenu pédagogique statique (`lesson-content.ts`), réutilisant les services audio existants.

## 4. Décisions prises avec l'IA avant implémentation
- Abandon d'une idée « donner des cours avec offres de professeurs » : sans intérêt pour l'usage ; remplacée par des rendez-vous demandés par les amis et gérés depuis le profil.
- Page Découvrir réinventée sur un modèle de réseau social (tendances, likes, musiciens) plutôt qu'une simple liste.
- Choix de ne pas gérer de paiement pour les cours.

## 5. Résultats des tests
- **Backend** : `npm test` → **74 tests, 74 réussis** (`node:test`).
- **Frontend** : `ng test --watch=false` → **327 tests, 37 fichiers, tous réussis** (Vitest, jsdom).
- **Build** : `ng build` réussi.
- Chaque nouveauté a ses tests : profil, rendez-vous, likes/écoutes/tendances, musiciens, cours, en-tête, pages.

## 6. Erreurs rencontrées et corrigées
- Un `<form (ngSubmit)>` sans directive de formulaire rechargeait la page (apparence de « déconnexion ») : formulaire supprimé/corrigé.
- `<base href>` manquant : page blanche au rechargement d'une URL profonde.
- Polices Google bloquant le build hors ligne : police embarquée.
- Bouton d'en-tête affichant « Connexion » même connecté : corrigé en fonction du jeton.
- Fichiers à supprimer à la main après suppression d'un composant (`teachers-page`).
- Un `calc()` avec `%` invalide empêchait l'animation de l'égaliseur : corrigé.

## 7. Limites connues
- Les salles de jam sont gardées en mémoire (perdues au redémarrage du serveur, un seul serveur).
- Le jeton JWT passe dans l'URL du WebSocket.
- Enregistrement via MediaRecorder : dépend du navigateur.
- Les routes qui lisent MongoDB n'ont pas de test automatisé contre une vraie base (seules les fonctions pures, la validation et les contrôles `401` le sont) ; elles ont été vérifiées manuellement.
- Le nom d'origine de fichiers à accents non latins peut s'afficher mal (encodage du nom envoyé).
- Pas de paiement, pas de visio pour les cours.

## 8. Usage de l'IA
L'IA a proposé les architectures, écrit le code et les tests, et corrigé les erreurs ; j'ai décidé des fonctionnalités, testé dans le navigateur avec plusieurs comptes et demandé les corrections. Les captures de preuve sont dans `RenduTD/TP4/`.
