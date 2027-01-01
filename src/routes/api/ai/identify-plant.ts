// POST /api/ai/identify-plant: the signed-in user's AI call, sent through the AI gateway
// (src/server/ai/shared/ai-gateway.ts). The bearer token is the user's Supabase session, checked by
// the handler before anything else.
import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { handleIdentifyPlant } from "@/server/ai/identify-plant/handler";

export const Route = createFileRoute("/api/ai/identify-plant")({
  server: {
    handlers: {
      POST: async ({ request }) => handleIdentifyPlant(request),
    },
  },
});
