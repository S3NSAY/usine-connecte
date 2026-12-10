# Usine Connectée : supervision open source d'automates industriels

Application web **open source** pour surveiller en temps réel les variables d'automates industriels (température, pression, vitesse…) lues en **Modbus TCP**. Les valeurs sont historisées dans une base de données et peuvent être exportées en CSV.

Elle remplace un logiciel de supervision propriétaire : **pas de licence**, **déploiement en une commande** avec Docker, **paramétrable par les techniciens** depuis le navigateur.

> Projet « SI de l'Usine Connectée », hackathon PAUC > FISE, UniLaSalle (2026-2027).

![Tableau de bord](docs/captures/tableau-de-bord.png)

---

## Sommaire

1. [Fonctionnalités](#fonctionnalités)
2. [Architecture](#architecture)
3. [Technologies](#technologies)
4. [Installation et lancement](#installation-et-lancement)
5. [Accès depuis un autre ordinateur du réseau](#accès-depuis-un-autre-ordinateur-du-réseau)
6. [Prise en main](#prise-en-main)
7. [Le simulateur d'automate](#le-simulateur-dautomate)
8. [Brancher un vrai automate](#brancher-un-vrai-automate)
9. [API REST](#api-rest)
10. [Structure du projet](#structure-du-projet)
11. [Développement sans Docker](#développement-sans-docker)
12. [Dépannage](#dépannage)
13. [Organisation Git](#organisation-git)

---

## Fonctionnalités

| Page | Ce qu'elle permet |
|---|---|
| **Tableau de bord** | Une carte par variable : valeur en direct, graphique des dernières mesures, état de l'automate (en ligne / hors ligne), **alerte visuelle** quand un seuil est dépassé. Rafraîchissement automatique toutes les 2 s. |
| **Configuration** | Ajouter, modifier, mettre en pause ou supprimer une variable : nom, IP de l'automate, port, unit ID, registre, type de donnée, coefficient, unité, fréquence d'enregistrement, seuils d'alerte. Bouton **« Tester la lecture »** pour vérifier la communication avant d'enregistrer. |
| **Historique** | Graphique et statistiques (min, max, moyenne) d'une variable sur une période, **export CSV** d'une variable ou de toutes. |

Autres points :

- Les tâches de lecture **s'adaptent sans redémarrer le serveur** : une variable ajoutée ou modifiée est prise en compte immédiatement.
- **Gestion des pannes** : si un automate ne répond pas, la variable passe « hors ligne » et la lecture reprend automatiquement quand il revient.
- Types de données Modbus : entier 16 bits signé / non signé, réel 32 bits (ordres de mots ABCD et CDAB).
- Thème clair / sombre, affichage adapté au téléphone.
- **Fonctionne sans Internet** : Bootstrap, Bootstrap Icons et Chart.js sont inclus dans le projet (réseau industriel isolé).

<p>
  <img src="docs/captures/configuration.png" alt="Page de configuration" width="49%">
  <img src="docs/captures/historique.png" alt="Page historique" width="49%">
</p>

---

## Architecture

L'application est composée de **4 conteneurs Docker** sur un réseau privé `usine` :

```
                         Réseau local de l'usine
   ┌───────────────┐
   │  Navigateur   │  http://IP-DU-SERVEUR:8080
   │ (technicien)  │
   └───────┬───────┘
           │ HTTP
┌──────────▼────────────────────────── Docker (PC serveur) ───────────────────────────┐
│                                                                                     │
│  ┌──────────────────┐   /api/...   ┌────────────────────┐   SQL   ┌──────────────┐  │
│  │ frontend (Nginx) │ ───────────► │ backend (Node.js)  │ ──────► │ db (MariaDB) │  │
│  │ HTML/CSS/JS      │  proxy       │ Express + node-cron│         │ variables    │  │
│  │ Bootstrap, Chart │              │ + modbus-serial    │         │ mesures      │  │
│  └──────────────────┘              └─────────┬──────────┘         └──────────────┘  │
│                                              │ Modbus TCP (port 502)                │
│                                   ┌──────────▼──────────┐                           │
│                                   │ simulateur (Node.js)│                           │
│                                   │ automate de démo    │                           │
│                                   └─────────────────────┘                           │
└──────────────────────────────────────────────┬──────────────────────────────────────┘
                                               │ Modbus TCP (port 502)
                                      ┌────────▼────────┐
                                      │ Automates réels │  (ex : 192.168.1.10)
                                      └─────────────────┘
```

**Fonctionnement :**

1. Au démarrage, le **backend** lit dans la base la liste des variables actives et crée **une tâche node-cron par variable**, à la fréquence choisie.
2. À chaque exécution, la tâche interroge l'automate en **Modbus TCP**, applique le coefficient puis **enregistre la valeur horodatée** dans la table `mesures`.
3. Le **frontend** (pages statiques servies par Nginx) appelle l'**API REST** pour afficher les valeurs, gérer la configuration et exporter l'historique. Nginx transmet les appels `/api/...` au backend : le navigateur ne communique qu'avec Nginx.
4. Quand on modifie la configuration, l'API recrée ou arrête la tâche de la variable concernée, **sans redémarrage**.

### Modèle de données

```
┌──────────────────────────────┐            ┌──────────────────────────────┐
│          VARIABLES           │            │           MESURES            │
├──────────────────────────────┤            ├──────────────────────────────┤
│ PK id             INT        │ 1      0,N │ PK id           BIGINT       │
│    nom            VARCHAR    │◄───────────│ FK variable_id  INT          │
│    ip             VARCHAR    │            │    valeur       DOUBLE       │
│    port           INT        │            │    horodatage   DATETIME(3)  │
│    unit_id        INT        │            └──────────────────────────────┘
│    type_registre  ENUM       │
│    registre       INT        │   Une variable possède 0 à N mesures ;
│    type_donnee    ENUM       │   une mesure appartient à 1 seule variable.
│    coefficient    DOUBLE     │   Supprimer une variable supprime ses
│    unite          VARCHAR    │   mesures (ON DELETE CASCADE).
│    frequence      INT (s)    │
│    seuil_min      DOUBLE     │   Index (variable_id, horodatage) pour des
│    seuil_max      DOUBLE     │   graphiques et exports rapides.
│    actif          BOOLEAN    │
│    created_at     DATETIME   │
│    updated_at     DATETIME   │
└──────────────────────────────┘
```

Script de création : [`database/init.sql`](database/init.sql).

---

## Technologies

| Partie | Technologies |
|---|---|
| Frontend | HTML, CSS, JavaScript, [Bootstrap 5](https://getbootstrap.com), [Bootstrap Icons](https://icons.getbootstrap.com), [Chart.js 4](https://www.chartjs.org) |
| Backend | [Node.js 22](https://nodejs.org), [Express 5](https://expressjs.com), [modbus-serial](https://www.npmjs.com/package/modbus-serial), [node-cron](https://www.npmjs.com/package/node-cron), [export-to-csv](https://www.npmjs.com/package/export-to-csv), [dotenv](https://www.npmjs.com/package/dotenv), [mariadb](https://www.npmjs.com/package/mariadb), [nodemon](https://www.npmjs.com/package/nodemon) (dév.) |
| Base de données | MariaDB 11.4 |
| Déploiement | Docker, Docker Compose, Nginx (image officielle), WSL 2 |
| Collaboration | Git, GitHub (branches, Pull Requests) |

---

## Installation et lancement

### Prérequis

- **Docker Desktop** (sous Windows avec WSL 2), démarré.
- **Git**.

### Lancer l'application

```bash
git clone https://github.com/S3NSAY/usine-connecte.git
cd usine-connecte
docker compose up -d --build
```

Le premier lancement télécharge les images et installe les dépendances (1 à 3 minutes). Ensuite, ouvrez **http://localhost:8080**.

Vérifier que les 4 conteneurs tournent :

```bash
docker compose ps
```

`usine-db` et `usine-backend` doivent être `healthy`, `usine-frontend` et `usine-simulateur` `running`.

### Changer les réglages (facultatif)

Sans configuration, l'application utilise des valeurs par défaut. Pour changer le port ou les mots de passe :

```bash
cp .env.example .env      # sous Windows PowerShell : copy .env.example .env
```

puis modifiez `.env` et relancez `docker compose up -d`.

### Commandes utiles

| Commande | Effet |
|---|---|
| `docker compose up -d --build` | Construire et lancer l'application |
| `docker compose ps` | État des conteneurs |
| `docker compose logs -f backend` | Journal du backend en direct (lectures, erreurs) |
| `docker compose restart backend` | Redémarrer le backend |
| `docker compose down` | Arrêter l'application (les données sont conservées) |
| `docker compose down -v` | Arrêter **et effacer la base de données** |

---

## Accès depuis un autre ordinateur du réseau

L'application est accessible depuis n'importe quel poste du réseau local.

1. **Trouver l'adresse IP du PC serveur** (celui qui exécute Docker) :
   - Windows : `ipconfig`, ligne « Adresse IPv4 » de la carte Wi-Fi ou Ethernet (ex : `192.168.1.42`) ;
   - Linux / macOS : `ip a` ou `ifconfig`.
2. **Autoriser le port 8080 dans le pare-feu Windows** (une seule fois, PowerShell **en administrateur**) :
   ```powershell
   New-NetFirewallRule -DisplayName "Usine Connectee" -Direction Inbound -Protocol TCP -LocalPort 8080 -Action Allow
   ```
3. Depuis l'autre ordinateur, ouvrir **http://192.168.1.42:8080** (remplacez par l'IP trouvée).

Seul le port **8080** (Nginx) est ouvert sur le réseau. La base de données n'est accessible que depuis le PC serveur (`127.0.0.1:3307`) et le backend n'est joignable qu'à travers Nginx.

---

## Prise en main

1. Ouvrez **Configuration**.
2. Cliquez sur **Exemples** et choisissez « Température four ». Le formulaire se remplit avec un registre du simulateur.
3. Cliquez sur **Tester la lecture** : la valeur actuelle s'affiche.
4. Cliquez sur **Enregistrer** : la surveillance démarre immédiatement.
5. Ouvrez le **Tableau de bord** : la valeur et la courbe se mettent à jour toutes les 2 secondes. La température du four dépasse le seuil de 225 °C toutes les 2 minutes : la carte passe en rouge.
6. Dans **Historique**, choisissez une période puis **Exporter en CSV** (séparateur `;`, s'ouvre directement dans Excel).

---

## Le simulateur d'automate

Le conteneur `simulateur` imite un automate Modbus TCP, pour développer et faire la démonstration sans matériel. Sur le réseau Docker, il est joignable à l'adresse **`simulateur`**, port **502**, unit ID quelconque. Holding et input registers renvoient les mêmes valeurs.

| Registre | Grandeur | Type | Coefficient | Unité | Comportement |
|---|---|---|---|---|---|
| 0 | Température four | int16 | 0,1 | °C | ≈ 200 °C, surchauffe ≈ 240 °C toutes les 2 min |
| 1 | Pression ligne | int16 | 0,01 | bar | ≈ 5 bar |
| 2 | Vitesse moteur | int16 | 1 | tr/min | ≈ 1 450 tr/min |
| 3 | Niveau cuve | int16 | 0,1 | % | remplissage / vidange (20 à 90 %) en 5 min |
| 4 | Température ambiante | int16 | 0,1 | °C | ≈ 21 °C |
| 10-11 | Débit | float32 (ABCD) | 1 | m³/h | ≈ 12,5 m³/h |
| 12-13 | Énergie consommée | float32 (ABCD) | 1 | kWh | compteur croissant |

Depuis le PC, le simulateur est aussi joignable sur `localhost:5020` (par exemple avec un logiciel de test Modbus).

---

## Brancher un vrai automate

Dans **Configuration**, saisissez l'**adresse IP** de l'automate (ex : `192.168.1.10`), le **port** (502 en général) et l'**unit ID** (souvent 1 ; 255 ou 0 sur certains équipements), puis :

- **Type de registre** : *holding register* (lecture FC3, ex : `%MW` sur Schneider) ou *input register* (FC4) ;
- **Adresse** : numéro du registre **à partir de 0** (le registre « 40001 » de certaines documentations correspond à l'adresse 0) ;
- **Type de donnée** : entier 16 bits, ou réel 32 bits sur 2 registres (choisir « mots inversés CDAB » si la valeur lue est incohérente, cas fréquent chez Schneider) ;
- **Coefficient** : pour convertir une valeur brute (ex : 0,1 si l'automate envoie des dixièmes de degré).

Utilisez **Tester la lecture** avant d'enregistrer. Le PC qui exécute Docker doit être sur le même réseau que l'automate.

---

## API REST

Toutes les routes sont préfixées par `/api` et échangent du JSON. Les erreurs sont renvoyées sous la forme `{ "erreurs": ["message", ...] }`.

| Méthode | Route | Description |
|---|---|---|
| GET | `/api/sante` | État du backend et de la base (utilisé par Docker) |
| GET | `/api/options` | Fréquences, types de registre et de donnée autorisés |
| GET | `/api/variables` | Liste des variables avec leur état en direct (`etat.statut`, `etat.valeur`, `etat.alerte`…) |
| GET | `/api/variables/:id` | Une variable |
| POST | `/api/variables` | Ajouter une variable (démarre sa surveillance) |
| PUT | `/api/variables/:id` | Modifier une variable (relance sa surveillance) |
| DELETE | `/api/variables/:id` | Supprimer une variable et ses mesures |
| POST | `/api/variables/test` | Lire une fois un registre sans rien enregistrer |
| GET | `/api/variables/:id/mesures?limit=60` | Dernières mesures (graphique temps réel) |
| GET | `/api/mesures?variable_id=1&debut=…&fin=…` | Mesures et statistiques sur une période |
| GET | `/api/mesures/export?variable_id=1&debut=…&fin=…` | Export CSV (`variable_id=toutes` pour tout exporter) |

Exemple de création :

```bash
curl -X POST http://localhost:8080/api/variables \
  -H "Content-Type: application/json" \
  -d '{"nom":"Température four","ip":"simulateur","port":502,"registre":0,"coefficient":0.1,"unite":"°C","frequence":5,"seuil_max":225}'
```

---

## Structure du projet

```
usine-connecte/
├── docker-compose.yml        # orchestration des 4 conteneurs
├── .env.example              # réglages (ports, mots de passe) à copier en .env
├── database/
│   └── init.sql              # création des tables au 1er démarrage
├── backend/                  # API REST + lecture Modbus (Node.js)
│   ├── Dockerfile
│   ├── package.json
│   └── src/
│       ├── server.js         # point d'entrée : base -> supervision -> API
│       ├── app.js            # application Express, déclaration des routes
│       ├── config.js         # lecture des variables d'environnement
│       ├── db.js             # connexion MariaDB
│       ├── modbus.js         # lecture des automates (modbus-serial)
│       ├── scheduler.js      # tâches périodiques (node-cron)
│       ├── validation.js     # contrôle des données du formulaire
│       ├── models/           # requêtes SQL (variables, mesures)
│       └── routes/           # routes /api/variables et /api/mesures
├── frontend/                 # pages web servies par Nginx
│   ├── index.html            # tableau de bord
│   ├── configuration.html
│   ├── historique.html
│   ├── css/style.css
│   ├── js/                   # un fichier par page + api.js + commun.js
│   └── vendor/               # Bootstrap, Bootstrap Icons, Chart.js (hors ligne)
├── nginx/
│   └── default.conf          # pages statiques + proxy /api vers le backend
├── simulateur/               # automate Modbus TCP simulé (Node.js)
│   ├── Dockerfile
│   └── index.js
└── docs/captures/            # captures d'écran
```

---

## Développement sans Docker

Pour modifier le backend avec rechargement automatique (nodemon) :

```bash
docker compose up -d db simulateur   # base et simulateur dans Docker
cp .env.example .env                 # contient DB_HOST=localhost et DB_PORT=3307
cd backend
npm install
npm run dev
```

L'application complète est alors servie par Express sur **http://localhost:3000**. Dans ce mode, le simulateur est joignable à l'adresse `127.0.0.1`, port `5020`.

---

## Dépannage

| Problème | Solution |
|---|---|
| `port is already allocated` au lancement | Le port 8080 est déjà utilisé : mettez `APP_PORT=8081` dans `.env`. |
| Le navigateur affiche « Serveur injoignable » | `docker compose ps` puis `docker compose logs backend`. Le backend attend que MariaDB soit prête (jusqu'à 1 minute au premier lancement). |
| Variable « Hors ligne » | L'erreur exacte s'affiche sur la carte et au survol du badge. Vérifiez l'IP, le port, l'unit ID et que l'automate est sur le même réseau. Utilisez **Tester la lecture**. |
| Erreur d'accès à la base après avoir changé le mot de passe dans `.env` | MariaDB ne prend le mot de passe qu'à la création de la base : `docker compose down -v` puis `docker compose up -d` (efface les données). |
| Les autres PC n'accèdent pas à l'application | Vérifiez l'IP du serveur et la règle de pare-feu (voir plus haut). Les deux PC doivent être sur le même réseau. |

---

## Organisation Git

- `main` : version stable, livrée.
- `develop` : version en cours d'intégration.
- `feature/...` : une branche par fonctionnalité, fusionnée dans `develop` par **Pull Request** relue par le binôme.

---

## Équipe

| | |
|---|---|
| Équipe | **REDRED** |
| Membres | Etienne NGUYEN, Mustafa AKCIN |
| Encadrant | Clément HANQUIEZ |

Licence : [MIT](LICENSE).
