"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { PhotoInput } from "@/components/driver/photo"
import { fetchWithAuth } from "@/lib/api"
import type { CompressedPhoto } from "@/lib/driver"
import type { DriverSubmissionKind, DriverTrip } from "@/types/driver"

const COPY: Record<DriverSubmissionKind, { title: string; description: string; submit: string; endpoint: string }> = {
  TripStart: {
    title: "Iniciar viaje",
    description: "Sacale una foto al tablero donde se vean bien los km.",
    submit: "Enviar e iniciar viaje",
    endpoint: "/api/driver/trips/start",
  },
  TripEnd: {
    title: "Terminar viaje",
    description: "Sacale una foto al tablero donde se vean bien los km.",
    submit: "Enviar y terminar viaje",
    endpoint: "/api/driver/trips/finish",
  },
  Receipt: {
    title: "Subir comprobante",
    description: "Si cargaste diesel o ARLA, o hiciste un mantenimiento, mandá también la foto del tablero.",
    submit: "Enviar comprobante",
    endpoint: "/api/driver/receipts",
  },
}

/** Mensajes del back que el chofer puede resolver; el resto cae en un genérico. */
const KNOWN_ERRORS: Record<string, string> = {
  "You already have a trip in progress.": "Ya tenés un viaje en curso.",
  "You have no trip in progress.": "No tenés un viaje en curso.",
  "You have no truck assigned.": "No tenés un camión asignado. Avisale a la oficina.",
}

export type DrawerRequest = {
  kind: DriverSubmissionKind
  /** Viaje programado por la oficina: si existe, iniciar arranca ese. */
  scheduled?: DriverTrip | null
  /** Cambia en cada apertura: el formulario arranca vacío sin rearmar el panel. */
  id: number
}

/**
 * Formulario del chofer, abajo en el celular (del prototipo de /chofer). Usa Sheet y no Drawer:
 * vaul fija el body en iOS mientras anima y su fondo con blur repinta toda la pantalla en cada
 * frame. El contenido se mantiene hasta que termina la animación de cierre.
 */
export function SubmissionDrawer({
  request,
  onClose,
  onSent,
}: {
  request: DrawerRequest | null
  onClose: () => void
  onSent: () => void
}) {
  const [shown, setShown] = useState<DrawerRequest | null>(request)
  if (request && request !== shown) setShown(request)

  return (
    <Sheet
      open={!!request}
      onOpenChange={(open) => !open && onClose()}
      onOpenChangeComplete={(open) => !open && setShown(null)}
    >
      <SheetContent side="bottom" className="max-h-[92dvh] gap-0 rounded-t-xl pb-[env(safe-area-inset-bottom)]">
        {shown && (
          <div className="mx-auto flex min-h-0 w-full max-w-md flex-col">
            <SubmissionForm
              key={shown.id}
              request={shown}
              onDone={() => {
                onClose()
                onSent()
              }}
            />
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}

function SubmissionForm({ request, onDone }: { request: DrawerRequest; onDone: () => void }) {
  const [receiptPhoto, setReceiptPhoto] = useState<CompressedPhoto>()
  const [dashboardPhoto, setDashboardPhoto] = useState<CompressedPhoto>()
  const [km, setKm] = useState("")
  const [note, setNote] = useState("")
  const [sending, setSending] = useState(false)
  const copy = COPY[request.kind]
  const isReceipt = request.kind === "Receipt"
  const canSend = isReceipt ? !!receiptPhoto : !!dashboardPhoto

  const send = async () => {
    setSending(true)
    try {
      const form = new FormData()
      if (receiptPhoto) form.append("receiptPhoto", receiptPhoto.blob, "comprobante.jpg")
      if (dashboardPhoto) form.append("dashboardPhoto", dashboardPhoto.blob, "tablero.jpg")
      const kmValue = Number(km.replace(/\D/g, ""))
      if (km.trim() && Number.isFinite(kmValue)) form.append("km", String(kmValue))
      if (note.trim()) form.append("note", note.trim())

      const res = await fetchWithAuth(copy.endpoint, { method: "POST", body: form })
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        throw new Error(KNOWN_ERRORS[body?.message] ?? "No se pudo enviar. Probá de nuevo en un rato.")
      }
      onDone()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo enviar")
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <SheetHeader className="pr-12">
        <SheetTitle>{copy.title}</SheetTitle>
        <SheetDescription>
          {request.scheduled
            ? `${request.scheduled.origin} → ${request.scheduled.destination}. ${copy.description}`
            : copy.description}
        </SheetDescription>
      </SheetHeader>
      <div className="space-y-5 overflow-y-auto px-4">
        {isReceipt && (
          <PhotoInput label="Foto del comprobante" required value={receiptPhoto} onChange={setReceiptPhoto} />
        )}
        <PhotoInput
          label="Foto del tablero"
          required={!isReceipt}
          hint={isReceipt ? "Opcional" : undefined}
          value={dashboardPhoto}
          onChange={setDashboardPhoto}
        />
        {request.kind !== "TripStart" && (
          <>
            <div className="space-y-2">
              <Label htmlFor="driver-km">
                Km del tablero <span className="font-normal text-muted-foreground">(opcional)</span>
              </Label>
              <Input
                id="driver-km"
                inputMode="numeric"
                value={km}
                onChange={(e) => setKm(e.target.value)}
                placeholder="Ej: 412350"
              />
              <p className="text-xs text-muted-foreground">La oficina los confirma con la foto.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="driver-note">
                Comentario <span className="font-normal text-muted-foreground">(opcional)</span>
              </Label>
              <Textarea
                id="driver-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                placeholder={isReceipt ? "Ej: cargué 400 litros" : "Ej: cargué en Guarulhos"}
              />
            </div>
          </>
        )}
      </div>
      <SheetFooter>
        <Button className="h-12" disabled={!canSend || sending} onClick={send}>
          {sending ? "Enviando..." : copy.submit}
        </Button>
      </SheetFooter>
    </>
  )
}
