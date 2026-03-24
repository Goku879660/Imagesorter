# AutoSort AI — Codex Onboarding Prompt

Lees dit volledig voordat je ook maar één bestand uitpakt of aanraakt.

---

## Wat is dit?

Dit is **AutoSort AI** — een SaaS-webapplicatie voor autodealers en fotostudio's die car photo sets beheren.

Het kernprobleem dat het oplost: een fotograaf maakt 50–120 foto's van één auto. Die foto's moeten automatisch worden gesorteerd, benoemd en gekoppeld aan een vaste "Gouden Set" (template) van posities — bijvoorbeeld positie 01 = 3/4 voorkant links, positie 07 = dashboard, positie 09 = motorruimte, enzovoort. Dat doet de app automatisch via een AI-pipeline, zodat een medewerker niet handmatig door honderden foto's hoeft te klikken.

---

## De drie schermen

**1. Dashboard (operationeel)**
De dagelijkse werkvloer. Upload een map met foto's van één auto → de AI clasificeert, scoort en verdeelt ze over een grid van slots. Foto's die niet zeker genoeg zijn (< 90% confidence) landen in een zijbalk. De gebruiker kan foto's handmatig slepen van de zijbalk naar een slot, of tussen slots onderling. Als alles klopt: één klik op "Download als ZIP" → bestanden worden hernoemd naar `{prefix}_01.jpg`, `_02.jpg`, etc.

**2. Gouden Set (configuratie)**
Hier configureert een garagemanager de template: welke posities bestaan er, wat is de AI-prompt per positie, wat is de drempelwaarde voor automatische toewijzing, hoeveel foto's mag één positie bevatten? Posities zijn herordend via drag-and-drop. Bij elke opslag wordt een JSON-snapshot geëxporteerd.

**3. Analyse & Feedback (dev/beheer)**
Per slot: percentage automatisch geplaatst, gemiddelde confidence, aantal handmatige overrides. Gebruikersfeedback (reden van correctie) wordt opgeslagen voor toekomstige finetuning. Bevat ook admin-tools: exporteer trainingsset als ZIP+CSV, verwijder batches (GDPR).

---

## De AI-pipeline (7 stappen, strikt in volgorde)

```
Upload → Preprocess → Sub-classify → Embeddings → Matching → Greedy toewijzing → Sidebar → Enhancement → Export
```

1. **Preprocess** — EXIF-rotatie herstellen, thumbnail genereren, kwaliteitsscore berekenen (`0.5·scherpte + 0.3·belichting + 0.2·resolutie`), perceptuele hash (pHash) opslaan.
2. **Sub-classify** — Gemini Flash of GPT-4o-mini benoemt elke foto als één van: `Exterior | Interior | Engine | Wheels | Dashboard | Trunk | Documents | Other`.
3. **Slot vectors** — Per slot: gewogen combinatie van tekst-embedding (AI-prompt) en afbeelding-embeddings van voorbeeldfoto's.
4. **Matching** — Cosinus-similariteit foto-vector ↔ slot-vector, omgezet naar confidence% via `(sim + 1) / 2 * 100`.
5. **Greedy toewijzing** — Slots worden in volgorde gevuld. Vervanging gebeurt alleen als een nieuwe kandidaat ≥ 1,0 procentpunt hoger scoort dan de huidige bezetter. Gelijke scores: hoogste numerieke waarde wint; bij exacte gelijkheid: lexicografisch op photo_id.
6. **Sidebar** — Alles wat niet toegewezen is (te lage score, verloren bij vervanging, duplicaat) gaat naar de zijbalk, gesorteerd van hoogste naar laagste score.
7. **Enhancement** — Gemini Image Restorer verbetert foto's ná classificatie, vóór export. Standaard modus: `Selective` (alleen foto's onder drempelwaarde of lage kwaliteit, max 14 per batch).

---

## Harde regels (niet onderhandelbaar)

- **Één auto per uploadmap.** De app splitst nooit zelf meerdere auto's.
- **Default confidence-drempel: 90%** (instelbaar per slot, 80–99%).
- **Vervanging: minimaal +1,0 procentpunt** (absoluut, float-vergelijking).
- **Duplicaten**: maximaal één foto per cluster (pHash Hamming-afstand ≤ 5); overige gaan naar zijbalk.
- **Export**: uitsluitend toegewezen foto's, nooit zijbalk-foto's.
- **Retentie**: tijdelijke bestanden worden na 14 dagen automatisch verwijderd.
- **API-sleutels**: versleuteld opgeslagen (AES-256); de gebruiker levert zijn eigen sleutel.

---

## Technische stack

| Laag | Keuze |
|---|---|
| Frontend | React (TypeScript) + Tailwind CSS + dnd-kit + Zustand |
| Backend | Node.js + Express (TypeScript) |
| Database | PostgreSQL via Prisma ORM |
| Queue | Bull (Redis) |
| Storage | S3-compatible (MinIO lokaal, AWS S3 productie) |
| AI classify | Gemini Flash / GPT-4o-mini |
| AI matching | OpenCLIP embeddings |
| AI enhance | Gemini Image Restorer |
| Auth | JWT (HS256) + gesigneerde download-URLs |

---

## Mapstructuur na uitpakken

```
autosort-ai/
├── frontend/src/
│   ├── components/Dashboard/    Grid, Sidebar, UploadZone, FeedbackModal
│   ├── components/Template/     Gouden Set editor
│   ├── components/Analytics/    Statistieken + feedbacklog
│   ├── stores/appStore.ts       Zustand state + undo/redo
│   └── utils/mockData.ts        Demo-modus (geen backend nodig)
├── server/src/
│   ├── services/aiCascade.ts    Volledige 7-staps pipeline
│   ├── services/export.ts       ZIP + manifest.json builder
│   ├── routes/                  jobs, templates, analytics, auth
│   └── middleware/auth.ts       JWT + AES-256
├── prisma/schema.prisma         Volledig DB-schema (7 tabellen)
├── tests/unit/aiCascade.test.ts 27 unit tests (alle 6 acceptatiecriteria)
├── docker-compose.yml           Postgres + Redis + MinIO + server + frontend
└── docs/                        OpenAPI-spec, Deployment Guide, Acceptance Tests
```

---

## Snel starten (lokaal)

```bash
npm run install:all
docker compose up -d postgres redis minio
cp server/.env.example server/.env   # vul JWT_SECRET en ENCRYPTION_KEY in
cd server && npx prisma migrate dev --name init
npm run dev          # frontend :5173  |  backend :3001
npm test             # 27 tests, verwacht: all green
```

---

## Wat Codex wél en niet mag aannemen

**Mag aannemen:**
- Alle logica in `aiCascade.ts` is deterministisch en getest — verander de formules niet zonder expliciete opdracht.
- Mock/stub AI-calls zijn opzettelijk; vervang ze pas als er echte API-sleutels beschikbaar zijn.
- De Prisma-schema is de enige bron van waarheid voor de DB-structuur.

**Mag NIET aannemen of zelf invullen:**
- Splitsen van auto's binnen één batch — staat niet in de spec.
- Kwaliteit als tiebreaker (scherpte, belichting) — uitdrukkelijk verboden in MVP.
- Automatisch hertrainen op feedback — optionele uitbreiding, alleen op expliciete vraag.
- Enige afwijking van de confidence-formule of vervangingsregel.

---

Pas als je dit hebt gelezen en begrepen: pak de bestanden uit en ga aan de slag.
