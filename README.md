# LivrAI 🚚 — Multi-tenant SaaS Delivery Optimization

> **Nom** : LivrAI = Livraison + AI  
> **Stack** : FastAPI · PostgreSQL · OR-Tools · OpenAI Vision · React Native (Expo)

---

## 🏗️ Architecture

```
Photo → OCR (OpenAI Vision) → Normalisation → Hash anti-doublon
     → Géocodage (Nominatim) → Time Window (regex)
     → OR-Tools VRPTW → Tournée optimisée → App livreur
```

## 🚀 Démarrage rapide

### 1. Backend

```bash
cd backend

# Copier les variables d'environnement
cp .env.example .env
# → Remplir OPENAI_API_KEY dans .env

# Installer les dépendances
pip install -r requirements.txt

# Lancer PostgreSQL via Docker
docker-compose up db -d

# Appliquer les migrations
alembic upgrade head

# Créer un premier tenant + admin (via API)
# POST /api/admin/tenants?name=MonEntreprise&slug=mon-entreprise&admin_email=admin@test.com&admin_password=secret123

# Démarrer le serveur
uvicorn app.main:app --reload --port 8000
```

**API Docs disponibles sur** : http://localhost:8000/api/docs

### 2. Mobile

```bash
cd mobile
npm install
npx expo start
```

Puis scanner le QR code avec **Expo Go** sur votre téléphone.

> ⚠️ Modifier `API_URL` dans `src/services/api.ts` pour pointer vers l'IP de votre machine.

---

## 🧪 Tests

```bash
cd backend
pytest tests/ -v
```

Tests couverts :
- Module 1 — OCR (mocks OpenAI)  
- Module 3 — Hash déduplication  
- Module 5 — Time window regex (8 cas)  
- Module 7 — OR-Tools optimizer  
- Module 8 — Auth JWT + bcrypt  

---

## 📁 Structure

```
├── backend/
│   ├── app/
│   │   ├── models/          # ORM SQLAlchemy (Tenant, User, Colis, Tournee, Geocache)
│   │   ├── schemas/         # Pydantic schemas
│   │   ├── services/        # Modules 1-7 + pipeline orchestrator
│   │   ├── api/             # Routes FastAPI (auth, colis, tournee, admin)
│   │   └── middleware/      # JWT auth + role guards
│   ├── migrations/          # Alembic
│   └── tests/               # Pytest
├── mobile/
│   └── src/
│       ├── screens/         # LoginScreen, ScanScreen, TourneeScreen, DeliveryDetailScreen
│       ├── services/        # axios API client
│       └── theme/           # Design system (dark violet)
└── docker-compose.yml       # PostgreSQL + MinIO
```

---

## 🔐 Multi-tenant

Chaque **tenant** (entreprise cliente) est isolé par `tenant_id` dans toutes les tables.  
Un seul déploiement sert tous les clients — **shared DB, shared schema**.

### Onboarding d'un nouveau client

```
POST /api/admin/tenants?name=...&slug=...&admin_email=...&admin_password=...
```

---

## 💰 Coût OpenAI estimé

| Usage | Coût |
|-------|------|
| 900 colis/jour × 2 calls (OCR + normalize) | ~$0.90/jour |
| Mensuel (avec cache géocodage) | ~$27/mois |

Modèle utilisé : `gpt-4o-mini` (vision, coût minimal)

---

## 📋 Modules

| # | Module | Technologie |
|---|--------|-------------|
| 1 | OCR structuré | OpenAI Vision (`gpt-4o-mini`) |
| 2 | Normalisation adresse | OpenAI (`gpt-4o-mini`) |
| 3 | Hash anti-doublon | SHA256 + UNIQUE constraint DB |
| 4 | Géocodage + cache | Nominatim / Google + PostgreSQL |
| 5 | Extraction time window | Regex Python pur |
| 6 | Matrice distance | OSRM local |
| 7 | Optimisation route | Google OR-Tools VRPTW |
| 8 | Auth | JWT + bcrypt |
| 9 | Gestion tournée | FastAPI + PostgreSQL |
| 10 | Écran livraison | React Native + Google Maps deep link |
