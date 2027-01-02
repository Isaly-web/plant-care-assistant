import { Link } from "@tanstack/react-router";
import { EmptyState } from "@/components/ui/empty-state";

export function PlantNotFound() {
  return (
    <EmptyState
      emoji="🔍"
      title="Växten hittades inte"
      description="Den kan ha tagits bort."
      action={
        <Link
          to="/vaxter"
          className="inline-flex h-11 items-center rounded-full bg-[var(--color-primary)] px-5 text-sm font-medium text-white"
        >
          Till Mina växter
        </Link>
      }
    />
  );
}
