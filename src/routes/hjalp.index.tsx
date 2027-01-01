import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { HelpBlocks } from "@/components/help/HelpBlocks";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/useAuth";
import { APP_NAME, SIGNED_IN_HOME, SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/lib/app-config";
import { HELP_CATEGORIES, buildSearchIndex, searchHelp, sectionAnchor } from "@/lib/help/content";
import { publicHead } from "@/lib/seo";

// The help centre: public and server-rendered (Isaly App Foundation, "Public help"), with search,
// category navigation and hash deep links (#<categoryId>--<sectionId>). Signed-in users reach it
// from Inställningar; HelpHint popovers link here by anchor.
export const Route = createFileRoute("/hjalp/")({
  head: () =>
    publicHead({
      path: "/hjalp",
      title: `Hjälp – ${APP_NAME}`,
      description: `Så fungerar ${APP_NAME}: lägg till växter, förstå råden, identifiera växter med foto och installera appen.`,
    }),
  component: HelpPage,
});

const INDEX = buildSearchIndex();

function HelpPage() {
  const { user } = useAuth();
  const [query, setQuery] = useState("");
  const results = useMemo(() => searchHelp(INDEX, query), [query]);

  // Scroll to the anchor after hydration.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);

  return (
    <main className="px-4 py-10">
      <article className="mx-auto max-w-3xl">
        <Link
          to={user ? SIGNED_IN_HOME : "/"}
          className="inline-flex min-h-11 items-center text-sm text-[var(--color-primary)] underline"
        >
          {user ? "Till appen" : "Till startsidan"}
        </Link>
        <h1 className="mt-2 text-3xl font-semibold">Hjälp</h1>
        <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
          Hittar du inte svaret? Mejla{" "}
          <a href={SUPPORT_MAILTO} className="underline">
            {SUPPORT_EMAIL}
          </a>
          .
        </p>

        <Input
          type="search"
          aria-label="Sök i hjälpen"
          placeholder="Sök i hjälpen"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="mt-6"
        />

        {query.trim() ? (
          <section aria-live="polite" aria-label="Sökresultat" className="mt-4 space-y-2">
            {results.length === 0 ? (
              <p className="text-sm text-[var(--color-ink-muted)]">Inga träffar.</p>
            ) : (
              results.map((r) => (
                <a
                  key={r.anchor}
                  href={`#${r.anchor}`}
                  onClick={() => setQuery("")}
                  className="block"
                >
                  <Card className="p-3">
                    <p className="text-sm font-semibold">{r.title}</p>
                    <p className="text-xs text-[var(--color-ink-muted)]">{r.summary}</p>
                  </Card>
                </a>
              ))
            )}
          </section>
        ) : (
          <nav aria-label="Ämnen" className="mt-6 flex flex-wrap gap-2">
            {HELP_CATEGORIES.map((c) => (
              <a
                key={c.id}
                href={`#${c.id}`}
                className="inline-flex min-h-11 items-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-sm"
              >
                {c.title}
              </a>
            ))}
          </nav>
        )}

        {HELP_CATEGORIES.map((c) => (
          <section key={c.id} id={c.id} className="mt-10 scroll-mt-6">
            <h2 className="text-xl font-semibold">{c.title}</h2>
            <div className="mt-4 space-y-4">
              {c.sections.map((s) => (
                <Card key={s.id} id={sectionAnchor(c.id, s.id)} className="scroll-mt-6 p-4">
                  <h3 className="text-lg font-semibold">
                    {s.signedInOnly ? (
                      s.title
                    ) : (
                      <Link
                        to="/hjalp/$categoryId/$sectionId"
                        params={{ categoryId: c.id, sectionId: s.id }}
                        className="hover:underline"
                      >
                        {s.title}
                      </Link>
                    )}
                  </h3>
                  <p className="mb-3 mt-1 text-sm text-[var(--color-ink-muted)]">{s.summary}</p>
                  <HelpBlocks blocks={s.blocks} />
                </Card>
              ))}
            </div>
          </section>
        ))}
      </article>
    </main>
  );
}
