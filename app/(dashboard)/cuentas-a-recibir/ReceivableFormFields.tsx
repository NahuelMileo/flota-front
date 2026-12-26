"use client";

import { Field, FieldGroup, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ClientSelect } from "@/components/client-select";
import { TruckSelectContent } from "@/components/truck-select";
import type { TripForDate } from "@/hooks/use-trip-for-date";
import { AutoTextarea } from "@/components/ui/auto-textarea";
import type { Truck } from "@/types/truck";
import type { Client } from "@/types/client";
import { Controller, type UseFormReturn } from "react-hook-form";
import { PaymentsEditor } from "./PaymentsEditor";
import type { ReceivableFormValues } from "./receivable-schema";

export const currencyItems = [
  { label: "BRL — Real brasileño", value: "BRL" },
  { label: "USD — Dólar", value: "USD" },
  { label: "UYU — Peso uruguayo", value: "UYU" },
];

type FieldsProps = {
  form: UseFormReturn<ReceivableFormValues>;
  clients: Client[];
  /** El cliente que ya tenía la cuenta, por si se dio de baja. */
  savedClient?: { id: string; name: string };
  /** Sin camiones no se pregunta el camión: ya viene dado (al completar un viaje). */
  trucks?: Truck[];
  trip?: TripForDate | null;
};

export function ReceivableFormFields({
  form,
  clients,
  savedClient,
  trucks,
  trip,
}: FieldsProps) {
  const {
    control,
    register,
    formState: { errors },
  } = form;
  const truckItems = (trucks ?? []).map((t) => ({
    label: `${t.licensePlate}${t.model ? ` - ${t.model}` : ""}`,
    value: t.id,
  }));

  return (
    <FieldGroup>
      <Field>
        <Label>Cliente *</Label>
        <Controller
          name="clientId"
          control={control}
          render={({ field }) => (
            <ClientSelect
              clients={clients}
              savedClient={savedClient}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
        <FieldError errors={[errors.clientId]} />
      </Field>

      {trucks && <Field>
        <Label>Camión *</Label>
        <Controller
          name="truckId"
          control={control}
          render={({ field }) => (
            <Select
              items={truckItems}
              value={field.value || ""}
              onValueChange={field.onChange}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Seleccionar camión" />
              </SelectTrigger>
              <TruckSelectContent items={truckItems} trucks={trucks} />
            </Select>
          )}
        />
        <FieldError errors={[errors.truckId]} />
      </Field>}

      {trip && (
        <Field>
          <Label>Viaje</Label>
          <Input
            disabled
            value={`${trip.origin} → ${trip.destination}`}
            className="bg-muted cursor-not-allowed"
          />
        </Field>
      )}

      <Field>
        <Label>Fecha *</Label>
        <Input {...register("dateUtc")} type="date" />
        <FieldError errors={[errors.dateUtc]} />
      </Field>

      <Field>
        <Label>Moneda</Label>
        <Controller
          name="currency"
          control={control}
          render={({ field }) => (
            <Select items={currencyItems} value={field.value} onValueChange={field.onChange}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Seleccionar moneda" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {currencyItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          )}
        />
        <FieldError errors={[errors.currency]} />
      </Field>

      {/* Al editar, los cobros guardados mandan: no se vuelven a repartir solos. */}
      <PaymentsEditor form={form} isEditing={!!savedClient} />

      <Field>
        {/* En la planilla original esta columna es la ruta ("MdeoxFranca", "spxMdeo"). */}
        <Label>Ruta / Notas</Label>
        <AutoTextarea {...register("notes")} placeholder="MdeoxFranca" />
        <FieldError errors={[errors.notes]} />
      </Field>
    </FieldGroup>
  );
}
