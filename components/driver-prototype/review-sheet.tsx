"use client"

import { useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { AlertTriangleIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Field, FieldDescription, FieldError, FieldGroup } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { SheetFormActions } from "@/components/sheet-form-actions"
import { TruckPlate } from "@/components/truck-plate"
import { PhotoView, StatusPill } from "@/components/driver-prototype/photo"
import {
  KIND_LABELS,
  STATUS_LABELS,
  STATUS_TONE,
  checkKm,
  confirmReceipt,
  confirmTripKm,
  driverById,
  formatDateTime,
  formatKm,
  rejectSubmission,
  truckById,
} from "@/lib/driver-prototype-store"
import type { ProtoState, ProtoSubmission } from "@/types/driver-prototype"
import { useRetained } from "@/hooks/use-retained"

/**
 * Revisión de un pendiente: fotos a la izquierda, formulario a la derecha (apilado en el
 * celular). Nada se registra hasta que el administrativo confirma.
 */
export function ReviewSheet({
  state,
  submission,
  onClose,
}: {
  state: ProtoState
  submission: ProtoSubmission | null
  onClose: () => void
}) {
  const shown = useRetained(submission)
  return (
    <Sheet open={!!submission} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-4xl">
        {shown && <ReviewBody key={shown.id} state={state} submission={shown} onDone={onClose} />}
      </SheetContent>
    </Sheet>
  )
}

function ReviewBody({
  state,
  submission,
  onDone,
}: {
  state: ProtoState
  submission: ProtoSubmission
  onDone: () => void
}) {
  const driver = driverById(state, submission.driverId)
  const truck = truckById(state, submission.truckId)
  const trip = state.trips.find((t) => t.id === submission.tripId)
  const [rejecting, setRejecting] = useState(false)

  return (
    <>
      <SheetHeader className="pr-12">
        <SheetTitle className="flex flex-wrap items-center gap-2">
          {KIND_LABELS[submission.kind]}
          <StatusPill label={STATUS_LABELS[submission.status]} tone={STATUS_TONE[submission.status]} />
        </SheetTitle>
        <SheetDescription>
          {driver?.name} · {formatDateTime(submission.createdAt)}
          {submission.resendOf && " · reenvío"}
        </SheetDescription>
      </SheetHeader>

      <div className="grid gap-6 px-4 pb-4 md:grid-cols-2">
        <div className="space-y-4">
          {submission.receiptPhoto && (
            <figure className="space-y-1.5">
              <figcaption className="text-xs font-medium text-muted-foreground">Comprobante</figcaption>
              <PhotoView src={submission.receiptPhoto} label="Foto del comprobante" className="h-80 w-full" />
            </figure>
          )}
          {submission.dashboardPhoto ? (
            <figure className="space-y-1.5">
              <figcaption className="text-xs font-medium text-muted-foreground">Tablero</figcaption>
              <PhotoView src={submission.dashboardPhoto} label="Foto del tablero" className="h-56 w-full" />
            </figure>
          ) : (
            <p className="text-sm text-muted-foreground">Sin foto del tablero.</p>
          )}
          {submission.note && (
            <blockquote className="border-l-2 pl-3 text-sm italic">“{submission.note}”</blockquote>
          )}
        </div>

        <div className="space-y-4">
          <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <div className="flex items-center gap-1.5">
              <dt className="text-muted-foreground">Camión</dt>
              <dd>{truck && <TruckPlate plate={truck.licensePlate} color={truck.color} />}</dd>
            </div>
            {truck && (
              <div className="flex gap-1.5">
                <dt className="text-muted-foreground">Última lectura</dt>
                <dd className="font-medium tabular-nums">{formatKm(truck.lastKm)}</dd>
              </div>
            )}
            {trip && (
              <div className="flex gap-1.5">
                <dt className="text-muted-foreground">Viaje</dt>
                <dd className="font-medium">
                  {trip.origin} → {trip.destination}
                </dd>
              </div>
            )}
          </dl>

          {submission.status === "Pending" ? (
            rejecting ? (
              <RejectForm submissionId={submission.id} onCancel={() => setRejecting(false)} onDone={onDone} />
            ) : (
              <>
                {submission.kind === "Receipt" ? (
                  <ReceiptForm state={state} submission={submission} onDone={onDone} />
                ) : (
                  <TripKmForm state={state} submission={submission} onDone={onDone} />
                )}
                <Button variant="ghost" className="w-full text-danger" onClick={() => setRejecting(true)}>
                  Rechazar y pedir que lo mande de nuevo
                </Button>
              </>
            )
          ) : (
            <ReviewedSummary state={state} submission={submission} />
          )}
        </div>
      </div>
    </>
  )
}

function KmWarning({
  state,
  truckId,
  km,
  atIso,
}: {
  state: ProtoState
  truckId: string
  km: number | undefined
  atIso: string
}) {
  if (km == null || Number.isNaN(km)) return null
  const check = checkKm(state, truckId, km, atIso)
  if (check.ok) return null
  const suggested = check.suggestedTruckId ? truckById(state, check.suggestedTruckId) : undefined
  return (
    <p className="flex gap-2 rounded-md border border-warning-border bg-warning-surface px-3 py-2 text-sm text-warning">
      <AlertTriangleIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>
        {check.reason}
        {suggested && ` Encaja con el camión ${suggested.licensePlate}: ¿mandó la foto de otro camión?`}
      </span>
    </p>
  )
}

const kmField = z
  .number({ error: "Ingresá los km" })
  .min(0, "Los km no pueden ser negativos")
  .max(10000000, "Máximo 10.000.000 km")

const tripKmSchema = z.object({ km: kmField })

function TripKmForm({
  state,
  submission,
  onDone,
}: {
  state: ProtoState
  submission: ProtoSubmission
  onDone: () => void
}) {
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof tripKmSchema>>({ resolver: zodResolver(tripKmSchema) })
  const km = useWatch({ control, name: "km" })

  const onSubmit = handleSubmit(({ km }) => {
    try {
      confirmTripKm(submission.id, km)
      toast.success(submission.kind === "TripStart" ? "Km de carga confirmados" : "Km de descarga confirmados")
      onDone()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo confirmar")
    }
  })

  return (
    <form onSubmit={onSubmit}>
      <FieldGroup className="py-0">
        <Field>
          <Label>{submission.kind === "TripStart" ? "Km al cargar *" : "Km al descargar *"}</Label>
          <Input
            {...register("km", { setValueAs: (v) => (v === "" || v == null ? undefined : Number(v)) })}
            type="number"
            inputMode="numeric"
            autoFocus
            placeholder="Leelos de la foto del tablero"
          />
          <FieldError errors={[errors.km]} />
        </Field>
        <KmWarning state={state} truckId={submission.truckId} km={km} atIso={submission.createdAt} />
      </FieldGroup>
      <SheetFormActions submitLabel="Confirmar km" isSubmitting={isSubmitting} />
    </form>
  )
}

const receiptSchema = z.object({
  truckId: z.string().min(1, "Elegí el camión"),
  date: z.string().min(1, "Ingresá la fecha"),
  value: z.number({ error: "Ingresá el monto" }).min(0.01, "El monto debe ser mayor a 0").max(999999999),
  currency: z.enum(["BRL", "USD", "UYU"]),
  categoryId: z.string({ error: "Elegí la categoría" }).min(1, "Elegí la categoría"),
  liters: z.number().min(0).max(10000, "Máximo 10.000 litros").optional(),
  km: kmField.optional(),
  name: z.string().max(200, "Máximo 200 caracteres").optional(),
})

type ReceiptValues = z.infer<typeof receiptSchema>

const numberOrUndefined = (v: unknown) => (v === "" || v == null ? undefined : Number(v))

function ReceiptForm({
  state,
  submission,
  onDone,
}: {
  state: ProtoState
  submission: ProtoSubmission
  onDone: () => void
}) {
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ReceiptValues>({
    resolver: zodResolver(receiptSchema),
    defaultValues: {
      truckId: submission.truckId,
      date: submission.createdAt.slice(0, 10),
      currency: "BRL",
      categoryId: "",
    },
  })
  const [truckId, categoryId, currency, km] = useWatch({
    control,
    name: ["truckId", "categoryId", "currency", "km"],
  })
  const category = state.categories.find((c) => c.id === categoryId)
  const truckItems = state.trucks.map((t) => ({ label: t.licensePlate, value: t.id }))
  const categoryItems = state.categories.map((c) => ({ label: c.name, value: c.id }))
  const currencyItems = [
    { label: "R$ (BRL)", value: "BRL" },
    { label: "US$ (USD)", value: "USD" },
    { label: "$ (UYU)", value: "UYU" },
  ]

  const onSubmit = handleSubmit((values) => {
    try {
      confirmReceipt(submission.id, {
        ...values,
        liters: category?.hasLiters ? values.liters : undefined,
      })
      toast.success(values.km != null ? "Egreso y lectura de km registrados" : "Egreso registrado")
      onDone()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo confirmar")
    }
  })

  return (
    <form onSubmit={onSubmit}>
      <FieldGroup className="py-0">
        <Field>
          <Label>Categoría *</Label>
          <Select
            items={categoryItems}
            value={categoryId || null}
            onValueChange={(v) => setValue("categoryId", v ?? "", { shouldValidate: true })}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Elegí la categoría" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {categoryItems.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <FieldError errors={[errors.categoryId]} />
        </Field>

        <div className="flex gap-2">
          <Field className="flex-1">
            <Label>Monto *</Label>
            <Input
              {...register("value", { setValueAs: numberOrUndefined })}
              type="number"
              step="0.01"
              inputMode="decimal"
            />
            <FieldError errors={[errors.value]} />
          </Field>
          <Field className="w-36">
            <Label>Moneda *</Label>
            <Select
              items={currencyItems}
              value={currency}
              onValueChange={(v) => v && setValue("currency", v as ReceiptValues["currency"])}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {currencyItems.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
        </div>

        <Field>
          <Label>Fecha *</Label>
          <Input {...register("date")} type="date" />
          <FieldError errors={[errors.date]} />
        </Field>

        {category?.hasLiters && (
          <Field>
            <Label>Litros</Label>
            <Input
              {...register("liters", { setValueAs: numberOrUndefined })}
              type="number"
              step="0.01"
              inputMode="decimal"
            />
            <FieldError errors={[errors.liters]} />
          </Field>
        )}

        {submission.dashboardPhoto && (
          <Field>
            <Label>Km del tablero</Label>
            <Input
              {...register("km", { setValueAs: numberOrUndefined })}
              type="number"
              inputMode="numeric"
            />
            <FieldDescription>Se guarda como lectura de km vinculada a este egreso.</FieldDescription>
            <FieldError errors={[errors.km]} />
          </Field>
        )}
        <KmWarning state={state} truckId={truckId} km={km} atIso={submission.createdAt} />

        <Field>
          <Label>Camión *</Label>
          <Select
            items={truckItems}
            value={truckId}
            onValueChange={(v) => v && setValue("truckId", v, { shouldValidate: true })}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {truckItems.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <FieldDescription>Viene del chofer que lo mandó. Cambialo solo si es de otro camión.</FieldDescription>
        </Field>

        <Field>
          <Label>Descripción</Label>
          <Input {...register("name")} placeholder="Ej: Posto Ipiranga" />
          <FieldError errors={[errors.name]} />
        </Field>
      </FieldGroup>
      <SheetFormActions submitLabel="Confirmar egreso" isSubmitting={isSubmitting} />
    </form>
  )
}

function RejectForm({
  submissionId,
  onCancel,
  onDone,
}: {
  submissionId: string
  onCancel: () => void
  onDone: () => void
}) {
  const [reason, setReason] = useState("")
  const valid = reason.trim().length >= 3

  return (
    <div className="space-y-3">
      <Field>
        <Label htmlFor="proto-reject">Motivo *</Label>
        <Textarea
          id="proto-reject"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={300}
          autoFocus
          placeholder="Ej: la foto del tablero está borrosa, no se leen los km"
        />
        <FieldDescription>Se lo mostramos al chofer junto con el botón para mandarlo de nuevo.</FieldDescription>
      </Field>
      <div className="flex gap-2">
        <Button variant="ghost" className="flex-1" onClick={onCancel}>
          Volver
        </Button>
        <Button
          variant="destructive"
          className="flex-1"
          disabled={!valid}
          onClick={() => {
            try {
              rejectSubmission(submissionId, reason)
              toast.success("Rechazado. El chofer lo ve en sus envíos.")
              onDone()
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "No se pudo rechazar")
            }
          }}
        >
          Rechazar
        </Button>
      </div>
    </div>
  )
}

function ReviewedSummary({ state, submission }: { state: ProtoState; submission: ProtoSubmission }) {
  if (submission.status === "Rejected")
    return (
      <p className="text-sm">
        <span className="text-muted-foreground">Motivo del rechazo: </span>
        {submission.rejectionReason}
      </p>
    )
  const expense = state.expenses.find((e) => e.id === submission.expenseId)
  const category = expense && state.categories.find((c) => c.id === expense.categoryId)
  return (
    <dl className="space-y-1 text-sm">
      {expense && (
        <>
          <div className="flex gap-1.5">
            <dt className="text-muted-foreground">Egreso</dt>
            <dd className="font-medium tabular-nums">
              {category?.name} · {expense.currency} {expense.value.toLocaleString("es-UY")}
              {expense.liters != null && ` · ${expense.liters} L`}
            </dd>
          </div>
        </>
      )}
      {submission.km != null && (
        <div className="flex gap-1.5">
          <dt className="text-muted-foreground">Lectura</dt>
          <dd className="font-medium tabular-nums">{formatKm(submission.km)}</dd>
        </div>
      )}
      {submission.reviewedAt && (
        <div className="flex gap-1.5">
          <dt className="text-muted-foreground">Revisado</dt>
          <dd className="tabular-nums">{formatDateTime(submission.reviewedAt)}</dd>
        </div>
      )}
    </dl>
  )
}
