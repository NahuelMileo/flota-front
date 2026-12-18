"use client"

import { useState } from "react"
import { AlertTriangleIcon, ChevronRightIcon } from "lucide-react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"
import {
  ReceivableFormFields,
  receivableSchema,
  toReceivableBody,
  type ReceivableFormValues,
} from "@/app/(dashboard)/cuentas-a-recibir/ReceivableFormFields"
import { SheetFormActions } from "@/components/sheet-form-actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { PhotoView } from "@/components/driver/photo"
import { TruckPlate } from "@/components/truck-plate"
import { useClients } from "@/hooks/use-clients"
import { useRetained } from "@/hooks/use-retained"
import { errorMessage, fetchWithAuth } from "@/lib/api"
import { formatDateTime, formatKm, kmLooksWrong, submissionPhotoUrl } from "@/lib/driver"
import { missingLabel, refreshPendingTrips, usePendingTrips } from "@/lib/pending-trips"
import type { TripToComplete } from "@/types/driver"

/** Aviso de Viajes: los que inició un chofer y todavía hay que completar. */
export function TripsToComplete({ onCompleted }: { onCompleted: () => void }) {
  const trips = usePendingTrips() ?? []
  const [openId, setOpenId] = useState<string | null>(null)
  const open = trips.find((t) => t.id === openId) ?? null
  const shown = useRetained(open)

  return (
    <>
      {trips.length > 0 && (
        <section className="border-y py-3">
          <h2 className="text-sm">
            <span className="font-semibold tabular-nums">{trips.length}</span>{" "}
            {trips.length === 1 ? "viaje por completar" : "viajes por completar"}
          </h2>
          <ul className="mt-1 divide-y">
            {trips.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(t.id)}
                  className="flex w-full cursor-pointer items-center gap-3 py-2.5 text-left text-sm"
                >
                  <TruckPlate plate={t.truckLicensePlate} color={t.truckColor} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {t.origin || t.destination
                        ? `${t.origin ?? "A definir"} → ${t.destination ?? "A definir"}`
                        : `${t.driverName} inició un viaje`}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {formatDateTime(t.startedAtUtc)} · {missingLabel(t)}
                    </span>
                  </span>
                  <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Sheet open={!!open} onOpenChange={(next) => !next && setOpenId(null)}>
        <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-4xl">
          {shown && (
            <CompleteTrip
              key={shown.id}
              trip={shown}
              onSaved={() => {
                setOpenId(null)
                refreshPendingTrips()
                onCompleted()
              }}
            />
          )}
        </SheetContent>
      </Sheet>
    </>
  )
}

type Charge = "now" | "later" | "none"

const CHARGE_OPTIONS: { value: Charge; label: string }[] = [
  { value: "now", label: "Cargar ahora" },
  { value: "later", label: "Después" },
  { value: "none", label: "No lleva" },
]

function CompleteTrip({ trip, onSaved }: { trip: TripToComplete; onSaved: () => void }) {
  const clients = useClients()
  const [origin, setOrigin] = useState(trip.origin ?? "")
  const [destination, setDestination] = useState(trip.destination ?? "")
  const [km, setKm] = useState(trip.reportedKm != null ? String(trip.reportedKm) : "")
  const [charge, setCharge] = useState<Charge>("now")
  const [busy, setBusy] = useState(false)
  const {
    register,
    handleSubmit,
    control,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ReceivableFormValues>({
    resolver: zodResolver(receivableSchema),
    defaultValues: {
      clientId: "",
      truckId: trip.truckId,
      dateUtc: trip.departureDate,
      currency: "BRL",
      tollAmount: 0,
      notes: "",
      advanceDueOn: "",
      balanceDueOn: "",
    },
  })

  const kmDigits = km.replace(/\D/g, "")
  const kmValue = trip.missingKm && kmDigits ? Number(kmDigits) : null

  async function save(receivable: ReceivableFormValues | null) {
    const noReceivable = trip.missingReceivable && charge === "none"
    const route = trip.missingRoute
      ? { origin: origin.trim() || null, destination: destination.trim() || null }
      : { origin: null, destination: null }
    if (!receivable && !noReceivable && kmValue == null && !route.origin && !route.destination) {
      toast.error("Completá al menos un dato")
      return
    }
    setBusy(true)
    try {
      const res = await fetchWithAuth(`/api/trips/${trip.id}/complete`, {
        method: "POST",
        body: JSON.stringify({
          ...route,
          initialKm: kmValue,
          receivable: receivable && toReceivableBody(receivable),
          noReceivable,
        }),
      })
      if (!res.ok) throw new Error(await errorMessage(res, "No se pudo guardar el viaje"))
      toast.success(receivable ? "Viaje y cuenta a recibir guardados" : "Viaje guardado")
      onSaved()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar el viaje")
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <SheetHeader className="pr-12">
        <SheetTitle>Completar viaje</SheetTitle>
        <SheetDescription>
          {trip.driverName} lo inició el {formatDateTime(trip.startedAtUtc)}
        </SheetDescription>
      </SheetHeader>

      <div className="grid gap-6 px-4 pb-4 md:grid-cols-2">
        <div className="min-w-0 space-y-4">
          {trip.photoId && (
            <PhotoView
              src={submissionPhotoUrl(trip.submissionId, trip.photoId)}
              label="Foto del tablero"
              className="h-56 w-full md:h-80"
            />
          )}
          <dl className="flex flex-wrap gap-x-6 gap-y-1.5 text-sm">
            <div className="flex items-center gap-1.5">
              <dt className="text-muted-foreground">Camión</dt>
              <dd>
                <TruckPlate plate={trip.truckLicensePlate} color={trip.truckColor} />
              </dd>
            </div>
            <div className="flex items-center gap-1.5">
              <dt className="text-muted-foreground">Último km del camión</dt>
              <dd className="font-medium tabular-nums">{formatKm(trip.truckCurrentKm)}</dd>
            </div>
          </dl>
          {trip.note && <blockquote className="border-l-2 pl-3 text-sm italic">“{trip.note}”</blockquote>}
        </div>

        <form
          className="min-w-0 space-y-5"
          onSubmit={
            trip.missingReceivable && charge === "now"
              ? handleSubmit(save)
              : (e) => {
                  e.preventDefault()
                  save(null)
                }
          }
        >
          {trip.missingKm && (
            <div className="space-y-2">
              <Label htmlFor="trip-km">Km iniciales, de la foto</Label>
              <Input
                id="trip-km"
                inputMode="numeric"
                value={km}
                onChange={(e) => setKm(e.target.value)}
                placeholder="Ej: 412350"
              />
              {kmLooksWrong(kmValue, trip.truckCurrentKm) && (
                <p className="flex items-start gap-1.5 text-xs text-warning">
                  <AlertTriangleIcon aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                  No cierra con la última lectura ({formatKm(trip.truckCurrentKm)}). Revisá que no falte un dígito.
                </p>
              )}
            </div>
          )}

          {trip.missingRoute && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="trip-origin">Origen</Label>
                <Input
                  id="trip-origin"
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  minLength={2}
                  maxLength={500}
                  placeholder="San Pablo"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="trip-destination">Destino</Label>
                <Input
                  id="trip-destination"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  minLength={2}
                  maxLength={500}
                  placeholder="Montevideo"
                />
              </div>
            </div>
          )}

          {trip.missingReceivable && (
            <div className="space-y-4">
              <div className="space-y-2">
                <p id="trip-charge" className="text-sm font-medium">
                  Cuenta a recibir
                </p>
                <div role="group" aria-labelledby="trip-charge" className="grid grid-cols-3 gap-1.5">
                  {CHARGE_OPTIONS.map((o) => (
                    <Button
                      key={o.value}
                      type="button"
                      size="sm"
                      variant={charge === o.value ? "secondary" : "outline"}
                      aria-pressed={charge === o.value}
                      onClick={() => setCharge(o.value)}
                    >
                      {o.label}
                    </Button>
                  ))}
                </div>
                {charge === "later" && (
                  <p className="text-xs text-muted-foreground">El viaje queda en la lista hasta que cargues el cobro.</p>
                )}
                {charge === "none" && (
                  <p className="text-xs text-muted-foreground">Por ejemplo, si vuelve vacío o la cuenta ya está cargada.</p>
                )}
              </div>
              {charge === "now" && (
                <ReceivableFormFields
                  control={control}
                  register={register}
                  setValue={setValue}
                  errors={errors}
                  clients={clients}
                  tollAmount={watch("tollAmount")}
                />
              )}
            </div>
          )}

          <SheetFormActions submitLabel="Guardar viaje" isSubmitting={busy} className="md:mx-0 md:px-0" />
        </form>
      </div>
    </>
  )
}
