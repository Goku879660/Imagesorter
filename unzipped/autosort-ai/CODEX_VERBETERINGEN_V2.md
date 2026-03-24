# Codex taakbeschrijving — AutoSort AI verbeteringen

Lees CODEX_ONBOARDING.md volledig voordat je begint.
Voer alleen uit wat hieronder staat. Verzin niets extra's.

---

## Context: wat er al is

De app heeft drie pagina's (Dashboard, Gouden Set, Analyse) en een backend met Prisma-schema.
Alle AI-pipeline logica in `server/src/services/aiCascade.ts` is correct en getest — raak die bestanden NIET aan.

---

## Taak 1 — Pagina 2: Gouden Set (Template Editor) — volledig herbouwen

### 1a. Visuele structuur per slot

Elke slot in de template editor moet een kaartstructuur hebben:

```
┌─────────────────────────────────────────────────────────────┐
│  [drag handle]  Positie: 01                                 │
│                                                             │
│  ┌──────────────┐   Hoofdkeuze (dropdown):                  │
│  │              │   [Exterieur ▼]                           │
│  │   + klik om  │                                           │
│  │  foto te     │   Klassificatietekst (textarea):          │
│  │  uploaden    │   [3/4 aanzicht van voren, linker         │
│  │              │    koplamp scherp in beeld...]            │
│  └──────────────┘                                           │
│  "Voeg een klassificatie                                    │
│   afbeelding toe"         [threshold: 90%] [max: 1]  [🗑]  │
└─────────────────────────────────────────────────────────────┘
```

Implementeer dit in `frontend/src/components/Template/Editor.tsx`:

- Het fotovak links is een klikbaar upload-gebied (vierkant, gestippelde rand, "+" icoon in het midden). Wanneer een foto geüpload is, toont het de thumbnail. Label eronder: "Voeg een klassificatie afbeelding toe".
- Rechts van de foto: twee invoervelden:
  1. **Dropdown "Hoofdkeuze"** met opties: `Exterieur`, `Interieur`, `Motorruimte`, `Kofferbak`, `Velgen/Details`, `Documenten`, `Overig`. Dit mapt naar het `sub_category` veld in de database. Toon de dropdown prominent, niet verstopt in een kleine select.
  2. **Textarea "Klassificatietekst"** — dit is het `ai_prompt` veld. Placeholder: "Geef duidelijke herkenningspunten, zoals hoeken, onderdelen of overzichten." Minimale hoogte: 80px.
- Onderaan de kaart: threshold invoer (80–99, default 90), max_images invoer (1–10, default 1), verwijderknop.
- Onderaan de hele lijst: een knop "+ Voeg nog een klasse toe" (gecentreerd).

### 1b. Permanente opslag per garage

De template editor moet templates laden en opslaan die gekoppeld zijn aan de ingelogde `garage_id`.

Frontend (`appStore.ts`):
- Bij het laden van de template-pagina: roep `GET /api/templates?garage_id={garageId}` aan.
- Als er geen template bestaat: toon de state "Kies eerst een template." met een knop "Nieuwe template aanmaken".
- Als er templates zijn: toon een dropdown bovenaan om tussen templates te wisselen.
- Elke wijziging (toevoegen/verwijderen/bewerken slot) wordt bijgehouden in lokale state.
- "Opslaan" knop: `POST /api/templates` (nieuw) of `PUT /api/templates/:id` (bestaand). Na opslaan: toon "Opgeslagen ✓".
- Bij elke save: exporteer ook een JSON snapshot (dit staat al in de backend, zorg dat het aangeroepen wordt).

Backend (`server/src/routes/templates.ts`):
- `GET /api/templates?garage_id=` — werkt al, controleer dat garage_id filtering correct is.
- `PUT /api/templates/:id` — voeg toe als het er niet is. Body: volledig template object. Valideer: `image_weight + text_weight === 100`, threshold 80–99.
- Zorg dat elke save een JSON snapshot wegschrijft naar `template-snapshots/`.

### 1c. Referentiefoto upload per slot

Voeg een upload-endpoint toe: `POST /api/templates/:id/slot/:slot_id/thumbnail`
- Accepteert een multipart/form-data met één afbeeldingsbestand.
- Slaat de thumbnail op in storage en update `slot.thumbnail_url` in de template JSON.
- Geeft terug: `{ thumbnail_url: "..." }`.

In de frontend: wanneer de gebruiker op het fotovak klikt, opent een file input. Na upload: toon de thumbnail in het vak.

---

## Taak 2 — Pagina 1: Dashboard — UI verbeteringen

### 2a. Linkerzijbalk (vaste breedte 220px, donkere achtergrond)

Voeg een linker paneel toe aan het dashboard (naast het slot-grid). Dit paneel bevat:

1. **"Voeg map toe"** uploadknop — vierkant klikbaar vlak met "+" icoon, label eronder. Wanneer bestanden geselecteerd zijn, start de pipeline.
2. **Gemini Foto's Enhancing aan/uit** — een toggle schakelaar (niet een dropdown). Label: "Gemini Foto's Enhancing". State: aan/uit. Wanneer aan: gebruik de `enhancementMode` uit de store (default Selective). Wanneer uit: stel in op 'Off'.
3. **API key invoer** — label "API key toevoegen", een password-input veld dat de waarde opslaat in de garage instellingen (`PATCH /api/garages/:id`). Toon alleen de laatste 4 tekens als er al een sleutel is.
4. **"Sorteer" knop** — primaire actieknop onderaan het linkerpaneel. Triggert de upload/verwerking als er bestanden geselecteerd zijn maar de pipeline nog niet gestart is.

### 2b. Slot-grid labels

Elke gevulde slot-kaart toont onder de thumbnail:
- "Klasse {position} — {confidence}% zeker" (vet getal, kleine tekst)
- Lege slots tonen: "Klasse {position} (niet gevonden)\nsleep afbeelding"

### 2c. Sidebar kleur

De rechter sidebar ("Onzekere foto's") krijgt een rode achtergrondkleur (`#FF3B3B` of vergelijkbaar) wanneer er foto's in zitten die niet toegewezen zijn. Wanneer de sidebar leeg is: normale achtergrondkleur.

### 2d. Template selectie op dashboard

Boven het slot-grid: een dropdown "Selecteer template". Wanneer geen template geselecteerd: toon alleen de uploadzone, geen grid. Wanneer een template geselecteerd is: toon het grid met de juiste slots.

---

## Taak 3 — Instellingenpagina (tandwiel)

### 3a. Navigatie

Voeg een tandwiel-icoon toe rechtsonder in de linkerzijbalk van de app (naast de garagenaam). Klikken opent een modal of aparte pagina "Instellingen".

### 3b. Inhoud instellingenpagina

De pagina bevat de volgende instelbare waarden, opgeslagen per garage in de database (`garages` tabel of een aparte `garage_settings` JSONB kolom):

| Instelling | Type | Default | Bereik / Opties |
|---|---|---|---|
| Zekerheidsdrempel (globaal) | Slider + getal | 90% | 80–99% |
| Kwaliteitsdrempel | Slider + getal | 0.60 | 0.0–1.0 (stap 0.05) |
| Enhancement cap (max foto's) | Getal input | 14 | 1–50 |
| Enhancement modus | Dropdown | Selective | Off, ExportOnly, Selective, All |
| AI Provider | Dropdown | google | google, openai |
| API Key | Password input | — | Vrij tekst |
| Download URL geldigheid | Getal input | 3600 | seconden |

Elk veld heeft een label, een korte uitleg (één zin), en een opslaan-knop onderaan.

Backend: `PATCH /api/garages/:id` — accepteert een partial update van de garage-instellingen. Encrypt de API key voor opslag.

Frontend: sla de instellingen op in de Zustand store onder `garageSettings`. Gebruik de globale zekerheidsdrempel als fallback wanneer een individueel slot geen threshold heeft ingesteld.

---

## Taak 4 — Pagina 3: Analyse — data vullen

De analysetabellen tonen momenteel alleen lege kolomkoppen.

- `GET /api/analytics/template/:template_id` moet echte data teruggeven vanuit de `assignments` en `feedback_logs` tabellen.
- Voor de MVP: als er nog geen echte data is, genereer dan realistische mock-data op basis van de `batches` die bij de garage horen.
- De feedbacktabel moet feedback_logs tonen met: thumbnail, originele confidence score, origineel slot label, gecorrigeerd slot label, user_reason, datum.
- De knelpunten-tabel moet per slot tonen: % auto-geplaatst, gem. confidence, aantal overrides.

---

## Taak 5 — Kleinere fixes

1. **Pagina 2 — "Kies eerst een template" state**: Wanneer de garage nog geen templates heeft, toon een lege state met de tekst "Kies eerst een template." en een knop "Nieuwe template aanmaken".

2. **Dashboard — pipeline stages**: De voortgangsindicator toont vijf stages: `Uploading → Classifying → Matching → Enhancing → Done`. De huidige Enhancing-stap mag worden overgeslagen (grijs blijven) als enhancement mode 'Off' is.

3. **Alle pagina's — garage naam**: Toon de garage naam (niet de ID) in de navigatie. Laad deze bij login via `GET /api/garages/:id`.

4. **Template editor — gewichten slider**: De image_weight/text_weight slider moet visueel tonen dat ze samen altijd 100% zijn. Wanneer image_weight verhoogd wordt, vermindert text_weight automatisch mee.

5. **Export — bestandsnamen**: Controleer dat de export-bestandsnamen het patroon `{prefix}_{slotIndex:02d}.jpg` volgen, waarbij slotIndex begint bij 01 (niet 00).

---

## Wat je NIET mag aanpassen

- `server/src/services/aiCascade.ts` — de pipeline logica is correct en getest.
- `server/src/services/export.ts` — export naamgeving is correct.
- `prisma/schema.prisma` — het schema is vastgesteld. Voeg hooguit een `settings` JSONB kolom toe aan `garages` als dat nodig is voor taak 3.
- De confidence-formule, vervangingsregel, of tie-break logica.
- Bestaande unit tests in `tests/unit/`.

---

## Acceptatiecriteria voor deze taakbatch

1. Pagina 2 toont per slot: een klikbaar fotovak (upload), een subcategorie dropdown, een textarea voor de prompt, threshold en max_images inputs.
2. Template wordt opgeslagen en herladen per garage (persistent na pagina-refresh).
3. Pagina 1 heeft een linker paneel met upload, Gemini toggle, API key invoer en Sorteer-knop.
4. De zijbalk wordt rood wanneer er onzekere foto's in zitten.
5. Er is een instellingenpagina bereikbaar via een tandwiel-icoon met alle waarden uit Taak 3.
6. Pagina 3 toont gevulde tabellen (mock of echte data).
7. Alle Nederlandse UI-teksten blijven behouden zoals gespecificeerd in de originele spec.
