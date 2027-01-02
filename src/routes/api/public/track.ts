// POST /api/public/track
// Passthrough to Isaly Platform's Analytics Hub (isaly-platform-prod),
// same role as feedback.functions.ts has for Feedback Hub — this app
// forwards to the central Hub using its own project API key, never exposed
// to the client. Unlike feedback (submitted by an authenticated user via a
// server-fn), analytics events fire for anonymous visitors too and must
// survive page unload (keepalive fetch), so this stays a plain public route
// instead of a requireSupabaseAuth server-fn.
import { createFileRoute } from "@tanstack/react-router";
import { mapHubStatus, prepareHubEvents } from "@/lib/analytics-track";

const MAX_EVENTS_PER_REQUEST = 200;

export const Route = createFileRoute("/api/public/track")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const hubUrl = process.env.ANALYTICS_HUB_URL;
        const hubApiKey = process.env.ANALYTICS_HUB_API_KEY;
        if (!hubUrl || !hubApiKey) {
          return new Response("Analytics Hub är inte konfigurerad.", { status: 500 });
        }

        let body: { events?: unknown[] };
        try {
          body = await request.json();
        } catch {
          return new Response("Invalid JSON", { status: 400 });
        }

        const events = Array.isArray(body.events) ? body.events : [];
        if (events.length === 0) {
          return Response.json({ ok: true, forwarded: 0 });
        }

        // Vercel adds these to requests routed through its edge network,
        // derived from the connecting IP without us ever reading or storing
        // that IP — see docs/analytics-contract.md's privacy note
        // (Isaly Platform, repo isaly-platform) on deriving geography this way. Absent in local
        // dev / non-Vercel hosting, in which case country/region are simply
        // omitted rather than guessed.
        const geoCountry = request.headers.get("x-vercel-ip-country");
        const geoRegion = request.headers.get("x-vercel-ip-country-region");

        // Invalid events are dropped one by one (Analytics Hub would reject
        // the whole batch over a single bad event), secrets in URL-shaped
        // properties are masked, and the client's event_id is forwarded as
        // properties.$event_id — see analytics-track.ts.
        const { events: events_, dropped } = prepareHubEvents(
          events.slice(0, MAX_EVENTS_PER_REQUEST),
          { country: geoCountry, region: geoRegion },
        );

        if (events_.length === 0) {
          return Response.json({ ok: true, forwarded: 0, dropped });
        }

        try {
          const res = await fetch(hubUrl, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${hubApiKey}`,
              "Content-Type": "application/json",
              "User-Agent": "PlantCare-Analytics/1.0",
            },
            body: JSON.stringify({ events: events_ }),
          });
          if (!res.ok) {
            console.error(
              "[analytics track] hub responded",
              res.status,
              await res.text().catch(() => ""),
            );
            // 400 = our payload was rejected (the SDK must not retry it
            // unchanged), 429 = back off, otherwise 502 — see mapHubStatus.
            const mapped = mapHubStatus(res.status, res.headers.get("retry-after"));
            return new Response(mapped.status === 400 ? "Hub rejected events" : "Hub error", {
              status: mapped.status,
              headers: mapped.retryAfter ? { "Retry-After": mapped.retryAfter } : undefined,
            });
          }
        } catch (err) {
          console.error("[analytics track] hub network error", err);
          return new Response("Hub unreachable", { status: 502 });
        }

        return Response.json({ ok: true, forwarded: events_.length, dropped });
      },
    },
  },
});
