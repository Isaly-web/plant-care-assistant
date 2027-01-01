import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/ai-api", () => ({ postAi: vi.fn() }));
import { postAi } from "@/lib/ai-api";
import { analyzeUploadedPhoto } from "./photoAnalysis";

const run = (discard: () => Promise<void>) =>
  analyzeUploadedPhoto("identify-plant", { identificationId: "i1" }, "Reserv.", discard);

describe("analyzeUploadedPhoto", () => {
  afterEach(() => vi.resetAllMocks());

  it("removes the upload when the call was refused before anything was sent", async () => {
    const discard = vi.fn(async () => {});
    vi.mocked(postAi).mockResolvedValue({
      ok: false,
      status: 429,
      body: { code: "ai_limit_reached", error: "Slut för månaden." },
    });
    await expect(run(discard)).rejects.toThrow("Slut för månaden.");
    expect(discard).toHaveBeenCalledTimes(1);
  });

  it("keeps the upload after a failed analysis and falls back when there is no message", async () => {
    const discard = vi.fn(async () => {});
    vi.mocked(postAi).mockResolvedValueOnce({
      ok: false,
      status: 502,
      body: { code: "ai_failed", error: "AI svarar inte." },
    });
    await expect(run(discard)).rejects.toThrow("AI svarar inte.");
    vi.mocked(postAi).mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(run(discard)).rejects.toThrow("Reserv.");
    expect(discard).not.toHaveBeenCalled();
  });
});
