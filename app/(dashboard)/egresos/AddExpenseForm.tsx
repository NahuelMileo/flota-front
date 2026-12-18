"use client";

import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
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
import { fetchWithAuth } from "@/lib/api";
import type { Truck } from "@/types/truck";
import type { ExpenseCategory } from "@/types/expense-category";
import { ExpenseCategorySelect } from "@/components/expense-category-select";
import { useForm, Controller, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { useEffect, useState, useCallback, useRef } from "react";
import { Expense } from "./columns";
import { refreshPendingReceipts } from "@/lib/pending-receipts";
import { asksForOptionalKilometers, isFuelCategory, isTollCategory } from "@/lib/expense-category-rules";

/** Comprobante de un chofer: camión y viaje vienen dados y todo se guarda en un solo pedido. */
export type ReceiptContext = {
  submissionId: string;
  createdAtUtc: string;
  kilometers: number | null;
  truckId: string;
  truckLicensePlate: string;
  tripLabel: string | null;
  isLast: boolean;
};

type ActiveTrip = { id: string; origin: string; destination: string };

const currencyItems = [
  { label: "BRL — Real brasileño", value: "BRL" },
  { label: "USD — Dólar", value: "USD" },
  { label: "UYU — Peso uruguayo", value: "UYU" },
];

const expenseItemSchema = z.object({
  name: z.string().optional(),
  value: z.number().positive("El valor debe ser mayor a 0"),
  currency: z.enum(["USD", "BRL", "UYU"]),
  expenseCategoryId: z
    .string()
    .nullable()
    .refine((v) => v !== null && v !== "none", { message: "La categoría es requerida" }),
  liters: z.number().positive("Debe ser mayor a 0").nullable(),
});

const expenseSchema = z.object({
  date: z.string().min(1, "La fecha es requerida"),
  truckId: z.string().nullable(),
  kilometers: z.number().positive("Debe ser mayor a 0").nullable(),
  installments: z
    .number({ message: "Ingresá la cantidad de cuotas" })
    .int("Debe ser un número entero")
    .min(1, "Mínimo 1 cuota")
    .max(60, "Máximo 60 cuotas"),
  items: z.array(expenseItemSchema).min(1),
}).superRefine((data, ctx) => {
  if (data.installments <= 1) return;
  if (!data.truckId || data.truckId === "none") {
    ctx.addIssue({
      code: "custom",
      path: ["truckId"],
      message: "Seleccioná un camión — los planes de cuotas son por camión",
    });
  }
  if (data.items.length > 1) {
    ctx.addIssue({
      code: "custom",
      path: ["installments"],
      message: "El pago en cuotas admite un solo gasto por envío",
    });
  }
  const name = data.items[0]?.name?.trim() ?? "";
  if (name.length < 2) {
    ctx.addIssue({
      code: "custom",
      path: ["items", 0, "name"],
      message: "El nombre es requerido para pagar en cuotas",
    });
  }
});

type ExpenseFormValues = z.infer<typeof expenseSchema>;

const emptyItem = () => ({
  name: "",
  value: "" as unknown as number,
  currency: "BRL" as const,
  expenseCategoryId: null,
  liters: null,
});

export default function AddExpenseForm({
  trucks,
  categories,
  tripId,
  defaultTruckId,
  receipt,
  onSuccess,
  onInstallmentsCreated,
}: {
  trucks: Truck[];
  categories: ExpenseCategory[];
  tripId?: string;
  defaultTruckId?: string;
  receipt?: ReceiptContext;
  onSuccess: (expenses: Expense[]) => void;
  // Habilita el pago en cuotas; se llama tras crear el plan (la respuesta no es un
  // expense, así que el padre debe refetchear el listado)
  onInstallmentsCreated?: () => void;
}) {
  // En un comprobante, el día en que el chofer mandó la foto.
  const today = receipt ? new Date(receipt.createdAtUtc) : new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const [activeTrip, setActiveTrip] = useState<ActiveTrip | null>(null);
  const activeTripRequestId = useRef(0);

  const fetchActiveTrip = useCallback(async (truckId: string | null) => {
    const requestId = ++activeTripRequestId.current;
    if (!truckId || truckId === "none" || tripId) { setActiveTrip(null); return; }
    try {
      const res = await fetchWithAuth(`/api/trips/active?truckId=${truckId}`);
      if (requestId !== activeTripRequestId.current) return; // el camión ya cambió de nuevo, descartar
      if (res.ok) setActiveTrip(await res.json());
      else setActiveTrip(null);
    } catch {
      if (requestId === activeTripRequestId.current) setActiveTrip(null);
    }
  }, [tripId]);

  useEffect(() => {
    if (defaultTruckId && !tripId) fetchActiveTrip(defaultTruckId);
  }, [defaultTruckId, tripId, fetchActiveTrip]);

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
    formState: { errors, isSubmitting },
  } = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      date: todayIso,
      truckId: receipt?.truckId ?? defaultTruckId ?? null,
      kilometers: receipt?.kilometers || null,
      installments: 1,
      items: [emptyItem()],
    },
  });

  const { fields, append, remove } = useFieldArray({ control, name: "items" });

  const watchedItems = watch("items");
  const watchedInstallments = watch("installments");
  const isInstallmentPlan = !!onInstallmentsCreated && watchedInstallments > 1;
  const hasAnyFuel = watchedItems.some((item) => {
    const cat = categories.find((c) => c.id === item.expenseCategoryId);
    return isFuelCategory(cat?.name);
  });
  // Mantenimiento y borracharia también piden km (opcional): actualizan el odómetro y los avisos.
  const hasAnyOptionalKm = watchedItems.some((item) => {
    const cat = categories.find((c) => c.id === item.expenseCategoryId);
    return asksForOptionalKilometers(cat?.name);
  });

  const firstItemValue = watchedItems[0]?.value;
  const installmentAmount =
    isInstallmentPlan && typeof firstItemValue === "number" && firstItemValue > 0
      ? (firstItemValue / watchedInstallments).toFixed(2)
      : null;

  async function onSubmit(data: ExpenseFormValues) {
    try {
      if (receipt) {
        const res = await fetchWithAuth(`/api/driver-submissions/${receipt.submissionId}/expenses`, {
          method: "POST",
          body: JSON.stringify({
            date: data.date,
            km: data.kilometers,
            items: data.items.map((item) => ({
              value: item.value,
              currency: item.currency,
              expenseCategoryId: item.expenseCategoryId,
              name: item.name || null,
              liters: item.liters,
              assignToTrip: !isTollCategory(categories.find((c) => c.id === item.expenseCategoryId)?.name),
            })),
          }),
        });
        if (!res.ok) {
          const e = await res.json().catch(() => ({}));
          if (res.status === 409 || e.message === "Submission was already reviewed.") {
            refreshPendingReceipts();
            throw new Error("Otra persona ya revisó este comprobante.");
          }
          throw new Error(e.message || e.title || "Error al guardar los egresos");
        }
        onSuccess(await res.json());
        return;
      }

      const effectiveTripId = tripId ?? activeTrip?.id ?? undefined;

      if (onInstallmentsCreated && data.installments > 1) {
        const item = data.items[0];
        const res = await fetchWithAuth(`/api/costs/installments`, {
          method: "POST",
          body: JSON.stringify({
            name: item.name!.trim(),
            totalAmount: item.value,
            installmentCount: data.installments,
            truckId: data.truckId,
            startMonth: parseInt(data.date.slice(5, 7), 10),
            startYear: parseInt(data.date.slice(0, 4), 10),
            expenseCategoryId: item.expenseCategoryId,
            currency: item.currency,
            tripId: effectiveTripId ?? null,
            firstInstallmentDate: data.date,
          }),
        });
        if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.message || e.title || "Error al crear el plan de cuotas"); }
        const plan = await res.json();
        toast.success(`Plan de ${plan.installmentCount} cuotas creado`);
        onInstallmentsCreated();
        return;
      }

      const shared = {
        date: data.date,
        truckId: data.truckId === "none" ? null : data.truckId,
        kilometers: data.kilometers ?? null,
        ...(effectiveTripId && { tripId: effectiveTripId }),
      };

      const responses = await Promise.all(
        data.items.map((item) =>
          fetchWithAuth(`/api/expenses`, {
            method: "POST",
            body: JSON.stringify({
              ...shared,
              name: item.name || null,
              value: item.value,
              currency: item.currency,
              expenseCategoryId:
                item.expenseCategoryId === "none" ? null : item.expenseCategoryId,
              liters: item.liters ?? null,
            }),
          }),
        ),
      );

      const failed = responses.find((r) => !r.ok);
      if (failed) { const e = await failed.json().catch(() => ({})); throw new Error(e.message || e.title || "Error al agregar egreso"); }

      const results: Expense[] = await Promise.all(responses.map((r) => r.json()));
      toast.success(results.length > 1 ? `${results.length} egresos agregados` : "Egreso agregado");
      onSuccess(results);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error al agregar egreso");
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      {/* Fecha y camión comparten fila: son los datos comunes a todos los gastos y en el
          celular dos campos apilados empujaban el valor y la categoría fuera de pantalla. */}
      <FieldGroup className="pb-0">
        <div className="grid grid-cols-2 gap-3">
        <Field className="min-w-0">
          <Label>Fecha</Label>
          <Input {...register("date")} type="date" />
          <FieldError errors={[errors.date]} />
        </Field>

        {defaultTruckId || receipt ? (
          <Field className="min-w-0">
            <Label>Camión</Label>
            <Input
              disabled
              value={receipt?.truckLicensePlate ?? trucks.find((t) => t.id === defaultTruckId)?.licensePlate ?? ""}
              className="bg-muted cursor-not-allowed"
            />
          </Field>
        ) : (
          <Field className="min-w-0">
            <Label>Camión{isInstallmentPlan ? "" : " (opcional)"}</Label>
            <Controller
              name="truckId"
              control={control}
              render={({ field }) => (
                <Select
                  items={truckItems}
                  value={field.value ?? "none"}
                  onValueChange={(value) => {
                    field.onChange(value === "none" ? null : value);
                    // Limpiar antes de refetchear: si el usuario envía el form mientras
                    // el fetch está en curso, no debe quedar pegado el viaje del camión anterior.
                    setActiveTrip(null);
                    fetchActiveTrip(value === "none" ? null : value);
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Seleccionar camión" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {truckItems.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              )}
            />
            <FieldError errors={[errors.truckId]} />
          </Field>
        )}
        </div>

        {onInstallmentsCreated && (
          <Field>
            <Label>Cuotas</Label>
            <Input
              {...register("installments", {
                setValueAs: (v) =>
                  v === "" || v === null || v === undefined
                    ? undefined
                    : parseInt(String(v), 10),
              })}
              type="number"
              min={1}
              max={60}
            />
            {installmentAmount && (
              <p className="text-xs text-muted-foreground">
                Se creará un plan de {watchedInstallments} cuotas mensuales de ${installmentAmount}
              </p>
            )}
            <FieldError errors={[errors.installments]} />
          </Field>
        )}

        {receipt?.tripLabel && (
          <Field>
            <Label>Viaje</Label>
            <Input disabled value={receipt.tripLabel} className="bg-muted cursor-not-allowed" />
          </Field>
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
      </FieldGroup>

      <div className="mt-5 space-y-3">
        {fields.map((field, index) => {
          const itemCatId = watchedItems[index]?.expenseCategoryId;
          const itemCat = categories.find((c) => c.id === itemCatId);
          const isItemFuel = isFuelCategory(itemCat?.name);

          return (
            // Con un solo gasto la caja era marco por el marco; con varios, una regla
            // y el rótulo separan igual sin encerrar cada bloque.
            <div
              key={field.id}
              className={`space-y-3 ${index > 0 ? "border-t pt-4" : ""}`}
            >
              {fields.length > 1 && (
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-muted-foreground">
                    Gasto {index + 1}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Quitar gasto ${index + 1}`}
                    onClick={() => remove(index)}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              )}

              {/* Orden de carga: lo que siempre se completa (valor, categoría) va primero y
                  el nombre, que es opcional, al final. */}
              <FieldGroup className="py-0">
                <Field>
                  <Label>Valor</Label>
                  <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-2">
                    <Input
                      {...register(`items.${index}.value`, {
                        setValueAs: (v) =>
                          v === "" || v === null || v === undefined
                            ? undefined
                            : parseFloat(String(v).replace(",", ".")),
                      })}
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      placeholder="12000"
                    />
                    <Controller
                      name={`items.${index}.currency`}
                      control={control}
                      render={({ field }) => (
                        <Select
                          items={currencyItems}
                          value={field.value}
                          onValueChange={(value) => field.onChange(value ?? "BRL")}
                        >
                          <SelectTrigger className="w-full" aria-label="Moneda">
                            {/* Solo el código: "BRL — Real brasileño" no entra al lado del valor. */}
                            <SelectValue placeholder="Moneda">
                              {(value: string | null) => value ?? "Moneda"}
                            </SelectValue>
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
                  </div>
                  <FieldError errors={[errors.items?.[index]?.value]} />
                </Field>

                <Field>
                  <Label>Categoría</Label>
                  <Controller
                    name={`items.${index}.expenseCategoryId`}
                    control={control}
                    render={({ field }) => (
                      <ExpenseCategorySelect
                        categories={categories}
                        value={field.value}
                        onChange={field.onChange}
                      />
                    )}
                  />
                  <FieldError errors={[errors.items?.[index]?.expenseCategoryId]} />
                </Field>

                <Field>
                  <Label>Nombre</Label>
                  <Input
                    {...register(`items.${index}.name`)}
                    placeholder="Ej: Diesel viaje Montevideo"
                  />
                  <FieldError errors={[errors.items?.[index]?.name]} />
                </Field>

                {isItemFuel && !isInstallmentPlan && (
                  <Field>
                    <Label>Litros</Label>
                    <Input
                      {...register(`items.${index}.liters`, {
                        setValueAs: (v) =>
                          v === "" || v === null || v === undefined
                            ? null
                            : parseFloat(String(v).replace(",", ".")),
                      })}
                      type="text"
                      inputMode="decimal"
                      placeholder="Opcional"
                    />
                    <FieldError errors={[errors.items?.[index]?.liters]} />
                  </Field>
                )}
              </FieldGroup>
            </div>
          );
        })}
      </div>

      {(hasAnyFuel || hasAnyOptionalKm || receipt) && !isInstallmentPlan && (
        <Field className="mt-3">
          <Label>Kilómetros</Label>
          <Input
            {...register("kilometers", {
              setValueAs: (v) =>
                v === "" || v === null || v === undefined
                  ? null
                  : parseFloat(String(v).replace(",", ".")),
            })}
            type="text"
            inputMode="decimal"
            placeholder="Opcional"
          />
          <FieldError errors={[errors.kilometers]} />
        </Field>
      )}

      {!isInstallmentPlan && (
        <Button
          type="button"
          variant="outline"
          className="mt-3 w-full"
          onClick={() => append(emptyItem())}
        >
          {receipt ? "+ Otro gasto de este comprobante" : "+ Agregar otro gasto"}
        </Button>
      )}

      <SheetFormActions submitLabel={
          receipt
            ? receipt.isLast ? "Guardar y terminar" : "Guardar y seguir"
            : isInstallmentPlan
            ? "Crear plan de cuotas"
            : fields.length > 1
              ? `Guardar ${fields.length} egresos`
              : "Agregar egreso"
        } isSubmitting={isSubmitting} className={receipt && "md:mx-0 md:px-0"} />
    </form>
  );
}
