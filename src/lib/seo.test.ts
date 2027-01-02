import { describe, expect, it } from "vitest";
import { isPublicPath, publicHead, robotsHeaderFor } from "./seo";
import { SITE_URL } from "./app-config";

const prod = (path: string) => new URL(path, SITE_URL);

describe("robotsHeaderFor", () => {
  it("lets public pages be indexed on production", () => {
    for (const p of ["/", "/privacy", "/terms", "/hjalp", "/hjalp/kom-igang/lagg-till-vaxt"])
      expect(robotsHeaderFor(prod(p)), p).toBeNull();
  });

  it("marks signed-in, auth, API and offline pages noindex", () => {
    for (const p of [
      "/idag",
      "/vaxter",
      "/vaxter/1/diagnos",
      "/skord",
      "/installningar",
      "/auth",
      "/reset-password",
      "/api/public/track",
      "/_serverFn/x",
      "/offline.html",
    ])
      expect(robotsHeaderFor(prod(p)), p).toBe("noindex");
  });

  it("never indexes preview deployments", () => {
    expect(robotsHeaderFor(new URL("https://plant-care-assistant-git-x.vercel.app/"))).toBe(
      "noindex, nofollow",
    );
  });
});

describe("publicHead", () => {
  it("has canonical, og and twitter tags on the production domain", () => {
    const head = publicHead({ path: "/terms", title: "T", description: "D" });
    expect(head.links).toEqual([{ rel: "canonical", href: `${SITE_URL}/terms` }]);
    const props = Object.fromEntries(
      head.meta.flatMap((m) =>
        "property" in m ? [[m.property, m.content]] : "name" in m ? [[m.name, m.content]] : [],
      ),
    );
    expect(props["og:url"]).toBe(`${SITE_URL}/terms`);
    expect(props["og:image"]).toBe(`${SITE_URL}/og-image.png`);
    expect(props["twitter:card"]).toBe("summary_large_image");
    expect(props.description).toBe("D");
  });

  it("escapes JSON-LD so it cannot close the script tag", () => {
    const head = publicHead({
      path: "/",
      title: "T",
      description: "D",
      jsonLd: [{ a: "</script>" }],
    });
    expect(head.scripts[0]?.children).not.toContain("</script>");
  });
});

describe("isPublicPath", () => {
  it("treats trailing slashes the same", () => {
    expect(isPublicPath("/hjalp/")).toBe(true);
  });
});

describe("og image", () => {
  it("exists in public/", async () => {
    const { existsSync } = await import("node:fs");
    expect(existsSync("public/og-image.png")).toBe(true);
  });
});
