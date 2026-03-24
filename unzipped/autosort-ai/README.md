# AutoSort AI

Garage-specifieke fotoselectie zonder handwerk. Upload een map met 50–120 foto's van één auto → de AI classificeert, scoort en sorteert ze automatisch in een "Gouden Set" (template) van vaste posities → download als herbenoemde ZIP.

---

## Snelstart (lokaal)

### Vereisten

- Node.js 20+
- Docker + Docker Compose

### 1. Installeer dependencies

```bash
npm run install:all
```

Dit installeert de root-, server- en frontend-packages in één keer.

### 2. Start de infrastructuur (database, cache, storage)

```bash
docker compose up -d postgres redis minio
```

### 3. Maak de .env bestanden aan

```bash
cp server/.env.example server/.env
cp frontend/.env.example frontend/.env.local
```

Open `server/.env` en vul minimaal in:
```
JWT_SECRET=willekeurige-lange-string-minimaal-32-tekens
ENCRYPTION_KEY=nog-een-willekeurige-32-tekens-string
```

Optioneel: vul `AI_API_KEY` in met je Gemini of OpenAI sleutel voor echte AI-classificatie. Zonder sleutel draait de app met stub-responses (mock scores).

### 4. Initialiseer de database

```bash
cd server && npx prisma migrate dev --name init && cd ..
```

### 5. Start de dev-servers

```bash
npm run dev
```

- Frontend: http://localhost:5173
- Backend API: http://localhost:3001
- MinIO console: http://localhost:9001 (user: `minioadmin` / pass: `minioadmin123`)

### 6. Draai de tests

```bash
npm test               # 27 unit tests + integratietests
npm run test:coverage  # met dekkingsrapport
```

---

## Projectstructuur

```
autosort-ai/
├── frontend/                    React + TypeScript + Tailwind + dnd-kit
│   └── src/
│       ├── components/
│       │   ├── Dashboard/       Slot-grid, zijbalk, upload, voortgang, feedback
│       │   ├── Template/        Gouden Set editor
│       │   └── Analytics/       Statistieken + feedbacklog
│       ├── hooks/
│       │   └── useAIProcessing.ts
│       ├── stores/appStore.ts   Zustand state + undo/redo (20 stappen)
│       └── utils/mockData.ts    Demo-modus zonder backend
│
├── server/                      Node.js + Express + TypeScript
│   └── src/
│       ├── services/
│       │   ├── aiCascade.ts     Volledige 7-staps AI-pipeline
│       │   └── export.ts        ZIP + manifest.json builder
│       ├── routes/              jobs, templates, analytics, auth
│       ├── models/db.ts         Prisma client singleton
│       └── middleware/auth.ts   JWT + AES-256 sleutelversleuteling
│
├── prisma/schema.prisma         Volledig DB-schema (7 tabellen)
├── tests/
│   ├── unit/aiCascade.test.ts   27 unit tests (alle 6 acceptatiecriteria)
│   └── integration/             Upload → verwerk → exporteer scenario
├── docs/                        OpenAPI-spec, Deployment Guide, Acceptance Tests
├── docker-compose.yml           Postgres + Redis + MinIO + server + frontend
└── CODEX_ONBOARDING.md          Lees dit eerst bij nieuwe AI-sessie
```

---

## De drie pagina's

| Pagina | URL | Doel |
|---|---|---|
| Dashboard | `/` | Upload, classificeer, drag & drop, exporteer |
| Gouden Set | `/template` | Template configureren per garage |
| Analyse & Feedback | `/analytics` | Per-slot statistieken, feedbacklog |

---

## AI-pipeline (7 stappen)

```
Upload → Preprocess → Sub-classificeer → Embeddings → Matching → Greedy toewijzing → Zijbalk → Enhancement → Export
```

Alle stappen zitten in `server/src/services/aiCascade.ts`. De pipeline gebruikt stub-implementaties voor embeddings en enhancement — vervang deze met echte modellen via de API-sleutel in de instellingen.

---

## Harde regels (niet aanpassen)

- **Één auto per uploadmap**
- **Confidence-formule**: `(sim + 1) / 2 * 100`
- **Vervanging**: alleen als nieuwe kandidaat ≥ 1,0 procentpunt hoger scoort
- **Duplicaatdetectie**: pHash Hamming-afstand ≤ 5
- **Export**: nooit zijbalk-foto's
- **Retentie**: tijdelijke bestanden na 14 dagen verwijderd

---

## Deployment (Vercel + Railway)

Zie `docs/Deployment_Guide.md` voor volledige instructies.

Kort samengevat:
1. Backend → Railway (Node.js service + PostgreSQL + Redis)
2. Frontend → Vercel (Vite/React)
3. Storage → AWS S3 of MinIO op Railway

---

## Licentie

Proprietary — alle rechten voorbehouden.
