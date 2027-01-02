import { Card } from "@/components/ui/card";
import { AI_FEATURE_LABELS, AI_PLAN_LABELS, formatResetDate } from "@/lib/ai-plan";
import type { AiUsageSummary, FeatureUsage } from "@/lib/ai-usage";
import { cn } from "@/lib/utils";

// Isaly App Foundation, "AI usage and quotas": the plan, calls used of the limit per feature with
// what is left, tokens, tokens per model, the period's total, the reset date and what calls and
// tokens are. Renders a summary without fetching.

const n = (value: number) => value.toLocaleString("sv-SE");

function FeatureRow({ f }: { f: FeatureUsage }) {
  const label = AI_FEATURE_LABELS[f.feature];
  const reached = f.state === "limit_reached";
  const status =
    f.state === "not_in_plan"
      ? "Ingår inte i din plan"
      : reached
        ? "Gränsen är nådd"
        : `${n(f.remaining)} kvar`;
  const used = `${n(f.used)} av ${n(f.limit)} analyser använda`;
  return (
    <li className="space-y-1.5 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-medium">{label}</span>
        <span
          className={
            reached || f.state === "low"
              ? "font-medium text-[var(--color-urgent)]"
              : "text-[var(--color-ink-muted)]"
          }
        >
          {status}
        </span>
      </div>
      {f.state !== "not_in_plan" && (
        <>
          <div
            role="progressbar"
            aria-label={`${label}: ${used}`}
            aria-valuemin={0}
            aria-valuemax={f.limit}
            aria-valuenow={Math.min(f.used, f.limit)}
            className="h-2 overflow-hidden rounded-full bg-[var(--color-surface-muted)]"
          >
            <div
              className={cn(
                "h-full rounded-full",
                reached ? "bg-[var(--color-urgent)]" : "bg-[var(--color-primary)]",
              )}
              style={{ width: `${Math.min(100, (f.used / f.limit) * 100)}%` }}
            />
          </div>
          <p className="text-xs text-[var(--color-ink-muted)]">
            {used}
            {f.totalTokens > 0 && ` · ${n(f.totalTokens)} tokens`}
          </p>
        </>
      )}
    </li>
  );
}

export function AiUsageView({ summary }: { summary: AiUsageSummary }) {
  const { totals, models } = summary;
  return (
    <div className="space-y-4">
      <Card className="space-y-4 p-4">
        <p className="text-sm text-[var(--color-ink-muted)]">
          Plan: {AI_PLAN_LABELS[summary.plan]} · Fylls på {formatResetDate(summary.resetsAt)}
        </p>
        <ul className="space-y-4">
          {summary.features.map((f) => (
            <FeatureRow key={f.feature} f={f} />
          ))}
        </ul>
      </Card>
      <Card className="space-y-2 p-4 text-sm">
        <h2 className="text-base font-semibold">Tokens den här månaden</h2>
        <p className="text-xl font-semibold">{n(totals.totalTokens)}</p>
        <dl className="grid gap-2 sm:grid-cols-2">
          <div>
            <dt className="text-[var(--color-ink-muted)]">In (det AI läser)</dt>
            <dd>{n(totals.inputTokens)}</dd>
          </div>
          <div>
            <dt className="text-[var(--color-ink-muted)]">
              Ut (det AI skriver, inklusive resonemang)
            </dt>
            <dd>{n(totals.outputTokens + totals.thinkingTokens)}</dd>
          </div>
        </dl>
        {models.length > 0 && (
          <div className="pt-1">
            <h3 className="text-sm font-semibold">Per AI-modell</h3>
            <ul className="mt-1 space-y-1">
              {models.map((m) => (
                <li key={m.model}>
                  <span className="break-all font-mono text-xs">{m.model}</span>: {n(m.calls)}{" "}
                  analyser, {n(m.totalTokens)} tokens ({n(m.inputTokens)} in,{" "}
                  {n(m.outputTokens + m.thinkingTokens)} ut)
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>
      <p className="text-sm text-[var(--color-ink-muted)]">
        Gränsen räknar analyser: varje gång appen ber AI om något. Bara lyckade analyser räknas.
        Tokens är små bitar av text och bild som AI läser och skriver. De visas för insyn och
        begränsar inget. Månaden räknas i UTC.
      </p>
    </div>
  );
}
