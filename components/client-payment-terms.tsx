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
import type { ClientPaymentTerm } from "@/types/client"

const MAX_ITEMS = 10

const termSchema = z
  .object({
    name: z.string().trim().max(60, "Máximo 60 caracteres"),
    items: z
      .array(
        z.object({
          concept: z.string().trim().min(2, "Poné un concepto, por ejemplo Adelanto 1").max(60, "Máximo 60 caracteres"),
          percentage: z
            .number({ message: "El porcentaje es requerido" })
            .min(0.01, "Debe ser mayor a 0")
            .max(100, "No puede pasar de 100")
            .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, "Hasta 2 decimales"),
        }),
      )
      .min(1)
      .max(MAX_ITEMS),
  })
  .refine((d) => sumMoney(d.items.map((i) => i.percentage)) === 100, {
    message: "Los porcentajes tienen que sumar 100",
    path: ["name"],
  })
  .refine((d) => d.name.length === 0 || d.name.length >= 2, {
    message: "El nombre debe tener al menos 2 caracteres",
    path: ["name"],
  })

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
              name: values.name || termNameFrom(values.items.map((i) => i.percentage)),
              items: values.items,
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
    formState: { errors, isSubmitting },
  } = useForm<TermValues>({
    resolver: zodResolver(termSchema),
    defaultValues: { name: term?.name ?? "", items: term?.items ?? STANDARD_TERM_ITEMS },
  })
  const { fields, append, remove } = useFieldArray({ control, name: "items" })
  const items = useWatch({ control, name: "items" })
  const percentages = items.map((i) => i.percentage).filter((p) => Number.isFinite(p))
  const total = sumMoney(percentages)

  return (
    <form onSubmit={handleSubmit(onSave)} className="space-y-4">
      <ul className="divide-y">
        {fields.map((field, index) => (
          <li key={field.id} className="space-y-1 py-2">
            <div className="flex items-center gap-2">
              <Input
                {...register(`items.${index}.concept`)}
                aria-label={`Concepto del cobro ${index + 1}`}
                placeholder="Adelanto 1"
                maxLength={60}
              />
              <Input
                {...register(`items.${index}.percentage`, {
                  setValueAs: (v) => (v === "" || v == null ? undefined : parseFloat(String(v).replace(",", "."))),
                })}
                type="number"
                step="0.01"
                aria-label={`Porcentaje del cobro ${index + 1}`}
                className="w-20 shrink-0 tabular-nums"
              />
              <span className="text-sm text-muted-foreground">%</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Quitar el cobro ${index + 1}`}
                disabled={fields.length === 1}
                onClick={() => remove(index)}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
            <FieldError errors={[errors.items?.[index]?.concept, errors.items?.[index]?.percentage]} />
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={fields.length >= MAX_ITEMS}
          onClick={() =>
            append({ concept: "", percentage: total < 100 ? sumMoney([100, -total]) : (undefined as unknown as number) })
          }
        >
          <Plus className="h-4 w-4" />
          Agregar cobro
        </Button>
        <p role="status" className="text-sm tabular-nums">
          {total === 100 ? (
            <span className="text-muted-foreground">Suma 100%</span>
          ) : (
            <span className="font-medium text-warning">
              {total < 100 ? "Falta" : "Sobra"} {formatPercentage(Math.abs(sumMoney([100, -total])))}
            </span>
          )}
        </p>
      </div>
      <Field>
        <Label htmlFor="term-name">Nombre</Label>
        <Input id="term-name" {...register("name")} placeholder={termNameFrom(percentages) || "70/30"} maxLength={60} />
        <FieldDescription>
          Si lo dejás vacío se usan los porcentajes.{isFirst ? " Va a quedar por defecto por ser la primera." : ""}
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
