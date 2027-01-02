import { useEffect } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Camera, CalendarCheck, Stethoscope } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { APP_NAME, SIGNED_IN_HOME, SITE_URL } from "@/lib/app-config";
import { publicHead } from "@/lib/seo";
import { trackEvent } from "@/lib/track-event";

const DESCRIPTION =
  "Håll koll på dina krukväxter och din trädgård: se vad varje växt behöver idag, identifiera växter med foto och få hjälp när något ser fel ut.";

// Public landing page (Isaly App Foundation, "Public pages and discoverability"): server-rendered,
// one call to action, links to help, privacy, terms and support (footer). Signed-in visitors go
// straight on to the signed-in entry page. Only real features, and no claim about weather: the
// weather data is still test data (src/services/weatherService.ts).
export const Route = createFileRoute("/")({
  head: () =>
    publicHead({
      path: "/",
      title: `${APP_NAME} – vet vad dina växter behöver`,
      description: DESCRIPTION,
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: APP_NAME,
          applicationCategory: "LifestyleApplication",
          operatingSystem: "Web",
          url: `${SITE_URL}/`,
          inLanguage: "sv",
          description: DESCRIPTION,
          publisher: { "@type": "Organization", name: "Isaly AB" },
        },
      ],
    }),
  component: LandingPage,
});

const FEATURES = [
  {
    icon: CalendarCheck,
    title: "Se vad som behöver göras idag",
    body: "Appen räknar ut när det är dags att kontrollera jorden, gödsla och skörda, utifrån växttypen och vad du gjort tidigare.",
  },
  {
    icon: Camera,
    title: "Identifiera växten med ett foto",
    body: "AI föreslår art och visar hur säker den är. Du bekräftar eller rättar innan växten sparas.",
  },
  {
    icon: Stethoscope,
    title: "Ta reda på vad som är fel",
    body: "Fotografera en växt som inte mår bra och få en trolig orsak och förslag på vad du kan göra.",
  },
] as const;

function LandingPage() {
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (cancelled) return;
        if (data.session) navigate({ to: SIGNED_IN_HOME, replace: true });
        else trackEvent("landing_view");
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-12">
      <section>
        <img src="/icon.svg" alt="" width={56} height={56} />
        <p className="mt-6 text-sm font-semibold text-[var(--color-primary)]">{APP_NAME}</p>
        <h1 className="mt-2 text-4xl font-semibold leading-tight">
          Vet vad dina växter behöver, just nu
        </h1>
        <p className="mt-4 max-w-xl text-lg text-[var(--color-ink-muted)]">
          För dig som har krukväxter, balkong eller trädgård och inte vill hålla allt i huvudet.
          Lägg in dina växter, så visar appen vad som är på gång och vad som kan vänta.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-5">
          <Link
            to="/auth"
            search={{ mode: "signup" }}
            className="inline-flex h-14 items-center rounded-full bg-[var(--color-primary)] px-6 font-medium text-white hover:bg-[var(--color-primary-dark)]"
          >
            Skapa konto
          </Link>
          <Link
            to="/auth"
            className="inline-flex min-h-11 items-center font-medium text-[var(--color-primary)] underline"
          >
            Logga in
          </Link>
        </div>
      </section>

      <section className="mt-14" aria-labelledby="funktioner">
        <h2 id="funktioner" className="text-2xl font-semibold">
          Det här gör appen
        </h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <li key={title}>
              <Card className="h-full p-5">
                <Icon className="h-6 w-6 text-[var(--color-primary)]" aria-hidden />
                <h3 className="mt-3 font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-[var(--color-ink-muted)]">{body}</p>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-14" aria-labelledby="forsiktig">
        <h2 id="forsiktig" className="text-2xl font-semibold">
          Råd att kontrollera, inte order att följa
        </h2>
        <p className="mt-3 max-w-xl text-[var(--color-ink-muted)]">
          Appen ber dig känna på jorden i stället för att säga åt dig att vattna, och AI-svaren
          visar när bilden inte räcker för en säker bedömning. Det du registrerar sparas i växtens
          egen historik, tillsammans med skördar och diagnoser du sparar.
        </p>
        <p className="mt-3 max-w-xl text-[var(--color-ink-muted)]">
          Appen är på svenska och går att installera på mobil och dator direkt från webbläsaren.
        </p>
        <Link
          to="/hjalp"
          className="mt-4 inline-flex min-h-11 items-center font-medium text-[var(--color-primary)] underline"
        >
          Läs hur det fungerar i hjälpen
        </Link>
      </section>
    </main>
  );
}
