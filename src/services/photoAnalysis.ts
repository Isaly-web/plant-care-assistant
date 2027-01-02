import { postAi } from "@/lib/ai-api";

// Bounds the whole client-side pipeline (compress -> upload -> insert -> AI route), so a step that
// never settles still ends in a visible error (observed in production: compressImage()'s
// createImageBitmap()/canvas.toBlob()). Longer than the server's own worst case: a first request
// of at most 20 s, a pause and one resend of at most 30 s.
export const CLIENT_TIMEOUT_MS = 75_000;

/** Codes that mean nothing was sent to the AI, so the uploaded photo has no use. */
const REFUSED = ["ai_limit_reached", "ai_not_in_plan", "ai_unavailable"];

export function withClientTimeout<T>(promise: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Det tog för lång tid att analysera bilden. Försök igen.")),
      CLIENT_TIMEOUT_MS,
    );
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/** Asks one of the app's AI routes about an uploaded photo. Throws with the message the server
 * chose (each says whether anything was counted), or `fallback` when it sent none. `discard` removes
 * the upload when the call was refused before anything was sent. */
export async function analyzeUploadedPhoto<T>(
  route: "identify-plant" | "diagnose-plant",
  body: object,
  fallback: string,
  discard: () => Promise<void>,
): Promise<T> {
  const answer = await postAi<T>(route, body).catch(() => null);
  if (answer?.ok && answer.data) return answer.data;
  const error = (answer && !answer.ok ? answer.body : null) as {
    error?: unknown;
    code?: unknown;
  } | null;
  if (REFUSED.includes(String(error?.code))) await discard().catch(() => {});
  throw new Error(typeof error?.error === "string" ? error.error : fallback);
}
