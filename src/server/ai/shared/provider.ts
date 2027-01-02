// What the AI features share about their provider: the picture sent, the token counts reported and
// the one error type the handlers and the gateway understand.

export type ImageInput = {
  /** e.g. "image/jpeg" */
  mediaType: string;
  base64: string;
};

/** As reported by the provider, never estimated. `model` is the model that actually answered. */
export type AnalyzeUsage = {
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  thinkingTokens?: number;
  totalTokens?: number;
};

export type ProviderErrorCode =
  "missing_api_key" | "invalid_response" | "rate_limit" | "timeout" | "provider_error";

/** Thrown by providers on any failure. `message` is safe to show users; `technicalDetail` is for
 * server-side logs only (no API keys, no provider payloads). `retryable` marks an answer that means
 * "briefly unavailable", which the gateway may send once more. `usage` is set when the provider
 * answered, and charged, but the answer could not be used. */
export class ProviderError extends Error {
  constructor(
    readonly code: ProviderErrorCode,
    message: string,
    readonly technicalDetail?: unknown,
    readonly retryable: boolean = false,
    readonly usage?: AnalyzeUsage,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}
