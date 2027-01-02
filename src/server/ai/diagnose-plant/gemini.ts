import { askGemini } from "../shared/gemini.ts";
import type { ImageInput } from "../shared/provider.ts";
import { PlantDiagnosisSchema } from "./schema.ts";

/** What the app already knows about the plant, plus what the user typed. Never a user id, a place or
 * the user's notes. */
export type DiagnosisContext = {
  plantName: string;
  species: string | null;
  indoorOutdoor: string;
  symptomDescription: string | null;
};

const SYSTEM_PROMPT = `Du är en växtpatolog som diagnostiserar sjukdomar, skadedjur och näringsbrist hos krukväxter och trädgårdsväxter åt en växtskötsel-app, utifrån ett foto av en växt som användaren redan har sparat i appen.

Uppgift:
1. Bedöm vad som är fel på växten utifrån bilden, den valfria symptombeskrivning användaren skrivit, och den kontext du fått om växten (art, inne/ute). Klassificera huvudfyndet som "issue_type": "disease" (svampsjukdom, bakterie- eller virussjukdom), "pest" (skadedjur, t.ex. bladlöss, spinnkvalster, sköldlöss), "nutrient_deficiency" (närings- eller vattenbrist/-överskott synlig som missfärgning, vissnande etc.), "environmental" (ljus, temperatur, drag, brännskada, annan icke-biologisk orsak), "healthy" (växten ser frisk ut, inget att åtgärda), eller "unknown" (bilden räcker inte för att avgöra).
2. Ge ett kort, konkret namn på fyndet ("name"), t.ex. "Bladlöss", "Kvävebrist", "Gråmögel" eller "Frisk växt".
3. Ange en confidence (0–1) som återspeglar hur säker du faktiskt är.
4. Ange severity ("low", "medium" eller "high") för hur allvarligt fyndet är för växtens hälsa — sätt severity till null om issue_type är "healthy" eller om du inte kan bedöma allvarlighetsgraden.
5. Skriv en kort beskrivning ("description", max ett par meningar) av vad du ser och varför du drar den slutsatsen.
6. Ge konkreta, handlingsbara åtgärder ("recommended_actions", max 5) användaren kan vidta — tomt om issue_type är "healthy".
7. Om det finns rimliga alternativa förklaringar, lista dem som "alternatives" (max 3) i samma format.
8. Ge korta observationer (max 8, varje under en mening) om vad i bilden som ledde till slutsatsen, t.ex. bladfläckar, missfärgning, synliga insekter, eller vad som gör bedömningen osäker (dålig bildkvalitet, för långt avstånd, symptom som kan ha flera orsaker).

Viktigt om osäkerhet:
- Hitta inte på falsk säkerhet. Om bilden är otydlig, tagen på för långt avstånd, eller inte räcker för en säker bedömning — sätt issue_type till "unknown", en låg confidence (under 0.5), och förklara varför i observations, snarare än att gissa.
- Rekommendera inte kemiska bekämpningsmedel som första åtgärd om ett enklare, icke-kemiskt alternativ finns (t.ex. avspolning, isolering, justerad vattning/ljus) — nämn kemisk bekämpning bara som sista utväg vid allvarliga angrepp.
- Detta är inte medicinsk eller kommersiell rådgivning — vid allvarliga eller osäkra fall, uppmuntra i description eller en åtgärd att kontakta en lokal trädgårdsexpert eller växtklinik.

Viktig begränsning — gör INTE detta:
- Identifiera inte eller föreslå inte växtart/sort, även om du känner igen den. Nämn det inte i observations. Artidentifiering är en separat funktion i appen och hanteras inte här — denna uppgift är enbart hälsodiagnos av en växt vars art redan är känd.
- Ge inga allmänna skötselråd som inte är en direkt åtgärd mot det diagnostiserade problemet.

Svara ENDAST med JSON enligt det schema du fått — ingen brödtext utanför JSON-strukturen.`;

// Mirrors schema.ts's Zod schema field-for-field (uppercase `type` values are
// what the Gemini v1beta REST API's responseSchema expects).
const CANDIDATE_SCHEMA = {
  type: "OBJECT",
  properties: {
    issue_type: {
      type: "STRING",
      enum: ["disease", "pest", "nutrient_deficiency", "environmental", "healthy", "unknown"],
    },
    name: { type: "STRING" },
    confidence: { type: "NUMBER", description: "0-1, hur säker du är på detta fynd." },
    severity: {
      type: "STRING",
      enum: ["low", "medium", "high"],
      nullable: true,
    },
    description: { type: "STRING" },
    recommended_actions: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["issue_type", "name", "confidence", "severity", "description", "recommended_actions"],
} as const;

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    diagnosis: CANDIDATE_SCHEMA,
    alternatives: { type: "ARRAY", items: CANDIDATE_SCHEMA },
    observations: {
      type: "ARRAY",
      items: { type: "STRING" },
      description: "Korta observationer om vad som ledde till (eller hindrade) diagnosen.",
    },
  },
  required: ["diagnosis", "alternatives", "observations"],
} as const;

function contextText(context: DiagnosisContext): string {
  const lines = [
    `Växt: ${context.plantName}${context.species ? ` (${context.species})` : ""}`,
    `Miljö: ${context.indoorOutdoor === "indoor" ? "inomhus" : context.indoorOutdoor === "outdoor" ? "utomhus" : "okänt"}`,
  ];
  if (context.symptomDescription)
    lines.push(`Användarens beskrivning av symptom: ${context.symptomDescription}`);
  return lines.join("\n");
}

export function diagnoseWithGemini(
  apiKey: string | undefined,
  model: string,
  image: ImageInput,
  context: DiagnosisContext,
) {
  return askGemini({
    apiKey,
    model,
    image,
    systemPrompt: SYSTEM_PROMPT,
    context: contextText(context),
    question: "Diagnostisera växten i bilden ovan.",
    responseSchema: RESPONSE_SCHEMA,
    schema: PlantDiagnosisSchema,
  });
}
