"use client";

import { SheetFormActions } from "@/components/sheet-form-actions";
import { fetchWithAuth } from "@/lib/api";
import type { Truck } from "@/types/truck";
import type { Client } from "@/types/client";
import type { Receivable } from "@/types/receivable";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { useTripForEdit } from "@/hooks/use-trip-for-edit";
import { ReceivableFormFields } from "./ReceivableFormFields";
import {
  receivableSchema,
  receivableToForm,
  toReceivableBody,
  type ReceivableFormValues,
} from "./receivable-schema";

export default function EditReceivableForm({
  receivable,
  clients,
  trucks,
  onSuccess,
}: {
  receivable: Receivable;
  clients: Client[];
  trucks: Truck[];
  onSuccess: (receivable: Receivable) => void;
}) {
  const form = useForm<ReceivableFormValues>({
    resolver: zodResolver(receivableSchema),
    defaultValues: receivableToForm(receivable),
  });
  const { handleSubmit, watch, formState: { isSubmitting } } = form;

  const { tripId, trip } = useTripForEdit(
    { tripId: receivable.tripId, truckId: receivable.truckId, date: receivable.dateUtc.split("T")[0] },
    watch("truckId"),
    watch("dateUtc"),
  );

  async function onSubmit(data: ReceivableFormValues) {
    try {
      const res = await fetchWithAuth(`/api/receivables/${receivable.id}`, {
        method: "PUT",
        body: JSON.stringify({
          ...toReceivableBody(data),
          tripId,
        }),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.message || e.title || "Error al actualizar la cuenta a recibir");
      }
      toast.success("Cuenta a recibir actualizada");
      onSuccess(await res.json());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error al actualizar la cuenta a recibir");
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      {receivable.collectedAmount > 0 && (
        <p className="mb-4 rounded-md border border-warning-border bg-warning-surface p-3 text-xs text-warning">
          Esta cuenta ya tiene cobros registrados. Esa plata no cambia
          al editar: si subís un monto, la diferencia queda pendiente.
        </p>
      )}

      <ReceivableFormFields
        form={form}
        clients={clients}
        savedClient={{ id: receivable.clientId, name: receivable.clientName }}
        trucks={trucks}
        trip={trip}
      />

      <SheetFormActions submitLabel="Guardar cambios" isSubmitting={isSubmitting} />
    </form>
  );
}
