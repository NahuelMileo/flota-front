"use client"

import { useMemo, useState } from "react"
import { CameraIcon, InboxIcon, MessageSquareTextIcon, PlusIcon, TruckIcon } from "lucide-react"
import { parseISO, format } from "date-fns"
import { es } from "date-fns/locale"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { FilterSelect } from "@/components/filter-select"
import { TruckPlate } from "@/components/truck-plate"
import { StatusPill } from "@/components/driver-prototype/photo"
import { ReviewSheet } from "@/components/driver-prototype/review-sheet"
import { AssignTripForm } from "@/components/driver-prototype/assign-trip-form"
import { PrototypeBar } from "@/components/driver-prototype/prototype-bar"
import {
  KIND_LABELS,
  STATUS_LABELS,
  STATUS_TONE,
  TRIP_STATUS_LABELS,
  TRIP_STATUS_TONE,
  cancelTrip,
  driverById,
  formatDateTime,
  formatKm,
  truckById,
  useProtoState,
} from "@/lib/driver-prototype-store"
import type { ProtoState, ProtoSubmissionStatus } from "@/types/driver-prototype"

/*
  Bandeja (PROTOTIPO): pendientes que mandan los choferes, asignación de viajes y lo que
  quedó registrado al confirmar. Los datos son de prueba (lib/driver-prototype-store.ts).
*/
export default function InboxPage() {
  const state = useProtoState()
  const pendingCount = state.submissions.filter((s) => s.status === "Pending").length

  return (
    <div className="flex flex-col gap-4 p-6">
      <PrototypeBar />
      <Tabs defaultValue="inbox">
        <TabsList>
          <TabsTrigger value="inbox">
            Bandeja
            {pendingCount > 0 && (
              <span className="ml-1.5 rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular-nums">
                {pendingCount}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="trips">Viajes</TabsTrigger>
          <TabsTrigger value="registered">Registrado</TabsTrigger>
        </TabsList>
        <TabsContent value="inbox" className="pt-4">
          <Inbox state={state} />
        </TabsContent>
        <TabsContent value="trips" className="pt-4">
          <Trips state={state} />
        </TabsContent>
        <TabsContent value="registered" className="pt-4">
          <Registered state={state} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

const STATUS_FILTER = [
  { label: "Pendientes", value: "Pending" },
  { label: "Confirmados", value: "Confirmed" },
  { label: "Rechazados", value: "Rejected" },
]

function Inbox({ state }: { state: ProtoState }) {
  const [status, setStatus] = useState<string | null>("Pending")
  const [truckId, setTruckId] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)

  const rows = useMemo(
    () =>
      state.submissions.filter(
        (s) => (!status || s.status === status) && (!truckId || s.truckId === truckId)
      ),
    [state.submissions, status, truckId]
  )
  const open = state.submissions.find((s) => s.id === openId) ?? null

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <FilterSelect label="Estado" value={status} onChange={setStatus} options={STATUS_FILTER} allLabel="Todos" />
        <FilterSelect
          label="Camión"
          icon={TruckIcon}
          value={truckId}
          onChange={setTruckId}
          allLabel="Todos"
          options={state.trucks.map((t) => ({ label: t.licensePlate, value: t.id }))}
        />
      </div>

      {rows.length === 0 ? (
        <p className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
          <InboxIcon aria-hidden className="size-4" />
          {status === "Pending"
            ? "No hay nada para revisar. Lo que manden los choferes aparece acá."
            : "No hay envíos con este filtro."}
        </p>
      ) : (
        <ul className="divide-y border-y">
          {rows.map((s) => {
            const truck = truckById(state, s.truckId)
            const driver = driverById(state, s.driverId)
            const photos = [s.receiptPhoto, s.dashboardPhoto].filter(Boolean) as string[]
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(s.id)}
                  className="flex w-full items-center gap-3 px-1 py-3 text-left transition-colors hover:bg-muted/50"
                >
                  <div className="flex w-[6.25rem] shrink-0 gap-1">
                    {photos.map((p, i) => (
                      // eslint-disable-next-line @next/next/no-img-element -- data URL local
                      <img key={i} src={p} alt="" className="size-12 rounded-md border object-cover" />
                    ))}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">{KIND_LABELS[s.kind]}</span>
                      {truck && <TruckPlate plate={truck.licensePlate} color={truck.color} />}
                      {s.resendOf && <span className="text-xs text-muted-foreground">reenvío</span>}
                    </div>
                    <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground tabular-nums">
                      <span>{driver?.name}</span>
                      <span>{formatDateTime(s.createdAt)}</span>
                      {s.kind === "Receipt" && (
                        <span className="inline-flex items-center gap-1">
                          <CameraIcon aria-hidden className="size-3" />
                          {s.dashboardPhoto ? "con tablero" : "sin tablero"}
                        </span>
                      )}
                      {s.note && (
                        <span className="inline-flex min-w-0 items-center gap-1">
                          <MessageSquareTextIcon aria-hidden className="size-3 shrink-0" />
                          <span className="truncate">{s.note}</span>
                        </span>
                      )}
                    </p>
                  </div>
                  <StatusPill label={STATUS_LABELS[s.status as ProtoSubmissionStatus]} tone={STATUS_TONE[s.status]} />
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <ReviewSheet state={state} submission={open} onClose={() => setOpenId(null)} />
    </section>
  )
}

function Trips({ state }: { state: ProtoState }) {
  const [assigning, setAssigning] = useState(false)
  const [formKey, setFormKey] = useState(0)

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2 border-b pb-2">
        <h2 className="font-semibold">Viajes</h2>
        <Button
          size="sm"
          onClick={() => {
            setFormKey((k) => k + 1)
            setAssigning(true)
          }}
        >
          <PlusIcon />
          Asignar viaje
        </Button>
      </div>

      {state.trips.length === 0 ? (
        <p className="py-8 text-sm text-muted-foreground">
          No hay viajes. Asigná uno a un chofer y aparece en su app para iniciarlo.
        </p>
      ) : (
        <ul className="divide-y">
          {state.trips.map((t) => {
            const truck = truckById(state, t.truckId)
            const driver = driverById(state, t.driverId)
            const traveled = t.initialKm != null && t.finalKm != null ? t.finalKm - t.initialKm : null
            return (
              <li key={t.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3">
                <div className="min-w-48 flex-1 space-y-1">
                  <p className="font-medium">
                    {t.origin} → {t.destination}
                  </p>
                  <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {truck && <TruckPlate plate={truck.licensePlate} color={truck.color} />}
                    {driver?.name} · salida {format(parseISO(t.departureDate), "d MMM", { locale: es })}
                  </p>
                </div>
                <dl className="flex gap-x-6 text-sm tabular-nums">
                  <div>
                    <dt className="text-xs text-muted-foreground">Carga</dt>
                    <dd>{t.initialKm != null ? formatKm(t.initialKm) : t.status === "Assigned" ? "—" : "a confirmar"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Descarga</dt>
                    <dd>{t.finalKm != null ? formatKm(t.finalKm) : t.status === "Finished" ? "a confirmar" : "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Recorrido</dt>
                    <dd className="font-medium">{traveled != null ? formatKm(traveled) : "—"}</dd>
                  </div>
                </dl>
                <div className="flex items-center gap-2">
                  <StatusPill label={TRIP_STATUS_LABELS[t.status]} tone={TRIP_STATUS_TONE[t.status]} />
                  {t.status === "Assigned" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        try {
                          cancelTrip(t.id)
                          toast.success("Viaje cancelado")
                        } catch (err) {
                          toast.error(err instanceof Error ? err.message : "No se pudo cancelar")
                        }
                      }}
                    >
                      Cancelar
                    </Button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <Sheet open={assigning} onOpenChange={setAssigning}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Asignar viaje</SheetTitle>
            <SheetDescription>El chofer lo ve en su app y lo inicia cuando carga.</SheetDescription>
          </SheetHeader>
          <AssignTripForm key={formKey} state={state} onDone={() => setAssigning(false)} />
        </SheetContent>
      </Sheet>
    </section>
  )
}

function Registered({ state }: { state: ProtoState }) {
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="border-b pb-2 font-semibold">Egresos creados desde la bandeja</h2>
        {state.expenses.length === 0 ? (
          <p className="text-sm text-muted-foreground">Todavía no confirmaste ningún comprobante.</p>
        ) : (
          <ul className="divide-y">
            {state.expenses.map((e) => {
              const truck = truckById(state, e.truckId)
              const category = state.categories.find((c) => c.id === e.categoryId)
              return (
                <li key={e.id} className="flex flex-wrap items-center gap-x-6 gap-y-1 py-2.5 text-sm">
                  <span className="w-24 text-muted-foreground tabular-nums">
                    {format(parseISO(e.date), "dd/MM/yyyy")}
                  </span>
                  {truck && <TruckPlate plate={truck.licensePlate} color={truck.color} />}
                  <span className="flex-1">
                    {category?.name}
                    {e.name && <span className="text-muted-foreground"> · {e.name}</span>}
                  </span>
                  {e.liters != null && <span className="tabular-nums">{e.liters} L</span>}
                  <span className="font-medium tabular-nums">
                    {e.currency} {e.value.toLocaleString("es-UY", { minimumFractionDigits: 2 })}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="border-b pb-2 font-semibold">Lecturas de km</h2>
        {state.odometerReadings.length === 0 ? (
          <p className="text-sm text-muted-foreground">Todavía no confirmaste ninguna foto del tablero.</p>
        ) : (
          <ul className="divide-y">
            {state.odometerReadings.map((r) => {
              const truck = truckById(state, r.truckId)
              const source =
                r.source === "TripStart" ? "Carga" : r.source === "TripEnd" ? "Descarga" : "Comprobante"
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-x-6 gap-y-1 py-2.5 text-sm">
                  <span className="w-24 text-muted-foreground tabular-nums">{formatDateTime(r.readAt)}</span>
                  {truck && <TruckPlate plate={truck.licensePlate} color={truck.color} />}
                  <span className="flex-1">{source}</span>
                  <span className="font-medium tabular-nums">{formatKm(r.km)}</span>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="border-b pb-2 font-semibold">Camiones</h2>
        <ul className="divide-y">
          {state.trucks.map((t) => {
            const driver = state.drivers.find((d) => d.truckId === t.id)
            return (
              <li key={t.id} className="flex items-center gap-x-6 py-2.5 text-sm">
                <TruckPlate plate={t.licensePlate} color={t.color} />
                <span className="flex-1 text-muted-foreground">{driver?.name}</span>
                <span className="tabular-nums">
                  <span className="text-muted-foreground">Última lectura </span>
                  <span className="font-medium">{formatKm(t.lastKm)}</span>
                </span>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
