import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import type { LoadState } from "@/lib/load-state";

/** Shows a spinner, an error with a way to try again, or the content once it has loaded. */
export function LoadGate({
  load,
  what,
  children,
}: {
  load: LoadState;
  /** What could not be loaded, for example "dina växter". */
  what: string;
  children: ReactNode;
}) {
  if (load.isFailed) return <LoadError what={what} onRetry={load.retry} />;
  if (load.isLoading) {
    return (
      <div role="status" className="flex justify-center py-16">
        <Spinner />
        <span className="sr-only">Laddar…</span>
      </div>
    );
  }
  return children;
}

export function LoadError({
  what,
  hint = "Kontrollera att du har internet och försök igen.",
  onRetry,
}: {
  what: string;
  hint?: string;
  onRetry: () => void;
}) {
  return (
    <Card role="alert" className="space-y-3 p-5 text-center">
      <div>
        <p className="font-medium text-[var(--color-ink)]">Kunde inte hämta {what}</p>
        <p className="mt-1 text-sm text-[var(--color-ink-muted)]">{hint}</p>
      </div>
      <Button variant="outline" onClick={onRetry}>
        Försök igen
      </Button>
    </Card>
  );
}
