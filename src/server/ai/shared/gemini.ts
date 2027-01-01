// One Gemini request with a picture and a JSON schema, used by both AI features. The feature owns
// its prompt, response schema and validation; this owns the HTTP call, its time limit, how each
// failure is classified and the token counts.
import type { z } from "zod";
import { ProviderError, type AnalyzeUsage, type ImageInput } from "./provider.ts";

const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
export const GEMINI_TIMEOUT_MS = 30_000;
const MAX_OUTPUT_TOKENS = 2048;
/** HTTP answers that mean "briefly unavailable" (Isaly App Foundation, "AI usage and quotas"). */
const RETRYABLE_STATUS = [500, 502, 503, 504];

const UNREADABLE = "Kunde inte tolka AI-svaret.";

export type GeminiRequest<S extends z.ZodTypeAny> = {
  apiKey: string | undefined;
  model: string;
  systemPrompt: string;
  image: ImageInput;
  /** What the app already knows about the plant, sent before the picture. */
  context?: string;
  /** Sent after the picture. */
  question: string;
  /** What Gemini is told to answer with; `schema` validates the answer independently. */
  responseSchema: object;
  schema: S;
};

type GeminiAnswer = {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    finishReason?: string;
  }>;
  promptFeedback?: { blockReason?: string };
  modelVersion?: string;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
    totalTokenCount?: number;
  };
};

export async function askGemini<S extends z.ZodTypeAny>(
  req: GeminiRequest<S>,
): Promise<{ analysis: z.output<S>; usage: AnalyzeUsage }> {
  if (!req.apiKey) {
    throw new ProviderError(
      "missing_api_key",
      "AI-funktionen är inte konfigurerad ännu. Kontakta support.",
    );
  }
  const answer = await send(req, req.apiKey);
  const tokens = answer.usageMetadata;
  const usage: AnalyzeUsage = {
    model: answer.modelVersion ?? req.model,
    inputTokens: tokens?.promptTokenCount,
    outputTokens: tokens?.candidatesTokenCount,
    thinkingTokens: tokens?.thoughtsTokenCount,
    totalTokens: tokens?.totalTokenCount,
  };
  const unusable = (message: string, detail: string) =>
    new ProviderError("invalid_response", message, detail, false, usage);

  const blockReason = answer.promptFeedback?.blockReason;
  if (blockReason) {
    throw unusable(
      "Bilden kunde inte analyseras av säkerhetsskäl. Försök med en annan bild.",
      `Gemini blockReason: ${blockReason}`,
    );
  }
  const candidate = answer.candidates?.[0];
  const text = candidate?.content?.parts?.find((p) => p.text && !p.thought)?.text;
  if (!text) {
    throw unusable(
      UNREADABLE,
      `no text part (finishReason: ${candidate?.finishReason ?? "unknown"})`,
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    // The parser's own message quotes the answer, so it is not logged.
    throw unusable(
      UNREADABLE,
      `answer is not JSON (finishReason: ${candidate?.finishReason ?? "unknown"})`,
    );
  }
  const result = req.schema.safeParse(parsed);
  if (!result.success) {
    const fields = result.error.issues.map((i) => `${i.path.join(".")}: ${i.code}`);
    throw unusable(UNREADABLE, `validation: ${fields.join("; ").slice(0, 500)}`);
  }
  return { analysis: result.data, usage };
}

async function send(req: GeminiRequest<z.ZodTypeAny>, apiKey: string): Promise<GeminiAnswer> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE}/${req.model.replace(/^models\//, "")}:generateContent`, {
      method: "POST",
      signal: controller.signal,
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              { text: req.systemPrompt },
              ...(req.context ? [{ text: req.context }] : []),
              { inlineData: { mimeType: req.image.mediaType, data: req.image.base64 } },
              { text: req.question },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: req.responseSchema,
          temperature: 0.2,
          maxOutputTokens: MAX_OUTPUT_TOKENS,
        },
      }),
    });
    if (res.status === 429) {
      throw new ProviderError(
        "rate_limit",
        "Många använder AI-tjänsten just nu. Vänta en stund och försök igen.",
        "Gemini HTTP 429",
      );
    }
    if (!res.ok) {
      const retryable = RETRYABLE_STATUS.includes(res.status);
      // Status only: the response body can echo the request (photo context, symptom text).
      throw new ProviderError(
        "provider_error",
        retryable
          ? "AI-tjänsten är överbelastad just nu. Försök igen om en liten stund."
          : "AI-tjänsten kunde inte analysera bilden.",
        `Gemini HTTP ${res.status}`,
        retryable,
      );
    }
    return (await res.json()) as GeminiAnswer;
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    const name = error instanceof Error ? error.name : "unknown";
    if (name === "AbortError") {
      throw new ProviderError(
        "timeout",
        "Det tog för lång tid att analysera bilden. Försök igen.",
        `no answer within ${GEMINI_TIMEOUT_MS} ms`,
      );
    }
    throw new ProviderError("provider_error", "Kunde inte nå AI-tjänsten.", name);
  } finally {
    clearTimeout(timeout);
  }
}
