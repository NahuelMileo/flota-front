"use client"

import { useState } from "react"
import { toast } from "sonner"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldGroup } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { costsProto, currentYm, formatYm, amountAt, paidAfter } from "@/lib/costs-prototype-store"
import type { ProtoRecurringCost } from "@/types/costs-prototype"
import type { CostAction } from "./month-view"

/**
 * Conserva el último valor no nulo, para que el contenido del modal no desaparezca
 * mientras anima el cierre (mismo criterio que useRetained en la app).
 */
function useLast<T>(value: T | null): T | null {
  const [last, setLast] = useState(value)
  if (value !== null && value !== last) setLast(value)
  return value ?? last
}

type Props = {
  action: CostAction | null
  costs: ProtoRecurringCost[]
  onClose: () => void
}

export function CostActionDialogs({ action, costs, onClose }: Props) {
  const shown = useLast(action)
  const cost = shown ? costs.find((c) => c.id === shown.costId) ?? null : null
  const month = shown?.month ?? currentYm()
  const key = action ? `${action.kind}-${action.costId}-${action.month}` : "closed"

  return (
    <>
      <Dialog open={action?.kind === "amount"} onOpenChange={(open) => !open && onClose()}>
        {shown?.kind === "amount" && cost && <AmountForm key={key} cost={cost} month={month} onClose={onClose} />}
      </Dialog>
      <Dialog open={action?.kind === "end"} onOpenChange={(open) => !open && onClose()}>
        {shown?.kind === "end" && cost && <EndForm key={key} cost={cost} month={month} onClose={onClose} />}
      </Dialog>
      <Dialog open={action?.kind === "edit"} onOpenChange={(open) => !open && onClose()}>
        {shown?.kind === "edit" && cost && <EditForm key={key} cost={cost} onClose={onClose} />}
      </Dialog>
      <AlertDialog open={action?.kind === "delete"} onOpenChange={(open) => !open && onClose()}>
        {shown?.kind === "delete" && cost && <DeleteContent cost={cost} onClose={onClose} />}
      </AlertDialog>
    </>
  )
}

function AmountForm({ cost, month, onClose }: { cost: ProtoRecurringCost; month: string; onClose: () => void }) {
  const [from, setFrom] = useState(month)
  const [amount, setAmount] = useState(String(amountAt(cost, month)))
  const parsed = parseFloat(amount)
  const valid = !!from && !Number.isNaN(parsed) && parsed > 0

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Cambiar monto de {cost.name}</DialogTitle>
        <DialogDescription>Los meses anteriores y los ya pagados no cambian.</DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <div className="grid grid-cols-2 gap-3">
          <Field>
            <Label htmlFor="amount-from">Desde</Label>
            <Input
              id="amount-from"
              type="month"
              value={from}
              min={cost.start}
              max={cost.end ?? undefined}
              onChange={(e) => setFrom(e.target.value)}
            />
          </Field>
          <Field>
            <Label htmlFor="amount-value">Monto mensual</Label>
            <Input id="amount-value" type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
        </div>
      </FieldGroup>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button
          disabled={!valid}
          onClick={() => {
            costsProto.changeAmountFrom(cost.id, from, parsed)
            toast.success("Monto actualizado")
            onClose()
          }}
        >
          Guardar
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}

function EndForm({ cost, month, onClose }: { cost: ProtoRecurringCost; month: string; onClose: () => void }) {
  const [end, setEnd] = useState(month)
  const blocking = end ? paidAfter(cost, end) : []
  const tooEarly = !!end && end < cost.start
  const valid = !!end && !tooEarly && blocking.length === 0

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Terminar {cost.name}</DialogTitle>
        <DialogDescription>Elegí el último mes que se paga. Lo anterior se conserva.</DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <Field>
          <Label htmlFor="end-month">Último mes</Label>
          <Input id="end-month" type="month" value={end} min={cost.start} onChange={(e) => setEnd(e.target.value)} />
          {tooEarly && (
            <FieldDescription className="text-danger">Empieza en {formatYm(cost.start)}.</FieldDescription>
          )}
          {blocking.length > 0 && (
            <FieldDescription className="text-danger">
              {blocking.length === 1
                ? `${formatYm(blocking[0])} está pagado.`
                : `De ${formatYm(blocking[0])} a ${formatYm(blocking[blocking.length - 1])} hay ${blocking.length} meses pagados.`}{" "}
              Desmarcalos primero.
            </FieldDescription>
          )}
        </Field>
      </FieldGroup>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button
          disabled={!valid}
          onClick={() => {
            costsProto.end(cost.id, end)
            toast.success(`${cost.name} termina en ${formatYm(end)}`)
            onClose()
          }}
        >
          Terminar
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}

function EditForm({ cost, onClose }: { cost: ProtoRecurringCost; onClose: () => void }) {
  const [name, setName] = useState(cost.name)
  const [category, setCategory] = useState(cost.category)
  const valid = name.trim().length >= 2 && category.trim().length >= 2

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Editar {cost.name}</DialogTitle>
      </DialogHeader>
      <FieldGroup>
        <Field>
          <Label htmlFor="edit-name">Nombre</Label>
          <Input id="edit-name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field>
          <Label htmlFor="edit-category">Categoría</Label>
          <Input id="edit-category" value={category} onChange={(e) => setCategory(e.target.value)} />
        </Field>
      </FieldGroup>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button
          disabled={!valid}
          onClick={() => {
            costsProto.rename(cost.id, name.trim(), category.trim())
            onClose()
          }}
        >
          Guardar
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}

function DeleteContent({ cost, onClose }: { cost: ProtoRecurringCost; onClose: () => void }) {
  const paidCount = Object.keys(cost.payments).length

  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>¿Eliminar {cost.name}?</AlertDialogTitle>
        <AlertDialogDescription>
          Se borran todos sus meses, también los pasados
          {paidCount > 0 ? ` (${paidCount} pagados) y sus egresos` : ""}. Si solo dejó de pagarse, usá Terminar.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancelar</AlertDialogCancel>
        <AlertDialogAction
          variant="destructive"
          onClick={() => {
            costsProto.remove(cost.id)
            toast.success(`${cost.name} eliminado`)
            onClose()
          }}
        >
          Eliminar
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  )
}
