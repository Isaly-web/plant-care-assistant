// POST /api/ai/diagnose-plant { diagnosisId }: what is wrong with one of the user's plants.
import { handlePhotoAnalysis } from "../shared/photo-analysis.ts";
import { diagnoseWithGemini, type DiagnosisContext } from "./gemini.ts";
import type { DiagnosisCandidate, PlantDiagnosis } from "./schema.ts";

/** snake_case (AI schema and database) to camelCase (the app). */
const toClient = (c: DiagnosisCandidate) => ({
  issueType: c.issue_type,
  name: c.name,
  confidence: c.confidence,
  severity: c.severity,
  description: c.description,
  recommendedActions: c.recommended_actions,
});

export function handleDiagnosePlant(req: Request): Promise<Response> {
  return handlePhotoAnalysis<DiagnosisContext, PlantDiagnosis>(req, {
    feature: "plant_diagnosis",
    idField: "diagnosisId",
    table: "plant_diagnoses",
    bucket: "plant-diagnosis-photos",
    columns:
      "id, plant_id, storage_path, symptom_description, status, ai_issue_type, ai_name, ai_confidence, ai_severity, ai_description, ai_recommended_actions, ai_alternatives, ai_observations",
    notFound: "Diagnosen hittades inte.",
    saveFailed: "Kunde inte spara diagnosen.",
    savedAnswer: (row) =>
      row.status === "completed" || row.status === "acknowledged"
        ? {
            diagnosis: {
              issueType: row.ai_issue_type,
              name: row.ai_name,
              confidence: row.ai_confidence,
              severity: row.ai_severity,
              description: row.ai_description,
              recommendedActions: row.ai_recommended_actions ?? [],
            },
            alternatives: ((row.ai_alternatives ?? []) as DiagnosisCandidate[]).map(toClient),
            observations: row.ai_observations ?? [],
          }
        : null,
    loadContext: async (db, row) => {
      const { data: plant, error } = await db
        .from("plants")
        .select("name, species, indoor_outdoor")
        .eq("id", row.plant_id)
        .maybeSingle();
      if (error || !plant) return null;
      return {
        plantName: plant.name,
        species: plant.species,
        indoorOutdoor: plant.indoor_outdoor,
        symptomDescription: row.symptom_description,
      };
    },
    contextNotFound: "Växten hittades inte.",
    analyze: diagnoseWithGemini,
    toColumns: (a) => ({
      ai_issue_type: a.diagnosis.issue_type,
      ai_name: a.diagnosis.name,
      ai_confidence: a.diagnosis.confidence,
      ai_severity: a.diagnosis.severity,
      ai_description: a.diagnosis.description,
      ai_recommended_actions: a.diagnosis.recommended_actions,
      ai_alternatives: a.alternatives,
      ai_observations: a.observations,
      diagnosed_at: new Date().toISOString(),
    }),
    toAnswer: (a) => ({
      diagnosis: toClient(a.diagnosis),
      alternatives: a.alternatives.map(toClient),
      observations: a.observations,
    }),
  });
}
