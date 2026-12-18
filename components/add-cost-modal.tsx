"use client"

import { useState, useEffect } from "react"
import { useForm, Controller, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"
import { fetchWithAuth } from "@/lib/api"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Field, FieldGroup, FieldError } from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { MonthYearFields, type MonthYear } from "@/components/month-year-fields"
import { MONTHS_OPTIONS, currentMonthYear, formatMonthYear, isValidYear, monthsBetween } from "@/lib/costs"
import type { Truck } from "@/types/truck"
import type { ExpenseCategory } from "@/types/expense-category"

const fixedSchema = z.object({
  name: z.string().min(1, "El nombre es requerido"),
  amount: z.number().positive("El valor debe ser mayor a 0"),
  scope: z.enum(["PerTruck", "CompanyWide"]),
  expenseCategoryId: z
    .string()
    .nullable()
    .refine((v) => v !== null && v !== "none", { message: "La categoría es requerida" }),
  startMonth: z.string().min(1, "Seleccioná un mes"),
  startYear: z.number().int().min(2000).max(2100),
})

type FixedFormValues = z.infer<typeof fixedSchema>

function FixedCostForm({
  truckId,
  trucks,
  categories,
  onSuccess,
}: {
  truckId?: string
  trucks?: Truck[]
  categories: ExpenseCategory[]
  onSuccess: () => void
}) {
  const {
    register,
    handleSubmit,
    control,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(fixedSchema),
    defaultValues: {
      scope: "PerTruck" as const,
      expenseCategoryId: null as string | null,
      startMonth: String(new Date().getMonth() + 1),
      startYear: new Date().getFullYear(),
    },
  })

  const expenseCategoryId = useWatch({ control, name: "expenseCategoryId" })
  const scope = useWatch({ control, name: "scope" })
  const startMonth = useWatch({ control, name: "startMonth" })
  const startYear = useWatch({ control, name: "startYear" })
  // null = sin fecha de fin.
  const [end, setEnd] = useState<MonthYear | null>(null)
  const [markPastAsPaid, setMarkPastAsPaid] = useState(true)

  const start: MonthYear = { month: Number(startMonth), year: startYear }
  const today = currentMonthYear()
  const startsInPast = isValidYear(startYear) && monthsBetween(start, today) > 1
  const lastPast: MonthYear =
    today.month === 1 ? { month: 12, year: today.year - 1 } : { ...today, month: today.month - 1 }
  const endError = end && (!isValidYear(end.year) || monthsBetween(start, end) < 1)
    ? "Tiene que ser igual o posterior al inicio"
    : null
  const [selectedTruckId, setSelectedTruckId] = useState<string | null>(null)
  const [truckError, setTruckError] = useState(false)

  const categoryItems = categories.map((c) => ({ label: c.name, value: c.id }))

  async function onSubmit(data: FixedFormValues) {
    if (endError) return
    const resolvedTruckId = data.scope === "PerTruck" ? (truckId ?? selectedTruckId) : (truckId ?? null)
    if (data.scope === "PerTruck" && !resolvedTruckId) {
      setTruckError(true)
      return
    }
    try {
      const res = await fetchWithAuth(
        `/api/costs/templates`,
        {
          method: "POST",
          body: JSON.stringify({
            ...data,
            truckId: resolvedTruckId,
            expenseCategoryId: data.expenseCategoryId === "none" ? null : data.expenseCategoryId,
            startMonth: parseInt(data.startMonth),
            endMonth: end?.month ?? null,
            endYear: end?.year ?? null,
            markPastAsPaid: startsInPast && markPastAsPaid,
          }),
          headers: { "Content-Type": "application/json" },
        }
      )
      if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.message || "Error al crear costo fijo") }
      toast.success("Costo fijo creado")
      reset()
      setSelectedTruckId(null)
      setEnd(null)
      setMarkPastAsPaid(true)
      onSuccess()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error al crear costo fijo")
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <FieldGroup className="py-3">
        <Field>
          <Label>Nombre</Label>
          <Input {...register("name")} placeholder="Ej: Seguro del vehículo" />
          <FieldError errors={[errors.name]} />
        </Field>
        <Field>
          <Label>Categoría</Label>
          <Select
            items={categoryItems}
            value={expenseCategoryId ?? null}
            onValueChange={(v) => setValue("expenseCategoryId", v === "none" ? null : (v ?? null))}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Seleccionar categoría" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {categoryItems.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <FieldError errors={[errors.expenseCategoryId]} />
        </Field>
        <Field>
          <Label>Monto mensual</Label>
          <Input
            {...register("amount", {
              setValueAs: (v) => v === "" || v == null ? undefined : parseFloat(String(v)),
            })}
            type="number"
            step="0.01"
            placeholder="5000"
          />
          <FieldError errors={[errors.amount]} />
        </Field>
        <div className="flex gap-2">
          <Controller
            name="startMonth"
            control={control}
            render={({ field }) => (
              <Field className="flex-1">
                <Label>Mes inicio</Label>
                <Select
                  items={MONTHS_OPTIONS}
                  value={field.value ?? ""}
                  onValueChange={(v) => field.onChange(v ?? "")}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Mes" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {MONTHS_OPTIONS.map((m) => (
                        <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <FieldError errors={[errors.startMonth]} />
              </Field>
            )}
          />
          <Field className="flex-1">
            <Label>Año inicio</Label>
            <Input
              {...register("startYear", {
                setValueAs: (v) => v === "" || v == null ? undefined : parseInt(String(v), 10),
              })}
              type="number"
              placeholder="2026"
            />
            <FieldError errors={[errors.startYear]} />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={end === null}
            onCheckedChange={(checked) => setEnd(checked === true ? null : today)}
          />
          Sin fecha de fin
        </label>
        {end && (
          <Field>
            <Label>Último mes</Label>
            <MonthYearFields label="Último mes" value={end} onChange={setEnd} />
            <FieldError errors={endError ? [{ message: endError }] : []} />
          </Field>
        )}
        {startsInPast && (
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={markPastAsPaid}
              onCheckedChange={(checked) => setMarkPastAsPaid(checked === true)}
            />
            Marcar como pagado hasta {formatMonthYear(lastPast)}
          </label>
        )}
        <Controller
          name="scope"
          control={control}
          render={({ field }) => (
            <Field>
              <Label>Alcance</Label>
              <Select
                items={[
                  { label: "Por camión", value: "PerTruck" },
                  { label: "Toda la empresa", value: "CompanyWide" },
                ]}
                value={field.value}
                onValueChange={(v) => field.onChange(v ?? "PerTruck")}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Seleccionar alcance" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="PerTruck">Por camión</SelectItem>
                    <SelectItem value="CompanyWide">Toda la empresa</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FieldError errors={[errors.scope]} />
            </Field>
          )}
        />
        {!truckId && trucks && scope === "PerTruck" && (
          <Field>
            <Label>Camión</Label>
            <Select
              items={trucks.map((t) => ({
                label: `${t.licensePlate}${t.model ? ` — ${t.model}` : ""}`,
                value: t.id,
              }))}
              value={selectedTruckId}
              onValueChange={(v) => {
                setSelectedTruckId(v)
                setTruckError(false)
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Seleccionar camión" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {trucks.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.licensePlate}{t.model ? ` — ${t.model}` : ""}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <FieldError errors={truckError ? [{ message: "Seleccioná un camión" }] : []} />
          </Field>
        )}
      </FieldGroup>
      <Button className="w-full border-primary" type="submit" disabled={isSubmitting}>
        Crear costo fijo
      </Button>
    </form>
  )
}

interface AddCostModalProps {
  truckId?: string
  year?: number
  onSuccess: () => void
}

export function AddCostModal({ truckId, onSuccess }: AddCostModalProps) {
  const [open, setOpen] = useState(false)
  const [trucks, setTrucks] = useState<Truck[]>([])
  const [categories, setCategories] = useState<ExpenseCategory[]>([])

  useEffect(() => {
    if (!open) return
    const fetchData = async () => {
      const [trucksRes, catsRes] = await Promise.all([
        truckId ? Promise.resolve(null) : fetchWithAuth(`/api/trucks`),
        fetchWithAuth(`/api/expense-categories`),
      ])
      if (trucksRes) {
        const data = trucksRes.ok ? await trucksRes.json() : []
        setTrucks(data)
      }
      if (catsRes.ok) {
        setCategories(await catsRes.json())
      }
    }
    fetchData().catch(() => {})
  }, [open, truckId])

  function handleSuccess() {
    setOpen(false)
    onSuccess()
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button>Agregar costo</Button>} />
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Agregar costo fijo</SheetTitle>
        </SheetHeader>
        <div className="px-4 pb-6">
          <FixedCostForm truckId={truckId} trucks={truckId ? undefined : trucks} categories={categories} onSuccess={handleSuccess} />
        </div>
      </SheetContent>
    </Sheet>
  )
}
