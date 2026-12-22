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
import {
  ReceivableFormFields,
  receivableSchema,
  toReceivableBody,
  type ReceivableFormValues,
} from "./ReceivableFormFields";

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
  const {
    register,
    handleSubmit,
    control,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ReceivableFormValues>({
    resolver: zodResolver(receivableSchema),
    defaultValues: {
      clientId: receivable.clientId,
      truckId: receivable.truckId,
      dateUtc: receivable.dateUtc.split("T")[0],
      currency: receivable.currency as ReceivableFormValues["currency"],
      freightValue: receivable.freightValue,
      advanceAmount: receivable.advanceAmount,
      balanceAmount: receivable.balanceAmount,
      tollAmount: receivable.tollAmount,
      advanceDueOn: receivable.items.find((i) => i.kind === "Advance")?.dueOn ?? "",
      balanceDueOn: receivable.items.find((i) => i.kind === "Balance")?.dueOn ?? "",
      notes: receivable.notes ?? "",
    },
  });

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
          Esta cuenta ya tiene cobros registrados. Si cambiás los montos, los ingresos
          generados se actualizan para coincidir.
        </p>
      )}

      <ReceivableFormFields
        control={control}
        register={register}
        setValue={setValue}
        errors={errors}
        clients={clients}
        savedClient={{ id: receivable.clientId, name: receivable.clientName }}
        trucks={trucks}
        tollAmount={watch("tollAmount")}
        trip={trip}
      />

      <SheetFormActions submitLabel="Guardar cambios" isSubmitting={isSubmitting} />
    </form>
  );
}
