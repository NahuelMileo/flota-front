"use client"

/*
  PROTOTIPO del rework de costos fijos. Sin backend: datos de ejemplo en localStorage
  (lib/costs-prototype-store.ts).
*/

import { useState } from "react"
import { ChevronLeft, ChevronRight, PlusIcon, TruckIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { FilterSelect } from "@/components/filter-select"
import { ProportionSummary } from "@/components/proportion-summary"
import { formatCurrency } from "@/lib/format"
import {
  addMonths,
  cellFor,
  costsProto,
  currentYm,
  formatYmLong,
  shareFor,
  useCostsProto,
} from "@/lib/costs-prototype-store"
import type { ProtoRecurringCost } from "@/types/costs-prototype"
import { MonthView, type CostAction } from "@/components/costs-prototype/month-view"
import { CostForm } from "@/components/costs-prototype/cost-form"
import { CostActionDialogs } from "@/components/costs-prototype/cost-action-dialogs"

export default function CostsPrototypePage() {
  const { trucks, costs } = useCostsProto()
  const [truckId, setTruckId] = useState<string | null>(null)
  const [month, setMonth] = useState(() => currentYm())
  const [creating, setCreating] = useState(false)
  const [action, setAction] = useState<CostAction | null>(null)

  const { total, paid } = sumFor(costs, month, truckId, trucks.length)

  return (
    <div className="flex flex-col gap-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon-sm" aria-label="Mes anterior" onClick={() => setMonth((m) => addMonths(m, -1))}>
              <ChevronLeft className="size-4" />
            </Button>
            <span className="min-w-32 text-center text-sm font-semibold capitalize">{formatYmLong(month)}</span>
            <Button variant="ghost" size="icon-sm" aria-label="Mes siguiente" onClick={() => setMonth((m) => addMonths(m, 1))}>
              <ChevronRight className="size-4" />
            </Button>
          </div>
          <FilterSelect
            label="Camión"
            value={truckId}
            onChange={setTruckId}
            allLabel="Todos"
            icon={TruckIcon}
            options={trucks.map((t) => ({ label: t.licensePlate, value: t.id }))}
          />
        </div>
        <Button onClick={() => setCreating(true)}>
          <PlusIcon className="size-4" />
          Nuevo costo
        </Button>
      </div>

      <ProportionSummary
        headline={formatCurrency(total - paid, "BRL")}
        headlineLabel="pendiente"
        context={`${formatCurrency(paid, "BRL")} pagados de ${formatCurrency(total, "BRL")}`}
        ratio={total > 0 ? paid / total : 0}
        colors={{ done: "var(--success)", rest: "var(--border)" }}
        ariaLabel="Resumen de costos del mes"
      />

      <MonthView costs={costs} trucks={trucks} month={month} truckId={truckId} onAction={setAction} />

      <p className="text-xs text-muted-foreground">
        Prototipo con datos de ejemplo.{" "}
        <button className="underline underline-offset-4 hover:text-foreground" onClick={() => costsProto.reset()}>
          Restablecer
        </button>
      </p>

      <Sheet open={creating} onOpenChange={setCreating}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Nuevo costo</SheetTitle>
          </SheetHeader>
          <div className="px-4">
            <CostForm trucks={trucks} defaultTruckId={truckId} onDone={() => setCreating(false)} />
          </div>
        </SheetContent>
      </Sheet>

      <CostActionDialogs action={action} costs={costs} onClose={() => setAction(null)} />
    </div>
  )
}

function sumFor(costs: ProtoRecurringCost[], month: string, truckId: string | null, truckCount: number) {
  let total = 0
  let paid = 0
  for (const cost of costs) {
    if (truckId && cost.truckId !== truckId && cost.truckId !== null) continue
    const cell = cellFor(cost, month)
    if (!cell) continue
    const amount = truckId ? shareFor(cost, cell.amount, truckCount) : cell.amount
    total += amount
    if (cell.paid) paid += amount
  }
  return { total, paid }
}
