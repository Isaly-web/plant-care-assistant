import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles/index.css?url";
import { AuthProvider } from "@/hooks/useAuth";
import { registerServiceWorker } from "@/lib/pwa-update";
import { decideSignedInAnalytics } from "@/lib/auth-analytics";
import { supabase } from "@/integrations/supabase/client";
import { APP_NAME } from "@/lib/app-config";
import { Toaster, toast } from "sonner";
import { SiteFooter } from "@/components/SiteFooter";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-bg)] px-4 text-center">
      <div className="max-w-md">
        <h1 className="font-display text-2xl font-semibold text-[var(--color-ink)]">
          Sidan hittades inte
        </h1>
        <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
          Sidan du letar efter finns inte, eller har flyttats.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex items-center justify-center rounded-full bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white"
        >
          Till start
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error }: ErrorComponentProps) {
  console.error(error);
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-bg)] px-4 text-center">
      <div className="max-w-md">
        <h1 className="font-display text-xl font-semibold text-[var(--color-ink)]">
          Sidan kunde inte laddas
        </h1>
        <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
          Något gick fel. Prova att ladda om, eller gå tillbaka till start.
        </p>
        <a
          href="/"
          className="mt-6 inline-flex items-center justify-center rounded-full bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white"
        >
          Till start
        </a>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#2f6b4f" },
      { title: APP_NAME },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "PlantCare" },
      // Description, Open Graph, Twitter and canonical tags are set per public page (src/lib/seo.ts).
    ],
    links: [
      ...["inter", "fraunces"].map((font) => ({
        rel: "preload",
        href: `/fonts/${font}-variable.woff2`,
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous" as const,
      })),
      { rel: "icon", type: "image/svg+xml", href: "/icon.svg" },
      { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32.png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/site.webmanifest" },
      { rel: "stylesheet", href: appCss },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="sv">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function safeLocalStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// Registers the service worker (production only, so dev's module reloading is never cached) and
// offers a reload when a new deploy is ready.
function ServiceWorkerUpdates() {
  useEffect(() => {
    if (!import.meta.env.PROD) return;
    registerServiceWorker((apply) =>
      toast("Det finns en ny version av appen.", {
        duration: Infinity,
        action: { label: "Uppdatera", onClick: apply },
      }),
    );
  }, []);
  return null;
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  // Analytics: init the SDK, tie events to the signed-in user and turn a real
  // sign-in into login_completed / signup_completed. supabase-js also emits
  // SIGNED_IN when it merely restores a session, so the decision lives in
  // auth-analytics.ts (see there). Best effort — never blocks the app.
  useEffect(() => {
    import("@/lib/analytics-sdk")
      .then(({ analytics }) => {
        analytics.init();
        supabase.auth.getUser().then(({ data }) => {
          if (data.user) analytics.identify(data.user.id);
        });
      })
      .catch(() => {});

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      // Decided synchronously, before the analytics module loads, so two tabs
      // handling the same broadcast SIGNED_IN can't both pass the check.
      const signedInEvents =
        event === "SIGNED_IN" && session?.user
          ? decideSignedInAnalytics({
              session,
              nowMs: Date.now(),
              storage: safeLocalStorage(),
              pathname: window.location.pathname,
            })
          : [];
      import("@/lib/analytics-sdk")
        .then(({ analytics }) => {
          if (event === "SIGNED_OUT") {
            analytics.reset();
            return;
          }
          if (!session?.user) return;
          analytics.identify(session.user.id);
          for (const e of signedInEvents) analytics.track(e.event, e.properties);
        })
        .catch(() => {});
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        {/* Krävs: barnrutter renderas här. Ta inte bort <Outlet />. */}
        <Outlet />
        <SiteFooter />
        <Toaster position="top-center" richColors closeButton />
        <ServiceWorkerUpdates />
      </AuthProvider>
    </QueryClientProvider>
  );
}
