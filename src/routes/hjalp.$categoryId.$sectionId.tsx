import { createFileRoute, Link, notFound, useParams } from "@tanstack/react-router";
import { HelpBlocks } from "@/components/help/HelpBlocks";
import { APP_NAME, SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/lib/app-config";
import { faqJsonLd, findSection, sectionAnchor } from "@/lib/help/content";
import { publicHead } from "@/lib/seo";

// One public, server-rendered page per help section, so each article can be found by search.
// Signed-in-only sections have no public page.
function publicSection(categoryId: string, sectionId: string) {
  const found = findSection(categoryId, sectionId);
  return found && !found.section.signedInOnly ? found : null;
}

export const Route = createFileRoute("/hjalp/$categoryId/$sectionId")({
  beforeLoad: ({ params }) => {
    if (!publicSection(params.categoryId, params.sectionId)) throw notFound();
  },
  head: ({ params }) => {
    const found = publicSection(params.categoryId, params.sectionId);
    if (!found) return {};
    const faq = faqJsonLd(found.section);
    return publicHead({
      path: `/hjalp/${params.categoryId}/${params.sectionId}`,
      title: `${found.section.title} – ${APP_NAME}`,
      description: found.section.summary,
      jsonLd: faq ? [faq] : [],
    });
  },
  component: HelpSectionPage,
});

function HelpSectionPage() {
  const { categoryId, sectionId } = useParams({ from: "/hjalp/$categoryId/$sectionId" });
  const found = publicSection(categoryId, sectionId);
  if (!found) return null;
  const { category, section } = found;
  return (
    <main className="px-4 py-10">
      <article className="mx-auto max-w-3xl">
        <Link
          to="/hjalp"
          hash={sectionAnchor(category.id, section.id)}
          className="inline-flex min-h-11 items-center text-sm text-[var(--color-primary)] underline"
        >
          Till hjälpen
        </Link>
        <p className="mt-2 text-sm text-[var(--color-ink-muted)]">{category.title}</p>
        <h1 className="text-3xl font-semibold">{section.title}</h1>
        <p className="mb-6 mt-2 text-[var(--color-ink-muted)]">{section.summary}</p>
        <HelpBlocks blocks={section.blocks} />
        <p className="mt-8 text-sm text-[var(--color-ink-muted)]">
          Hittar du inte svaret? Mejla{" "}
          <a href={SUPPORT_MAILTO} className="underline">
            {SUPPORT_EMAIL}
          </a>
          .
        </p>
      </article>
    </main>
  );
}
