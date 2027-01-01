// The order of an AI call about a photo (Isaly App Foundation, "AI limits"), shared by plant
// identification and plant diagnosis:
//  1. everything that needs no AI: sign-in, the row, a saved answer that still applies, the photo,
//  2. a reserved place in the user's allowance and the app-wide budget (ai-gateway.ts),
//  3. the request, and the answer saved on the row,
//  4. the reservation closed as succeeded (counts) or failed (never counts), also if code throws.
//
// The row and the photo are read and written with the user's own session, so row level security
// decides what they can reach. Only the usage ledger uses the service role.
import { createClient } from "@supabase/supabase-js";
import type { AiFeature } from "@/lib/ai-plan";
import { adminClient, type AppDb } from "./admin.ts";
import { openAiCall, type AiCall } from "./ai-gateway.ts";
import { quotaError } from "./ai-quota.ts";
import { serverEnv, supabasePublishableKey, supabaseUrl } from "./env.ts";
import { ProviderError, type AnalyzeUsage, type ImageInput } from "./provider.ts";

// The app scales photos down before uploading them (src/lib/imageProcessing.ts); this stops
// whatever else reaches Storage before a place in the allowance is taken.
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- rows are read untyped, per feature
type Row = Record<string, any>;

export type PhotoFeature<Context, Analysis> = {
  feature: AiFeature;
  /** The id in the request body, e.g. "identificationId". */
  idField: string;
  table: string;
  bucket: string;
  columns: string;
  notFound: string;
  saveFailed: string;
  /** The answer already stored on the row, or null when there is none. */
  savedAnswer: (row: Row) => object | null;
  /** What the prompt needs besides the photo; null when it cannot be read. */
  loadContext: (db: AppDb, row: Row) => Promise<Context | null>;
  contextNotFound: string;
  analyze: (
    apiKey: string | undefined,
    model: string,
    image: ImageInput,
    context: Context,
  ) => Promise<{ analysis: Analysis; usage: AnalyzeUsage }>;
  toColumns: (analysis: Analysis) => Row;
  toAnswer: (analysis: Analysis) => object;
};

const STATUS: Record<ProviderError["code"], number> = {
  missing_api_key: 500,
  invalid_response: 422,
  rate_limit: 429,
  timeout: 504,
  provider_error: 502,
};

const json = (body: unknown, status = 200) => Response.json(body, { status });

export async function handlePhotoAnalysis<Context, Analysis>(
  req: Request,
  spec: PhotoFeature<Context, Analysis>,
): Promise<Response> {
  const authorization = req.headers.get("Authorization");
  if (!authorization) return json({ error: "Du behöver logga in igen." }, 401);
  const url = supabaseUrl();
  const publishableKey = supabasePublishableKey();
  if (!url || !publishableKey) return json(quotaError("ai_unavailable", spec.feature), 503);

  const db: AppDb = createClient(url, publishableKey, {
    global: { headers: { Authorization: authorization } },
    db: { schema: "plant_care" },
    auth: { persistSession: false },
  });

  // What went wrong after the answer was paid for and could not be used: nothing is counted.
  const failed = (message: string, status: number) =>
    json(
      {
        ...quotaError("ai_failed", spec.feature),
        error: `${message} Inget har räknats.`,
      },
      status,
    );

  let call: AiCall | null = null;
  try {
    const { data: auth, error: authError } = await db.auth.getUser();
    if (authError || !auth.user) return json({ error: "Du behöver logga in igen." }, 401);

    const body = (await req.json().catch(() => null)) as Row | null;
    const id: unknown = body?.[spec.idField];
    if (typeof id !== "string" || !id) return json({ error: `${spec.idField} saknas` }, 400);

    const { data, error: rowError } = await db
      .from(spec.table)
      .select(spec.columns)
      .eq("id", id)
      .maybeSingle();
    const row = data as Row | null;
    if (rowError || !row) return json({ error: spec.notFound }, 404);

    const saved = spec.savedAnswer(row);
    if (saved) return json(saved);

    const context = await spec.loadContext(db, row);
    if (context === null) return json({ error: spec.contextNotFound }, 404);

    const { data: file, error: fileError } = await db.storage
      .from(spec.bucket)
      .download(row.storage_path);
    if (fileError || !file) return json({ error: "Kunde inte läsa den uppladdade bilden." }, 500);
    if (file.size > MAX_IMAGE_BYTES) {
      return json(
        { error: "Bilden är för stor för att analyseras. Ta ett nytt foto eller välj en mindre." },
        413,
      );
    }
    const image: ImageInput = {
      mediaType: file.type || "image/jpeg",
      base64: Buffer.from(await file.arrayBuffer()).toString("base64"),
    };

    const opened = await openAiCall(adminClient(), {
      userId: auth.user.id,
      feature: spec.feature,
    });
    if (!opened.ok) return json(opened.body, opened.status);
    call = opened.call;

    const apiKey = serverEnv("GEMINI_API_KEY");
    const sent = await call.send((model) => spec.analyze(apiKey, model, image, context));
    if (!sent.ok) {
      const error =
        sent.error instanceof ProviderError
          ? sent.error
          : new ProviderError("provider_error", "AI-tjänsten kunde inte analysera bilden.");
      console.error(`[${spec.feature}] ${error.code}`, error.technicalDetail ?? "");
      await call.fail(error.code, error.usage);
      await db
        .from(spec.table)
        .update({ status: "failed", error_message: error.code })
        .eq("id", id);
      return failed(error.message, STATUS[error.code]);
    }

    const { analysis, usage } = sent.value;
    const { error: saveError } = await db
      .from(spec.table)
      .update({
        status: "completed",
        ...spec.toColumns(analysis),
        ai_provider: call.provider,
        ai_model: usage.model ?? sent.model,
        ai_raw_response: analysis,
      })
      .eq("id", id);
    if (saveError) {
      console.error(`[${spec.feature}] save failed`, saveError.code);
      await call.fail("save_failed", usage);
      return failed(spec.saveFailed, 500);
    }
    await call.succeed(usage);
    return json(spec.toAnswer(analysis));
  } catch (error) {
    console.error(`[${spec.feature}] unexpected`, error instanceof Error ? error.name : "");
    await call?.fail("unexpected_error");
    return failed("Ett oväntat fel uppstod. Försök igen.", 500);
  }
}
