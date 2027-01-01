import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

import { buildOfflinePage } from "@/lib/offline-page";

// The static offline page the service worker precaches and shows when a page cannot load
// (src/lib/offline-page.ts). Static: the same HTML for everyone, no session, no data.
export const Route = createFileRoute("/offline.html")({
  server: {
    handlers: {
      GET: async () =>
        new Response(buildOfflinePage(), {
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            // Revalidated so a deploy's new worker precaches the new page.
            "Cache-Control": "no-cache",
            "X-Robots-Tag": "noindex",
          },
        }),
    },
  },
});
