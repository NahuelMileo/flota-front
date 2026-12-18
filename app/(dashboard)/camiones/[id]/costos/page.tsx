"use client"

import { useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import Link from "next/link"
import { fetchWithAuth } from "@/lib/api"
import { toast } from "sonner"
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react"
import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@/components/ui/button"
import { CostTable } from "@/components/cost-table"
import { AddCostModal } from "@/components/add-cost-modal"
import { useTruckCosts } from "@/hooks/use-truck-costs"
import type { Truck } from "@/types/truck"

export default function TruckCostsPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const [truck, setTruck] = useState<Truck | null>(null)
  const [truckLoading, setTruckLoading] = useState(true)
  const [year, setYear] = useState(new Date().getFullYear())

  useEffect(() => {
    fetchWithAuth(`/api/trucks/${id}`)
      .then(async (res) => {
        if (!res.ok) { router.push("/camiones"); return }
        setTruck(await res.json())
      })
      .catch(() => toast.error("Error al cargar el camión"))
      .finally(() => setTruckLoading(false))
  }, [id, router])

  const {
    costRows,
    summary,
    isLoading,
    refetch,
    markAsPaid,
    updateAmount,
  } = useTruckCosts(id, year)

  return (
    <div className="p-4 md:p-6 flex flex-col gap-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Link
          href={`/camiones/${id}`}
          aria-label="Volver al camión"
          className="-m-2 shrink-0 p-2 text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        {truckLoading ? (
          <Skeleton className="h-7 w-52" />
        ) : truck ? (
          <div className="min-w-0">
            <h1 className="text-xl font-bold leading-tight">
              {truck.licensePlate}
              {truck.model && (
                <span className="block text-base font-normal text-muted-foreground sm:ml-2 sm:inline sm:text-xl">
                  — {truck.model}{truck.year ? ` (${truck.year})` : ""}
                </span>
              )}
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">Costos fijos y cuotas</p>
          </div>
        ) : (
          <h1 className="text-xl font-bold">Camión no encontrado</h1>
        )}
      </div>

      {/* Year selector + Add button */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setYear((y) => y - 1)}
            aria-label="Año anterior"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <span className="text-sm font-semibold w-14 text-center tabular-nums">
            {year}
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setYear((y) => y + 1)}
            aria-label="Año siguiente"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>

        <AddCostModal truckId={id} year={year} onSuccess={refetch} />
      </div>

      {/* Las filas de la tabla ya están etiquetadas: la leyenda solo tiene que explicar
          de dónde sale cada número, no qué significa cada color. */}
      <p className="text-xs text-muted-foreground">
        El costo/km real usa lecturas de odómetro; si no hay suficientes, se calcula con el
        estimado mensual del camión.
      </p>

      {/* Annual cost table */}
      <CostTable
        costRows={costRows}
        summary={summary}
        estimatedMonthlyKm={truck?.estimatedMonthlyKm}
        isLoading={isLoading}
        onMarkPaid={markAsPaid}
        onUpdateAmount={updateAmount}
        onTemplateEnded={refetch}
        onDeleteTemplate={async (templateId) => {
          const res = await fetchWithAuth(
            `/api/costs/templates/${templateId}`,
            { method: "DELETE" }
          )
          if (!res.ok) { toast.error("Error al eliminar el costo fijo"); return }
          toast.success("Costo fijo eliminado")
          refetch()
        }}
        onDeleteEntry={async (entryId) => {
          const res = await fetchWithAuth(
            `/api/costs/entries/${entryId}`,
            { method: "DELETE" }
          )
          if (!res.ok) { toast.error("Error al eliminar el costo"); return }
          toast.success("Costo eliminado")
          refetch()
        }}
        onDeleteInstallmentPlan={async (planId) => {
          const res = await fetchWithAuth(
            `/api/costs/installments/${planId}`,
            { method: "DELETE" }
          )
          if (!res.ok) { toast.error("Error al eliminar el plan de cuotas"); return }
          toast.success("Plan de cuotas eliminado")
          refetch()
        }}
      />
    </div>
  )
}
