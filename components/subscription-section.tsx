"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { CreditCard } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { errorMessage, fetchWithAuth } from "@/lib/api"
import { formatBRL } from "@/lib/format"
import { useMyAccess } from "@/lib/my-access"
import { isPaddleConfigured, loadPaddle, onPaddleEvent, CHECKOUT_LOCALE } from "@/lib/paddle"
import type { BillingCheckout, BillingLine, BillingStatus, SubscriptionStatus } from "@/types/billing"

// Suscripción de la empresa, cobrada con Paddle. GET /api/billing la ve cualquiera del equipo;
// suscribirse (POST /api/billing/checkout) es solo del administrador. El estado lo actualiza el
// back cuando Paddle avisa por webhook, así que después de pagar se vuelve a pedir un rato.

const STATUS_LABEL: Record<SubscriptionStatus, string> = {
  Active: "Activa",
  Trialing: "En período de prueba",
  PastDue: "Pago atrasado",
  Paused: "Pausada",
  Canceled: "Cancelada",
}

function lineLabel(line: BillingLine): string {
  switch (line.kind) {
    case "Base":
      return "Plan base (incluye 2 camiones)"
    case "ExtraTruckUpTo20":
      return `Camiones del 3 al 20 × ${line.quantity}`
    case "ExtraTruckUpTo50":
      return `Camiones del 21 al 50 × ${line.quantity}`
    case "ExtraTruckFrom51":
      return `Camiones del 51 en adelante × ${line.quantity}`
  }
}

function formatDay(dateUtc: string): string {
  return new Date(dateUtc).toLocaleDateString("es-UY", { day: "numeric", month: "long", year: "numeric" })
}

export function SubscriptionSection() {
  const access = useMyAccess()
  const [billing, setBilling] = useState<BillingStatus | null>(null)
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading")
  const [isOpening, setIsOpening] = useState(false)
  const [isWaitingConfirmation, setIsWaitingConfirmation] = useState(false)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const load = useCallback(async (): Promise<BillingStatus | null> => {
    try {
      const res = await fetchWithAuth("/api/billing")
      if (!res.ok) throw new Error()
      const data: BillingStatus = await res.json()
      setBilling(data)
      setStatus("ready")
      return data
    } catch {
      setStatus((prev) => (prev === "ready" ? prev : "error"))
      return null
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const stopPolling = useCallback(() => {
    if (pollRef.current) clearInterval(pollRef.current)
    pollRef.current = null
    setIsWaitingConfirmation(false)
  }, [])

  useEffect(() => stopPolling, [stopPolling])

  useEffect(
    () =>
      onPaddleEvent((event) => {
        if (event.name !== "checkout.completed" || pollRef.current) return
        // El pago ya pasó; falta que llegue el aviso de Paddle al back.
        setIsWaitingConfirmation(true)
        let attempts = 0
        pollRef.current = setInterval(async () => {
          attempts++
          const data = await load()
          if (data?.hasActiveSubscription) {
            stopPolling()
            toast.success("Suscripción activa", { description: "Gracias por suscribirte a Kilometría." })
          } else if (attempts >= 10) {
            stopPolling()
            toast.info("Recibimos el pago", {
              description: "La suscripción puede tardar unos minutos en aparecer acá.",
            })
          }
        }, 3000)
      }),
    [load, stopPolling]
  )

  async function handleSubscribe() {
    setIsOpening(true)
    try {
      const paddle = await loadPaddle()
      if (!paddle) {
        toast.error("No se pudo abrir el pago", { description: "Revisá la conexión e intentá de nuevo." })
        return
      }
      const res = await fetchWithAuth("/api/billing/checkout", { method: "POST" })
      if (!res.ok) {
        toast.error(await errorMessage(res, "No se pudo iniciar el pago"))
        return
      }
      const checkout: BillingCheckout = await res.json()
      paddle.Checkout.open({
        transactionId: checkout.transactionId,
        settings: { displayMode: "overlay", locale: CHECKOUT_LOCALE },
      })
    } catch {
      toast.error("No se pudo iniciar el pago")
    } finally {
      setIsOpening(false)
    }
  }

  const isOwner = access?.access === "Admin"
  const configured = billing?.configured && isPaddleConfigured()

  return (
    <section className="flex flex-col gap-3">
      <h2 className="flex items-center gap-2 border-b pb-2 font-semibold">
        <CreditCard className="size-4 text-muted-foreground" />
        Suscripción
      </h2>

      {status === "loading" && (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-20 w-full" />
        </div>
      )}

      {status === "error" && (
        <p className="text-sm text-muted-foreground">No se pudo cargar la suscripción. Probá de nuevo en un rato.</p>
      )}

      {status === "ready" && billing && (
        <>
          {billing.hasActiveSubscription && billing.status ? (
            <div className="flex flex-col gap-1 text-sm">
              <p>
                Estado: <span className="font-medium">{STATUS_LABEL[billing.status]}</span>
              </p>
              {billing.status === "PastDue" && (
                <p className="text-destructive">
                  No se pudo cobrar el último pago. Paddle vuelve a intentarlo y te manda un mail para actualizar el
                  medio de pago.
                </p>
              )}
              {billing.cancelsAtUtc ? (
                <p className="text-muted-foreground">Se cancela el {formatDay(billing.cancelsAtUtc)}.</p>
              ) : (
                billing.currentPeriodEndsAtUtc && (
                  <p className="text-muted-foreground">Próximo cobro: {formatDay(billing.currentPeriodEndsAtUtc)}.</p>
                )
              )}
              {billing.billedTrucks != null && billing.billedTrucks !== billing.trucks && (
                <p className="text-muted-foreground">
                  La suscripción cubre {billing.billedTrucks} camiones y hoy tenés {billing.trucks}.
                </p>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              El precio depende de cuántos camiones tenés cargados. Con {billing.trucks}{" "}
              {billing.trucks === 1 ? "camión" : "camiones"}, el mes sale así:
            </p>
          )}

          <ul className="flex flex-col divide-y rounded-md border text-sm">
            {billing.lines.map((line) => (
              <li key={line.kind} className="flex items-center justify-between gap-4 px-4 py-2">
                <span>{lineLabel(line)}</span>
                <span className="tabular-nums">{formatBRL(line.quantity * line.unitPriceBrl)}</span>
              </li>
            ))}
            <li className="flex items-center justify-between gap-4 px-4 py-2 font-semibold">
              <span>Total por mes</span>
              <span className="tabular-nums">{formatBRL(billing.monthlyTotalBrl)}</span>
            </li>
          </ul>

          {!billing.hasActiveSubscription &&
            (!configured ? (
              <p className="rounded-md border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
                El pago de la suscripción todavía no está habilitado.
              </p>
            ) : isWaitingConfirmation ? (
              <p className="text-sm text-muted-foreground">Confirmando el pago…</p>
            ) : isOwner ? (
              <div className="flex flex-col gap-2">
                <Button className="w-full sm:w-auto sm:self-start" onClick={handleSubscribe} disabled={isOpening}>
                  {isOpening ? "Abriendo el pago..." : "Suscribirse"}
                </Button>
                <p className="text-xs text-muted-foreground">
                  El pago lo procesa Paddle, que emite la factura. Podés pagar con Pix o tarjeta.
                </p>
              </div>
            ) : (
              <p className="rounded-md border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
                Solo el administrador de la empresa puede suscribirla.
              </p>
            ))}
        </>
      )}
    </section>
  )
}
