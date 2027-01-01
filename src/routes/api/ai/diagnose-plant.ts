// POST /api/ai/diagnose-plant: the signed-in user's AI call, sent through the AI gateway
// (src/server/ai/shared/ai-gateway.ts). The bearer token is the user's Supabase session, checked by
// the handler before anything else.
import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { handleDiagnosePlant } from "@/server/ai/diagnose-plant/handler";

export const Route = createFileRoute("/api/ai/diagnose-plant")({
  server: {
    handlers: {
      POST: async ({ request }) => handleDiagnosePlant(request),
    },
  },
});
