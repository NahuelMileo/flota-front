"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import { Textarea } from "@/components/ui/textarea"
import { PhotoInput } from "@/components/driver-prototype/photo"
import { submitFromDriver } from "@/lib/driver-prototype-store"
import type { ProtoSubmissionKind } from "@/types/driver-prototype"

const COPY: Record<ProtoSubmissionKind, { title: string; description: string; submit: string }> = {
  TripStart: {
    title: "Iniciar viaje",
    description: "Sacale una foto al tablero donde se vean bien los km.",
    submit: "Enviar e iniciar viaje",
  },
  Receipt: {
    title: "Subir comprobante",
    description: "Si cargaste gasoil o ARLA, o hiciste un mantenimiento, mandá también la foto del tablero.",
    submit: "Enviar comprobante",
  },
  TripEnd: {
    title: "Cerrar viaje",
    description: "Sacale una foto al tablero donde se vean bien los km.",
    submit: "Enviar y cerrar viaje",
  },
}

export type DrawerRequest = {
  kind: ProtoSubmissionKind
  resendOf?: string
  /** Cambia en cada apertura: el formulario arranca vacío sin rearmar el drawer. */
  id: number
}

/**
 * Formulario del chofer, abajo en el celular. El drawer queda siempre montado (si se
 * rearma en cada apertura, vaul no anima la entrada) y el contenido se mantiene hasta que
 * termina la animación de cierre (si se borra antes, el panel se achica de golpe al bajar).
 */
export function SubmissionDrawer({
  driverId,
  request,
  onClose,
}: {
  driverId: string
  request: DrawerRequest | null
  onClose: () => void
}) {
  const [shown, setShown] = useState<DrawerRequest | null>(request)
  if (request && request !== shown) setShown(request)

  return (
    <Drawer
      open={!!request}
      onOpenChange={(open) => !open && onClose()}
      onAnimationEnd={(open) => !open && setShown(null)}
    >
      <DrawerContent className="max-h-[92dvh]">
        {shown && (
          <div className="mx-auto flex min-h-0 w-full max-w-md flex-col">
            <SubmissionForm key={shown.id} driverId={driverId} request={shown} onDone={onClose} />
          </div>
        )}
      </DrawerContent>
    </Drawer>
  )
}

function SubmissionForm({
  driverId,
  request,
  onDone,
}: {
  driverId: string
  request: DrawerRequest
  onDone: () => void
}) {
  const [receiptPhoto, setReceiptPhoto] = useState<string>()
  const [dashboardPhoto, setDashboardPhoto] = useState<string>()
  const [note, setNote] = useState("")
  const [sending, setSending] = useState(false)
  const copy = COPY[request.kind]
  const isReceipt = request.kind === "Receipt"
  const canSend = isReceipt ? !!receiptPhoto : !!dashboardPhoto

  const send = async () => {
    setSending(true)
    try {
      submitFromDriver({
        driverId,
        kind: request.kind,
        receiptPhoto,
        dashboardPhoto,
        note,
        resendOf: request.resendOf,
      })
      toast.success("Enviado. Te avisamos si hay que corregir algo.")
      onDone()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo enviar")
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <DrawerHeader className="text-left">
        <DrawerTitle>{request.resendOf ? `${copy.title} (reenvío)` : copy.title}</DrawerTitle>
        <DrawerDescription>{copy.description}</DrawerDescription>
      </DrawerHeader>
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
        <div className="space-y-2">
          <label htmlFor="proto-note" className="text-sm font-medium">
            Comentario <span className="font-normal text-muted-foreground">(opcional)</span>
          </label>
          <Textarea
            id="proto-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            placeholder={isReceipt ? "Ej: cargué 400 litros" : "Ej: cargué en Paso de los Libres"}
          />
        </div>
      </div>
      <DrawerFooter>
        <Button className="h-12" disabled={!canSend || sending} onClick={send}>
          {sending ? "Enviando..." : copy.submit}
        </Button>
      </DrawerFooter>
    </>
  )
}
