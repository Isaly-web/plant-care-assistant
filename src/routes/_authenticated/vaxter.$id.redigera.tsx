import { useState } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/AppLayout";
import { PlantForm, type PlantFormValues } from "@/components/plants/PlantForm";
import { LoadGate } from "@/components/ui/load-gate";
import { PlantNotFound } from "@/components/plants/PlantNotFound";
import { useSpeciesQuery, usePlantWithSpecies } from "@/hooks/queries";
import { useUpdatePlant } from "@/hooks/mutations";

export const Route = createFileRoute("/_authenticated/vaxter/$id/redigera")({
  component: EditPlantPage,
});

function EditPlantPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const router = useRouter();
  const { data: species } = useSpeciesQuery();
  const { plant, load } = usePlantWithSpecies(id);
  const updatePlant = useUpdatePlant();
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(false);

  if (!initialized && plant) {
    setPhotoUrl(plant.photoUrl);
    setInitialized(true);
  }

  if (load.isFailed || load.isLoading || !plant) {
    return (
      <LoadGate load={load} what="växten">
        <PlantNotFound />
      </LoadGate>
    );
  }

  async function onSubmit(values: PlantFormValues) {
    await updatePlant.mutateAsync({
      id,
      input: {
        name: values.name,
        species: values.species || null,
        variety: values.variety || null,
        speciesId: values.speciesId || null,
        photoUrl,
        location: values.location || null,
        indoorOutdoor: values.indoorOutdoor,
        containerType: values.containerType || null,
        purchaseDate: values.purchaseDate || null,
        approximateAgeYears: values.approximateAgeYears ? Number(values.approximateAgeYears) : null,
        notes: values.notes || null,
      },
    });
    navigate({ to: "/vaxter/$id", params: { id } });
  }

  return (
    <div>
      <button
        onClick={() => router.history.back()}
        className="mb-2 -ml-2 flex items-center gap-1 rounded-full px-2 py-1 text-sm text-[var(--color-ink-muted)]"
      >
        <ChevronLeft className="h-4 w-4" /> Tillbaka
      </button>
      <PageHeader title={`Redigera ${plant.name}`} />
      <PlantForm
        species={species ?? []}
        defaultValues={{
          name: plant.name,
          species: plant.species ?? "",
          variety: plant.variety ?? "",
          speciesId: plant.speciesId ?? "",
          indoorOutdoor: plant.indoorOutdoor,
          location: plant.location ?? "",
          containerType: plant.containerType ?? "",
          purchaseDate: plant.purchaseDate ?? "",
          approximateAgeYears: plant.approximateAgeYears?.toString() ?? "",
          notes: plant.notes ?? "",
        }}
        photoUrl={photoUrl}
        onPhotoChange={setPhotoUrl}
        onSubmit={onSubmit}
        submitting={updatePlant.isPending}
        submitLabel="Spara ändringar"
      />
    </div>
  );
}
