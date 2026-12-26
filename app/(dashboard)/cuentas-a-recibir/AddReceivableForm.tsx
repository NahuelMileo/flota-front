"use client";

import { SheetFormActions } from "@/components/sheet-form-actions";
import { fetchWithAuth } from "@/lib/api";
import type { Truck } from "@/types/truck";
import type { Client } from "@/types/client";
import type { Receivable } from "@/types/receivable";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { useTripForDate } from "@/hooks/use-trip-for-date";
import { ReceivableFormFields } from "./ReceivableFormFields";
import {
  emptyReceivable,
  receivableSchema,
  toReceivableBody,
  type ReceivableFormValues,
} from "./receivable-schema";

export default function AddReceivableForm({
  clients,
  trucks,
  onSuccess,
}: {
  clients: Client[];
  trucks: Truck[];
  onSuccess: (receivable: Receivable) => void;
}) {
  const form = useForm<ReceivableFormValues>({
    resolver: zodResolver(receivableSchema),
    defaultValues: emptyReceivable(),
  });
  const { handleSubmit, watch, formState: { isSubmitting } } = form;

  // El viaje del camión en la fecha de la cuenta, no el que está en curso hoy.
  const trip = useTripForDate(watch("truckId"), watch("dateUtc"));

  async function onSubmit(data: ReceivableFormValues) {
    try {
      const res = await fetchWithAuth(`/api/receivables`, {
        method: "POST",
        body: JSON.stringify({
          ...toReceivableBody(data),
          tripId: trip?.id ?? null,
        }),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.message || e.title || "Error al crear la cuenta a recibir");
      }
      toast.success("Cuenta a recibir creada");
      onSuccess(await res.json());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error al crear la cuenta a recibir");
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <ReceivableFormFields
        form={form}
        clients={clients}
        trucks={trucks}
        trip={trip}
      />

      <SheetFormActions submitLabel="Crear cuenta a recibir" isSubmitting={isSubmitting} />
    </form>
  );
}
