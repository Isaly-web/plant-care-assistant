import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { serverEnv, supabaseUrl } from "./env.ts";

/** A Supabase client on the app's own schema (service-role or user). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AppDb = SupabaseClient<any, "public", "plant_care", any, any>;

/** Service-role client on the app's own schema, or null when the key is missing (callers fail
 * closed). Server-only: used by the AI routes (src/routes/api/ai/*), never imported by a component
 * or a client module. */
export function adminClient() {
  const url = supabaseUrl();
  const key = serverEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return null;
  return createClient(url, key, {
    db: { schema: "plant_care" },
    auth: { persistSession: false },
  });
}
