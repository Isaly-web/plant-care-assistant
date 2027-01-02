import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { deleteMyData } from "@/lib/account";
import { DELETE_CONFIRM_WORD, isDeleteConfirmed } from "@/lib/delete-confirmation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/layout/AppLayout";
import { Card } from "@/components/ui/card";
import { LoadGate } from "@/components/ui/load-gate";
import { combineLoads } from "@/lib/load-state";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useNotificationsQuery } from "@/hooks/queries";
import { formatRelativePast } from "@/lib/date";
import {
  Bell,
  ChevronRight,
  HelpCircle,
  LogOut,
  MessageSquare,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/installningar")({
  head: () => ({ meta: [{ title: "Inställningar – Plant Care Assistant" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const notificationsQuery = useNotificationsQuery();
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

  // Closing the dialog clears the word. It stays open while the deletion runs.
  function handleConfirmOpenChange(open: boolean) {
    if (deleting) return;
    setConfirmOpen(open);
    if (!open) setConfirmText("");
  }

  async function handleDelete() {
    if (!user || deleting || !isDeleteConfirmed(confirmText)) return;
    setDeleting(true);
    try {
      await queryClient.cancelQueries();
      await deleteMyData(supabase, user.id);
      queryClient.clear();
      toast.success("Dina uppgifter är raderade");
      navigate({ to: "/auth", replace: true });
    } catch {
      toast.error("Kunde inte radera dina uppgifter. Försök igen.");
      setDeleting(false);
    }
  }

  // _authenticated/route.tsx's auth guard only runs on route transitions
  // (beforeLoad), not reactively when the session context updates — so
  // signOut() alone leaves the user stranded on the current protected page
  // until a manual refresh. Navigate explicitly instead of relying on that
  // guard to react to the state change on its own.
  async function handleSignOut() {
    await signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="space-y-6 pb-8">
      <PageHeader title="Inställningar" />

      <Card className="p-4">
        <p className="text-sm text-[var(--color-ink-muted)]">Inloggad som</p>
        <p className="font-medium">{user?.email}</p>
        <Button variant="outline" size="sm" className="mt-3 gap-1.5" onClick={handleSignOut}>
          <LogOut className="h-4 w-4" /> Logga ut
        </Button>
      </Card>

      <section>
        <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-semibold">
          <Bell className="h-4 w-4" /> Notiser
        </h2>
        <p className="mb-3 text-sm text-[var(--color-ink-muted)]">
          Push-notiser är förberedda men inte aktiverade ännu. Här är notishistoriken.
        </p>
        <LoadGate load={combineLoads(notificationsQuery)} what="dina notiser">
          {(notificationsQuery.data ?? []).length === 0 ? (
            <p className="text-sm text-[var(--color-ink-muted)]">Inga notiser ännu.</p>
          ) : (
            <div className="space-y-2">
              {notificationsQuery.data!.map((n) => (
                <Card key={n.id} className="p-3">
                  <p className="text-sm font-medium">{n.title}</p>
                  <p className="text-sm text-[var(--color-ink-muted)]">{n.message}</p>
                  <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
                    {formatRelativePast(n.createdAt)}
                  </p>
                </Card>
              ))}
            </div>
          )}
        </LoadGate>
      </section>

      <nav aria-label="Mer" className="space-y-3">
        <LinkCard
          to="/hjalp"
          icon={HelpCircle}
          title="Hjälp"
          text="Så fungerar appen, och hur du installerar den"
        />
        <LinkCard
          to="/ai-anvandning"
          icon={Sparkles}
          title="AI-användning"
          text="Se hur många AI-analyser du har kvar den här månaden"
        />
        <LinkCard
          to="/feedback"
          icon={MessageSquare}
          title="Min feedback"
          text="Se status och svar på feedback du skickat in"
        />
      </nav>

      <Card className="space-y-3 border border-red-300 p-4">
        <p className="text-sm font-medium">Radera mina uppgifter</p>
        <p className="text-xs text-[var(--color-ink-muted)]">
          Raderar alla dina uppgifter i Plant Care Assistant: växter, skötsel, skördar, diagnoser
          och bilder. Det går inte att ångra. Ditt Isaly-konto delas med andra Isaly-appar och
          raderas inte härifrån. Läs mer i{" "}
          <Link to="/privacy" className="underline">
            integritetspolicyn
          </Link>
          .
        </p>
        <Dialog open={confirmOpen} onOpenChange={handleConfirmOpenChange}>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm" disabled={deleting} className="text-red-700">
              Radera mina uppgifter
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogTitle>Radera alla dina uppgifter?</DialogTitle>
            <DialogDescription>
              Alla dina växter, skötseluppgifter, skördar, diagnoser, identifieringar och bilder
              raderas direkt. Det går inte att ångra. Du loggas ut från den här enheten.
            </DialogDescription>
            <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
              Ditt Isaly-konto, feedback du har skickat och användningsstatistik finns kvar.
            </p>
            <form
              className="mt-4 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void handleDelete();
              }}
            >
              <div>
                <Label htmlFor="delete-confirm">Skriv {DELETE_CONFIRM_WORD} för att bekräfta</Label>
                <Input
                  id="delete-confirm"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  disabled={deleting}
                  autoComplete="off"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={deleting}
                  onClick={() => handleConfirmOpenChange(false)}
                >
                  Avbryt
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  className="bg-red-700 text-white"
                  disabled={deleting || !isDeleteConfirmed(confirmText)}
                >
                  {deleting ? "Raderar…" : "Radera allt"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </Card>

      <Card className="p-4 text-xs text-[var(--color-ink-muted)]">
        Plant Care Assistant · MVP · Väderdata är mockad tills en riktig väder-API kopplas in.
      </Card>
    </div>
  );
}

function LinkCard({
  to,
  icon: Icon,
  title,
  text,
}: {
  to: "/hjalp" | "/ai-anvandning" | "/feedback";
  icon: LucideIcon;
  title: string;
  text: string;
}) {
  return (
    <Link to={to} className="block">
      <Card className="flex items-center gap-3 p-4">
        <Icon className="h-4 w-4 text-[var(--color-ink-muted)]" aria-hidden />
        <div className="flex-1">
          <p className="text-sm font-medium">{title}</p>
          <p className="text-xs text-[var(--color-ink-muted)]">{text}</p>
        </div>
        <ChevronRight className="h-4 w-4 text-[var(--color-ink-muted)]" aria-hidden />
      </Card>
    </Link>
  );
}
