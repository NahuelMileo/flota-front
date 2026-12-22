"use client"

import { useState } from "react"
import { MoreHorizontalIcon } from "lucide-react"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { TruckPlate } from "@/components/truck-plate"
import { cn } from "@/lib/utils"
import { formatCurrency, formatCurrency2 } from "@/lib/format"
import {
  cellFor,
  costsProto,
  formatYm,
  installmentCount,
  shareFor,
} from "@/lib/costs-prototype-store"
import type { ProtoCell, ProtoRecurringCost, ProtoTruck } from "@/types/costs-prototype"

export type CostActionKind = "amount" | "end" | "delete" | "edit"

export type CostAction = { kind: CostActionKind; costId: string; month: string }

/** "cuota 55 de 60", "desde mar 2021", "hasta dic 2026". */
function rangeLabel(cost: ProtoRecurringCost, cell: ProtoCell): string {
  if (cell.installmentNumber) return `cuota ${cell.installmentNumber} de ${installmentCount(cost)}`
  return cost.end ? `hasta ${formatYm(cost.end)}` : `desde ${formatYm(cost.start)}`
}

type Props = {
  costs: ProtoRecurringCost[]
  trucks: ProtoTruck[]
  month: string
  truckId: string | null
  onAction: (action: CostAction) => void
}

/** Un mes, agrupado por camión. Los costos de la empresa aparecen repartidos en cada camión. */
export function MonthView({ costs, trucks, month, truckId, onAction }: Props) {
  const shownTrucks = truckId ? trucks.filter((t) => t.id === truckId) : trucks

  return (
    <div className="flex flex-col gap-8">
      {shownTrucks.map((truck) => {
        const rows = costs
          .filter((c) => c.truckId === truck.id || c.truckId === null)
          .flatMap((cost) => {
            const cell = cellFor(cost, month)
            return cell ? [{ cost, cell, amount: shareFor(cost, cell.amount, trucks.length) }] : []
          })
        const total = rows.reduce((acc, r) => acc + r.amount, 0)
        const paid = rows.filter((r) => r.cell.paid).reduce((acc, r) => acc + r.amount, 0)

        return (
          <section key={truck.id} className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
              <TruckPlate plate={truck.licensePlate} color={truck.color} />
              <p className="flex items-center gap-3 text-sm tabular-nums">
                {total > 0 && (
                  <span className="text-xs text-muted-foreground">
                    {formatCurrency2(total / truck.estimatedMonthlyKm, "BRL")}/km
                  </span>
                )}
                <span>
                  <span className="font-medium text-success">{formatCurrency(paid, "BRL")}</span>
                  <span className="text-muted-foreground"> / </span>
                  <span className="font-medium">{formatCurrency(total, "BRL")}</span>
                </span>
              </p>
            </div>

            {rows.length === 0 ? (
              <p className="py-2 text-sm text-muted-foreground">Sin costos este mes.</p>
            ) : (
              <ul className="divide-y">
                {rows.map(({ cost, cell, amount }) => (
                  <li key={cost.id} className="flex items-center gap-3 py-2">
                    <Checkbox
                      aria-label={`${cost.name} pagado`}
                      checked={cell.paid}
                      onCheckedChange={(checked) => costsProto.setPaid(cost.id, month, checked === true)}
                    />
                    <div className="min-w-0 flex-1">
                      <p className={cn("truncate text-sm font-medium", cell.paid && "text-muted-foreground")}>
                        {cost.name}
                        {cost.truckId === null && (
                          <span className="ml-1.5 text-xs font-normal text-muted-foreground">· Empresa</span>
                        )}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">{rangeLabel(cost, cell)}</p>
                    </div>
                    <AmountCell cost={cost} cell={cell} amount={amount} />
                    <RowMenu cost={cost} month={month} onAction={onAction} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}

/** Monto del mes. Clic para cambiarlo solo en este mes (si no está pagado). */
function AmountCell({ cost, cell, amount }: { cost: ProtoRecurringCost; cell: ProtoCell; amount: number }) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState("")

  function save() {
    const parsed = parseFloat(value)
    if (!Number.isNaN(parsed) && parsed > 0 && parsed !== cell.amount) {
      costsProto.setMonthAmount(cost.id, cell.month, parsed)
    }
    setEditing(false)
  }

  if (editing) {
    return (
      <Input
        autoFocus
        type="number"
        step="0.01"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") save()
          if (e.key === "Escape") setEditing(false)
        }}
        className="h-7 w-28 text-right text-sm"
        aria-label={`Monto de ${cost.name} este mes`}
      />
    )
  }

  return (
    <button
      disabled={cell.paid}
      onClick={() => {
        setValue(String(cell.amount))
        setEditing(true)
      }}
      title={cell.paid ? undefined : "Cambiar solo este mes"}
      className={cn(
        "rounded px-1.5 py-0.5 text-sm tabular-nums transition-colors enabled:hover:bg-muted",
        cell.paid && "text-success",
        cell.overridden && "underline decoration-dotted underline-offset-4",
      )}
    >
      {formatCurrency(amount, "BRL")}
    </button>
  )
}

function RowMenu({
  cost,
  month,
  onAction,
}: {
  cost: ProtoRecurringCost
  month: string
  onAction: (a: CostAction) => void
}) {
  const act = (kind: CostActionKind) => () => onAction({ kind, costId: cost.id, month })
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            aria-label={`Acciones de ${cost.name}`}
            className="rounded p-1 text-muted-foreground/60 transition-colors hover:bg-muted hover:text-foreground"
          />
        }
      >
        <MoreHorizontalIcon className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onClick={act("amount")}>Cambiar monto desde acá</DropdownMenuItem>
        <DropdownMenuItem onClick={act("end")}>Terminar</DropdownMenuItem>
        <DropdownMenuItem onClick={act("edit")}>Editar nombre</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={act("delete")}>
          Eliminar todo
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
