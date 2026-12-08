"use client";

import { useParams } from "next/navigation";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { PageHeader } from "@/components/layout/page-header";
import { MedicineInfoView } from "@/components/medicines/medicine-info";
import { ErrorNote, Skeleton } from "@/components/ui/feedback";

export default function MedicineDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, reload } = useApi(`/medicines/${id}/info`, () => api.medicines.info(id));
  const m = data?.medicine;
  return (
    <div>
      <PageHeader title={m?.name ?? "Medicine"} back="/medicines" />
      {error && !data && <ErrorNote message={error.message} onRetry={reload} />}
      {!data && !error && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      )}
      {m?.info && <MedicineInfoView info={m.info} />}
    </div>
  );
}
