import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Both AI routes with Supabase, the allowance and Google faked: what is asked, what is stored, what
// counts and what the app is told.
const succeed = vi.fn(async () => {});
const fail = vi.fn(async () => {});
const reserve = vi.fn();
const updates: Array<[string, Record<string, unknown>]> = [];
let rows: Record<string, unknown>;
let user: { id: string } | null;
let photo: Blob | null;
let saveError: { code: string } | null;

const db = {
  auth: {
    getUser: async () => ({ data: { user }, error: user ? null : new Error("no session") }),
  },
  storage: { from: () => ({ download: async () => ({ data: photo, error: null }) }) },
  from: (table: string) => ({
    select: () => ({
      eq: () => ({ maybeSingle: async () => ({ data: rows[table] ?? null, error: null }) }),
    }),
    update: (row: Record<string, unknown>) => {
      updates.push([table, row]);
      return { eq: async () => ({ error: row.status === "completed" ? saveError : null }) };
    },
  }),
};
vi.mock("@supabase/supabase-js", () => ({ createClient: () => db }));
vi.mock("./ai-quota.ts", async (original) => ({
  ...(await original<typeof import("./ai-quota.ts")>()),
  reserveAiCall: reserve,
}));

const { handleIdentifyPlant } = await import("../identify-plant/handler.ts");
const { handleDiagnosePlant } = await import("../diagnose-plant/handler.ts");
const { quotaError } = await import("./ai-quota.ts");

const IDENTIFICATION = {
  identification: {
    scientific_name: "Monstera deliciosa",
    common_name: "Monstera",
    confidence: 0.9,
  },
  alternatives: [],
  observations: ["Flikiga blad."],
};
const DIAGNOSIS = {
  diagnosis: {
    issue_type: "pest",
    name: "Bladlöss",
    confidence: 0.8,
    severity: "low",
    description: "Små insekter.",
    recommended_actions: ["Spola av växten."],
  },
  alternatives: [],
  observations: [],
};
const answer = (value: unknown) =>
  Response.json({
    modelVersion: "gemini-3.5-flash-001",
    usageMetadata: {
      promptTokenCount: 10,
      candidatesTokenCount: 5,
      thoughtsTokenCount: 2,
      totalTokenCount: 17,
    },
    candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }],
  });
const google = (...answers: Response[]) => {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => answers.shift()!);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};
const request = (body: unknown, headers: Record<string, string> = { Authorization: "Bearer t" }) =>
  new Request("https://app.test/api/ai/x", { method: "POST", headers, body: JSON.stringify(body) });
const identify = () => handleIdentifyPlant(request({ identificationId: "i1" }));

beforeEach(() => {
  vi.clearAllMocks();
  updates.length = 0;
  user = { id: "user-1" };
  photo = new Blob(["x"], { type: "image/jpeg" });
  saveError = null;
  rows = {
    plant_identifications: { id: "i1", storage_path: "user-1/i1/photo.jpg", status: "pending" },
    plant_diagnoses: {
      id: "d1",
      plant_id: "p1",
      storage_path: "user-1/d1/photo.jpg",
      symptom_description: "Kladdiga blad",
      status: "pending",
    },
    plants: { name: "Min monstera", species: null, indoor_outdoor: "indoor" },
  };
  reserve.mockImplementation(async (_admin: unknown, params: { feature: string }) => ({
    ok: true,
    ticket: { ...params, requestId: "r", plan: "beta", limit: 100, used: 1, succeed, fail },
  }));
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  for (const [name, value] of Object.entries({
    SUPABASE_URL: "https://db.test",
    VITE_SUPABASE_PUBLISHABLE_KEY: "public",
    SUPABASE_SERVICE_ROLE_KEY: "service",
    GEMINI_API_KEY: "test",
    GEMINI_MODEL: "",
    ANALYTICS_HUB_URL: "",
  }))
    vi.stubEnv(name, value);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("photo analysis", () => {
  it("identifies a plant, stores the answer and counts one call with its tokens", async () => {
    google(answer(IDENTIFICATION));
    const res = await identify();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ identification: { commonName: "Monstera" } });
    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject([
      "plant_identifications",
      { status: "completed", ai_common_name: "Monstera", ai_model: "gemini-3.5-flash-001" },
    ]);
    expect(reserve).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ userId: "user-1", feature: "plant_identification" }),
    );
    expect(succeed).toHaveBeenCalledWith(
      expect.objectContaining({ inputTokens: 10, outputTokens: 5, thinkingTokens: 2, attempts: 1 }),
    );
    expect(fail).not.toHaveBeenCalled();
  });

  it("diagnoses a plant with what the app knows about it", async () => {
    const fetchMock = google(answer(DIAGNOSIS));
    const res = await handleDiagnosePlant(request({ diagnosisId: "d1" }));
    expect(await res.json()).toMatchObject({
      diagnosis: { issueType: "pest", recommendedActions: ["Spola av växten."] },
    });
    const sent = String(fetchMock.mock.calls[0]?.[1]?.body);
    expect(sent).toContain("Min monstera");
    expect(sent).toContain("Kladdiga blad");
    expect(sent).not.toContain("user-1");
    expect(updates[0]?.[0]).toBe("plant_diagnoses");
  });

  it("does everything that needs no AI before taking a place in the allowance", async () => {
    const fetchMock = google();
    const status = async (res: Promise<Response>) => (await res).status;
    expect(await status(handleIdentifyPlant(request({ identificationId: "i1" }, {})))).toBe(401);
    expect(await status(handleIdentifyPlant(request({})))).toBe(400);
    photo = new Blob([new Uint8Array(9 * 1024 * 1024)]);
    expect(await status(identify())).toBe(413);
    rows.plant_identifications = null;
    expect(await status(identify())).toBe(404);
    user = null;
    expect(await status(identify())).toBe(401);
    expect(reserve).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns a saved answer again without a new call", async () => {
    rows.plant_identifications = {
      status: "completed",
      ai_common_name: "Monstera",
      ai_alternatives: [
        { scientific_name: "Epipremnum aureum", common_name: "Gullranka", confidence: 0.1 },
      ],
    };
    expect(await (await identify()).json()).toMatchObject({
      identification: { commonName: "Monstera" },
      alternatives: [{ commonName: "Gullranka" }],
    });
    expect(reserve).not.toHaveBeenCalled();
  });

  it("sends nothing when the allowance is used up, and says when it starts again", async () => {
    const fetchMock = google();
    reserve.mockResolvedValue({
      ok: false,
      status: 429,
      plan: "beta",
      body: quotaError("ai_limit_reached", "plant_identification", {
        limit: 100,
        resetsAt: "2027-02-01T00:00:00.000Z",
      }),
    });
    const res = await identify();
    expect(res.status).toBe(429);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain("1 februari");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(updates).toEqual([]);
  });

  it("sends once more when Google is briefly unavailable, as one counted call", async () => {
    vi.useFakeTimers();
    const fetchMock = google(new Response("", { status: 503 }), answer(IDENTIFICATION));
    const res = identify();
    await vi.advanceTimersByTimeAsync(2_000);
    expect((await res).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(succeed).toHaveBeenCalledTimes(1);
    expect(succeed).toHaveBeenCalledWith(expect.objectContaining({ attempts: 2 }));
  });

  it("never counts a refusal, an unusable answer or one that could not be saved", async () => {
    google(new Response("", { status: 429 }));
    expect((await identify()).status).toBe(429);
    expect(fail).toHaveBeenLastCalledWith("rate_limit", { attempts: 1 });

    google(answer({ nonsense: true }));
    const unusable = await identify();
    expect(unusable.status).toBe(422);
    expect(((await unusable.json()) as { error: string }).error).toContain("Inget har räknats.");
    // The tokens were still paid for, so they are recorded.
    expect(fail).toHaveBeenLastCalledWith(
      "invalid_response",
      expect.objectContaining({ totalTokens: 17 }),
    );

    saveError = { code: "42501" };
    google(answer(IDENTIFICATION));
    expect((await identify()).status).toBe(500);
    expect(fail).toHaveBeenLastCalledWith("save_failed", expect.anything());
    expect(succeed).not.toHaveBeenCalled();
  });

  it("closes the reservation when the code throws", async () => {
    vi.stubGlobal("fetch", async () => answer(IDENTIFICATION));
    succeed.mockRejectedValueOnce(new Error("boom"));
    expect((await identify()).status).toBe(500);
    expect(fail).toHaveBeenCalledWith("unexpected_error", expect.anything());
  });

  it("says AI is not configured when the key is missing, without calling Google", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const fetchMock = google();
    expect((await identify()).status).toBe(500);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(fail).toHaveBeenCalledWith("missing_api_key", expect.anything());
  });
});
