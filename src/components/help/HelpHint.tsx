import { Link } from "@tanstack/react-router";
import { Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { findSection, sectionAnchor } from "@/lib/help/content";

/** Small (i) popover that explains a concept in place and links to the full help section. */
export function HelpHint({ categoryId, sectionId }: { categoryId: string; sectionId: string }) {
  const section = findSection(categoryId, sectionId)?.section;
  if (!section) return null;
  return (
    <Popover>
      <PopoverTrigger
        type="button"
        aria-label={`Hjälp: ${section.title}`}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
      >
        <Info className="h-5 w-5" aria-hidden />
      </PopoverTrigger>
      <PopoverContent>
        <p className="font-semibold">{section.title}</p>
        <p className="mt-1 text-[var(--color-ink-muted)]">{section.summary}</p>
        <Link
          to="/hjalp"
          hash={sectionAnchor(categoryId, sectionId)}
          className="mt-2 inline-block text-[var(--color-primary)] underline"
        >
          Läs mer i hjälpen
        </Link>
      </PopoverContent>
    </Popover>
  );
}
