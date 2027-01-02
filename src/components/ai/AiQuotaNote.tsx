import { Link } from "@tanstack/react-router";
import { useMyAiUsage } from "@/hooks/useMyAiUsage";
import { AI_FEATURE_LABELS, formatResetDate, type AiFeature } from "@/lib/ai-plan";

/** Isaly App Foundation, "Messages where the action is": next to an AI action, says when only a few
 * calls are left this month or when they are used up. Shows nothing otherwise, or when usage cannot
 * be read (the server then decides). */
export function AiQuotaNote({ feature }: { feature: AiFeature }) {
  const { summary } = useMyAiUsage();
  const usage = summary?.features.find((f) => f.feature === feature);
  if (!summary || !usage || usage.state === "ok") return null;
  const label = AI_FEATURE_LABELS[feature];
  const text =
    usage.state === "low"
      ? `${label}: ${usage.remaining} av ${usage.limit} AI-analyser kvar den här månaden.`
      : usage.state === "limit_reached"
        ? `${label}: månadens ${usage.limit} AI-analyser är använda. De fylls på ${formatResetDate(summary.resetsAt)}.`
        : `${label} ingår inte i din plan.`;
  return (
    <p role="status" className="text-center text-sm text-[var(--color-ink-muted)]">
      {text}{" "}
      <Link to="/ai-anvandning" className="underline">
        Se din AI-användning
      </Link>
    </p>
  );
}
