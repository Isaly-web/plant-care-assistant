/** Shown when weather could not be loaded: no frost advice then does not mean no frost. */
export function FrostAdviceNotice() {
  return (
    <p
      role="status"
      className="mb-5 rounded-2xl bg-[var(--color-surface-muted)] px-4 py-3 text-sm text-[var(--color-ink)]"
    >
      Vädret kunde inte hämtas, så råd om frost och kyla saknas just nu. Appen försöker igen nästa
      gång du öppnar sidan.
    </p>
  );
}
