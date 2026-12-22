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
import {
  ReceivableFormFields,
  receivableSchema,
  toReceivableBody,
  todayIso,
  type ReceivableFormValues,
} from "./ReceivableFormFields";

export default function AddReceivableForm({
  clients,
  trucks,
  onSuccess,
}: {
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
      clientId: "",
      truckId: "",
      dateUtc: todayIso(),
      currency: "BRL",
      tollAmount: 0,
      notes: "",
    },
  });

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
        control={control}
        register={register}
        setValue={setValue}
        errors={errors}
        clients={clients}
        trucks={trucks}
        tollAmount={watch("tollAmount")}
        trip={trip}
      />

      <SheetFormActions submitLabel="Crear cuenta a recibir" isSubmitting={isSubmitting} />
    </form>
  );
}
