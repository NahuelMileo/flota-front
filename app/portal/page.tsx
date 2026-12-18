"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { FlagIcon, LayoutDashboardIcon, LogOutIcon, PlayIcon, ReceiptIcon, RotateCcwIcon } from "lucide-react"
import { parseISO, format } from "date-fns"
import { es } from "date-fns/locale"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { TruckPlate } from "@/components/truck-plate"
import { StatusPill } from "@/components/driver/photo"
import { SubmissionDrawer, type DrawerRequest } from "@/components/driver/submission-drawer"
import { fetchWithAuth } from "@/lib/api"
import { KIND_LABELS, STATUS_LABELS, STATUS_TONE, UNDEFINED_ROUTE, formatDateTime } from "@/lib/driver"
import type { DriverPortal } from "@/types/driver"

/*
  Portal del chofer. Tres acciones grandes (iniciar viaje, terminar viaje, subir comprobante) y
  la lista de lo que mandó. No ve montos, ingresos ni otros camiones: el back solo le devuelve
  su camión asignado y sus envíos.
*/
export default function DriverPortalPage() {
  const [portal, setPortal] = useState<DriverPortal | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [request, setRequest] = useState<DrawerRequest | null>(null)
  const open = (r: Omit<DrawerRequest, "id">) => setRequest({ ...r, id: Date.now() })

  const load = useCallback(async () => {
    try {
      const res = await fetchWithAuth("/api/driver/me")
      // No maneja (o le sacaron el camión) y tiene el panel: no hay nada para mostrarle acá.
      if (res.status === 404 && localStorage.getItem("role") !== "Driver") {
        window.location.href = "/dashboard"
        return
      }
      if (!res.ok) throw new Error()
      setPortal(await res.json())
      setLoadError(false)
    } catch {
      setLoadError(true)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function logout() {
    try {
      await fetchWithAuth("/api/auth/logout", { method: "POST" })
    } catch {
      // igual limpiamos el estado local
    }
    for (const key of ["isAuthenticated", "tenantId", "userId", "username", "email", "tenantName", "displayCurrency", "role"]) {
      localStorage.removeItem(key)
    }
    window.location.href = "/login"
  }

  // El layout ya esperó a estar en el navegador para montar esto.
  const hasPanel = localStorage.getItem("role") !== "Driver"
  const trip = portal?.activeTrip ?? null
  const inProgress = trip?.status === "InProgress"
  const route = trip && `${trip.origin} → ${trip.destination}`

  return (
    <main className="mx-auto max-w-md space-y-8 px-4 pt-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 className="truncate text-xl font-semibold">
            {portal ? `Hola, ${portal.username}` : "Portal del chofer"}
          </h1>
          {portal?.truck ? (
            <TruckPlate plate={portal.truck.licensePlate} color={portal.truck.color} />
          ) : null}
        </div>
        {hasPanel ? (
          <Button variant="ghost" size="sm" nativeButton={false} render={<Link href="/dashboard" />}>
            <LayoutDashboardIcon />
            Ir al panel
          </Button>
        ) : (
          <Button variant="ghost" size="sm" onClick={logout}>
            <LogOutIcon />
            Salir
          </Button>
        )}
      </header>

      {loadError && (
        <div className="space-y-3 rounded-md bg-danger-surface px-3 py-3 text-sm text-danger">
          <p>No pudimos cargar tus datos. Revisá la conexión.</p>
          <Button size="sm" variant="outline" onClick={load}>
            <RotateCcwIcon />
            Reintentar
          </Button>
        </div>
      )}

      {!portal && !loadError && (
        <div className="space-y-4" aria-busy="true" aria-label="Cargando">
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      )}

      {portal && !portal.truck && (
        <p className="rounded-md bg-warning-surface px-3 py-3 text-sm text-warning">
          Todavía no tenés un camión asignado. Pedile a la oficina que te lo asigne.
        </p>
      )}

      {portal?.truck && (
        <>
          <section className="space-y-3">
            <h2 className="border-b pb-2 font-semibold">Viaje</h2>
            {trip ? (
              <div>
                <p className="text-lg font-medium break-words">
                  {route === UNDEFINED_ROUTE ? "Viaje en curso" : route}
                </p>
                <p className="text-sm text-muted-foreground">
                  {inProgress
                    ? `En curso desde el ${format(parseISO(trip.departureDate), "d 'de' MMMM", { locale: es })}`
                    : `Programado para el ${format(parseISO(trip.departureDate), "EEEE d 'de' MMMM", { locale: es })}`}
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No tenés un viaje en curso.</p>
            )}
            {inProgress ? (
              <Button variant="outline" className="h-14 w-full text-base" onClick={() => open({ kind: "TripEnd" })}>
                <FlagIcon />
                Terminar viaje (descarga)
              </Button>
            ) : (
              <Button className="h-14 w-full text-base" onClick={() => open({ kind: "TripStart", scheduled: trip })}>
                <PlayIcon />
                Iniciar viaje (carga)
              </Button>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="border-b pb-2 font-semibold">Comprobantes</h2>
            <Button
              variant={inProgress ? "default" : "outline"}
              className="h-14 w-full text-base"
              onClick={() => open({ kind: "Receipt" })}
            >
              <ReceiptIcon />
              Subir comprobante
            </Button>
          </section>
        </>
      )}

      {portal && portal.pastTrips.length > 0 && (
        <section className="space-y-3">
          <h2 className="border-b pb-2 font-semibold">Mis viajes</h2>
          <ul className="divide-y">
            {portal.pastTrips.map((t) => {
              const label = `${t.origin} → ${t.destination}`
              return (
                <li key={t.id} className="space-y-0.5 py-3">
                  <p className="text-sm font-medium break-words">
                    {label === UNDEFINED_ROUTE ? "Viaje sin ruta cargada" : label}
                  </p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {format(parseISO(t.departureDate), "d MMM yyyy", { locale: es })}
                    {t.arrivalDate &&
                      t.arrivalDate !== t.departureDate &&
                      ` al ${format(parseISO(t.arrivalDate), "d MMM yyyy", { locale: es })}`}
                  </p>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {portal && (
        <section className="space-y-3">
          <h2 className="border-b pb-2 font-semibold">Mis envíos</h2>
          {portal.submissions.length === 0 ? (
            <p className="text-sm text-muted-foreground">Todavía no mandaste nada.</p>
          ) : (
            <ul className="divide-y">
              {portal.submissions.map((s) => (
                <li key={s.id} className="space-y-1.5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium">{KIND_LABELS[s.kind]}</p>
                    <StatusPill label={STATUS_LABELS[s.status]} tone={STATUS_TONE[s.status]} />
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {formatDateTime(s.createdAtUtc)}
                    {s.tripLabel && s.tripLabel !== UNDEFINED_ROUTE && ` · ${s.tripLabel}`}
                    {s.note && ` · ${s.note}`}
                  </p>
                  {s.status === "Discarded" && s.reviewNote && (
                    <p className="rounded-md bg-danger-surface px-3 py-2 text-sm text-danger">{s.reviewNote}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <SubmissionDrawer
        request={request}
        onClose={() => setRequest(null)}
        onSent={() => {
          toast.success("Enviado. La oficina lo revisa y te avisa si hay que corregir algo.")
          load()
        }}
      />
    </main>
  )
}
