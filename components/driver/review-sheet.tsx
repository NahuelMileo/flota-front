"use client"

import { useState } from "react"
import Link from "next/link"
import { AlertTriangleIcon, Trash2Icon } from "lucide-react"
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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { TruckPlate } from "@/components/truck-plate"
import { ConfirmDeleteAction } from "@/components/confirm-delete-action"
import { PhotoView, StatusPill } from "@/components/driver/photo"
import { fetchWithAuth, errorMessage } from "@/lib/api"
import { KIND_LABELS, STATUS_LABELS, STATUS_TONE, formatDateTime, formatKm, kmLooksWrong, submissionPhotoUrl } from "@/lib/driver"
import { refreshPendingReceipts } from "@/lib/pending-receipts"
import { refreshPendingTrips } from "@/lib/pending-trips"
import { useRetained } from "@/hooks/use-retained"
import type { DriverSubmission } from "@/types/driver"

/**
 * Revisión de un envío del chofer (del prototipo de /bandeja): fotos a la izquierda, acciones a
 * la derecha (apilado en el celular). Nada cuenta hasta que la oficina confirma.
 */
export function ReviewSheet({
  submission,
  onClose,
  onReviewed,
}: {
  submission: DriverSubmission | null
  onClose: () => void
  onReviewed: () => void
}) {
  const shown = useRetained(submission)
  return (
    <Sheet open={!!submission} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-4xl">
        {shown && (
          <ReviewBody
            key={shown.id}
            submission={shown}
            onDone={() => {
              onClose()
              onReviewed()
            }}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

function ReviewBody({ submission: s, onDone }: { submission: DriverSubmission; onDone: () => void }) {
  const isTrip = s.kind !== "Receipt"
  const [km, setKm] = useState(s.reportedKm != null ? String(s.reportedKm) : "")
  const [reason, setReason] = useState("")
  const [discarding, setDiscarding] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const kmValue = km.trim() ? Number(km.replace(/\D/g, "")) : null

  async function post(path: string, body: unknown, success: string) {
    setBusy(true)
    try {
      const res = await fetchWithAuth(`/api/driver-submissions/${s.id}/${path}`, {
        method: "POST",
        body: JSON.stringify(body),
      })
      if (!res.ok) throw new Error(await errorMessage(res, "No se pudo guardar"))
      toast.success(success)
      if (isTrip) refreshPendingTrips()
      else refreshPendingReceipts()
      onDone()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar")
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    try {
      const res = await fetchWithAuth(`/api/driver-submissions/${s.id}`, { method: "DELETE" })
      if (!res.ok) throw new Error(await errorMessage(res, "No se pudo eliminar"))
      toast.success("Envío eliminado")
      setConfirmingDelete(false)
      if (isTrip) refreshPendingTrips()
      else refreshPendingReceipts()
      onDone()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo eliminar")
    } finally {
      setBusy(false)
    }
  }

  const receiptPhoto = s.photos.find((p) => p.kind === "Receipt")
  const dashboardPhoto = s.photos.find((p) => p.kind === "Dashboard")

  return (
    <>
      <SheetHeader className="pr-12">
        <SheetTitle className="flex flex-wrap items-center gap-2">
          {KIND_LABELS[s.kind]}
          <StatusPill label={STATUS_LABELS[s.status]} tone={STATUS_TONE[s.status]} />
        </SheetTitle>
        <SheetDescription>
          {s.driverName} · {formatDateTime(s.createdAtUtc)}
        </SheetDescription>
      </SheetHeader>

      <div className="grid gap-6 px-4 pb-4 md:grid-cols-2">
        <div className="space-y-4">
          {receiptPhoto && (
            <figure className="space-y-1.5">
              <figcaption className="text-xs font-medium text-muted-foreground">Comprobante</figcaption>
              <PhotoView src={submissionPhotoUrl(s.id, receiptPhoto.id)} label="Foto del comprobante" className="h-80 w-full" />
            </figure>
          )}
          {dashboardPhoto ? (
            <figure className="space-y-1.5">
              <figcaption className="text-xs font-medium text-muted-foreground">Tablero</figcaption>
              <PhotoView src={submissionPhotoUrl(s.id, dashboardPhoto.id)} label="Foto del tablero" className="h-56 w-full" />
            </figure>
          ) : (
            <p className="text-sm text-muted-foreground">Sin foto del tablero.</p>
          )}
          {s.note && <blockquote className="border-l-2 pl-3 text-sm italic">“{s.note}”</blockquote>}
        </div>

        <div className="space-y-4">
          <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <div className="flex items-center gap-1.5">
              <dt className="text-muted-foreground">Camión</dt>
              <dd>
                <TruckPlate plate={s.truckLicensePlate} color={s.truckColor} />
              </dd>
            </div>
            <div className="flex gap-1.5">
              <dt className="text-muted-foreground">Última lectura</dt>
              <dd className="font-medium tabular-nums">{formatKm(s.truckCurrentKm)}</dd>
            </div>
            {s.tripId && (
              <div className="flex gap-1.5">
                <dt className="text-muted-foreground">Viaje</dt>
                <dd className="font-medium">
                  <Link href={`/trips/${s.tripId}`} className="underline-offset-4 hover:underline">
                    {s.tripOrigin} → {s.tripDestination}
                  </Link>
                </dd>
              </div>
            )}
            {s.reportedKm != null && (
              <div className="flex gap-1.5">
                <dt className="text-muted-foreground">El chofer anotó</dt>
                <dd className="tabular-nums">{formatKm(s.reportedKm)}</dd>
              </div>
            )}
          </dl>

          {s.status !== "Pending" ? (
            <div className="space-y-1 text-sm">
              {s.confirmedKm != null && <p>Km confirmados: <span className="font-medium tabular-nums">{formatKm(s.confirmedKm)}</span></p>}
              {s.reviewNote && <p className="text-muted-foreground">{s.reviewNote}</p>}
              {s.expenseCount > 0 && <p>{s.expenseCount === 1 ? "1 egreso cargado" : `${s.expenseCount} egresos cargados`}</p>}
              {s.reviewedAtUtc && <p className="text-xs text-muted-foreground">Revisado el {formatDateTime(s.reviewedAtUtc)}</p>}
              {/* El chofer suele tirar el papel: lo descartado por error tiene que poder volver. */}
              {(s.status === "Discarded" || (!isTrip && s.expenseCount === 0)) && (
                <Button
                  variant="outline"
                  className="mt-3"
                  disabled={busy}
                  onClick={() => post("reopen", {}, isTrip ? "Volvió a pendientes" : "Volvió a Egresos, para cargar")}
                >
                  Volver a pendientes
                </Button>
              )}
            </div>
          ) : discarding ? (
            <div className="space-y-3">
              <div className="space-y-2">
                <Label htmlFor="discard-reason">Motivo (lo ve el chofer)</Label>
                <Textarea
                  id="discard-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  maxLength={500}
                  placeholder="Ej: no se ven los km, mandala de nuevo"
                />
              </div>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setDiscarding(false)} disabled={busy}>
                  Volver
                </Button>
                <Button
                  variant="destructive"
                  className="flex-1"
                  disabled={busy || reason.trim().length < 2}
                  onClick={() => post("discard", { reason: reason.trim() }, "Envío descartado")}
                >
                  Descartar
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="confirm-km">Km leídos en la foto *</Label>
                <Input
                  id="confirm-km"
                  inputMode="numeric"
                  value={km}
                  onChange={(e) => setKm(e.target.value)}
                  placeholder="Ej: 412350"
                />
                {kmLooksWrong(kmValue, s.truckCurrentKm) && (
                  <p className="flex items-start gap-1.5 text-xs text-warning">
                    <AlertTriangleIcon aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                    No cierra con la última lectura ({formatKm(s.truckCurrentKm)}). Revisá que no falte un dígito.
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Se cargan como km {s.kind === "TripStart" ? "iniciales" : "finales"} del viaje y actualizan el camión.
                </p>
              </div>
              <Button
                className="w-full"
                disabled={busy || kmValue == null || !Number.isFinite(kmValue)}
                onClick={() => post("confirm", { km: kmValue }, "Km cargados en el viaje")}
              >
                Confirmar km
              </Button>
              <Button variant="ghost" className="w-full text-danger" onClick={() => setDiscarding(true)}>
                Descartar y avisarle al chofer
              </Button>
            </div>
          )}

          {/* Con egresos cargados no: perderían su comprobante (la API también lo rechaza). */}
          {!discarding && s.expenseCount === 0 && (
            <AlertDialog open={confirmingDelete} onOpenChange={setConfirmingDelete}>
              <AlertDialogTrigger
                render={
                  <Button variant="destructive" className="w-full" disabled={busy}>
                    <Trash2Icon aria-hidden />
                    Eliminar
                  </Button>
                }
              />
              <AlertDialogContent size="sm">
                <AlertDialogHeader>
                  <AlertDialogTitle>¿Eliminar este envío?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Se borra con sus fotos y no se puede recuperar. Al chofer no se le avisa.
                    {s.tripId && " El viaje no se borra."}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <ConfirmDeleteAction onConfirm={remove} />
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      </div>
    </>
  )
}
