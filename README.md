# MyTissue — Optimisation de la découpe de rouleaux de tissu

Application MVP mobile (**React Native / Expo**) et API (**FastAPI / SciPy HiGHS**) permettant de gérer les commandes clients et de calculer un plan de découpe optimal minimisant le nombre de rouleaux mères utilisés (et donc la perte de tissu).

## Aperçu de l'application

| 1. Saisie et liste des commandes | 2. Plan de découpe optimal |
| :---: | :---: |
| <img src="docs/screenshots/1-commandes.jpg" alt="Saisie et liste des commandes" width="280" /> | <img src="docs/screenshots/2-plan-optimal.jpg" alt="Plan de découpe optimal" width="280" /> |

## 1. Problème et modèle mathématique

Une entreprise textile fabrique des rouleaux mères de **300 cm** de largeur (longueur fixe de 250 m). Les commandes clients portent sur différentes largeurs de rouleaux à découper dans cette laize de 300 cm.

- **Modèle** : génération des schémas de coupe maximaux $P$, résolution de la relaxation linéaire par le simplexe dual (`highs-ds`), puis résolution en nombres entiers par *branch-and-bound* (`scipy.optimize.milp`, limite 30 s).
- **Objectif** : minimiser $\sum x_j$ (nombre total de rouleaux mères) sous contrainte de satisfaction de toute la demande $\sum a_{ij} x_j \ge d_i$.
- **Jeu de test de référence (énoncé PDF)** :
  - Demandes : `200 × 120 cm`, `220 × 90 cm`, `177 × 85 cm`, `189 × 80 cm`.
  - Résultat optimal prouvé : **262 rouleaux mères** (borne LP : `247`, borne simple : `296`), **4 635 cm** de chute totale (5,90 %), **0 surplus**.

## 2. Structure du projet

```text
MyTissue/
├── backend/
│   ├── main.py             # API FastAPI + persistance SQLite
│   ├── solver.py           # Génération de schémas & solveur LP/MILP (HiGHS)
│   ├── test_solver.py      # Tests unitaires (validation sur l'exemple du PDF)
│   ├── requirements.txt    # Dépendances Python
│   └── Dockerfile
├── mobile/
│   ├── App.js              # Écran principal React Native / Expo
│   ├── app.json
│   ├── package.json
│   └── Dockerfile
├── docker-compose.yml      # Orchestration backend + mobile
├── .env.example            # Exemple de variables pour Expo sur réseau local
└── README.md
```

## 3. Conteneurisation avec Docker Compose (recommandé)

### Prérequis

- [Docker](https://docs.docker.com/get-docker/) et Docker Compose v2+
- (Optionnel) Application **Expo Go** sur Android/iOS pour tester sur téléphone physique (même réseau Wi-Fi que votre machine)

### Démarrage rapide en une commande

Le script `start.sh` détecte automatiquement votre IP locale pour Expo Go et lance la stack Docker :

```bash
./start.sh
```

Vous pouvez aussi utiliser `make up`, `make down` ou `make logs` (ou `docker compose up` sans `--build` lors des lancements suivants).

### Configuration manuelle pour téléphone physique (LAN)

Sur un téléphone, `localhost` désigne le téléphone lui-même. Pour que l'application mobile joigne le backend et que Expo Go charge le bundle depuis votre PC :

```bash
cp .env.example .env
```

Modifiez `.env` avec l'adresse IP locale de votre machine (trouvable via `hostname -I` sur Linux ou `ipconfig` sur Windows) :

```env
EXPO_PUBLIC_API_URL=http://192.168.1.10:8000
HOST_IP=192.168.1.10
```

> Vous pouvez également modifier l'URL de l'API directement dans l'application mobile via le bouton **API** en haut à droite de l'écran.

### Démarrage des services

```bash
docker compose up --build
```

Services exposés :
- **Backend FastAPI** : `http://localhost:8000` (documentation interactive Swagger : `http://localhost:8000/docs`, santé : `http://localhost:8000/health`)
- **Serveur Metro / Expo** : ports `8081`, `19000`, `19001`, `19002`

Pour afficher les logs Expo (et le QR code pour Expo Go) :

```bash
docker compose logs -f mobile
```

Pour arrêter les conteneurs (les commandes SQLite restent conservées dans le volume Docker `backend_data`) :

```bash
docker compose down
```

Pour supprimer aussi les données persistées :

```bash
docker compose down -v
```

## 4. Test rapide de l'API

```bash
curl -X POST http://localhost:8000/clients \
  -H "Content-Type: application/json" \
  -d '{
    "nom": "Client A",
    "lignes": [
      {"largeur": 120, "quantite": 200},
      {"largeur": 90, "quantite": 220},
      {"largeur": 85, "quantite": 177},
      {"largeur": 80, "quantite": 189}
    ]
  }'

curl -X POST http://localhost:8000/optimiser
```

Réponse attendue : `"rouleaux": 262`, `"perte_totale_cm": 4635`, `"optimal_prouve": true`.

### Endpoints disponibles

| Méthode | Route | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Vérification de l'état de l'API |
| `POST` | `/clients` | Ajoute un client et ses lignes de commande |
| `GET` | `/commandes` | Liste toutes les lignes de commande |
| `DELETE` | `/commandes/{id}` | Supprime une ligne de commande |
| `POST` | `/optimiser` | Calcule le plan de découpe optimal global |

## 5. Lancement en local sans Docker

### Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate   # Windows : .venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Exécuter les tests unitaires :

```bash
python -m unittest -v test_solver.py
```

### Application mobile

```bash
cd mobile
npm install
EXPO_PUBLIC_API_URL=http://<IP_LOCALE>:8000 npx expo start
```

Scannez le QR code affiché avec **Expo Go** (Android) ou l'appareil photo (iOS).

## 6. Limites connues et améliorations

- **Explosion combinatoire** : avec un grand nombre de petites largeurs distinctes, le nombre de schémas de coupe maximaux croît rapidement ; une approche par **génération de colonnes** (Gilmore-Gomory) permettrait de passer à l'échelle.
- **Temps limite** : le solveur MILP est borné à `30 s` (`optimal_prouve: false` si la limite est atteinte).
- **Sécurité** : l'API ne dispose pas d'authentification et est prévue pour un usage sur réseau local.
