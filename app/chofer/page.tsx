"use client"

import { useState } from "react"
import { FlagIcon, PlayIcon, ReceiptIcon, RotateCcwIcon, UserIcon } from "lucide-react"
import { parseISO, format } from "date-fns"
import { es } from "date-fns/locale"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TruckPlate } from "@/components/truck-plate"
import { StatusPill } from "@/components/driver-prototype/photo"
import { SubmissionDrawer, type DrawerRequest } from "@/components/driver-prototype/submission-drawer"
import {
  KIND_LABELS,
  STATUS_LABELS,
  STATUS_TONE,
  driverById,
  formatDateTime,
  openTripOf,
  setCurrentDriverId,
  truckById,
  useCurrentDriverId,
  useProtoState,
} from "@/lib/driver-prototype-store"

/*
  App del chofer (PROTOTIPO). Pensada para el celular: tres acciones grandes y la lista
  de lo que mandó. No ve montos, ingresos ni otros camiones.
*/
export default function DriverPage() {
  const state = useProtoState()
  const driverId = useCurrentDriverId()
  const driver = driverById(state, driverId) ?? state.drivers[0]
  const truck = truckById(state, driver.truckId)
  const trip = openTripOf(state, driver.id)
  const driverItems = state.drivers.map((d) => ({ label: d.name, value: d.id }))
  const [request, setRequest] = useState<DrawerRequest | null>(null)
  const open = (r: Omit<DrawerRequest, "id">) => setRequest({ ...r, id: Date.now() })

  const mySubmissions = state.submissions.filter((s) => s.driverId === driver.id)
  // Un rechazo que ya se reenvió no vuelve a pedir acción.
  const resent = new Set(mySubmissions.map((s) => s.resendOf).filter(Boolean))

  return (
    <main className="mx-auto max-w-md space-y-8 px-4 py-6">
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold">Hola, {driver.name}</h1>
          {truck && <TruckPlate plate={truck.licensePlate} color={truck.color} />}
        </div>
        {/* Solo del prototipo: en la versión real el chofer sale del login. */}
        <Select
          items={driverItems}
          value={driver.id}
          onValueChange={(v) => v && setCurrentDriverId(v)}
        >
          <SelectTrigger aria-label="Chofer del prototipo" className="gap-1.5">
            <UserIcon aria-hidden className="size-3.5 opacity-70" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end" alignItemWithTrigger={false}>
            <SelectGroup>
              {driverItems.map((d) => (
                <SelectItem key={d.value} value={d.value}>
                  {d.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      <section className="space-y-3">
        <h2 className="border-b pb-2 font-semibold">Viaje</h2>
        {!trip && <p className="text-sm text-muted-foreground">No tenés viajes asignados.</p>}
        {trip && (
          <>
            <div>
              <p className="text-lg font-medium">
                {trip.origin} → {trip.destination}
              </p>
              <p className="text-sm text-muted-foreground">
                {trip.status === "Assigned"
                  ? `Salida ${format(parseISO(trip.departureDate), "EEEE d 'de' MMMM", { locale: es })}`
                  : `En curso desde ${formatDateTime(trip.startedAt!)}`}
              </p>
            </div>
            {trip.status === "Assigned" ? (
              <Button className="h-14 w-full text-base" onClick={() => open({ kind: "TripStart" })}>
                <PlayIcon />
                Iniciar viaje (carga)
              </Button>
            ) : (
              <Button
                variant="outline"
                className="h-14 w-full text-base"
                onClick={() => open({ kind: "TripEnd" })}
              >
                <FlagIcon />
                Cerrar viaje (descarga)
              </Button>
            )}
          </>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="border-b pb-2 font-semibold">Comprobantes</h2>
        <Button
          variant={trip?.status === "InProgress" ? "default" : "outline"}
          className="h-14 w-full text-base"
          onClick={() => open({ kind: "Receipt" })}
        >
          <ReceiptIcon />
          Subir comprobante
        </Button>
      </section>

      <section className="space-y-3">
        <h2 className="border-b pb-2 font-semibold">Mis envíos</h2>
        {mySubmissions.length === 0 ? (
          <p className="text-sm text-muted-foreground">Todavía no mandaste nada.</p>
        ) : (
          <ul className="divide-y">
            {mySubmissions.map((s) => (
              <li key={s.id} className="space-y-1.5 py-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium">{KIND_LABELS[s.kind]}</p>
                  <StatusPill label={STATUS_LABELS[s.status]} tone={STATUS_TONE[s.status]} />
                </div>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {formatDateTime(s.createdAt)}
                  {s.note && ` · ${s.note}`}
                </p>
                {s.status === "Rejected" && (
                  <div className="space-y-2 rounded-md bg-danger-surface px-3 py-2 text-sm text-danger">
                    <p>{s.rejectionReason}</p>
                    {!resent.has(s.id) && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => open({ kind: s.kind, resendOf: s.id })}
                      >
                        <RotateCcwIcon />
                        Mandar de nuevo
                      </Button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <SubmissionDrawer
        driverId={driver.id}
        request={request}
        onClose={() => setRequest(null)}
      />
    </main>
  )
}
