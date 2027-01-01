// The project's publishable API key (sb_publishable_...), which replaces the legacy anon key.
// `publishableKeysJson` is SUPABASE_PUBLISHABLE_KEYS, a JSON object of key name to key that
// Supabase sets for every edge function. Pure. The same file is in identify-plant and
// diagnose-plant, because each function is deployed on its own.

/** The key named "default", otherwise the first publishable key, or null when there is none. */
export function publishableKey(publishableKeysJson: string | undefined): string | null {
  if (!publishableKeysJson) return null;
  try {
    const keys = (JSON.parse(publishableKeysJson) ?? {}) as Record<string, unknown>;
    const found = [keys["default"], ...Object.values(keys)].find(
      (key) => typeof key === "string" && key.startsWith("sb_publishable_"),
    );
    return (found as string | undefined) ?? null;
  } catch {
    return null;
  }
}
