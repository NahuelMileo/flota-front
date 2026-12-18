"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { CameraIcon, CheckIcon, CopyIcon, InboxIcon, MessageSquareTextIcon, TruckIcon, UserPlusIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { FilterSelect } from "@/components/filter-select"
import { TruckPlate } from "@/components/truck-plate"
import { StatusPill } from "@/components/driver/photo"
import { ReviewSheet } from "@/components/driver/review-sheet"
import { copyText } from "@/lib/clipboard"
import { useRealtimeEvent } from "@/context/realtime-context"
import { fetchWithAuth, errorMessage } from "@/lib/api"
import { KIND_LABELS, STATUS_LABELS, STATUS_TONE, formatDateTime, submissionPhotoUrl } from "@/lib/driver"
import type { Driver, DriverSubmission } from "@/types/driver"
import type { Truck } from "@/types/truck"

/*
  Choferes: la bandeja de lo que mandan desde el portal (/portal) y la gestión de choferes.
  Reemplaza al prototipo de /bandeja con datos reales (el prototipo sigue en su ruta).
*/
export default function DriversPage() {
  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <Tabs defaultValue="inbox">
        <TabsList>
          <TabsTrigger value="inbox">Bandeja</TabsTrigger>
          <TabsTrigger value="drivers">Choferes</TabsTrigger>
        </TabsList>
        <TabsContent value="inbox" className="pt-4">
          <Inbox />
        </TabsContent>
        <TabsContent value="drivers" className="pt-4">
          <Drivers />
        </TabsContent>
      </Tabs>
    </div>
  )
}

const STATUS_FILTER = [
  { label: "Pendientes", value: "Pending" },
  { label: "Confirmados", value: "Confirmed" },
  { label: "Descartados", value: "Discarded" },
]

function Inbox() {
  const [status, setStatus] = useState<string | null>("Pending")
  const [truckId, setTruckId] = useState<string | null>(null)
  const [rows, setRows] = useState<DriverSubmission[] | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)

  const load = useCallback(async (silent = false) => {
    try {
      const res = await fetchWithAuth(`/api/driver-submissions${status ? `?status=${status}` : ""}`)
      if (!res.ok) throw new Error(await errorMessage(res, "Error al cargar la bandeja"))
      setRows(await res.json())
    } catch (err) {
      if (silent) return
      setRows([])
      toast.error(err instanceof Error ? err.message : "Error al cargar la bandeja")
    }
  }, [status])

  useEffect(() => {
    load()
  }, [load])
  useRealtimeEvent("DriverActivityChanged", () => load(true))

  const trucks = useMemo(() => {
    const seen = new Map<string, string>()
    for (const r of rows ?? []) seen.set(r.truckId, r.truckLicensePlate)
    return [...seen].map(([value, label]) => ({ value, label }))
  }, [rows])
  // Los comprobantes pendientes se cargan en Egresos; acá quedan los km de los viajes.
  const isPendingReceipt = (r: DriverSubmission) => r.kind === "Receipt" && r.status === "Pending"
  const pendingReceipts = (rows ?? []).filter(isPendingReceipt).length
  const visible = (rows ?? []).filter((r) => (!truckId || r.truckId === truckId) && !isPendingReceipt(r))
  const open = rows?.find((r) => r.id === openId) ?? null

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <FilterSelect label="Estado" value={status} onChange={setStatus} options={STATUS_FILTER} allLabel="Todos" />
        <FilterSelect label="Camión" icon={TruckIcon} value={truckId} onChange={setTruckId} allLabel="Todos" options={trucks} />
      </div>

      {pendingReceipts > 0 && (
        <p className="text-sm text-muted-foreground">
          {pendingReceipts === 1 ? "Hay 1 comprobante por cargar" : `Hay ${pendingReceipts} comprobantes por cargar`} en{" "}
          <Link href="/egresos" className="text-foreground underline underline-offset-4">
            Egresos
          </Link>
          .
        </p>
      )}

      {rows === null ? (
        <div className="space-y-2" aria-busy="true" aria-label="Cargando">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : visible.length === 0 ? (
        <p className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
          <InboxIcon aria-hidden className="size-4" />
          {status === "Pending"
            ? "No hay viajes para revisar. Los inicios y fines de viaje que manden los choferes aparecen acá."
            : "No hay envíos con este filtro."}
        </p>
      ) : (
        <ul className="divide-y border-y">
          {visible.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => setOpenId(s.id)}
                className="flex w-full items-center gap-3 px-1 py-3 text-left transition-colors hover:bg-muted/50"
              >
                <div className="flex w-[6.25rem] shrink-0 gap-1">
                  {s.photos.map((p) => (
                    // eslint-disable-next-line @next/next/no-img-element -- foto privada servida por la API
                    <img key={p.id} src={submissionPhotoUrl(s.id, p.id)} alt="" loading="lazy" className="size-12 rounded-md border object-cover" />
                  ))}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{KIND_LABELS[s.kind]}</span>
                    <TruckPlate plate={s.truckLicensePlate} color={s.truckColor} />
                  </div>
                  <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground tabular-nums">
                    <span>{s.driverName}</span>
                    <span>{formatDateTime(s.createdAtUtc)}</span>
                    {s.tripOrigin && (
                      <span className="truncate">
                        {s.tripOrigin} → {s.tripDestination}
                      </span>
                    )}
                    {s.kind === "Receipt" && (
                      <span className="inline-flex items-center gap-1">
                        <CameraIcon aria-hidden className="size-3" />
                        {s.photos.some((p) => p.kind === "Dashboard") ? "con tablero" : "sin tablero"}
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
                <StatusPill label={STATUS_LABELS[s.status]} tone={STATUS_TONE[s.status]} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <ReviewSheet submission={open} onClose={() => setOpenId(null)} onReviewed={load} />
    </section>
  )
}

function Drivers() {
  const [drivers, setDrivers] = useState<Driver[] | null>(null)
  const [trucks, setTrucks] = useState<Truck[]>([])
  const [forbidden, setForbidden] = useState(false)
  const [inviteTruckId, setInviteTruckId] = useState<string | null>(null)
  const [invite, setInvite] = useState<{ code: string; expiresAtUtc: string } | null>(null)
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    const [driversRes, trucksRes] = await Promise.all([fetchWithAuth("/api/drivers"), fetchWithAuth("/api/trucks")])
    if (driversRes.status === 403) {
      setForbidden(true)
      setDrivers([])
      return
    }
    setDrivers(driversRes.ok ? await driversRes.json() : [])
    setTrucks(trucksRes.ok ? await trucksRes.json() : [])
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial, el setState es después del fetch
    load()
  }, [load])

  const truckItems = trucks.map((t) => ({ label: t.licensePlate, value: t.id }))

  async function generateInvite() {
    if (!inviteTruckId) return
    const res = await fetchWithAuth("/api/drivers/invite", { method: "POST", body: JSON.stringify({ truckId: inviteTruckId }) })
    if (!res.ok) {
      toast.error(await errorMessage(res, "No se pudo generar el código"))
      return
    }
    setInvite(await res.json())
    setCopied(false)
  }

  async function assignTruck(driverId: string, truckId: string) {
    const res = await fetchWithAuth(`/api/drivers/${driverId}/truck`, { method: "PUT", body: JSON.stringify({ truckId }) })
    if (!res.ok) {
      toast.error(await errorMessage(res, "No se pudo cambiar el camión"))
      return
    }
    toast.success("Camión asignado")
    load()
  }

  if (forbidden) {
    return <p className="py-8 text-sm text-muted-foreground">Solo el dueño de la empresa gestiona los choferes.</p>
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="border-b pb-2 font-semibold">Invitar chofer</h2>
        <p className="text-sm text-muted-foreground">
          Elegí el camión que maneja y mandale el código. Se crea una cuenta, entra con el código y queda como chofer
          de ese camión: solo ve el portal del chofer, no el panel.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Select items={truckItems} value={inviteTruckId} onValueChange={(v) => setInviteTruckId(v)}>
            <SelectTrigger className="w-full sm:w-56" aria-label="Camión del chofer">
              <SelectValue placeholder="Seleccionar camión" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {truckItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <Button onClick={generateInvite} disabled={!inviteTruckId}>
            <UserPlusIcon />
            Generar código
          </Button>
        </div>
        {invite && (
          <div className="flex flex-wrap items-center gap-3">
            <code className="rounded-md border bg-muted px-3 py-1.5 font-mono text-lg tracking-widest">{invite.code}</code>
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                if (!(await copyText(invite.code))) {
                  toast.error("No se pudo copiar. Copialo a mano.")
                  return
                }
                setCopied(true)
              }}
            >
              {copied ? <CheckIcon /> : <CopyIcon />}
              {copied ? "Copiado" : "Copiar"}
            </Button>
            <span className="text-xs text-muted-foreground">Vale 24 horas y se usa una sola vez.</span>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="border-b pb-2 font-semibold">Choferes</h2>
        {drivers === null ? (
          <Skeleton className="h-12 w-full" />
        ) : drivers.length === 0 ? (
          <p className="text-sm text-muted-foreground">Todavía no hay choferes. Invitá uno con un código.</p>
        ) : (
          <ul className="divide-y">
            {drivers.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3">
                <div className="min-w-40 flex-1">
                  <p className="font-medium">{d.username}</p>
                  <p className="text-xs text-muted-foreground">{d.email}</p>
                </div>
                <Select items={truckItems} value={d.truckId} onValueChange={(v) => v && v !== d.truckId && assignTruck(d.id, v)}>
                  <SelectTrigger className="w-full sm:w-48" aria-label={`Camión de ${d.username}`}>
                    <SelectValue placeholder="Sin camión" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {truckItems.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
