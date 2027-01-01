import { AlertTriangle, Info, Lightbulb } from "lucide-react";
import type { HelpBlock } from "@/lib/help/content";

const TONES = {
  info: { icon: Info, label: "Information", className: "bg-[var(--color-primary-light)]" },
  warn: { icon: AlertTriangle, label: "Viktigt", className: "bg-[var(--color-soon-bg)]" },
  tip: { icon: Lightbulb, label: "Tips", className: "bg-[var(--color-surface-muted)]" },
} as const;

export function HelpBlocks({ blocks }: { blocks: HelpBlock[] }) {
  return (
    <div className="space-y-3 text-sm leading-relaxed">
      {blocks.map((b, i) => {
        switch (b.type) {
          case "p":
            return <p key={i}>{b.text}</p>;
          case "h":
            return (
              <p key={i} className="pt-2 text-base font-semibold">
                {b.text}
              </p>
            );
          case "ul":
          case "ol": {
            const List = b.type;
            return (
              <List
                key={i}
                className={`space-y-1 pl-5 ${b.type === "ul" ? "list-disc" : "list-decimal"}`}
              >
                {b.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </List>
            );
          }
          case "callout": {
            const { icon: Icon, label, className } = TONES[b.tone];
            return (
              <div key={i} className={`flex gap-3 rounded-2xl p-3 ${className}`}>
                <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <p>
                  <span className="sr-only">{label}: </span>
                  {b.text}
                </p>
              </div>
            );
          }
          case "faq":
            return (
              <details key={i} className="rounded-2xl border border-[var(--color-border)] p-3">
                <summary className="cursor-pointer font-medium">{b.q}</summary>
                <p className="mt-2 text-[var(--color-ink-muted)]">{b.a}</p>
              </details>
            );
        }
      })}
    </div>
  );
}
