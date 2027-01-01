# Plant Care Assistant 🌿

En mobil-först PWA som talar om vad dina växter behöver **just nu** — inte bara fakta om dem.
Byggd på svenska, för svenska trädgårdar, balkonger och fönsterbrädor.

> «Användaren ska inte behöva komma ihåg när en växt ska vattnas, beskäras, gödslas, tas in
> eller skördas. Appen ska tala om vad som behöver göras och när.»

## Stack

- **TanStack Start** (Vite + TanStack Router, filbaserad routing, SSR + server functions),
  mobil-först, PWA
- **TanStack Query** för data/cache
- **Tailwind CSS v4** + handbyggda UI-primitiver (i stil med shadcn/ui) på Radix-primitiver
- **Supabase** (delat Isaly-projekt `isaly-apps-prod`) — egen `plant_care`-databasschema, RLS på allt användardata, Supabase Auth, Supabase Storage för foton

Samma arkitektur som övriga Isaly-appar (Hönskoll/Coop Chronicle, Studieplan, Quick Job Fit,
Isaly Food) — se "Arkitekturmigration" nedan för vad det innebar och varför.

## Arkitektur

Affärslogiken är medvetet separerad från UI, så att riktig väder-API, push-notiser och
AI-bildanalys kan kopplas in senare utan att röra komponenterna:

```
src/
  routes/                 ← Filbaserad routing (TanStack Router). __root.tsx = app-shell,
                            _authenticated/route.tsx = inloggningsgrind + AppLayout för allt
                            därunder. En fil per sida (t.ex. vaxter.$id.index.tsx = /vaxter/:id).
  lib/
    supabase/server-auth.ts    ← requireSupabaseAuth: TanStack Start-middleware som verifierar
                                  JWT:t åt server functions (samma mönster i alla Isaly-appar)
    supabase/auth-attacher.ts  ← klient-middleware som bifogar bearer-token till serverFn-anrop
    feedback.functions.ts      ← exempel på server function-mönstret (se "Feedback" nedan)
  services/
    weatherService.ts   ← WeatherService-interface + MockWeatherService (default) + ApiWeatherService-stub
    ruleEngine.ts        ← Regelmotorn: rena funktioner (frost, vattning, gödsling, skörd) -> RecommendedAction[]
    plantService.ts, careTaskService.ts, harvestService.ts, speciesService.ts,
    weatherSnapshotService.ts, notificationService.ts   ← CRUD mot Supabase (klient-sidan, RLS-skyddat)
    demoData.ts          ← Engångs-seed av exempeldata för nya konton
  hooks/                  ← React Query-hooks + usePlantBoard (kopplar ihop växter+väder+regler)
  components/              ← Ren UI, inga Supabase-anrop eller regellogik direkt i komponenter
```

**Regelmotorn** (`src/services/ruleEngine.ts`) tar `(växt, väder, historik) -> rekommendationer`.
Den är helt ren/testbar och medvetet försiktig med formuleringar — "kontrollera", "börjar
närma sig" — snarare än falskt exakta påståenden.

**WeatherService** har ett dedikerat interface med `getCurrentTemperature`,
`getMinimumTemperature`, `getMaximumTemperature`, `getPrecipitation`, `getForecast` och
`getFrostRisk`. I MVP:t används `MockWeatherService` (deterministisk mockdata per plats/datum).
Sätt `VITE_WEATHER_API_KEY` och implementera `ApiWeatherService` för att koppla in en riktig
väderleverantör (t.ex. SMHI eller OpenWeather) — inget annat i appen behöver ändras.

### Arkitekturmigration (Vite-SPA → TanStack Start)

Appen migrerades från en ren Vite-SPA (React Router, ingen serverdel) till **TanStack Start**
för att följa samma etablerade arkitektur som övriga Isaly-appar, inför kommande AI-funktioner
(växtidentifiering, bildanalys, personliga skötselråd) som kräver att API-nycklar hanteras
server-side och aldrig når klienten.

De andra Isaly-apparna kör TanStack Start via Lovables eget byggpaket
(`@lovable.dev/vite-tanstack-config`), byggt för att köras inuti Lovables plattform
(sandbox-preview, deras Nitro-standardpreset, dev-telemetri). Den här appen hanteras via
GitHub/Claude Code, inte Lovable, så `vite.config.ts` sätter istället ihop samma officiella
byggstenar direkt (`@tanstack/react-start/plugin/vite`, `nitro/vite` med `preset: "vercel"`,
`@tailwindcss/vite`, `vite-tsconfig-paths`, `@vitejs/plugin-react`) — samma ramverk och mönster,
utan beroende på Lovables sandboxspecifika lager.

Referensapp för mönstret: **Isaly Food** (`calorie_tracker`), som redan har server-side
AI-anrop (bildanalys), Supabase Storage-uppladdning, samma
auth-mönster (`requireSupabaseAuth`/`attachSupabaseAuth`) och samma Feedback Hub-integration
via `createServerFn`.

## Kom igång

```bash
cp .env.example .env   # fyll i VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY
npm install
npm run dev
```

Skapa ett konto via inloggningssidan, gå sedan till **Idag** och klicka _"Eller prova med
exempeldata"_* för att fylla kontot med sju exempelväxter, historik och en skörd — så att
dashboarden direkt visar ett exempel på 🔴 akut, 🟡 snart, en kommande skörd och 🟢 inget att
göra.

## Feedback

Appen har en flytande feedback-knapp (`src/components/layout/FeedbackButton.tsx`,
monterad i `AppLayout`) där inloggade användare kan skicka bugg/förslag/annat, plus
en "Min feedback"-vy (`/feedback`, `/feedback/:id`, länkad från Inställningar) som
visar status och svar. Samma mönster och samma serverkod-stil som Hönskoll, Studieplan,
Quick Job Fit och Isaly Food: klienten anropar en **TanStack Start server function**
(`src/lib/feedback.functions.ts`), som autentiserar användaren via `requireSupabaseAuth`
och vidarebefordrar till den centrala **Isaly Feedback Hub** (`isaly-platform`,
`https://feedback.isaly.se`, `POST /api/public/feedback` + `GET /api/public/feedback/mine[/:id]`).
Ingen lokal feedback-tabell i `plant_care`-schemat — allt lagras i hubben.

### Konfigurera Feedback Hub-nyckel

`FEEDBACK_HUB_API_KEY` är en server-hemlighet — sätt den som miljövariabel i Vercel-projektet
(inte `VITE_`-prefixad, så den läcker aldrig till klienten):

```bash
vercel env add FEEDBACK_HUB_API_KEY production
```

Nyckeln är knuten till en rad i `apps`-tabellen i `isaly-platform-prod`-Supabase-projektet
(namn + `api_key`, en rad per app, samma tabell som Hönskoll/Studieplan/Quick Job Fit/
Isaly Food använder). `FEEDBACK_HUB_URL` behöver normalt inte sättas — koden defaultar till
`https://feedback.isaly.se`.

> Tidigare version av den här integrationen körde via en Supabase Edge Function
> (`supabase/functions/feedback-hub`), eftersom appen då saknade en egen serverdel. Den är
> borttagen till förmån för server function-mönstret ovan nu när appen har TanStack Start.

## Databas

Se [`docs/data-model.md`](docs/data-model.md) för hela datamodellen. Kort sammanfattat:

- Allt ligger i ett eget Postgres-schema, **`plant_care`**, i det delade Supabase-projektet
  `isaly-apps-prod` — helt isolerat från andra Isaly-appars tabeller (t.ex. kolliderar det
  inte med `public.notifications` som redan finns för en annan app).
- RLS är på för varje tabell: en användare ser och ändrar bara sina egna rader
  (`user_id = auth.uid()`). `plant_species` är delad referensdata, läsbar för alla inloggade.
- Migrationer finns i [`supabase/migrations`](supabase/migrations) och är redan körda mot
  `isaly-apps-prod`.
- Auth/session är oförändrat av arkitekturmigrationen: Supabase Auth, klient-sidan
  (`src/hooks/useAuth.tsx`), samma som innan. Server functions verifierar samma JWT via
  `requireSupabaseAuth` istället för att lita på RLS ensamt när ett anrop måste gå via servern
  (t.ex. Feedback).

## PWA

Installerbar (`public/site.webmanifest`, ikoner i `public/`), med en handskriven service worker som
serveras av routen `src/routes/sw[.]js.ts` (källan är `src/lib/service-worker.ts`). Den cachar bara
offline-sidan, ikonerna och manifestet, aldrig sidor, API-svar eller persondata. Utan nät visas
`/offline.html`. En ny version väntar tills användaren trycker på Uppdatera
(`src/lib/pwa-update.ts`). Manifestets `id` och routen `/sw.js` får inte ändras.

## Publika sidor och hjälp

`/` (startsidan), `/hjalp` med en sida per avsnitt, `/privacy` och `/terms` är publika,
serverrenderade och finns i `/sitemap.xml`. Allt annat får `noindex` (`src/lib/seo.ts`). Inloggade
börjar på `/idag`. Hjälptexterna ligger i `src/lib/help/content.ts`. Uppdatera dem i samma PR som
ändrar en funktion.

## Användningsstatistik

`src/lib/track-event.ts` skickar några få händelser utan persondata via `/api/public/track` till
Isaly Analytics Hub. Utan `ANALYTICS_HUB_URL` och `ANALYTICS_HUB_API_KEY` skickas inget.

## AI-anropen

Båda AI-funktionerna körs i appens egen serverkod på Vercel, inte i Supabase Edge Functions:

```
Webbläsaren → privat Storage-bucket
            → /api/ai/identify-plant eller /api/ai/diagnose-plant (src/routes/api/ai/)
            → src/server/ai/: månadsgräns → Gemini → validerat svar → raden uppdateras
```

- **Gränser:** `src/lib/ai-plan.ts` är enda platsen för antalet per användare, funktion och
  kalendermånad. Hjälpen och sidan AI-användning läser samma värde.
- **Räkningen** görs i databasen innan något skickas (`reserve_ai_call`), så att samtidiga anrop inte
  kan gå över gränsen. Misslyckade försök räknas inte. Går gränsen inte att läsa skickas inget.
- **Tak för hela appen:** `AI_GLOBAL_MONTHLY_CALL_LIMIT`, annars standardvärdet i `ai-plan.ts`.
- **Modell:** `GEMINI_MODEL_PLANT_IDENTIFICATION` eller `GEMINI_MODEL_PLANT_DIAGNOSIS`, sedan
  `GEMINI_MODEL`, sedan standardmodellen i `src/server/ai/shared/ai-models.ts`.
- **Nycklar** är servervariabler i Vercel, aldrig `VITE_`: `GEMINI_API_KEY` och
  `SUPABASE_SERVICE_ROLE_KEY`. Den senare får gärna vara en ny hemlig nyckel (`sb_secret_...`),
  eftersom Supabase fasar ut de gamla.
- **Uppföljning av kostnad:** [`docs/ai-cost-check.sql`](docs/ai-cost-check.sql).
- **Databastestet:** `scripts/db/verify-ai-usage.sh` kör migrationen mot en tom lokal Postgres.
  Återställning: [`docs/ai-usage-ledger-rollback.sql`](docs/ai-usage-ledger-rollback.sql).

- **Beta på Googles gratisnivå.** Beslut (Isaly): appen är en MVP i beta utan betalfunktion och
  kör därför bara på Googles gratisnivå. Håll fakturering avstängd på nyckelns projekt
  (kontrollera i Google AI Studio, repot visar det inte). Gratiskvoten är då också ett tak för
  kostnaden. Avvägning: appen skickar användarfoton och fritext om symptom till Google, och
  Googles villkor för gratisnivån kan tillåta att inskickat innehåll används för att förbättra
  Googles produkter och granskas av människor (**inte verifierat mot originalvillkoren**,
  <https://ai.google.dev/gemini-api/terms>). Beslutet ska tas om före öppen lansering eller
  betalfunktioner (projekt med fakturering, ej Contributor Tier).
- **Vad som skickas till Gemini:** ett foto (nedskalat till max 1568 px och omkodat som JPEG i
  webbläsaren, vilket tar bort EXIF/GPS), växtens namn/art, inomhus/utomhus och användarens
  egen symptombeskrivning (diagnos). Inget användar-id, ingen plats och inga andra uppgifter.
  Fel från Google loggas bara som statuskod, aldrig svarskroppen.
- **Kostnadsskydd:** gränserna ovan, bildstorlek högst 8 MB och ett tak för svarets längd.
  Gratiskvoten är det yttre taket. Om fakturering aktiveras behövs en budget med larm i Google
  Cloud. Ett budgetlarm är en avisering, **inte en hård spärr**.

## AI-växtidentifiering

Användaren tar eller väljer ett foto av en växt, AI föreslår en art, och användaren bekräftar eller
rättar resultatet innan en växt sparas.

- **`src/services/plantIdentificationService.ts`** är domänfunktionen (`identifyPlant(userId, file)`).
  AI-leverantören finns bara i `src/server/ai/`.
- Foto laddas upp till en **privat** Storage-bucket (`plant-identification-photos`,
  `{user_id}/{identification_id}/photo.jpg`) innan analys; efter bekräftelse återanvänds samma
  foto som växtens publika `photo_url` via befintliga `storageService.uploadPhoto`.
- Confidence-nivåer, alternativ och observationer visas enligt tre trösklar (hög/medel/låg) —
  se `src/lib/plantIdentification.ts`. Ingen sjukdomsdiagnos: det är en medvetet separat,
  kommande funktion.
- Inget sparas permanent förrän användaren uttryckligen bekräftar — se
  `src/routes/_authenticated/vaxter.ny.tsx` och `vaxter.identifiera.tsx`.

Se [`docs/data-model.md`](docs/data-model.md) för `plant_identifications`/`ai_identification_log`
och de nya fälten på `plants`.

## Sjukdomsdiagnos

AI-baserad diagnos av sjukdomar, skadedjur och näringsbrist från foto — samma AI-mönster som
växtidentifieringen ovan (egen serverkod, Gemini Vision, Zod-validerat strukturerat resultat), men en **helt separat analys**, explicit avgränsad från identifieringsfunktionen redan
i ursprungsspecen: identifiering avgör _vilken art_ en obekräftad växt är, diagnos bedömer _vad som
är fel_ på en växt användaren redan har sparat. De delar inget AI-anrop, ingen tabell och ingen
Storage-bucket.

```
Plant Care UI (växtens sida) → privat Storage-bucket (plant-diagnosis-photos)
                             → /api/ai/diagnose-plant (src/server/ai/diagnose-plant)
                             → Gemini Vision → Zod-validerat strukturerat resultat
                             → plant_diagnoses (AI:ns bedömning)
                             → användaren sparar (till växtens historik) eller stänger utan att spara
```

- **`src/services/plantDiagnosisService.ts`** är domänfunktionen (`diagnosePlant(userId, plantId,
file, symptomDescription)`); AI-leverantören lever bara i
  `src/server/ai/diagnose-plant/`, med sin egen prompt som uttryckligen instrueras
  att **inte** identifiera växtart — det är identifieringens jobb.
- Input är ett foto av en redan sparad växt, en valfri fritextbeskrivning av symptom
  användaren skriver in, och den kontext appen redan känner till om växten (art, inne/ute) —
  ingen ny väderintegration.
- Resultatet klassificeras som `disease`, `pest`, `nutrient_deficiency`, `environmental`,
  `healthy` (växten ser frisk ut) eller `unknown` (bilden räcker inte för en bedömning), med en
  allvarlighetsgrad (`low`/`medium`/`high`, `null` för frisk/osäker), en kort beskrivning och
  konkreta åtgärder — se `src/lib/plantDiagnosis.ts`.
- Foto laddas upp till en **privat** Storage-bucket (`plant-diagnosis-photos`,
  `{user_id}/{diagnosis_id}/photo.jpg`), precis som identifieringsfoton — men återanvänds aldrig
  som en publik bild, eftersom en diagnos aldrig skapar eller ändrar något annat än sig själv.
- Inget sparas som historik förrän användaren uttryckligen väljer "Spara i växtens historik"; annars
  raderas foto och rad när användaren stänger eller tar en ny bild — se
  `src/routes/_authenticated/vaxter.$id.diagnos.tsx` och fliken "Diagnos" på växtens sida
  (`vaxter.$id.index.tsx`).

Se [`docs/data-model.md`](docs/data-model.md) för `plant_diagnoses`/`ai_diagnosis_log`.

## Vad som är kvar för nästa steg

Arkitekturen är förberedd, men inte implementerad, för:

- **Riktig väderdata** — byt `createWeatherService()` mot en `ApiWeatherService`-implementation.
- **Riktiga push-notiser** — `notifications`-tabellen och `notificationService.ts` skriver redan
  strukturerade rader (titel, prioritet, växt, status); en sender som läser `status = 'pending'`
  och skickar via webbpush/FCM kan läggas till utan att röra resten av appen.
- **Naturligt språk** ("Vad behöver jag göra i trädgården den här veckan?") — kan byggas ovanpå
  `usePlantBoard()`, som redan sammanställer växter, väder, kalender och skördeperiod till en
  enda lista av rekommendationer.
