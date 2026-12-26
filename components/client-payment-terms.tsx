"use client"

import { useState } from "react"
import { Pencil, Plus, Trash2 } from "lucide-react"
import { useFieldArray, useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"
import { z } from "zod"
import { ConfirmDeleteAction } from "@/components/confirm-delete-action"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { usePaymentTerms } from "@/hooks/use-payment-terms"
import { errorMessage, fetchWithAuth } from "@/lib/api"
import { STANDARD_TERM_ITEMS, describeTerm, formatPercentage, sumMoney, termNameFrom } from "@/lib/payment-terms"
import type { ClientPaymentTerm, PaymentTermItem, PaymentTermItemKind } from "@/types/client"

const MAX_ITEMS = 10

/** Lo que se carga en la cuenta: el nombre alcanza, el monto sale de cada contrato. */
const NEW_TERM_ITEMS: PaymentTermItem[] = STANDARD_TERM_ITEMS.map((i) => ({ ...i, percentage: null }))

const termSchema = z
  .object({
    name: z.string().trim().max(60, "Máximo 60 caracteres"),
    items: z
      .array(
        z.object({
          concept: z.string().trim().min(2, "Poné un nombre, por ejemplo Adelanto 1").max(60, "Máximo 60 caracteres"),
          kind: z.enum(["Payment", "Toll", "Discount"]),
          percentage: z
            .number({ message: "Escribí un número" })
            .min(0.01, "Debe ser mayor a 0")
            .max(99.99, "Tiene que quedar algo para el último cobro")
            .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, "Hasta 2 decimales")
            .nullable(),
        }),
      )
      .min(1)
      .max(MAX_ITEMS),
  })
  .refine((d) => d.items.some((i) => i.kind === "Payment"), { message: "Agregá al menos un cobro", path: ["name"] })
  .refine((d) => d.items.filter((i) => i.kind === "Toll").length <= 1, { message: "Solo puede haber un peaje", path: ["name"] })
  .refine((d) => restPercentage(d.items) > 0, {
    message: "Los porcentajes tienen que sumar menos de 100: el resto es del último cobro",
    path: ["name"],
  })
  .refine((d) => d.name.length !== 1, { message: "Poné al menos 2 letras", path: ["name"] })

type ItemValues = { concept: string; kind: PaymentTermItemKind; percentage: number | null }

/** Índice del último cobro: se lleva lo que queda del flete, así que no lleva porcentaje propio. */
const balanceIndex = (items: ItemValues[]) => items.findLastIndex((i) => i.kind === "Payment")

/** Lo que queda para el último cobro. */
function restPercentage(items: ItemValues[]): number {
  const balance = balanceIndex(items)
  return sumMoney([100, ...items.map((i, index) => (i.kind === "Payment" && index !== balance ? -(i.percentage || 0) : 0))])
}

/** Los campos como los espera la API: el resto va con su porcentaje solo si todos lo tienen. */
function toItems<T extends ItemValues>(items: T[]): T[] {
  const balance = balanceIndex(items)
  const allSet = items.every((i, index) => i.kind !== "Payment" || index === balance || i.percentage !== null)
  return items.map((item, index) => ({
    ...item,
    percentage: item.kind !== "Payment" ? null : index === balance ? (allSet ? restPercentage(items) : null) : item.percentage,
  }))
}

/** El último cobro no se edita: su porcentaje sale de los demás. */
function withoutRest<T extends ItemValues>(items: T[]): T[] {
  const balance = balanceIndex(items)
  return items.map((item, index) => (index === balance ? { ...item, percentage: null } : item))
}

/** "70/30", o "Adelanto / Saldo" si no se reparte por porcentajes. */
function suggestedName(items: ItemValues[]): string {
  const payments = toItems(items).filter((i) => i.kind === "Payment")
  const percentages = payments.map((i) => i.percentage)
  if (percentages.every((p) => p !== null && p > 0)) return termNameFrom(percentages as number[])
  return payments.map((i) => i.concept.trim()).filter(Boolean).join(" / ").slice(0, 60).trim()
}

type TermValues = z.infer<typeof termSchema>

/** Cómo paga un cliente. Al crear una cuenta a recibir se elige una y sus cobros se copian. */
export function ClientPaymentTerms({ clientId }: { clientId: string }) {
  const { terms, reload } = usePaymentTerms(clientId)
  const [editing, setEditing] = useState<ClientPaymentTerm | "new" | null>(null)
  const baseUrl = `/api/clients/${clientId}/payment-terms`

  async function save(term: ClientPaymentTerm | null, body: Pick<ClientPaymentTerm, "name" | "items" | "isDefault">) {
    try {
      const res = await fetchWithAuth(term ? `${baseUrl}/${term.id}` : baseUrl, {
        method: term ? "PUT" : "POST",
        body: JSON.stringify(body),
      })
      if (!res.ok) throw new Error(await errorMessage(res, "No se pudo guardar la forma de cobro"))
      toast.success("Forma de cobro guardada")
      setEditing(null)
      await reload()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar la forma de cobro")
    }
  }

  async function remove(term: ClientPaymentTerm) {
    try {
      const res = await fetchWithAuth(`${baseUrl}/${term.id}`, { method: "DELETE" })
      if (!res.ok) throw new Error(await errorMessage(res, "No se pudo eliminar la forma de cobro"))
      toast.success("Forma de cobro eliminada")
      await reload()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo eliminar la forma de cobro")
    }
  }

  return (
    <section className="space-y-3">
      <h2 className="border-b pb-2 font-semibold">Formas de cobro</h2>
      {editing ? (
        <TermForm
          key={editing === "new" ? "new" : editing.id}
          term={editing === "new" ? null : editing}
          isFirst={terms?.length === 0}
          onCancel={() => setEditing(null)}
          onSave={(values) =>
            save(editing === "new" ? null : editing, {
              name: values.name || suggestedName(values.items),
              items: toItems(values.items),
              isDefault: editing !== "new" && editing.isDefault,
            })
          }
        />
      ) : !terms ? (
        <Skeleton className="h-12 w-full" />
      ) : (
        <>
          {terms.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Todavía no hay ninguna: sus cuentas a recibir se reparten 70/30.
            </p>
          ) : (
            <ul className="divide-y">
              {terms.map((term) => (
                <li key={term.id} className="flex items-start gap-2 py-2.5">
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-medium break-words">{term.name}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">{describeTerm(term.items)}</p>
                    {term.isDefault ? (
                      <p className="mt-0.5 text-xs">Por defecto</p>
                    ) : (
                      <Button
                        variant="link"
                        size="sm"
                        className="h-auto px-0 py-0.5 text-xs"
                        onClick={() => save(term, { name: term.name, items: term.items, isDefault: true })}
                      >
                        Usar por defecto
                      </Button>
                    )}
                  </div>
                  <Button variant="ghost" size="icon" aria-label={`Editar ${term.name}`} onClick={() => setEditing(term)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger
                      render={
                        <Button variant="ghost" size="icon" aria-label={`Eliminar ${term.name}`}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      }
                    />
                    <AlertDialogContent size="sm">
                      <AlertDialogHeader>
                        <AlertDialogTitle>¿Eliminar la forma de cobro?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Se eliminará <span className="font-medium text-foreground">{term.name}</span>. Las cuentas a
                          recibir ya creadas no cambian.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <ConfirmDeleteAction onConfirm={() => remove(term)} />
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </li>
              ))}
            </ul>
          )}
          <Button variant="outline" size="sm" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" />
            Agregar forma de cobro
          </Button>
        </>
      )}
    </section>
  )
}

function TermForm({
  term,
  isFirst,
  onSave,
  onCancel,
}: {
  term: ClientPaymentTerm | null
  isFirst: boolean
  onSave: (values: TermValues) => Promise<void>
  onCancel: () => void
}) {
  const {
    control,
    register,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<TermValues>({
    resolver: zodResolver(termSchema),
    defaultValues: { name: term?.name ?? "", items: withoutRest(term?.items ?? NEW_TERM_ITEMS) },
  })
  const { fields, append, insert, remove } = useFieldArray({ control, name: "items" })
  const items = useWatch({ control, name: "items" })
  const balance = balanceIndex(items)
  const rest = toItems(items)[balance]?.percentage
  const [byPercentage, setByPercentage] = useState(() => term?.items.some((i) => i.percentage !== null) ?? false)
  const paymentCount = items.filter((i) => i.kind === "Payment").length

  function chooseMode(next: boolean) {
    setByPercentage(next)
    // Un porcentaje que ya no se ve no se puede guardar.
    if (!next) getValues("items").forEach((_, i) => setValue(`items.${i}.percentage`, null))
  }

  return (
    <form onSubmit={handleSubmit(onSave)} className="space-y-4">
      <div className="space-y-2">
        <p id="term-mode" className="text-sm font-medium">
          ¿Cómo se reparte el flete?
        </p>
        <div role="group" aria-labelledby="term-mode" className="flex flex-wrap gap-2">
          {[false, true].map((mode) => (
            <Button
              key={String(mode)}
              type="button"
              size="sm"
              variant={byPercentage === mode ? "default" : "outline"}
              aria-pressed={byPercentage === mode}
              onClick={() => chooseMode(mode)}
            >
              {mode ? "Por porcentaje" : "Con montos"}
            </Button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          {byPercentage
            ? "Al escribir el flete en la cuenta a recibir, cada cobro se calcula solo."
            : "Acá van solo los nombres. La plata de cada uno la ponés al crear la cuenta a recibir."}
        </p>
      </div>
      <ul className="divide-y">
        {fields.map((field, index) => (
          <li key={field.id} className="space-y-2 py-3">
            <div className="flex items-center gap-1">
              <Input
                {...register(`items.${index}.concept`)}
                aria-label={`Nombre del campo ${index + 1}`}
                placeholder="Adelanto 1"
                maxLength={60}
                className="font-medium"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Quitar el campo ${index + 1}`}
                disabled={items[index]?.kind === "Payment" && paymentCount === 1}
                onClick={() => remove(index)}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
            {field.kind !== "Payment" ? (
              <p className="text-xs text-muted-foreground">
                {field.kind === "Toll" ? "Peaje: se cobra aparte del flete" : "Descuento: se resta de lo que cobrás"}
              </p>
            ) : index === balance ? (
              <p className="text-xs text-muted-foreground tabular-nums">
                {byPercentage && rest != null && rest > 0
                  ? `El resto: ${formatPercentage(rest)}`
                  : "Se calcula solo: es lo que queda del flete"}
              </p>
            ) : (
              byPercentage && (
                <div className="flex items-center gap-2">
                  <Input
                    {...register(`items.${index}.percentage`, {
                      setValueAs: (v) => (v === "" || v == null ? null : parseFloat(String(v).replace(",", "."))),
                    })}
                    type="number"
                    step="0.01"
                    placeholder="70"
                    aria-label={`Porcentaje del campo ${index + 1}`}
                    className="w-28 tabular-nums"
                  />
                  <span className="text-sm text-muted-foreground">%</span>
                </div>
              )
            )}
            <FieldError errors={[errors.items?.[index]?.concept, errors.items?.[index]?.percentage]} />
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={fields.length >= MAX_ITEMS}
          // Antes del último cobro, que sigue siendo el resto.
          onClick={() => insert(Math.max(balance, 0), { concept: "", percentage: null, kind: "Payment" })}
        >
          <Plus className="h-4 w-4" />
          Cobro
        </Button>
        {!items.some((i) => i.kind === "Toll") && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={fields.length >= MAX_ITEMS}
            onClick={() => append({ concept: "Peaje", percentage: null, kind: "Toll" })}
          >
            <Plus className="h-4 w-4" />
            Peaje
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={fields.length >= MAX_ITEMS}
          onClick={() => append({ concept: "", percentage: null, kind: "Discount" })}
        >
          <Plus className="h-4 w-4" />
          Descuento
        </Button>
      </div>
      <Field>
        <Label htmlFor="term-name">Nombre (opcional)</Label>
        <Input id="term-name" {...register("name")} placeholder={suggestedName(items) || "Contrato"} maxLength={60} />
        <FieldDescription>
          Para reconocerla al crear la cuenta.{isFirst ? " Va a quedar por defecto por ser la primera." : ""}
        </FieldDescription>
        <FieldError errors={[errors.name]} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Guardando..." : "Guardar"}
        </Button>
      </div>
    </form>
  )
}
