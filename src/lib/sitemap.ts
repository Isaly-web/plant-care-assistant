// sitemap.xml is generated from the public routes and the help content, never kept by hand
// (Isaly App Foundation, "Technical basics").
import { publicSections } from "@/lib/help/content";
import { absoluteUrl } from "@/lib/seo";

/** Static public pages. Add a new public route here; help sections are added automatically. */
export const STATIC_PUBLIC_PATHS = ["/", "/hjalp", "/privacy", "/terms"] as const;

export function sitemapPaths(): string[] {
  return [
    ...STATIC_PUBLIC_PATHS,
    ...publicSections().map(({ category, section }) => `/hjalp/${category.id}/${section.id}`),
  ];
}

const escapeXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function buildSitemap(): string {
  const urls = sitemapPaths()
    .map((p) => `  <url><loc>${escapeXml(absoluteUrl(p))}</loc></url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}
