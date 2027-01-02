// Server-only configuration for the AI routes (src/routes/api/ai/*). The AI runs in the app's own
// server code on Vercel (Isaly App Foundation, "AI usage and quotas"), so every secret is a
// server-side environment variable of the Vercel project, never VITE_-prefixed:
//   GEMINI_API_KEY, GEMINI_MODEL[_<FEATURE>], AI_GLOBAL_MONTHLY_CALL_LIMIT,
//   SUPABASE_SERVICE_ROLE_KEY, ANALYTICS_HUB_URL, ANALYTICS_HUB_API_KEY.

/** One server-side environment variable, trimmed; undefined when unset or empty. */
export function serverEnv(name: string): string | undefined {
  const value = typeof process === "undefined" ? undefined : process.env[name];
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

// Vite inlines import.meta.env only for literal property names, so these stay literal.
/** The project URL: the same one the browser client uses. */
export function supabaseUrl(): string | undefined {
  return serverEnv("SUPABASE_URL") ?? import.meta.env["VITE_SUPABASE_URL"];
}

/** The publishable key: requests made with it act as the signed-in user (RLS applies). */
export function supabasePublishableKey(): string | undefined {
  return import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
}
