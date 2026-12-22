"use client"

import { useRef, useState } from "react"
import { Trash2 } from "lucide-react"
import { toast } from "sonner"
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
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { ConfirmDeleteAction } from "@/components/confirm-delete-action"
import { fetchWithAuth } from "@/lib/api"

type LinkedRecords = {
  expenses: number
  maintenances: number
  keptExpenses: number
  incomes: number
  driverSalaries: number
  collections: number
  receivables: number
}

type Props = {
  trip: { id: string; origin: string; destination: string }
  onDeleted: () => void
  variant?: "ghost" | "outline"
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/**
 * Botón de borrar un viaje. Si el viaje tiene egresos o ingresos, pregunta por separado si
 * borrarlos también; por defecto se mantienen, porque son plata que ya está en los reportes.
 */
export function DeleteTripButton({ trip, onDeleted, variant = "ghost" }: Props) {
  const [open, setOpen] = useState(false)
  const [linked, setLinked] = useState<LinkedRecords | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [deleteExpenses, setDeleteExpenses] = useState(false)
  const [deleteIncomes, setDeleteIncomes] = useState(false)
  // Descarta la respuesta de una apertura anterior.
  const requestRef = useRef(0)

  async function loadLinked() {
    const request = ++requestRef.current
    setLinked(null)
    setLoadFailed(false)
    setDeleteExpenses(false)
    setDeleteIncomes(false)
    try {
      const res = await fetchWithAuth(`/api/trips/${trip.id}/linked-records`)
      if (!res.ok) throw new Error()
      const data: LinkedRecords = await res.json()
      if (request === requestRef.current) setLinked(data)
    } catch {
      if (request === requestRef.current) setLoadFailed(true)
    }
  }

  function handleOpenChange(next: boolean) {
    setOpen(next)
    if (next) loadLinked()
  }

  async function handleDelete() {
    if (!linked) return
    // Solo se manda lo que se preguntó: si apareció algo nuevo, el backend rechaza el borrado.
    const params = new URLSearchParams()
    if (linked.expenses + linked.keptExpenses > 0) params.set("deleteExpenses", String(deleteExpenses))
    if (linked.incomes > 0) params.set("deleteIncomes", String(deleteIncomes))
    const query = params.size > 0 ? `?${params}` : ""
    try {
      const res = await fetchWithAuth(`/api/trips/${trip.id}${query}`, { method: "DELETE" })
      if (res.status === 400) {
        toast.error("El viaje tiene movimientos nuevos. Revisalos y volvé a intentar.")
        await loadLinked()
        return
      }
      if (!res.ok) throw new Error()
      setOpen(false)
      toast.success("Viaje eliminado")
      onDeleted()
    } catch {
      toast.error("Error al eliminar viaje")
    }
  }

  const hasChoices = !!linked && linked.expenses + linked.incomes > 0

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogTrigger
        render={
          <Button variant={variant} size="icon" aria-label="Eliminar viaje">
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        }
      />
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle>¿Eliminar viaje?</AlertDialogTitle>
          <AlertDialogDescription>
            Se eliminará el viaje de{" "}
            <span className="font-medium text-foreground">{trip.origin}</span> a{" "}
            <span className="font-medium text-foreground">{trip.destination}</span>. Esta acción no
            se puede deshacer.
          </AlertDialogDescription>
        </AlertDialogHeader>

        {loadFailed ? (
          <div className="flex items-center justify-between gap-2 text-sm">
            <span>No se pudo revisar qué tiene asociado.</span>
            <Button variant="outline" size="sm" onClick={loadLinked}>
              Reintentar
            </Button>
          </div>
        ) : !linked ? (
          <Skeleton className="h-10 w-full" />
        ) : (
          <div className="flex flex-col gap-3 text-sm empty:hidden">
            {linked.expenses > 0 && (
              <Choice
                id={`delete-expenses-${trip.id}`}
                checked={deleteExpenses}
                onChange={setDeleteExpenses}
                label={`Borrar también ${count(linked.expenses, "egreso", "egresos")}`}
                note={linked.maintenances > 0
                  ? `Se borra también ${count(linked.maintenances, "mantenimiento", "mantenimientos")} de esos gastos.`
                  : undefined}
              />
            )}
            {linked.incomes > 0 && (
              <Choice
                id={`delete-incomes-${trip.id}`}
                checked={deleteIncomes}
                onChange={setDeleteIncomes}
                label={`Borrar también ${count(linked.incomes, "ingreso", "ingresos")}`}
                note={[
                  linked.driverSalaries > 0 && "Se borra también el salario del chofer.",
                  linked.collections > 0 && "Lo cobrado vuelve a quedar pendiente en Cuentas a recibir.",
                ].filter(Boolean).join(" ") || undefined}
              />
            )}
            {hasChoices && (
              <p className="text-muted-foreground">Lo que no marques se mantiene, sin viaje.</p>
            )}
            {linked.keptExpenses > 0 && (
              <p className="text-muted-foreground">
                {count(linked.keptExpenses, "egreso", "egresos")} de costos fijos o cuotas se{" "}
                {linked.keptExpenses === 1 ? "mantiene" : "mantienen"}, sin viaje.
              </p>
            )}
            {linked.receivables > 0 && (
              <p className="text-muted-foreground">
                {linked.receivables === 1
                  ? "La cuenta a recibir se mantiene, sin viaje."
                  : "Las cuentas a recibir se mantienen, sin viaje."}
              </p>
            )}
          </div>
        )}

        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <ConfirmDeleteAction onConfirm={handleDelete} disabled={!linked} />
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function Choice({ id, checked, onChange, label, note }: {
  id: string
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  note?: string
}) {
  return (
    <div className="flex items-start gap-2">
      <Checkbox id={id} className="mt-0.5" checked={checked} onCheckedChange={(c) => onChange(!!c)} />
      <div className="flex flex-col gap-1">
        <Label htmlFor={id} className="cursor-pointer text-sm leading-5">{label}</Label>
        {checked && note && <p className="text-muted-foreground">{note}</p>}
      </div>
    </div>
  )
}
