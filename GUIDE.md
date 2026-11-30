# BUD Central Park : guide de mise en ligne

Ce dossier contient le site complet. On le met en ligne gratuitement sur **GitHub Pages**. La première fois prend environ 30 minutes ; ensuite, chaque mise à jour prend 2 minutes.

## Ce que contient le dossier

| Élément | Rôle | Qui le modifie |
|---|---|---|
| `index.html` | Le menu BUD Central Park | Claude (nouvelles versions) |
| `lib/` | Le fonctionnement commun (stockage, sauvegardes, mises à jour) | Claude |
| `icons/`, `manifest.webmanifest`, `sw.js` | L'installation sur téléphone et le fonctionnement hors réseau | Claude |
| `tournoi/` | Le tournoi interne SCBS | Claude |
| `carnet/` | Le carnet de statistiques | Claude |
| `data/club.json` | **Données publiées** : présentation, infos du club | Toi, depuis le mode admin |
| `data/tournoi.json` | **Données publiées** : le tournoi | Toi, depuis le mode admin |
| `data/carnet.json` | **Données publiées** : les stats du club | Toi, depuis le mode admin |
| `GUIDE.md` | Ce guide | – |


---

## 1. Première mise en ligne (une seule fois)

### a) Créer un compte GitHub
1. Va sur **github.com**, puis **Sign up**.
2. Choisis un nom d'utilisateur. Il apparaîtra dans l'adresse du site, par exemple `bud-discgolf` donnera `bud-discgolf.github.io`.
3. Confirme ton e-mail. L'offre gratuite suffit.

### b) Créer le dépôt (le « dossier en ligne » du site)
1. En haut à droite, clique sur **+**, puis **New repository**.
2. Dans **Repository name**, saisis `bud-central-park`.
3. Choisis **Public** (obligatoire pour GitHub Pages gratuit).
4. Coche **Add a README file**.
5. Clique sur **Create repository**.

### c) Déposer les fichiers
1. Dans le dépôt, clique sur **Add file**, puis **Upload files**.
2. Sur ton ordinateur, ouvre le dossier `bud-central-park` décompressé et **sélectionne tout son contenu** : `index.html`, `sw.js`, `manifest.webmanifest`, `GUIDE.md` et les dossiers `lib`, `icons`, `data`.
3. **Glisse le tout** dans la page GitHub. Les dossiers sont conservés avec Chrome, Edge ou Firefox.
4. Clique sur **Commit changes** en bas de la page.

> Il faut glisser le **contenu** du dossier, pas le dossier lui-même : `index.html` doit être à la racine du dépôt.

### d) Activer le site
1. Dans le dépôt, va dans **Settings**, puis **Pages** (menu de gauche).
2. Dans **Source**, choisis **Deploy from a branch**.
3. Dans **Branch**, choisis **main** et **/ (root)**, puis **Save**.
4. Attends 1 à 2 minutes et recharge la page. L'adresse du site s'affiche :
   `https://TON-NOM.github.io/bud-central-park/`

**Cette adresse ne doit plus jamais changer.** Les données de chaque téléphone y sont attachées. Ne renomme donc ni le dépôt ni ton compte.

### e) Tester
1. Ouvre l'adresse sur ton téléphone.
2. Installe l'app :
   - sur **iPhone**, dans Safari : **Partager**, puis **Sur l'écran d'accueil** ;
   - sur **Android**, dans Chrome : menu **⋮**, puis **Installer l'application**.
3. Ouvre **Mes données**, puis **Organisation du club**, et coche **Mode admin**. Fais-le seulement sur tes appareils à toi.

---

## 2. Publier les infos du club

1. Dans l'app, en mode admin, modifie la présentation ou ajoute des infos. Elles ne sont visibles que par toi tant que tu n'as pas publié.
2. Dans le cadre **Publication des infos**, clique sur **Télécharger club.json**.
3. Sur GitHub, ouvre le dossier **data**, puis **Add file** et **Upload files**. Glisse le `club.json` téléchargé, puis **Commit changes**. L'ancien fichier est remplacé.
4. Après 1 à 2 minutes, tout le monde voit les nouvelles infos. Dans ton app, le cadre affiche « À jour ».

> Sur téléphone, c'est faisable aussi, mais c'est plus confortable depuis un ordinateur.

Raccourci pour déposer un fichier dans `data/` : https://github.com/Glagleu/BUD-Central-Park/upload/main/data (le bouton « Ouvrir GitHub (dossier data) » de l'app y mène aussi).

Il n'y a **pas de bandeau** quand tu publies des données : les joueurs voient simplement les nouvelles infos à la prochaine ouverture de l'app. En mode admin, tu vois tes modifications avant même de les publier ; le cadre « Publication » te dit si c'est en ligne ou non.

## 2 bis. Publier le tournoi

C'est le même principe que pour les infos du club :
1. Ouvre le tournoi en mode admin et saisis normalement (scores, tours, joueurs).
2. Dans l'onglet **Gestion**, cadre **Publication pour les joueurs**, clique sur **Télécharger tournoi.json**.
3. Dépose ce fichier dans `data/` sur GitHub, puis **Commit changes**.

**Reprendre le tournoi en cours depuis la version Claude** (à faire une fois, de préférence sur ordinateur) :
1. Dans la version Claude du tournoi, va dans **Gestion**, puis **Copier les données**.
2. Dans BUD Central Park, en mode admin, ouvre le tournoi, puis **Gestion** et **Sauvegarde et reprise** : colle les données dans le cadre et clique sur **Remplacer les données**.
3. Publie (étapes 2 et 3 ci-dessus).

Si tu gères le tournoi sur deux appareils, publie depuis l'un avant de saisir sur l'autre. L'app signale si une version plus récente est en ligne et propose de la reprendre.

## 2 ter. Reprendre ton carnet depuis la version Claude

Fais-le sur chaque appareil où tu veux tes rondes, ou une seule fois puis passe par une sauvegarde :
1. Dans le carnet sur Claude, va dans **Réglages**, puis **Sauvegarde** et **Copier les données**.
2. Dans BUD Central Park, ouvre le **Carnet de statistiques**, puis **Réglages** et **Sauvegarde**. Colle dans le cadre du bas et touche **Restaurer**.

## 2 quater. Les stats du club

**Pour les joueurs**
- En haut du carnet, le sélecteur **Mon carnet | Club** change ce qu'on regarde. « Club » montre les rondes publiées, en lecture seule, avec les mêmes écrans (rondes, stats, évolution, duel).
- Pour partager ses rondes : **Réglages**, puis **Partager avec le club** et **Envoyer au club**. Sur téléphone, le menu Partager s'ouvre (WhatsApp, mail…) : on l'envoie à l'organisateur. On peut renvoyer quand on veut, il n'y a pas de doublon.

**Pour toi (mode admin), dans la vue Club, onglet Réglages**
1. **Intégrer un envoi…** : choisis le fichier reçu. L'app montre ce qui est nouveau et ce qui est déjà au club, demande l'accord des nouveaux joueurs, et te fait trancher les conflits (même ronde, même joueur, scores différents).
2. **Intégrer mes propres rondes** : la même chose avec ton carnet personnel, celui de cet appareil (avec les rondes de ta fille).
3. **Joueurs et accords** : qui est publié (« Publier »), qui ne l'est pas encore (« Pas encore »), qui ne le sera jamais (« Jamais »).
4. **Télécharger carnet.json**, puis dépose-le dans `data/` sur GitHub et **Commit changes**. Tout le monde voit les nouvelles stats à la prochaine ouverture.

La base du club est sur l'appareil où tu fais les intégrations. Elle fait partie de ta sauvegarde (**Mes données**). Si tu changes d'appareil, elle se recrée toute seule à partir de la version publiée.

## 3. Installer une nouvelle version de l'app (fichiers fournis par Claude)

1. Décompresse le nouveau dossier.
2. Sur GitHub, à la racine du dépôt, fais **Add file**, **Upload files**, et glisse les fichiers et dossiers fournis.
3. **Ne dépose jamais un fichier de `data/` qui existe déjà sur le site** : tu écraserais tes données publiées. Les paquets de Claude ne contiennent dans `data/` que des fichiers nouveaux, et chaque livraison le précise.
4. **Commit changes.**
5. Sur les téléphones, un bandeau propose **« Nouvelle version disponible, Mettre à jour »**. Les données de chacun sont conservées. Ce bandeau n'apparaît que pour les nouvelles versions de l'app, jamais pour une publication de données.

## 4. Les sauvegardes (pour tous les joueurs)

- **Mes données**, puis **Sauvegarder mes données**, crée un fichier. Sur téléphone, le menu Partager s'ouvre directement (mail, WhatsApp…).
- **Restaurer** ajoute le contenu d'une sauvegarde à ce qui est déjà sur l'appareil, sans rien écraser.
- L'app rappelle de faire une sauvegarde si la dernière date de plus d'un mois.

## Bon à savoir

- **Le site est public** : toute personne qui a l'adresse voit les données publiées. N'y mets ni numéro de téléphone ni adresse personnelle.
- **Les données des joueurs ne passent jamais par GitHub.** Seuls les fichiers que tu déposes dans `data/` y sont.
- En cas d'erreur sur GitHub, chaque dépôt garde l'historique : l'onglet **Commits** permet de revenir en arrière.
