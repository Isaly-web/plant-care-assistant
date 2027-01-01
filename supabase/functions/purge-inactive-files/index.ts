import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { authorizedSecretKey } from "./auth.ts";
import { purgeInactiveFiles } from "./purge.ts";

// POST /functions/v1/purge-inactive-files — removes plant photos after 12 months of inactivity
// (backlog B3). Only callable with one of the project's secret API keys in the `apikey` header
// (pg_cron via Vault); the publishable key is public and never accepted. Body {"dryRun": true} only
// reports. Deploy with verify_jwt on (the caller also sends the key as a bearer token to pass it;
// auth.ts is the real check), as plant-care-purge-inactive-files. NOT scheduled until a lawyer has
// confirmed the period; run a dry run first.

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL");
  const secretKey = await authorizedSecretKey(
    req.headers.get("apikey"),
    Deno.env.get("SUPABASE_SECRET_KEYS"),
  );
  if (!url || !secretKey) return json({ error: "Unauthorized" }, 401);
  let dryRun = false;
  try {
    dryRun = ((await req.json()) as { dryRun?: unknown })?.dryRun === true;
  } catch {
    /* empty body = real run */
  }
  try {
    const admin = createClient(url, secretKey, {
      db: { schema: "plant_care" },
      auth: { persistSession: false },
    });
    return json(await purgeInactiveFiles(admin, { dryRun }));
  } catch {
    return json({ error: "Purge failed" }, 500);
  }
});
