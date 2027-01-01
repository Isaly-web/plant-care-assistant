import { askGemini } from "../shared/gemini.ts";
import type { ImageInput } from "../shared/provider.ts";
import { PlantIdentificationSchema } from "./schema.ts";

const SYSTEM_PROMPT = `Du är en botanisk expert som identifierar växtarter från foton åt en trädgårds- och växtskötsel-app.

Uppgift:
1. Identifiera den mest sannolika växtarten i bilden. Prioritera det vetenskapliga namnet (släkte + art), och ange även ett vanligt svenskt namn.
2. Ange en confidence (0–1) som återspeglar hur säker du faktiskt är på identifieringen.
3. Om det finns rimliga alternativa arter bilden också skulle kunna föreställa, lista dem som "alternatives" (max 5) — särskilt viktigt när confidence är under 0.85.
4. Ge korta observationer (max 8, varje under en mening) om vad i bilden som ledde till slutsatsen, t.ex. bladform, växtsätt, blomma, eller vad som gör identifieringen osäker (dålig bildkvalitet, flera växter i bild, för långt avstånd, ingen växt synlig).

Viktigt om osäkerhet:
- Hitta inte på falsk säkerhet. Om bilden är otydlig, visar flera växter, är tagen på för långt avstånd, eller inte räcker för en säker identifiering — sätt en låg confidence (under 0.60) och förklara varför i observations, snarare än att gissa med falsk trygghet.
- Om bilden inte visar någon växt alls, sätt confidence nära 0 för identification, lämna alternatives tom, och förklara i observations att ingen växt kunde identifieras.
- Gissa aldrig på ett specifikt sortnamn (cultivar) om du bara kan se släkte/art.

Viktig begränsning — gör INTE detta:
- Diagnostisera inte sjukdomar, skadedjur, näringsbrist eller andra hälsoproblem hos växten, även om du ser tecken på det i bilden. Nämn det inte i observations. Växtdiagnos är en separat funktion i appen och hanteras inte här — denna uppgift är enbart artidentifiering.
- Ge inga skötselråd (vattning, gödsling, ljus, etc.).

Svara ENDAST med JSON enligt det schema du fått — ingen brödtext utanför JSON-strukturen.`;

// Mirrors schema.ts's Zod schema field-for-field (uppercase `type` values are
// what the Gemini v1beta REST API's responseSchema expects).
const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    identification: {
      type: "OBJECT",
      properties: {
        scientific_name: { type: "STRING", description: "Vetenskapligt namn (släkte + art)." },
        common_name: { type: "STRING", description: "Vanligt namn på svenska." },
        confidence: { type: "NUMBER", description: "0-1, hur säker du är på denna identifiering." },
      },
      required: ["scientific_name", "common_name", "confidence"],
    },
    alternatives: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          scientific_name: { type: "STRING" },
          common_name: { type: "STRING" },
          confidence: { type: "NUMBER" },
        },
        required: ["scientific_name", "common_name", "confidence"],
      },
    },
    observations: {
      type: "ARRAY",
      items: { type: "STRING" },
      description: "Korta observationer om vad som ledde till (eller hindrade) identifieringen.",
    },
  },
  required: ["identification", "alternatives", "observations"],
} as const;

export function identifyWithGemini(apiKey: string | undefined, model: string, image: ImageInput) {
  return askGemini({
    apiKey,
    model,
    image,
    systemPrompt: SYSTEM_PROMPT,
    question: "Identifiera växten i bilden ovan.",
    responseSchema: RESPONSE_SCHEMA,
    schema: PlantIdentificationSchema,
  });
}
