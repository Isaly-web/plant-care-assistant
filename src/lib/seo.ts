// Isaly App Foundation, "Public pages and discoverability": head tags for public pages and the
// X-Robots-Tag rule for everything else. Pure and isomorphic.

import { APP_NAME, SITE_HOST, SITE_URL } from "@/lib/app-config";

/** 1200×630 Open Graph image in /public. */
export const OG_IMAGE_PATH = "/og-image.png";

export type PublicHeadInput = {
  /** Path on the production domain, starting with "/". */
  path: string;
  title: string;
  description: string;
  /** JSON-LD objects to embed (only true facts). */
  jsonLd?: object[];
};

export function absoluteUrl(path: string): string {
  return path === "/" ? `${SITE_URL}/` : `${SITE_URL}${path}`;
}

/** title, description, canonical, Open Graph and Twitter tags for one public page. */
export function publicHead({ path, title, description, jsonLd = [] }: PublicHeadInput) {
  const url = absoluteUrl(path);
  const image = absoluteUrl(OG_IMAGE_PATH);
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: APP_NAME },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: url },
      { property: "og:image", content: image },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: image },
    ],
    links: [{ rel: "canonical", href: url }],
    scripts: jsonLd.map((data) => ({
      type: "application/ld+json",
      children: JSON.stringify(data).replace(/</g, "\\u003c"),
    })),
  };
}

/** Exact public paths; everything under PUBLIC_PREFIXES is public too. */
export const PUBLIC_PATHS = ["/", "/privacy", "/terms", "/hjalp", "/robots.txt", "/sitemap.xml"];
const PUBLIC_PREFIXES = ["/hjalp/", "/assets/", "/fonts/"];
const STATIC_FILE = /^\/[^/]+\.(png|ico|svg|webmanifest|txt|js)$/;

export function isPublicPath(pathname: string): boolean {
  const p = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return (
    PUBLIC_PATHS.includes(p) ||
    PUBLIC_PREFIXES.some((prefix) => p.startsWith(prefix)) ||
    (STATIC_FILE.test(p) && p !== "/offline.html")
  );
}

/**
 * The X-Robots-Tag value for a response, or null for none. Preview and other non-production hosts
 * are never indexed; on production, signed-in pages, /auth, password reset, API routes, server
 * functions and the offline page are noindex.
 */
export function robotsHeaderFor(url: URL): string | null {
  if (url.host !== SITE_HOST) return "noindex, nofollow";
  return isPublicPath(url.pathname) ? null : "noindex";
}
