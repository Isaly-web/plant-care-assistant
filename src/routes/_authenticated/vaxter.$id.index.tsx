import { useMemo } from "react";
import { createFileRoute, useNavigate, useRouter, Link } from "@tanstack/react-router";
import { ChevronLeft, Pencil, Stethoscope, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { LoadGate } from "@/components/ui/load-gate";
import { PlantNotFound } from "@/components/plants/PlantNotFound";
import { FrostAdviceNotice } from "@/components/plants/FrostAdviceNotice";
import { combineLoads } from "@/lib/load-state";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { HarvestFormDialog } from "@/components/harvest/HarvestFormDialog";
import { CareAdviceCard } from "@/components/plants/CareAdviceCard";
import { usePlantBoard } from "@/hooks/usePlantBoard";
import {
  useIsRefreshingPlants,
  usePlantsWithSpecies,
  waitForPlant,
  useCareTasksForPlantQuery,
  useHarvestsForPlantQuery,
  usePlantDiagnosesQuery,
} from "@/hooks/queries";
import { useArchivePlant, useLogCompletedTask } from "@/hooks/mutations";
import { latestCompletedByType } from "@/services/careTaskService";
import { buildCareRows } from "@/components/plants/careScheduleHelpers";
import { formatFriendlyDate, formatFullDate, formatRelativePast, todayDateOnly } from "@/lib/date";
import { TASK_TYPE_LABELS } from "@/types/domain";
import {
  ISSUE_TYPE_EMOJI,
  ISSUE_TYPE_LABELS,
  SEVERITY_LABELS,
  severityDot,
} from "@/lib/plantDiagnosis";

export const Route = createFileRoute("/_authenticated/vaxter/$id/")({
  component: PlantDetailPage,
});

function PlantDetailPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const router = useRouter();
  const { entries, load: boardLoad } = usePlantBoard();
  const { data: allPlants } = usePlantsWithSpecies();
  const careTasksQuery = useCareTasksForPlantQuery(id);
  const harvestsQuery = useHarvestsForPlantQuery(id);
  const diagnosesQuery = usePlantDiagnosesQuery(id);
  const archivePlant = useArchivePlant();
  const logCompleted = useLogCompletedTask();

  const entry = entries.find((e) => e.plant.id === id);
  const load = waitForPlant(boardLoad, !!entry, useIsRefreshingPlants());
  const careTasksLoad = combineLoads(careTasksQuery);
  const historyLoad = combineLoads(careTasksQuery, harvestsQuery);
  const careTasks = useMemo(() => careTasksQuery.data ?? [], [careTasksQuery.data]);
  const lastDoneByType = useMemo(() => latestCompletedByType(careTasks), [careTasks]);
  const careRows = entry ? buildCareRows(entry.plant, lastDoneByType, todayDateOnly()) : [];

  const historyItems = useMemo(() => {
    const fromTasks = careTasks
      .filter((t) => t.completedAt)
      .map((t) => ({
        date: t.completedAt!.slice(0, 10),
        label: `${TASK_TYPE_LABELS[t.taskType]}${t.description ? ` – ${t.description}` : ""}`,
      }));
    const fromHarvests = (harvestsQuery.data ?? []).map((h) => ({
      date: h.harvestDate,
      label: `Skörd${h.cropName ? `: ${h.cropName}` : ""}${h.quantity ? ` (${h.quantity} ${h.unit ?? ""})` : ""}`,
    }));
    return [...fromTasks, ...fromHarvests].sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [careTasks, harvestsQuery.data]);

  if (load.isFailed || load.isLoading || !entry) {
    return (
      <LoadGate load={load} what="växten">
        <PlantNotFound />
      </LoadGate>
    );
  }

  const { plant, actions, status } = entry;

  function handleArchive() {
    if (
      !confirm(`Ta bort ${plant.name}? Historik och skördar bevaras men växten döljs från listan.`)
    )
      return;
    archivePlant.mutate(plant.id, { onSuccess: () => navigate({ to: "/vaxter" }) });
  }

  return (
    <div className="pb-8">
      <button
        onClick={() => router.history.back()}
        className="mb-2 -ml-2 flex items-center gap-1 rounded-full px-2 py-1 text-sm text-[var(--color-ink-muted)]"
      >
        <ChevronLeft className="h-4 w-4" /> Tillbaka
      </button>

      <Card className="mb-5 overflow-hidden p-0">
        <div className="flex h-40 items-center justify-center bg-[var(--color-surface-muted)] text-6xl">
          {plant.photoUrl ? (
            <img src={plant.photoUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <span>{plant.emoji}</span>
          )}
        </div>
        <div className="p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h1 className="font-display text-xl font-semibold text-[var(--color-ink)]">
                {plant.name}
              </h1>
              <p className="text-sm text-[var(--color-ink-muted)]">
                {plant.species || plant.speciesDetails?.name || "Okänd art"}
                {plant.variety ? ` · ${plant.variety}` : ""}
              </p>
            </div>
            <StatusBadge status={status} />
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
            <Tag>{plant.indoorOutdoor === "indoor" ? "Inomhus" : "Utomhus"}</Tag>
            {plant.location && <Tag>{plant.location}</Tag>}
            {plant.containerType && <Tag>{plant.containerType === "pot" ? "Kruka" : "Mark"}</Tag>}
          </div>

          {plant.notes && <p className="mt-3 text-sm text-[var(--color-ink)]">{plant.notes}</p>}

          <div className="mt-4 flex gap-2">
            <Link to="/vaxter/$id/redigera" params={{ id: plant.id }} className="flex-1">
              <Button variant="outline" size="sm" className="w-full gap-1.5">
                <Pencil className="h-3.5 w-3.5" /> Redigera
              </Button>
            </Link>
            <Link to="/vaxter/$id/diagnos" params={{ id: plant.id }} className="flex-1">
              <Button variant="outline" size="sm" className="w-full gap-1.5">
                <Stethoscope className="h-3.5 w-3.5" /> Diagnostisera
              </Button>
            </Link>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 text-[var(--color-urgent)]"
              onClick={handleArchive}
            >
              <Trash2 className="h-3.5 w-3.5" /> Ta bort
            </Button>
          </div>
        </div>
      </Card>

      <section className="mb-5">
        <h2 className="mb-2 font-display text-lg font-semibold">Nästa åtgärd</h2>
        {entry.frostAdviceMissing && <FrostAdviceNotice />}
        {actions.length === 0 ? (
          <Card className="p-4 text-sm text-[var(--color-ink-muted)]">
            🟢 Inget att göra just nu.
          </Card>
        ) : (
          <div className="space-y-2">
            {actions.map((action) => (
              <Card key={action.id} className="p-4">
                <p className="font-medium">
                  {action.urgency === "urgent" ? "🔴" : "🟡"} {action.title}
                </p>
                <p className="mt-0.5 text-sm text-[var(--color-ink-muted)]">{action.reason}</p>
              </Card>
            ))}
          </div>
        )}
      </section>

      <Tabs defaultValue="skotsel">
        <TabsList className="mb-4">
          <TabsTrigger value="skotsel">Skötsel</TabsTrigger>
          <TabsTrigger value="skord">Skörd</TabsTrigger>
          <TabsTrigger value="diagnos">Diagnos</TabsTrigger>
          <TabsTrigger value="historik">Historik</TabsTrigger>
        </TabsList>

        <TabsContent value="skotsel" className="space-y-2">
          <CareAdviceCard plant={plant} today={todayDateOnly()} />
          <LoadGate load={careTasksLoad} what="växtens skötsel">
            {careRows.map((row) => (
              <Card key={row.taskType} className="flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="font-medium">{row.label}</p>
                  <p className="text-xs text-[var(--color-ink-muted)]">
                    Senast: {row.lastDone ? formatFriendlyDate(row.lastDone) : "Aldrig registrerad"}
                    {row.nextRecommended && <> · Nästa: {row.nextRecommended}</>}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={logCompleted.isPending}
                  onClick={() =>
                    logCompleted.mutate({
                      plantId: plant.id,
                      taskType: row.taskType,
                      title: row.label,
                      source: "manual",
                    })
                  }
                >
                  Klar
                </Button>
              </Card>
            ))}
          </LoadGate>
        </TabsContent>

        <TabsContent value="skord" className="space-y-3">
          <HarvestFormDialog plants={allPlants} fixedPlantId={plant.id} />
          <LoadGate load={combineLoads(harvestsQuery)} what="växtens skördar">
            {(harvestsQuery.data ?? []).length === 0 ? (
              <p className="text-sm text-[var(--color-ink-muted)]">
                Inga skördar registrerade ännu.
              </p>
            ) : (
              <div className="space-y-2">
                {harvestsQuery.data!.map((h) => (
                  <Card key={h.id} className="p-4">
                    <p className="font-medium">
                      {formatFullDate(h.harvestDate)}
                      {h.cropName ? ` · ${h.cropName}` : ""}
                    </p>
                    {h.quantity && (
                      <p className="text-sm text-[var(--color-ink-muted)]">
                        {h.quantity} {h.unit ?? ""}
                      </p>
                    )}
                    {h.notes && <p className="mt-1 text-sm text-[var(--color-ink)]">{h.notes}</p>}
                  </Card>
                ))}
              </div>
            )}
          </LoadGate>
        </TabsContent>

        <TabsContent value="diagnos" className="space-y-2">
          <Link to="/vaxter/$id/diagnos" params={{ id: plant.id }}>
            <Button variant="secondary" size="sm" className="mb-1 gap-1.5">
              <Stethoscope className="h-3.5 w-3.5" /> Ny diagnos
            </Button>
          </Link>
          <LoadGate load={combineLoads(diagnosesQuery)} what="växtens diagnoser">
            {(diagnosesQuery.data ?? []).length === 0 ? (
              <p className="text-sm text-[var(--color-ink-muted)]">Inga sparade diagnoser ännu.</p>
            ) : (
              diagnosesQuery.data!.map((d) => (
                <Card key={d.id} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium">
                      {d.ai && ISSUE_TYPE_EMOJI[d.ai.diagnosis.issueType]} {d.ai?.diagnosis.name}
                    </p>
                    {d.ai?.diagnosis.severity && (
                      <span className="shrink-0 text-xs text-[var(--color-ink-muted)]">
                        {severityDot(d.ai.diagnosis.severity)}{" "}
                        {SEVERITY_LABELS[d.ai.diagnosis.severity]}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--color-ink-muted)]">
                    {formatFriendlyDate(d.createdAt.slice(0, 10))}
                    {d.ai && ` · ${ISSUE_TYPE_LABELS[d.ai.diagnosis.issueType]}`}
                  </p>
                  {d.ai?.diagnosis.description && (
                    <p className="mt-1 text-sm text-[var(--color-ink)]">
                      {d.ai.diagnosis.description}
                    </p>
                  )}
                </Card>
              ))
            )}
          </LoadGate>
        </TabsContent>

        <TabsContent value="historik" className="space-y-2">
          <LoadGate load={historyLoad} what="växtens historik">
            {historyItems.length === 0 ? (
              <p className="text-sm text-[var(--color-ink-muted)]">Ingen historik ännu.</p>
            ) : (
              historyItems.map((item, i) => (
                <div
                  key={i}
                  className="flex items-baseline gap-3 border-b border-[var(--color-border)] py-2 text-sm last:border-0"
                >
                  <span className="w-16 shrink-0 text-[var(--color-ink-muted)]">
                    {formatFriendlyDate(item.date)}
                  </span>
                  <span
                    className="text-[var(--color-ink-muted)]"
                    title={formatRelativePast(item.date)}
                  >
                    –
                  </span>
                  <span>{item.label}</span>
                </div>
              ))
            )}
          </LoadGate>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Tag({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full bg-[var(--color-surface-muted)] px-2.5 py-1 text-[var(--color-ink-muted)]">
      {children}
    </span>
  );
}
