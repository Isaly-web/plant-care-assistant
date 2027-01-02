import { supabase } from "@/integrations/supabase/client";

export type AiApiAnswer<T> =
  { ok: true; status: number; data: T } | { ok: false; status: number; body: unknown };

/** POSTs to one of the app's AI routes (/api/ai/<name>) with the signed-in user's session as
 * bearer. A non-2xx answer comes back with its parsed JSON body (null when not JSON), so the
 * caller can show the quota or error message the server chose. */
export async function postAi<T>(name: string, body: unknown): Promise<AiApiAnswer<T>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch(`/api/ai/${name}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const parsed: unknown = await res.json().catch(() => null);
  if (!res.ok) return { ok: false, status: res.status, body: parsed };
  return { ok: true, status: res.status, data: parsed as T };
}
