"use client"

import { useState } from "react"
import { CheckCircle2Icon } from "lucide-react"
import { toast } from "sonner"
import AddExpenseForm from "@/app/(dashboard)/egresos/AddExpenseForm"
import type { Expense } from "@/app/(dashboard)/egresos/columns"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { PhotoView } from "@/components/driver/photo"
import { ReceiptStack } from "@/components/driver/receipt-stack"
import { TruckPlate } from "@/components/truck-plate"
import { useCurrency } from "@/context/currency-context"
import { errorMessage, fetchWithAuth } from "@/lib/api"
import { UNDEFINED_ROUTE, formatDateTime, formatKm, submissionPhotoUrl } from "@/lib/driver"
import { formatCurrency } from "@/lib/format"
import { refreshPendingReceipts, removePendingReceipt, usePendingReceipts } from "@/lib/pending-receipts"
import type { DriverSubmission } from "@/types/driver"
import type { ExpenseCategory } from "@/types/expense-category"
import type { Truck } from "@/types/truck"

const DISCARD_REASONS = ["Está repetido", "Ya estaba cargado", "No es un gasto", "No se lee"]

type Props = {
  trucks: Truck[]
  categories: ExpenseCategory[]
  onCreated: (expenses: Expense[]) => void
}

/** Aviso de Egresos: cuántos comprobantes faltan y el botón para cargarlos en cadena. */
export function PendingReceipts(props: Props) {
  const receipts = usePendingReceipts()
  const [open, setOpen] = useState(false)
  const count = receipts?.length ?? 0

  return (
    <>
      {count > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-y py-3">
          <p className="text-sm">
            <span className="font-semibold tabular-nums">{count}</span>{" "}
            {count === 1 ? "comprobante por cargar" : "comprobantes por cargar"}
          </p>
          <Button variant="outline" onClick={() => setOpen(true)}>
            Cargar
          </Button>
        </div>
      )}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-4xl">
          <Queue {...props} receipts={receipts ?? []} onClose={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
    </>
  )
}

function Queue({
  receipts,
  trucks,
  categories,
  onCreated,
  onClose,
}: Props & { receipts: DriverSubmission[]; onClose: () => void }) {
  const { displayCurrency, getDisplayValue } = useCurrency()
  // Los que se dejan para después van al final, en el orden en que se dejaron.
  const [skipped, setSkipped] = useState<string[]>([])
  const [summary, setSummary] = useState({ expenses: 0, total: 0, discarded: 0 })
  const queue = [...receipts].sort((a, b) => skipped.indexOf(a.id) - skipped.indexOf(b.id))
  const current = queue[0]

  if (!current) {
    return (
      <>
        <SheetHeader className="pr-12">
          <SheetTitle>Comprobantes</SheetTitle>
        </SheetHeader>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 pb-16 text-center">
          <CheckCircle2Icon aria-hidden className="size-10 text-success" />
          <p className="text-lg font-semibold">No quedan comprobantes</p>
          <p className="text-sm text-muted-foreground">
            {summary.expenses > 0 &&
              `Cargaste ${summary.expenses} ${summary.expenses === 1 ? "egreso" : "egresos"} por ${formatCurrency(summary.total, displayCurrency)}. `}
            {summary.discarded > 0 &&
              `Descartaste ${summary.discarded} ${summary.discarded === 1 ? "comprobante" : "comprobantes"}.`}
          </p>
          <Button variant="outline" onClick={onClose}>
            Volver a Egresos
          </Button>
        </div>
      </>
    )
  }

  const dashboardPhoto = current.photos.find((p) => p.kind === "Dashboard")
  const route = current.tripOrigin ? `${current.tripOrigin} → ${current.tripDestination}` : null

  return (
    <>
      <SheetHeader className="pr-12">
        <SheetTitle>Cargar comprobantes</SheetTitle>
        <SheetDescription aria-live="polite">
          {queue.length === 1 ? "Es el último" : `Quedan ${queue.length}`}
        </SheetDescription>
      </SheetHeader>

      <div className="grid gap-6 px-4 pb-4 md:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <ReceiptStack receipts={queue} />
          <dl className="flex flex-wrap gap-x-6 gap-y-1.5 text-sm">
            <Detail label="Chofer">{current.driverName}</Detail>
            <Detail label="Camión">
              <TruckPlate plate={current.truckLicensePlate} color={current.truckColor} />
            </Detail>
            <Detail label="Enviado">{formatDateTime(current.createdAtUtc)}</Detail>
            <Detail label="Último km del camión">{formatKm(current.truckCurrentKm)}</Detail>
            {current.reportedKm != null && <Detail label="Km que anotó">{formatKm(current.reportedKm)}</Detail>}
          </dl>
          {current.note && <blockquote className="border-l-2 pl-3 text-sm italic">“{current.note}”</blockquote>}
          {dashboardPhoto && (
            <figure className="space-y-1.5">
              <figcaption className="text-xs font-medium text-muted-foreground">Tablero en ese momento</figcaption>
              <PhotoView
                src={submissionPhotoUrl(current.id, dashboardPhoto.id)}
                label="Foto del tablero"
                className="h-40 w-full"
              />
            </figure>
          )}
        </div>

        {/* key: cada comprobante arranca con el formulario limpio. */}
        <div key={current.id} className="min-w-0 space-y-3">
          <AddExpenseForm
            trucks={trucks}
            categories={categories}
            receipt={{
              submissionId: current.id,
              createdAtUtc: current.createdAtUtc,
              kilometers: current.reportedKm,
              truckId: current.truckId,
              truckLicensePlate: current.truckLicensePlate,
              tripLabel: route === UNDEFINED_ROUTE ? "En curso, sin ruta cargada" : route,
              isLast: queue.length === 1,
            }}
            onSuccess={(created) => {
              setSummary((s) => ({
                ...s,
                expenses: s.expenses + created.length,
                total: s.total + created.reduce((acc, e) => acc + getDisplayValue(e), 0),
              }))
              onCreated(created)
              removePendingReceipt(current.id)
            }}
          />
          <ReceiptActions
            id={current.id}
            onSkip={
              queue.length > 1
                ? () => setSkipped((prev) => [...prev.filter((id) => id !== current.id), current.id])
                : undefined
            }
            onDiscarded={() => {
              setSummary((s) => ({ ...s, discarded: s.discarded + 1 }))
              removePendingReceipt(current.id)
            }}
          />
        </div>
      </div>
    </>
  )
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-1.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{children}</dd>
    </div>
  )
}

function ReceiptActions({ id, onSkip, onDiscarded }: { id: string; onSkip?: () => void; onDiscarded: () => void }) {
  const [discarding, setDiscarding] = useState(false)
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState(false)

  async function discard() {
    setBusy(true)
    try {
      const res = await fetchWithAuth(`/api/driver-submissions/${id}/discard`, {
        method: "POST",
        body: JSON.stringify({ reason: reason.trim() }),
      })
      if (!res.ok) throw new Error(await errorMessage(res, "No se pudo descartar"))
      onDiscarded()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo descartar")
      refreshPendingReceipts()
    } finally {
      setBusy(false)
    }
  }

  if (!discarding) {
    return (
      <div className="flex gap-2">
        {onSkip && (
          <Button type="button" variant="ghost" className="flex-1" onClick={onSkip}>
            Dejar para después
          </Button>
        )}
        <Button type="button" variant="ghost" className="flex-1 text-muted-foreground" onClick={() => setDiscarding(true)}>
          Descartar
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-3 border-t pt-4">
      <div className="space-y-2">
        <Label htmlFor="receipt-discard-reason">¿Por qué lo descartás? (lo ve el chofer)</Label>
        <div className="flex flex-wrap gap-1.5">
          {DISCARD_REASONS.map((r) => (
            <Button key={r} type="button" size="sm" variant={reason === r ? "secondary" : "outline"} onClick={() => setReason(r)}>
              {r}
            </Button>
          ))}
        </div>
        <Input
          id="receipt-discard-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={500}
          placeholder="Otro motivo"
        />
        <p className="text-xs text-muted-foreground">
          La foto no se borra: queda en Choferes, en Descartados, y la podés recuperar.
        </p>
      </div>
      <div className="flex gap-2">
        <Button type="button" variant="outline" className="flex-1" disabled={busy} onClick={() => setDiscarding(false)}>
          Volver
        </Button>
        <Button type="button" variant="destructive" className="flex-1" disabled={busy || reason.trim().length < 2} onClick={discard}>
          Descartar
        </Button>
      </div>
    </div>
  )
}
