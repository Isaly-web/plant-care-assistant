import { describe, expect, it } from "vitest";
import { DELETE_CONFIRM_WORD, isDeleteConfirmed } from "./delete-confirmation";
import { HELP_CATEGORIES } from "./help/content";

describe("isDeleteConfirmed", () => {
  it("accepts the word, with or without spaces around it", () => {
    expect(isDeleteConfirmed("RADERA")).toBe(true);
    expect(isDeleteConfirmed("RADERA ")).toBe(true);
  });

  it("rejects everything else", () => {
    for (const typed of ["", " ", "RADER", "radera", "RADERA ALLT", "DELETE"])
      expect(isDeleteConfirmed(typed)).toBe(false);
  });

  it("is the word the help centre tells people to type", () => {
    const section = HELP_CATEGORIES.flatMap((c) => c.sections).find((s) => s.id === "radera-data");
    expect(JSON.stringify(section)).toContain(`Skriv ${DELETE_CONFIRM_WORD}`);
  });
});
