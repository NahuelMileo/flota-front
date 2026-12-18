"use client"

import { useState } from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { CalendarX2, Trash2 } from "lucide-react"
import { EndCostDialog } from "@/components/end-cost-dialog"
import { cn } from "@/lib/utils"
import type { CostRow, SummaryMonth } from "@/types/costs"
import type { UseTruckCostsReturn } from "@/hooks/use-truck-costs"
import { formatCurrency, formatCurrency2, formatKm, type DisplayCurrency } from "@/lib/format"
import { useCurrency } from "@/context/currency-context"
import type { CostEntry } from "@/types/costs"

function getEntryDisplayAmount(entry: CostEntry, currency: DisplayCurrency): number {
  if (currency === "USD") return entry.valueUSD ?? entry.amount
  if (currency === "UYU") return entry.valueUYU ?? entry.amount
  return entry.valueBRL ?? entry.amount
}

const MONTHS = [
  "Ene", "Feb", "Mar", "Abr", "May", "Jun",
  "Jul", "Ago", "Sep", "Oct", "Nov", "Dic",
]



function CellPopover({
  entry,
  month,
  onMarkPaid,
  onUpdateAmount,
}: {
  entry: CostEntry
  month: number
  onMarkPaid: (id: string, month: number, isPaid: boolean) => void
  onUpdateAmount: (id: string, month: number, amount: number) => void
}) {
  const { displayCurrency } = useCurrency()
  const { id: entryId, amount, isPaid } = entry
  const [editAmount, setEditAmount] = useState(String(amount))
  const [open, setOpen] = useState(false)

  function handleAmountSave() {
    const parsed = parseFloat(editAmount)
    if (!isNaN(parsed) && parsed > 0) {
      onUpdateAmount(entryId, month, parsed)
      setOpen(false)
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            className={cn(
              "h-full w-full rounded px-2 py-1 text-right text-xs tabular-nums transition-colors hover:bg-muted",
              isPaid && "text-success",
            )}
          >
            {formatCurrency(getEntryDisplayAmount(entry, displayCurrency), displayCurrency)}
          </button>
        }
      />
      <PopoverContent className="w-56 p-3 flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Checkbox
            checked={isPaid}
            onCheckedChange={(checked) =>
              onMarkPaid(entryId, month, checked as boolean)
            }
          />
          <span className="text-sm">Marcar como pagado</span>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-muted-foreground">Editar monto</span>
          <div className="flex gap-1">
            <Input
              type="number"
              value={editAmount}
              onChange={(e) => setEditAmount(e.target.value)}
              className="h-7 text-xs"
              step="0.01"
            />
            <Button size="sm" className="h-7 px-2 text-xs" onClick={handleAmountSave}>
              OK
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}

interface CostTableProps {
  costRows: CostRow[]
  summary: SummaryMonth[]
  estimatedMonthlyKm?: number
  isLoading: boolean
  onMarkPaid: UseTruckCostsReturn["markAsPaid"]
  onUpdateAmount: UseTruckCostsReturn["updateAmount"]
  onDeleteTemplate?: (templateId: string) => Promise<void>
  onTemplateEnded?: () => void
  onDeleteEntry?: (entryId: string) => Promise<void>
  onDeleteInstallmentPlan?: (planId: string) => Promise<void>
}

export function CostTable({
  costRows,
  summary,
  estimatedMonthlyKm,
  isLoading,
  onMarkPaid,
  onUpdateAmount,
  onDeleteTemplate,
  onTemplateEnded,
  onDeleteEntry,
  onDeleteInstallmentPlan,
}: CostTableProps) {
  const { displayCurrency } = useCurrency()

  const monthTotals = MONTHS.map((_, i) => {
    const m = i + 1
    return costRows.reduce((acc, row) => {
      const entry = row.months[m]
      return acc + (entry ? getEntryDisplayAmount(entry, displayCurrency) : 0)
    }, 0)
  })

  if (isLoading) {
    return (
      <div className="overflow-x-hidden" aria-label="Cargando tabla de costos" aria-busy="true">
        <table className="w-full min-w-[900px] border-collapse text-sm">
          <thead>
            <tr className="border-b">
              <th className="w-44 min-w-44 px-3 py-2 text-left">
                <Skeleton className="h-3.5 w-16" />
              </th>
              {MONTHS.map((month) => (
                <th key={month} className="w-20 min-w-20 px-2 py-2">
                  <Skeleton className="ml-auto h-3.5 w-8" />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 6 }).map((_, rowIndex) => (
              <tr key={rowIndex} className="border-b">
                <td className="px-3 py-2"><Skeleton className="h-4 w-28" /></td>
                {MONTHS.map((month) => (
                  <td key={month} className="px-2 py-2">
                    <Skeleton className="ml-auto h-4 w-12" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  if (costRows.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No hay costos registrados para este año.
      </p>
    )
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm border-collapse min-w-[900px]">
        <thead>
          <tr className="border-b">
            <th className="sticky left-0 z-10 w-44 min-w-44 bg-background px-3 py-2 text-left text-xs font-medium text-muted-foreground">
              Concepto
            </th>
            {MONTHS.map((m) => (
              <th
                key={m}
                className="w-20 min-w-20 px-2 py-2 text-right text-xs font-medium text-muted-foreground"
              >
                {m}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {costRows.map((row) => (
            <tr
              key={`${row.name}__${row.type}`}
              className="border-b bg-background transition-colors last:border-b-0 hover:bg-muted/40"
            >
              <td className="sticky left-0 z-10 bg-background px-3 py-1 font-medium text-xs max-w-44">
                <div className="flex items-center gap-1 min-w-0">
                  <span className="truncate flex-1">{row.name}</span>
                  {row.scope === "CompanyWide" && (
                    <span className="shrink-0 rounded bg-muted px-1 py-0.5 text-[10px] font-semibold text-muted-foreground">
                      Empresa
                    </span>
                  )}
                  {onTemplateEnded && row.fixedCostId && (
                    <EndCostDialog
                      costId={row.fixedCostId}
                      name={row.name}
                      companyWide={row.scope === "CompanyWide"}
                      onEnded={onTemplateEnded}
                      trigger={
                        <button
                          title="Terminar"
                          aria-label={`Terminar ${row.name}`}
                          className="shrink-0 p-0.5 rounded text-muted-foreground/40 hover:text-foreground hover:bg-muted transition-colors"
                        >
                          <CalendarX2 className="size-3" />
                        </button>
                      }
                    />
                  )}
                  {onDeleteTemplate && row.fixedCostId && (
                    <AlertDialog>
                      <AlertDialogTrigger
                        render={
                          <button className="shrink-0 p-0.5 rounded text-muted-foreground/40 hover:text-destructive hover:bg-destructive/10 transition-colors">
                            <Trash2 className="size-3" />
                          </button>
                        }
                      />
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>¿Eliminar costo fijo?</AlertDialogTitle>
                          <AlertDialogDescription>
                            Se eliminará <strong>{row.name}</strong> con todos sus meses y egresos, también los pasados y pagados{row.scope === "CompanyWide" ? ", en todos los camiones" : ""}. Si solo dejó de pagarse, usá Terminar.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancelar</AlertDialogCancel>
                          <AlertDialogAction
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            onClick={() => onDeleteTemplate(row.fixedCostId!)}
                          >
                            Eliminar
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                  {row.installmentPlanId && onDeleteInstallmentPlan && (
                    <AlertDialog>
                      <AlertDialogTrigger
                        render={
                          <button className="shrink-0 p-0.5 rounded text-muted-foreground/40 hover:text-destructive hover:bg-destructive/10 transition-colors">
                            <Trash2 className="size-3" />
                          </button>
                        }
                      />
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>¿Eliminar gasto?</AlertDialogTitle>
                          <AlertDialogDescription>
                            Se eliminarán todas las cuotas de <strong>{row.name}</strong>.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancelar</AlertDialogCancel>
                          <AlertDialogAction
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            onClick={() => onDeleteInstallmentPlan(row.installmentPlanId!)}
                          >
                            Eliminar
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                  {!row.fixedCostId && !row.installmentPlanId && onDeleteEntry && (() => {
                    const firstEntry = Object.values(row.months).find(Boolean)
                    if (!firstEntry) return null
                    return (
                      <AlertDialog>
                        <AlertDialogTrigger
                          render={
                            <button className="shrink-0 p-0.5 rounded text-muted-foreground/40 hover:text-destructive hover:bg-destructive/10 transition-colors">
                              <Trash2 className="size-3" />
                            </button>
                          }
                        />
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>¿Eliminar costo?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Se eliminará <strong>{row.name}</strong>.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction
                              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                              onClick={() => onDeleteEntry(firstEntry.id)}
                            >
                              Eliminar
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    )
                  })()}
                </div>
              </td>
              {MONTHS.map((_, i) => {
                const m = i + 1
                const entry = row.months[m]
                return (
                  <td key={m} className="px-0 py-0 text-right">
                    {entry ? (
                      <CellPopover
                        entry={entry}
                        month={m}
                        onMarkPaid={onMarkPaid}
                        onUpdateAmount={onUpdateAmount}
                      />
                    ) : (
                      <span className="px-2 py-1 block text-right text-xs text-muted-foreground/40">
                        —
                      </span>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}

          {/* Total row */}
          <tr className="border-t-2 bg-muted/50 font-bold">
            <td className="sticky left-0 z-10 bg-muted/50 px-3 py-2 text-xs font-bold">
              Total
            </td>
            {monthTotals.map((total, i) => (
              <td key={i} className="px-2 py-2 text-right text-xs tabular-nums">
                {total > 0 ? formatCurrency(total, displayCurrency) : <span className="text-muted-foreground/40">—</span>}
              </td>
            ))}
          </tr>

          {/* Km reales row */}
          <tr className="bg-muted/20">
            <td className="sticky left-0 z-10 bg-muted/20 px-3 py-1.5 text-xs text-muted-foreground">
              Km reales
            </td>
            {MONTHS.map((_, i) => {
              const m = i + 1
              const s = summary.find((s) => s.month === m)
              const realKm = s?.realKm ?? null
              return (
                <td key={m} className="px-2 py-1.5 text-right text-xs tabular-nums text-muted-foreground">
                  {realKm != null ? formatKm(realKm) : <span className="text-muted-foreground/40">—</span>}
                </td>
              )
            })}
          </tr>

          {/* Km estimados row */}
          <tr className="bg-muted/20">
            <td className="sticky left-0 z-10 bg-muted/20 px-3 py-1.5 text-xs text-muted-foreground">
              Km estimados
            </td>
            {MONTHS.map((_, i) => {
              const m = i + 1
              const s = summary.find((s) => s.month === m)
              const estKm = s?.estimatedKm ?? estimatedMonthlyKm ?? null
              return (
                <td key={m} className="px-2 py-1.5 text-right text-xs tabular-nums text-muted-foreground">
                  {estKm != null ? formatKm(estKm) : <span className="text-muted-foreground/40">—</span>}
                </td>
              )
            })}
          </tr>

          {/* Costo x KM real row */}
          <tr className="bg-muted/40">
            <td className="sticky left-0 z-10 bg-muted/40 px-3 py-2 text-xs font-medium">
              Costo/km real
            </td>
            {MONTHS.map((_, i) => {
              const m = i + 1
              const s = summary.find((s) => s.month === m)
              // costPerKmReal del backend viene en moneda original; recalcular con el total convertido
              const realKm = s?.realKm ?? null
              const monthTotal = monthTotals[i]
              const cpkReal = realKm && realKm > 0 && monthTotal > 0 ? monthTotal / realKm : null
              return (
                <td key={m} className="px-2 py-2 text-right text-xs font-medium tabular-nums">
                  {cpkReal != null ? formatCurrency2(cpkReal, displayCurrency) : <span className="text-muted-foreground/40">—</span>}
                </td>
              )
            })}
          </tr>

          {/* Costo x KM estimado row */}
          <tr className="bg-muted/20">
            <td className="sticky left-0 z-10 bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
              Costo/km estimado
            </td>
            {MONTHS.map((_, i) => {
              const m = i + 1
              const s = summary.find((s) => s.month === m)
              const monthTotal = monthTotals[i]
              // costPerKmEstimated del backend viene en moneda original; recalcular con el total convertido
              const estKm = s?.estimatedKm ?? estimatedMonthlyKm ?? null
              const cpkEst = estKm && estKm > 0 && monthTotal > 0 ? monthTotal / estKm : null
              return (
                <td key={m} className="px-2 py-2 text-right text-xs tabular-nums text-muted-foreground">
                  {cpkEst != null ? formatCurrency2(cpkEst, displayCurrency) : <span className="text-muted-foreground/40">—</span>}
                </td>
              )
            })}
          </tr>
        </tbody>
      </table>
    </div>
  )
}
