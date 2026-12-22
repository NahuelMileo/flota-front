"use client";

import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Field, FieldError } from "@/components/ui/field";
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
import { Textarea } from "@/components/ui/textarea";
import { fetchWithAuth } from "@/lib/api";
import { useTripForEdit } from "@/hooks/use-trip-for-edit";
import type { Truck } from "@/types/truck";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import type { Maintenance, MaintenanceConcept, CreateMaintenanceDto } from "@/types/maintenance";
import { useState } from "react";

const typeMap: Record<string, 0 | 1> = { "Preventive": 0, "Corrective": 1 };

const maintenanceSchema = z.object({
  maintenanceConceptId: z.string().min(1, "El concepto es requerido"),
  type: z.enum(["Preventive", "Corrective"]),
  truckId: z.string().min(1, "El camión es requerido"),
  date: z.string().min(1, "La fecha es requerida"),
  kilometers: z.number().positive("Los km deben ser mayor a 0"),
  value: z.number().nonnegative("El valor no puede ser negativo").optional(),
  currency: z.enum(["BRL", "USD", "UYU"]).optional(),
  installments: z
    .number({ message: "Ingresá la cantidad de cuotas" })
    .int("Debe ser un número entero")
    .min(1, "Mínimo 1 cuota")
    .max(60, "Máximo 60 cuotas"),
  notes: z.string().optional(),
});

type MaintenanceFormValues = z.infer<typeof maintenanceSchema>;

const typeItems = [
  { label: "Preventivo", value: "Preventive" },
  { label: "Correctivo", value: "Corrective" },
];

const currencyItems = [
  { label: "BRL — Real brasileño", value: "BRL" },
  { label: "USD — Dólar", value: "USD" },
  { label: "UYU — Peso uruguayo", value: "UYU" },
];

export default function EditMaintenanceForm({
  maintenance,
  trucks,
  concepts,
  onSuccess,
}: {
  maintenance: Maintenance;
  trucks: Truck[];
  concepts: MaintenanceConcept[];
  onSuccess: (maintenance: Maintenance) => void;
}) {
  const [isLoading, setIsLoading] = useState(false);

  const {
    control,
    watch,
    handleSubmit,
    register: formRegister,
    formState: { errors },
    setError,
  } = useForm<MaintenanceFormValues>({
    resolver: zodResolver(maintenanceSchema),
    defaultValues: {
      maintenanceConceptId: maintenance.maintenanceConceptId,
      type: maintenance.type,
      truckId: maintenance.truckId,
      date: maintenance.date.split("T")[0],
      kilometers: maintenance.kilometers,
      value: maintenance.value || 0,
      currency:
        maintenance.currency === "USD" || maintenance.currency === "UYU"
          ? maintenance.currency
          : "BRL",
      notes: maintenance.notes || "",
      installments: maintenance.installmentCount ?? 1,
    },
  });

  const value = watch("value");
  const installments = watch("installments");
  const installmentAmount =
    (value ?? 0) > 0 && installments > 1 ? ((value ?? 0) / installments).toFixed(2) : null;
  const conceptItems = concepts.map((c) => ({ label: c.name, value: c.id }));

  // El PUT reemplaza el viaje: sin mandarlo, editar un mantenimiento se lo borraba.
  const { tripId } = useTripForEdit(
    { tripId: maintenance.tripId, truckId: maintenance.truckId, date: maintenance.date.split("T")[0] },
    watch("truckId"),
    watch("date"),
  );

  const onSubmit = async (data: MaintenanceFormValues) => {
    setIsLoading(true);
    try {
      const payload: CreateMaintenanceDto = {
        type: typeMap[data.type],
        notes: data.notes,
        value: data.value && data.value > 0 ? data.value : undefined,
        currency: data.currency,
        date: data.date + "T00:00:00Z",
        kilometers: data.kilometers,
        truckId: data.truckId,
        tripId,
        maintenanceConceptId: data.maintenanceConceptId,
        installmentCount: data.value && data.value > 0 ? data.installments : 1,
      };

      const res = await fetchWithAuth(`/api/maintenances/${maintenance.id}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        throw new Error(error.message || error.title || JSON.stringify(error) || "Error al actualizar mantenimiento");
      }

      const updated = await res.json();
      toast.success("Mantenimiento actualizado");
      onSuccess(updated);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Error al actualizar mantenimiento";
      toast.error(message);
      setError("root", { message });
    } finally {
      setIsLoading(false);
    }
  };


  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {/* CAMIÓN */}
      <Field>
        <Label>Camión *</Label>
        <Controller
          name="truckId"
          control={control}
          render={({ field }) => {
            const selectedTruck = trucks.find((t) => t.id === field.value);
            return (
              <Select value={field.value || ""} onValueChange={field.onChange}>
                <SelectTrigger>
                  <SelectValue placeholder="Seleccionar camión">
                    {selectedTruck
                      ? `${selectedTruck.licensePlate}${
                          selectedTruck.model ? ` - ${selectedTruck.model}` : ""
                        }`
                      : "Seleccionar camión"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {trucks.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.licensePlate}
                        {t.model ? ` - ${t.model}` : ""}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            );
          }}
        />
        {errors.truckId && <FieldError>{errors.truckId.message}</FieldError>}
      </Field>

      {/* CONCEPTO */}
      <Field>
        <Label>Concepto *</Label>
        <Controller
          name="maintenanceConceptId"
          control={control}
          render={({ field }) => (
            <Combobox
              options={conceptItems}
              value={field.value || ""}
              onValueChange={field.onChange}
              placeholder="Seleccionar concepto"
              searchPlaceholder="Buscar concepto..."
              emptyMessage="No se encontraron conceptos."
            />
          )}
        />
        {errors.maintenanceConceptId && (
          <FieldError>{errors.maintenanceConceptId.message}</FieldError>
        )}
      </Field>

      {/* TIPO */}
      <Field>
        <Label>Tipo *</Label>
        <Controller
          name="type"
          control={control}
          render={({ field }) => (
            <Select value={field.value || ""} onValueChange={field.onChange}>
              <SelectTrigger>
                <SelectValue placeholder="Seleccionar tipo">
                  {field.value
                    ? typeItems.find((item) => item.value === field.value)
                        ?.label
                    : "Seleccionar tipo"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {typeItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          )}
        />
        {errors.type && <FieldError>{errors.type.message}</FieldError>}
      </Field>

      {/* FECHA */}
      <Field>
        <Label>Fecha *</Label>
        <Controller
          name="date"
          control={control}
          render={({ field }) => (
            <Input type="date" {...field} />
          )}
        />
        {errors.date && <FieldError>{errors.date.message}</FieldError>}
      </Field>

      {/* KM */}
      <Field>
        <Label>Kilómetros *</Label>
        <Input
          type="number"
          placeholder="0"
          {...formRegister("kilometers", {
            setValueAs: (v: string) => (v === "" ? 0 : Number(v)),
          })}
        />
        {errors.kilometers && (
          <FieldError>{errors.kilometers.message}</FieldError>
        )}
      </Field>

      {/* VALOR */}
      <Field>
        <Label>Valor (opcional)</Label>
        <Input
          type="number"
          placeholder="0"
          {...formRegister("value", {
            setValueAs: (v: string) => (v === "" ? 0 : Number(v)),
          })}
        />
        {errors.value && <FieldError>{errors.value.message}</FieldError>}
      </Field>

      {/* MONEDA */}
      {(value ?? 0) > 0 && (
        <Field>
          <Label>Moneda</Label>
          <Controller
            name="currency"
            control={control}
            render={({ field }) => (
              <Select value={field.value || "BRL"} onValueChange={field.onChange}>
                <SelectTrigger>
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
          {errors.currency && (
            <FieldError>{errors.currency.message}</FieldError>
          )}
        </Field>
      )}

      {/* CUOTAS */}
      {(value ?? 0) > 0 && (
        <Field>
          <Label>Cuotas</Label>
          <Input
            type="number"
            min={1}
            max={60}
            {...formRegister("installments", {
              setValueAs: (v: string) => (v === "" ? undefined : parseInt(v, 10)),
            })}
          />
          {installmentAmount && (
            <p className="text-xs text-muted-foreground">
              Se creará un plan de {installments} cuotas mensuales de ${installmentAmount}
            </p>
          )}
          {errors.installments && (
            <FieldError>{errors.installments.message}</FieldError>
          )}
        </Field>
      )}

      {/* NOTAS */}
      <Field>
        <Label>Notas</Label>
        <Controller
          name="notes"
          control={control}
          render={({ field }) => (
            <Textarea
              placeholder="Detalles del mantenimiento"
              {...field}
            />
          )}
        />
        {errors.notes && <FieldError>{errors.notes.message}</FieldError>}
      </Field>

      <Button type="submit" disabled={isLoading} className="w-full border-primary">
        {isLoading ? "Guardando..." : "Actualizar mantenimiento"}
      </Button>
    </form>
  );
}
