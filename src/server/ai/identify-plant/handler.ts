// POST /api/ai/identify-plant { identificationId }: which plant is in the photo.
import { handlePhotoAnalysis } from "../shared/photo-analysis.ts";
import { identifyWithGemini } from "./gemini.ts";
import type { PlantCandidate, PlantIdentification } from "./schema.ts";

/** snake_case (AI schema and database) to camelCase (the app). */
const toClient = (c: PlantCandidate) => ({
  scientificName: c.scientific_name,
  commonName: c.common_name,
  confidence: c.confidence,
});

export function handleIdentifyPlant(req: Request): Promise<Response> {
  return handlePhotoAnalysis<object, PlantIdentification>(req, {
    feature: "plant_identification",
    idField: "identificationId",
    table: "plant_identifications",
    bucket: "plant-identification-photos",
    columns:
      "id, storage_path, status, ai_scientific_name, ai_common_name, ai_confidence, ai_alternatives, ai_observations",
    notFound: "Identifieringen hittades inte.",
    saveFailed: "Kunde inte spara identifieringen.",
    savedAnswer: (row) =>
      row.status === "completed" || row.status === "confirmed"
        ? {
            identification: {
              scientificName: row.ai_scientific_name,
              commonName: row.ai_common_name,
              confidence: row.ai_confidence,
            },
            alternatives: ((row.ai_alternatives ?? []) as PlantCandidate[]).map(toClient),
            observations: row.ai_observations ?? [],
          }
        : null,
    loadContext: async () => ({}),
    contextNotFound: "Identifieringen hittades inte.",
    analyze: (apiKey, model, image) => identifyWithGemini(apiKey, model, image),
    toColumns: (a) => ({
      ai_scientific_name: a.identification.scientific_name,
      ai_common_name: a.identification.common_name,
      ai_confidence: a.identification.confidence,
      ai_alternatives: a.alternatives,
      ai_observations: a.observations,
      identified_at: new Date().toISOString(),
    }),
    toAnswer: (a) => ({
      identification: toClient(a.identification),
      alternatives: a.alternatives.map(toClient),
      observations: a.observations,
    }),
  });
}
