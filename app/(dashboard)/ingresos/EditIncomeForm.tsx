"use client";

import { SheetFormActions } from "@/components/sheet-form-actions";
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
import { TruckSelectContent } from "@/components/truck-select";
import { fetchWithAuth } from "@/lib/api";
import type { Truck } from "@/types/truck";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Income, normalizeIncomeType } from "./columns";
import type { Expense } from "@/app/(dashboard)/egresos/columns";
import { fetchDriverSalary } from "@/lib/driver-salary";
import { IncomeClientFields } from "@/components/income-client-fields";
import { incomeDetail } from "@/lib/income-label";
import { useState } from "react";
import { useTripForEdit } from "@/hooks/use-trip-for-edit";


const incomeSchema = z.object({
  clientId: z.string().nullable(),
  description: z.string().max(500, "Máximo 500 caracteres"),
  value: z.number().positive("El valor debe ser mayor a 0"),
  dateUtc: z.string().min(1, "La fecha es requerida"),
  truckId: z.string().nullable(),
  type: z.enum(["1", "2"]),
  currency: z.enum(["USD", "BRL", "UYU"]),
}).refine((data) => data.clientId || data.description.trim(), {
  message: "Elegí un cliente o escribí un detalle",
  path: ["description"],
});

type IncomeFormValues = z.infer<typeof incomeSchema>;

const incomeTypeItems = [
  { label: "Flete", value: "1" },
  { label: "Otro", value: "2" },
];

const currencyItems = [
  { label: "BRL — Real brasileño", value: "BRL" },
  { label: "USD — Dólar", value: "USD" },
  { label: "UYU — Peso uruguayo", value: "UYU" },
];

export default function EditIncomeForm({
  income,
  trucks,
  onSuccess,
}: {
  income: Income;
  trucks: Truck[];
  /** `driverSalary` llega cuando el ingreso tiene un salario de chofer: el backend lo recalculó. */
  onSuccess: (income: Income, driverSalary?: Expense) => void;
}) {
  const hasDriverSalary = !!income.driverSalaryExpenseId;
  const [driverPercentage, setDriverPercentage] = useState(income.driverSalaryPercentage ?? 15);
  const [driverPercentageError, setDriverPercentageError] = useState<string | null>(null);

  const truckItems = [
    { label: "Empresa", value: "none" },
    ...trucks.map((t) => ({
      label: `${t.licensePlate}${t.model ? ` - ${t.model}` : ""}`,
      value: t.id,
    })),
  ];

  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<IncomeFormValues>({
    resolver: zodResolver(incomeSchema),
    defaultValues: {
      clientId: income.clientId ?? null,
      description: incomeDetail(income),
      value: income.value,
      dateUtc: income.dateUtc.split("T")[0],
      truckId: income.truckId ?? null,
      type: normalizeIncomeType(String(income.type)),
      currency: (income.currency as "USD" | "BRL" | "UYU") ?? "BRL",
    },
  });

  const { tripId, trip } = useTripForEdit(
    { tripId: income.tripId, truckId: income.truckId, date: income.dateUtc.split("T")[0] },
    watch("truckId"),
    watch("dateUtc"),
    { keepOnDateChange: !!income.receivableId },
  );

  async function onSubmit(data: IncomeFormValues) {
    if (hasDriverSalary && (driverPercentage <= 0 || driverPercentage > 100)) {
      setDriverPercentageError("Debe ser mayor a 0 y hasta 100");
      return;
    }
    try {
      const res = await fetchWithAuth(
        `/api/incomes/${income.id}`,
        {
          method: "PUT",
          body: JSON.stringify({
            clientId: data.clientId,
            description: data.description.trim() || null,
            value: data.value,
            dateUtc: data.dateUtc,
            truckId: data.truckId === "none" ? null : data.truckId,
            type: parseInt(data.type),
            currency: data.currency,
            tripId,
            // El backend recalcula el salario vinculado (valor, fecha, camión, nombre).
            ...(hasDriverSalary ? { driverSalaryPercentage: driverPercentage } : {}),
          }),
        },
      );

      if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.message || e.title || "Error al actualizar"); }

      const updated: Income = await res.json();
      const driverSalary = await fetchDriverSalary(updated.driverSalaryExpenseId);
      toast.success(driverSalary ? "Ingreso y salario del chofer actualizados" : "Ingreso actualizado");
      onSuccess(updated, driverSalary);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error al actualizar");
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <FieldGroup>
        <IncomeClientFields
          clientId={watch("clientId")}
          onClientChange={(clientId) => setValue("clientId", clientId)}
          savedClient={income.clientId ? { id: income.clientId, name: income.clientName ?? income.description } : undefined}
          lockedClientName={income.receivableId ? income.receivableClientName ?? "Cliente de la cuenta" : undefined}
          description={watch("description")}
          onDescriptionChange={(description) => setValue("description", description)}
          error={errors.description?.message}
        />

        <Field>
          <Label>Valor</Label>
          <Input
            {...register("value", {
              setValueAs: (v) =>
                v === "" || v === null || v === undefined
                  ? undefined
                  : parseFloat(String(v).replace(",", ".")),
            })}
            type="number"
            step="0.01"
          />
          <FieldError errors={[errors.value]} />
        </Field>

        <Field>
          <Label>Fecha</Label>
          <Input {...register("dateUtc")} type="date" />
          <FieldError errors={[errors.dateUtc]} />
        </Field>

        <Field>
          <Label>Camión</Label>
          <Controller
            name="truckId"
            control={control}
            render={({ field }) => (
              <Select
                items={truckItems}
                value={field.value ?? "none"}
                onValueChange={(value) => {
                  field.onChange(value === "none" ? null : value);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Seleccionar camión" />
                </SelectTrigger>
                <TruckSelectContent items={truckItems} trucks={trucks} />
              </Select>
            )}
          />
        </Field>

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
          <Label>Tipo</Label>
          <Controller
            name="type"
            control={control}
            render={({ field }) => (
              <Select
                items={incomeTypeItems}
                value={field.value}
                onValueChange={(value) => field.onChange(value ?? "1")}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Seleccionar tipo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {incomeTypeItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            )}
          />
        </Field>

        <Field>
          <Label>Moneda</Label>
          <Controller
            name="currency"
            control={control}
            render={({ field }) => (
              <Select
                items={currencyItems}
                value={field.value}
                onValueChange={(value) => field.onChange(value ?? "BRL")}
              >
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
        </Field>

        {hasDriverSalary && (
          <Field>
            <Label>Porcentaje del chofer (%)</Label>
            <Input
              type="number"
              min={0}
              max={100}
              step={0.1}
              value={driverPercentage}
              onChange={(e) => {
                setDriverPercentage(parseFloat(e.target.value) || 0);
                setDriverPercentageError(null);
              }}
            />
            <p className="text-sm text-muted-foreground">
              El egreso de salario del chofer se recalcula al guardar.
            </p>
            {driverPercentageError && (
              <p className="text-sm text-destructive">{driverPercentageError}</p>
            )}
          </Field>
        )}
      </FieldGroup>

      <SheetFormActions submitLabel="Guardar cambios" isSubmitting={isSubmitting} />
    </form>
  );
}
