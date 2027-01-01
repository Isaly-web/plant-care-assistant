import { describe, expect, it } from "vitest";
import { AI_MONTHLY_LIMITS } from "@/lib/ai-plan";
import {
  HELP_CATEGORIES,
  blockTexts,
  buildSearchIndex,
  faqJsonLd,
  findSection,
  publicSections,
  searchHelp,
  sectionAnchor,
} from "./content";

const sections = HELP_CATEGORIES.flatMap((c) => c.sections.map((s) => ({ c, s })));

describe("help content structure", () => {
  it("has unique anchors and ids safe for URLs", () => {
    const anchors = sections.map(({ c, s }) => sectionAnchor(c.id, s.id));
    expect(new Set(anchors).size).toBe(anchors.length);
    for (const id of [...HELP_CATEGORIES.map((c) => c.id), ...sections.map(({ s }) => s.id)])
      expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("has no empty text", () => {
    for (const { s } of sections) {
      expect(s.blocks.length, s.id).toBeGreaterThan(0);
      expect(s.tags.length, s.id).toBeGreaterThan(0);
      for (const text of [s.title, s.summary, ...s.tags, ...s.blocks.flatMap(blockTexts)])
        expect(text.trim(), s.id).toBeTruthy();
    }
  });

  it("covers what every Isaly app must explain, on public pages", () => {
    const ids = publicSections().map(({ section }) => section.id);
    for (const id of ["installera-appen", "radera-data", "ai-anvandning", "kontakta-support"])
      expect(ids).toContain(id);
    expect(ids).not.toContain("feedback");
  });

  it("states the AI limits the server enforces", () => {
    const text = JSON.stringify(findSection("ai", "ai-anvandning"));
    for (const limit of Object.values(AI_MONTHLY_LIMITS.beta))
      expect(text).toContain(`${limit} analyser`);
  });
});

describe("help search", () => {
  const index = buildSearchIndex();
  const first = (q: string) => searchHelp(index, q)[0]?.anchor;

  it("finds sections by title, tag and text, best match first", () => {
    expect(first("diagnostisera")).toBe("ai--diagnos");
    expect(first("iphone")).toBe("installera--installera-appen");
    expect(first("Skördar")).toBe("skotsel--skord");
  });

  it("returns nothing for an empty query or no match", () => {
    expect(searchHelp(index, "   ")).toEqual([]);
    expect(searchHelp(index, "xyzzyqq")).toEqual([]);
  });
});

describe("faqJsonLd", () => {
  it("builds FAQPage data only for sections with questions", () => {
    expect(faqJsonLd(findSection("kom-igang", "konto")!.section)).toMatchObject({
      "@type": "FAQPage",
    });
    expect(faqJsonLd(findSection("skotsel", "notiser")!.section)).toBeNull();
  });
});
