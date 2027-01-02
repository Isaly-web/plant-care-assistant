// Which model each AI feature uses (Isaly App Foundation, "AI usage and quotas"). The one place that
// turns the server environment variables into a model name; the gateway (ai-gateway.ts) asks this
// for every call and reports the choice to Analytics Hub, so a misconfiguration shows up there.
//
// First set and valid value wins: GEMINI_MODEL_<FEATURE> (GEMINI_MODEL_PLANT_IDENTIFICATION,
// GEMINI_MODEL_PLANT_DIAGNOSIS), then GEMINI_MODEL, then GEMINI_DEFAULT_MODEL.
// A value that is not a model name (for example an API key pasted into the wrong variable) is
// skipped and never sent or logged, only the variable's name. So is a retired model: the provider
// refuses every request to it, so falling back keeps the feature working until the value changes.

import { isModelName, isRetiredModel } from "@isaly/app-foundation/ai";
import type { AiFeature } from "@/lib/ai-plan";

/** The caller passes how to read a variable, so tests can give their own. */
export type EnvGet = (name: string) => string | undefined;

/** The only provider. */
export const AI_PROVIDER = "gemini";

// A new default needs a price in the shared table (@isaly/app-foundation/ai) first.
export const GEMINI_DEFAULT_MODEL = "gemini-3.5-flash";

export type AiModelChoice = {
  model: string;
  source: "feature" | "shared" | "default";
  /** A set variable was skipped because its value is not a model name. */
  skippedInvalid: boolean;
  /** A set variable named a retired model and was skipped. */
  skippedRetired: boolean;
};

export function aiModelChoice(feature: AiFeature, env: EnvGet): AiModelChoice {
  const skipped = { skippedInvalid: false, skippedRetired: false };
  const candidates = [
    { name: `GEMINI_MODEL_${feature.toUpperCase()}`, source: "feature" },
    { name: "GEMINI_MODEL", source: "shared" },
  ] as const;
  for (const { name, source } of candidates) {
    const value = env(name)?.trim();
    if (!value) continue;
    if (!isModelName(value)) {
      skipped.skippedInvalid = true;
      console.error(`[ai-models] ${name} is not a model name; ignoring it`);
    } else if (isRetiredModel(value)) {
      skipped.skippedRetired = true;
      console.error(`[ai-models] ${name} names a retired model; ignoring it`);
    } else {
      return { model: value, source, ...skipped };
    }
  }
  return { model: GEMINI_DEFAULT_MODEL, source: "default", ...skipped };
}
