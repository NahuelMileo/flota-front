"use client"

import { useState, type ReactElement } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { MonthYearFields, type MonthYear } from "@/components/month-year-fields"
import { fetchWithAuth } from "@/lib/api"
import { currentMonthYear, formatMonthYear, isValidYear } from "@/lib/costs"
import type { FixedCost } from "@/types/costs"

/** "Terminar": se paga hasta el mes elegido. Lo anterior se conserva y lo posterior se borra. */
export function EndCostDialog({
  costId,
  name,
  companyWide,
  trigger,
  onEnded,
}: {
  costId: string
  name: string
  companyWide: boolean
  trigger: ReactElement
  onEnded: (updated: FixedCost) => void
}) {
  const [open, setOpen] = useState(false)
  const [last, setLast] = useState<MonthYear>(currentMonthYear)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleEnd() {
    setIsSubmitting(true)
    try {
      const res = await fetchWithAuth(`/api/costs/templates/${costId}/end`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lastMonth: last.month, lastYear: last.year }),
      })
      if (!res.ok) {
        const e = await res.json().catch(() => ({}))
        throw new Error(e.message || "No se pudo terminar el costo fijo")
      }
      const updated: FixedCost = await res.json()
      toast.success(`${name} termina en ${formatMonthYear(last)}`)
      setOpen(false)
      onEnded(updated)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo terminar el costo fijo")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setLast(currentMonthYear())
        setOpen(next)
      }}
    >
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Terminar {name}</DialogTitle>
          <DialogDescription>
            Elegí el último mes que se paga. Lo anterior se conserva y lo posterior se borra
            {companyWide ? ", en todos los camiones" : ""}.
          </DialogDescription>
        </DialogHeader>
        <MonthYearFields label="Último mes" value={last} onChange={setLast} />
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancelar
          </Button>
          <Button onClick={handleEnd} disabled={isSubmitting || !isValidYear(last.year)}>
            Terminar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
