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
import { INCOME_TYPE_OPTIONS } from "@/lib/income-type";
import type { Truck } from "@/types/truck";
import type { ExpenseCategory } from "@/types/expense-category";
import { ExpenseCategorySelect } from "@/components/expense-category-select";
import { normalizeText } from "@/lib/normalize-text";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Income } from "./columns";
import { Expense } from "@/app/(dashboard)/egresos/columns";
import { useState, useEffect } from "react";
import { useTripForDate } from "@/hooks/use-trip-for-date";
import { Checkbox } from "@/components/ui/checkbox";
import { fetchDriverSalary } from "@/lib/driver-salary";
import { IncomeClientFields } from "@/components/income-client-fields";


const incomeSchema = z.object({
  clientId: z.string().nullable(),
  description: z.string().max(500, "Máximo 500 caracteres"),
  value: z.number().positive("El valor debe ser mayor a 0"),
  dateUtc: z.string().min(1, "La fecha es requerida"),
  truckId: z.string().nullable(),
  type: z.enum(["1", "2", "3"]),
  currency: z.enum(["USD", "BRL", "UYU"]),
}).refine((data) => data.clientId || data.description.trim(), {
  message: "Elegí un cliente o escribí un detalle",
  path: ["description"],
});

type IncomeFormValues = z.infer<typeof incomeSchema>;

const currencyItems = [
  { label: "BRL — Real brasileño", value: "BRL" },
  { label: "USD — Dólar", value: "USD" },
  { label: "UYU — Peso uruguayo", value: "UYU" },
];

export default function AddIncomeForm({
  trucks,
  categories,
  tripId,
  defaultTruckId,
  onSuccess,
}: {
  trucks: Truck[];
  categories?: ExpenseCategory[];
  tripId?: string;
  defaultTruckId?: string;
  onSuccess: (income: Income, driverExpense?: Expense) => void;
}) {
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const truckItems = [
    { label: "Empresa", value: "none" },
    ...trucks.map((t) => ({
      label: `${t.licensePlate}${t.model ? ` - ${t.model}` : ""}`,
      value: t.id,
    })),
  ];

  const [createDriverExpense, setCreateDriverExpense] = useState(false);
  const [driverPercentage, setDriverPercentage] = useState(15);
  const [driverPercentageError, setDriverPercentageError] = useState<string | null>(null);
  // Sin acentos: la categoría sembrada es "Salário". El back usa la misma regla cuando no
  // llega categoría, así que el selector muestra lo que se va a guardar.
  const defaultSalaryCategory = categories?.find(c => normalizeText(c.name).includes("salari")) ?? null;
  const [salaryCategoryId, setSalaryCategoryId] = useState<string | null>(defaultSalaryCategory?.id ?? null);

  useEffect(() => {
    if (defaultSalaryCategory && !salaryCategoryId) {
      setSalaryCategoryId(defaultSalaryCategory.id);
    }
  }, [defaultSalaryCategory, salaryCategoryId]);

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
      clientId: null,
      description: "",
      dateUtc: todayIso,
      truckId: defaultTruckId ?? null,
      type: "1",
      currency: "BRL",
    },
  });

  // El viaje del camión en la fecha del ingreso, no el que está en curso hoy.
  const activeTrip = useTripForDate(tripId ? null : watch("truckId"), watch("dateUtc"));
  const currentType = watch("type");
  // El chofer también cobra su porcentaje de las diarias.
  const allowsDriverSalary = currentType !== "2";

  async function onSubmit(data: IncomeFormValues) {
    const withDriverSalary = createDriverExpense && allowsDriverSalary;
    if (withDriverSalary) {
      if (driverPercentage <= 0 || driverPercentage > 100) {
        setDriverPercentageError("Debe ser mayor a 0 y hasta 100");
        return;
      }
      setDriverPercentageError(null);
    }
    try {
      const res = await fetchWithAuth(
        `/api/incomes`,
        {
          method: "POST",
          body: JSON.stringify({
            clientId: data.clientId,
            description: data.description.trim() || null,
            value: data.value,
            dateUtc: data.dateUtc,
            truckId: data.truckId === "none" ? null : data.truckId,
            type: parseInt(data.type),
            currency: data.currency,
            ...(tripId || activeTrip?.id ? { tripId: tripId ?? activeTrip?.id } : {}),
            // El backend crea el egreso "Salario chofer (empresa)" vinculado al ingreso,
            // en la misma operación: si falla uno, no se guarda ninguno.
            ...(withDriverSalary
              ? { driverSalaryPercentage: driverPercentage, driverSalaryCategoryId: salaryCategoryId }
              : {}),
          }),
        },
      );

      if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.message || e.title || "Error al agregar ingreso"); }

      const result: Income = await res.json();
      const driverExpense = await fetchDriverSalary(result.driverSalaryExpenseId);

      toast.success("Ingreso agregado");
      onSuccess(result, driverExpense);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error al agregar ingreso");
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <FieldGroup>
        <IncomeClientFields
          clientId={watch("clientId")}
          onClientChange={(clientId) => setValue("clientId", clientId)}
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
            placeholder="12000"
          />
          <FieldError errors={[errors.value]} />
        </Field>

        <Field>
          <Label>Fecha</Label>
          <Input {...register("dateUtc")} type="date" />
          <FieldError errors={[errors.dateUtc]} />
        </Field>

        {defaultTruckId ? (
          <Field>
            <Label>Camión</Label>
            <Input
              disabled
              value={trucks.find((t) => t.id === defaultTruckId)?.licensePlate || ""}
              className="bg-muted cursor-not-allowed"
            />
          </Field>
        ) : (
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
        )}

        {!tripId && activeTrip && (
          <Field>
            <Label>Viaje</Label>
            <Input
              disabled
              value={`${activeTrip.origin} → ${activeTrip.destination}`}
              className="bg-muted cursor-not-allowed"
            />
          </Field>
        )}

        <Controller
          name="type"
          control={control}
          render={({ field }) => (
            <Select
              items={INCOME_TYPE_OPTIONS}
              value={field.value}
              onValueChange={(value) => field.onChange(value ?? "1")}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Seleccionar tipo" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {INCOME_TYPE_OPTIONS.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          )}
        />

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
        {allowsDriverSalary && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Checkbox
                id="driver-expense"
                checked={createDriverExpense}
                onCheckedChange={(checked) => setCreateDriverExpense(!!checked)}
              />
              <Label htmlFor="driver-expense" className="text-sm cursor-pointer">
                Crear egreso de salario para chofer
              </Label>
            </div>

            {createDriverExpense && (
              <>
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
                  {driverPercentageError && (
                    <p className="text-sm text-destructive">{driverPercentageError}</p>
                  )}
                </Field>
                {categories && categories.length > 0 && (
                  <Field>
                    <Label>Categoría del egreso</Label>
                    <ExpenseCategorySelect
                      categories={categories}
                      value={salaryCategoryId}
                      onChange={setSalaryCategoryId}
                    />
                  </Field>
                )}
              </>
            )}
          </div>
        )}
      </FieldGroup>

      <SheetFormActions submitLabel="Agregar ingreso" isSubmitting={isSubmitting} />
    </form>
  );
}
