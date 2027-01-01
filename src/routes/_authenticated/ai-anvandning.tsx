import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { AiUsageView } from "@/components/ai/AiUsageView";
import { HelpHint } from "@/components/help/HelpHint";
import { PageHeader } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useMyAiUsage } from "@/hooks/useMyAiUsage";
import { APP_NAME } from "@/lib/app-config";

export const Route = createFileRoute("/_authenticated/ai-anvandning")({
  head: () => ({ meta: [{ title: `AI-användning – ${APP_NAME}` }] }),
  component: AiUsagePage,
});

function AiUsagePage() {
  const { query, summary } = useMyAiUsage();
  return (
    <div className="pb-8">
      <Link
        to="/installningar"
        className="mb-2 -ml-2 inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm text-[var(--color-ink-muted)]"
      >
        <ChevronLeft className="h-4 w-4" aria-hidden /> Inställningar
      </Link>
      <PageHeader
        title="AI-användning"
        action={<HelpHint categoryId="ai" sectionId="ai-anvandning" />}
      />
      {summary ? (
        <AiUsageView summary={summary} />
      ) : query.isError ? (
        <div className="space-y-3 text-sm">
          <p>Kunde inte hämta din AI-användning. Försök igen.</p>
          <Button size="sm" onClick={() => void query.refetch()}>
            Försök igen
          </Button>
        </div>
      ) : (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      )}
    </div>
  );
}
