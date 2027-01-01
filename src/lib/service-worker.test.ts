import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";

import { buildServiceWorker, NAVIGATION_TIMEOUT_MS, OFFLINE_URL } from "@/lib/service-worker";
import { Route } from "@/routes/sw[.]js";

type Listener = (event: Record<string, unknown>) => void;

// Runs the worker script against a fake `self` and returns its event listeners.
function loadWorker(version = "test") {
  const listeners: Record<string, Listener> = {};
  const self = {
    location: { origin: "https://plants.example.test" },
    addEventListener: (type: string, fn: Listener) => (listeners[type] = fn),
    skipWaiting: () => {},
    clients: { claim: () => Promise.resolve() },
  };
  const caches = { match: () => Promise.resolve(undefined), open: () => Promise.resolve({}) };
  const fetch = () => Promise.reject(new Error("offline"));
  new Function("self", "caches", "fetch", buildServiceWorker(version))(self, caches, fetch);
  return listeners;
}

function handled(url: string, init: { method?: string; mode?: string } = {}): boolean {
  const { fetch } = loadWorker();
  let responded = false;
  fetch!({
    request: { url, method: init.method ?? "GET", mode: init.mode ?? "cors" },
    respondWith: (p: Promise<unknown>) => {
      responded = true;
      p.catch(() => {});
    },
  });
  return responded;
}

const ORIGIN = "https://plants.example.test";

describe("service worker", () => {
  it("is valid JavaScript and registers its lifecycle, fetch and push handlers", () => {
    const l = loadWorker();
    for (const t of ["install", "activate", "message", "fetch", "push", "notificationclick"]) {
      expect(typeof l[t]).toBe("function");
    }
  });

  it("shows a pushed notification with the server's title, body, tag and url", async () => {
    const shown: Array<[string, Record<string, unknown>]> = [];
    const listeners: Record<string, Listener> = {};
    const self = {
      location: { origin: ORIGIN },
      addEventListener: (type: string, fn: Listener) => (listeners[type] = fn),
      registration: {
        showNotification: (title: string, opts: Record<string, unknown>) => {
          shown.push([title, opts]);
          return Promise.resolve();
        },
      },
    };
    new Function("self", "caches", "fetch", buildServiceWorker("t"))(self, {}, () => {});
    let done: Promise<unknown> = Promise.resolve();
    listeners.push!({
      data: { json: () => ({ title: "T", body: "B", tag: "k1", url: "/kalender" }) },
      waitUntil: (p: Promise<unknown>) => (done = p),
    });
    await done;
    expect(shown).toHaveLength(1);
    expect(shown[0]?.[0]).toBe("T");
    expect(shown[0]?.[1]).toMatchObject({ body: "B", tag: "k1", data: { url: "/kalender" } });
  });

  it("changes with the version so each deploy installs a new worker", () => {
    expect(buildServiceWorker("a")).not.toBe(buildServiceWorker("b"));
    expect(buildServiceWorker('x"; alert(1); "')).toContain('"x\\"; alert(1); \\""');
  });

  it("never touches API routes, server functions, other origins or non-GET requests", () => {
    expect(handled(`${ORIGIN}/api/public/track`)).toBe(false);
    expect(handled(`${ORIGIN}/_serverFn/abc`)).toBe(false);
    expect(handled("https://example.supabase.co/rest/v1/plants")).toBe(false);
    expect(handled(`${ORIGIN}/assets/app.js`, { method: "POST" })).toBe(false);
    expect(handled(`${ORIGIN}/sitemap.xml`)).toBe(false);
  });

  it("handles pages (offline fallback) and static assets", () => {
    expect(handled(`${ORIGIN}/idag`, { mode: "navigate" })).toBe(true);
    expect(handled(`${ORIGIN}/assets/index-abc123.js`)).toBe(true);
    expect(handled(`${ORIGIN}/icon-192.png`)).toBe(true);
    expect(handled(`${ORIGIN}/fonts/inter-variable.woff2`)).toBe(true);
  });

  it("precaches the offline page, which a route serves", () => {
    expect(buildServiceWorker("v")).toContain(OFFLINE_URL);
    expect(OFFLINE_URL).toBe("/offline.html");
    // Served by src/routes/offline[.]html.ts; a static copy in public/ would shadow it.
    expect(existsSync(`public${OFFLINE_URL}`)).toBe(false);
    expect(existsSync("src/routes/offline[.]html.ts")).toBe(true);
  });

  // One bar of coverage: the request neither answers nor fails. The offline page must appear
  // instead of a blank screen that spins for minutes.
  async function navigateWith(fetchImpl: () => Promise<unknown>) {
    const listeners: Record<string, Listener> = {};
    const timers: Array<() => void> = [];
    const offlinePage = { offline: true };
    const self = {
      location: { origin: ORIGIN },
      addEventListener: (type: string, fn: Listener) => (listeners[type] = fn),
    };
    const caches = {
      match: (u: string) => Promise.resolve(u === OFFLINE_URL ? offlinePage : undefined),
    };
    new Function("self", "caches", "fetch", "setTimeout", "clearTimeout", buildServiceWorker("t"))(
      self,
      caches,
      fetchImpl,
      (fn: () => void, ms: number) => {
        expect(ms).toBe(NAVIGATION_TIMEOUT_MS);
        timers.push(fn);
        return timers.length;
      },
      () => {},
    );
    let response: Promise<unknown> = Promise.resolve();
    listeners.fetch!({
      request: { url: `${ORIGIN}/idag`, method: "GET", mode: "navigate" },
      respondWith: (p: Promise<unknown>) => (response = p),
    });
    return { response, fireTimeout: () => timers.forEach((f) => f()), offlinePage };
  }

  it("shows the offline page when a page load hangs", async () => {
    const nav = await navigateWith(() => new Promise(() => {}));
    nav.fireTimeout();
    expect(await nav.response).toBe(nav.offlinePage);
  });

  it("shows the offline page at once when the network fails, and the page when it answers", async () => {
    const failed = await navigateWith(() => Promise.reject(new TypeError("Failed to fetch")));
    expect(await failed.response).toBe(failed.offlinePage);
    const page = { ok: true };
    const ok = await navigateWith(() => Promise.resolve(page));
    expect(await ok.response).toBe(page);
    ok.fireTimeout(); // a late timer changes nothing
    expect(await ok.response).toBe(page);
  });

  it("is served at /sw.js as uncached JavaScript", async () => {
    const handlers = Route.options.server?.handlers as unknown as { GET: () => Promise<Response> };
    const res = await handlers.GET();
    expect(res.headers.get("Content-Type")).toContain("javascript");
    expect(res.headers.get("Cache-Control")).toBe("no-cache");
    expect(await res.text()).toContain('addEventListener("fetch"');
  });
});

describe("web app manifest", () => {
  const manifest = JSON.parse(readFileSync("public/site.webmanifest", "utf8"));

  it("has the fields installation needs", () => {
    for (const k of ["name", "short_name", "id", "start_url", "scope"])
      expect(manifest[k]).toBeTruthy();
    expect(manifest.display).toBe("standalone");
    expect(manifest.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(manifest.background_color).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it("lists 192 and 512 px PNG icons that exist", () => {
    const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
    for (const icon of manifest.icons) expect(existsSync(`public${icon.src}`)).toBe(true);
  });

  // Android crops home-screen icons to a circle or other shape; a maskable icon keeps the motif
  // inside the safe zone.
  it("opens the installed app on the signed-in entry page", () => {
    expect(manifest.start_url).toBe("/idag");
  });

  it("has a 512 px maskable icon", () => {
    const maskable = manifest.icons.filter((i: { purpose?: string }) => i.purpose === "maskable");
    expect(maskable.map((i: { sizes: string }) => i.sizes)).toContain("512x512");
  });
});
