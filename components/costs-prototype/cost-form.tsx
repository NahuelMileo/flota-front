"use client"

import { Controller, useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldError, FieldGroup } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { SheetFormActions } from "@/components/sheet-form-actions"
import { formatCurrency } from "@/lib/format"
import { addMonths, costsProto, currentYm, formatYm, monthsBetween } from "@/lib/costs-prototype-store"
import type { ProtoTruck } from "@/types/costs-prototype"

const COMPANY = "company"

const schema = z
  .object({
    kind: z.enum(["fixed", "installments"]),
    name: z.string().trim().min(2, "Entre 2 y 100 caracteres").max(100, "Entre 2 y 100 caracteres"),
    category: z.string().trim().min(2, "Elegí una categoría"),
    target: z.string(),
    amount: z.number({ message: "Poné el monto" }).min(0.01, "Tiene que ser mayor a 0").max(999999999),
    start: z.string().min(1, "Elegí el mes"),
    noEnd: z.boolean(),
    end: z.string(),
    count: z.number().int().min(1, "Entre 1 y 360").max(360, "Entre 1 y 360").optional(),
    markPastAsPaid: z.boolean(),
  })
  .refine((v) => v.kind !== "installments" || v.count !== undefined, {
    path: ["count"],
    message: "Poné la cantidad de cuotas",
  })
  .refine((v) => v.kind !== "fixed" || v.noEnd || (v.end !== "" && v.end >= v.start), {
    path: ["end"],
    message: "Tiene que ser igual o posterior a Desde",
  })

type FormValues = z.infer<typeof schema>

const toNumber = (v: unknown) => (v === "" || v === null || v === undefined ? undefined : Number(v))

function computeEnd(v: Partial<FormValues>): string | null {
  if (!v.start) return null
  if (v.kind === "installments") return v.count ? addMonths(v.start, v.count - 1) : null
  return !v.noEnd && v.end ? v.end : null
}

export function CostForm({
  trucks,
  defaultTruckId,
  onDone,
}: {
  trucks: ProtoTruck[]
  defaultTruckId: string | null
  onDone: () => void
}) {
  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      kind: "fixed",
      name: "",
      category: "",
      target: defaultTruckId ?? COMPANY,
      amount: undefined,
      start: currentYm(),
      noEnd: true,
      end: "",
      count: undefined,
      markPastAsPaid: true,
    },
  })

  const v = useWatch({ control }) as FormValues
  const isInstallments = v.kind === "installments"
  const end = computeEnd(v)
  const lastPast = addMonths(currentYm(), -1)

  function onSubmit(values: FormValues) {
    costsProto.add(
      {
        name: values.name.trim(),
        category: values.category.trim(),
        truckId: values.target === COMPANY ? null : values.target,
        kind: values.kind,
        start: values.start,
        end: computeEnd(values),
        amounts: [{ from: values.start, amount: values.amount }],
      },
      values.markPastAsPaid,
    )
    toast.success(`${values.name.trim()} cargado`)
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col">
      <FieldGroup>
        <Controller
          control={control}
          name="kind"
          render={({ field }) => (
            <ToggleGroup
              variant="outline"
              value={[field.value]}
              onValueChange={(next) => next[0] && field.onChange(next[0])}
              className="w-full"
            >
              <ToggleGroupItem value="fixed" className="flex-1">Costo fijo</ToggleGroupItem>
              <ToggleGroupItem value="installments" className="flex-1">Cuotas</ToggleGroupItem>
            </ToggleGroup>
          )}
        />

        <Field>
          <Label htmlFor="cost-name">Nombre *</Label>
          <Input id="cost-name" {...register("name")} />
          <FieldError errors={[errors.name]} />
        </Field>

        <Field>
          <Label htmlFor="cost-category">Categoría *</Label>
          <Input id="cost-category" {...register("category")} />
          <FieldError errors={[errors.category]} />
        </Field>

        <Field>
          <Label>Camión *</Label>
          <Controller
            control={control}
            name="target"
            render={({ field }) => (
              <Select
                items={[
                  { label: "Toda la empresa", value: COMPANY },
                  ...trucks.map((t) => ({ label: t.licensePlate, value: t.id })),
                ]}
                value={field.value}
                onValueChange={(next) => field.onChange(next)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value={COMPANY}>Toda la empresa</SelectItem>
                    {trucks.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.licensePlate}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            )}
          />
        </Field>

        <Field>
          <Label htmlFor="cost-amount">{isInstallments ? "Valor de la cuota *" : "Monto mensual *"}</Label>
          <Input id="cost-amount" type="number" step="0.01" {...register("amount", { setValueAs: toNumber })} />
          <FieldError errors={[errors.amount]} />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field>
            <Label htmlFor="cost-start">{isInstallments ? "Primera cuota *" : "Desde *"}</Label>
            <Input id="cost-start" type="month" {...register("start")} />
            <FieldError errors={[errors.start]} />
          </Field>
          {isInstallments ? (
            <Field>
              <Label htmlFor="cost-count">Cuotas *</Label>
              <Input id="cost-count" type="number" {...register("count", { setValueAs: toNumber })} />
              <FieldError errors={[errors.count]} />
            </Field>
          ) : (
            <Field>
              <Label htmlFor="cost-end">Hasta</Label>
              <Input id="cost-end" type="month" disabled={v.noEnd} min={v.start} {...register("end")} />
              <FieldError errors={[errors.end]} />
            </Field>
          )}
        </div>

        {!isInstallments && (
          <label className="-mt-3 flex items-center gap-2 text-sm">
            <Controller
              control={control}
              name="noEnd"
              render={({ field }) => (
                <Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
              )}
            />
            Sin fecha de fin
          </label>
        )}

        {v.start && v.start <= lastPast && (
          <label className="flex items-center gap-2 text-sm">
            <Controller
              control={control}
              name="markPastAsPaid"
              render={({ field }) => (
                <Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
              )}
            />
            Marcar como pagado hasta {formatYm(lastPast)}
          </label>
        )}

        {v.start && v.amount > 0 && end && (
          <p className="text-sm text-muted-foreground tabular-nums">
            {monthsBetween(v.start, end)} meses · {formatCurrency(monthsBetween(v.start, end) * v.amount, "BRL")} en
            total
          </p>
        )}
      </FieldGroup>

      <SheetFormActions submitLabel="Guardar" isSubmitting={isSubmitting} />
    </form>
  )
}
