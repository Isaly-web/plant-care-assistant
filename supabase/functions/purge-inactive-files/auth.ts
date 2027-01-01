// Who may run the purge: a caller that sends one of the project's secret API keys (sb_secret_...)
// in the `apikey` header. Pure.
//
// The platform's verify_jwt check lets secret keys through but does not authenticate them, so this
// comparison is what decides. `secretKeysJson` is SUPABASE_SECRET_KEYS, a JSON object of key name to key
// that Supabase sets for every edge function.
const SECRET_KEY = /^sb_secret_\S+$/;

async function sha256(value: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}

/** The caller's key when it is one of the project's secret keys, otherwise null (fail closed). */
export async function authorizedSecretKey(
  apikey: string | null,
  secretKeysJson: string | undefined,
): Promise<string | null> {
  if (!apikey || !SECRET_KEY.test(apikey) || !secretKeysJson) return null;
  let keys: unknown[];
  try {
    keys = Object.values(JSON.parse(secretKeysJson) ?? {});
  } catch {
    return null;
  }
  const given = await sha256(apikey);
  let match = false;
  for (const key of keys) {
    if (typeof key !== "string" || !SECRET_KEY.test(key)) continue;
    // Compare digests without an early exit, so timing says nothing about the key.
    const known = await sha256(key);
    let diff = 0;
    for (let i = 0; i < known.length; i++) diff |= known[i]! ^ given[i]!;
    if (diff === 0) match = true;
  }
  return match ? apikey : null;
}
