import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildSitemap, sitemapPaths } from "./sitemap";
import { isPublicPath } from "./seo";
import { SITE_URL } from "./app-config";
import { HELP_CATEGORIES } from "./help/content";

describe("sitemap", () => {
  it("lists the landing page, help, legal pages and every public help section", () => {
    const paths = sitemapPaths();
    for (const p of ["/", "/hjalp", "/privacy", "/terms"]) expect(paths).toContain(p);
    for (const c of HELP_CATEGORIES)
      for (const s of c.sections)
        expect(paths.includes(`/hjalp/${c.id}/${s.id}`)).toBe(!s.signedInOnly);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("only lists indexable pages on the production domain", () => {
    for (const p of sitemapPaths()) expect(isPublicPath(p), p).toBe(true);
    const xml = buildSitemap();
    expect(xml).toContain(`<loc>${SITE_URL}/</loc>`);
    expect(xml.match(/<loc>/g)).toHaveLength(sitemapPaths().length);
  });

  it("has every signed-in route disallowed in robots.txt and marked noindex", () => {
    const robots = readFileSync(new URL("../../public/robots.txt", import.meta.url), "utf8");
    const rules = [...robots.matchAll(/^Disallow: (\S+)$/gm)].map((m) => m[1]!);
    const routes = readdirSync(new URL("../routes/_authenticated/", import.meta.url))
      .filter((f) => f.endsWith(".tsx") && f !== "route.tsx")
      .map(
        (f) =>
          `/${f
            .replace(/\.tsx$/, "")
            .replace(/\.index$/, "")
            .replace(/\.?\$\w+/, "/x")
            .replace(/\./g, "/")}`,
      );
    expect(routes.length).toBeGreaterThan(10);
    for (const r of routes) {
      expect(
        rules.some((rule) => r.startsWith(rule)),
        r,
      ).toBe(true);
      expect(isPublicPath(r), r).toBe(false);
    }
  });

  it("is named in robots.txt, which disallows signed-in and API routes", () => {
    const robots = readFileSync(new URL("../../public/robots.txt", import.meta.url), "utf8");
    expect(robots).toContain(`Sitemap: ${SITE_URL}/sitemap.xml`);
    for (const p of ["/idag", "/auth", "/api/", "/vaxter", "/installningar"])
      expect(robots).toContain(`Disallow: ${p}`);
    for (const p of sitemapPaths().filter((p) => p !== "/"))
      expect(robots).not.toMatch(new RegExp(`^Disallow: ${p}$`, "m"));
  });
});
