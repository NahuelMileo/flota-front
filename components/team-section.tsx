"use client"

import { useCallback, useEffect, useState } from "react"
import { PencilIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { useRetained } from "@/hooks/use-retained"
import { errorMessage, fetchWithAuth } from "@/lib/api"
import { refreshMyAccess } from "@/lib/my-access"
import type { TeamAccess, TeamMember } from "@/types/team"
import type { Truck } from "@/types/truck"

const ACCESS: Record<TeamAccess, { label: string; description: string }> = {
  Admin: { label: "Administrador", description: "Usa todo el panel, invita gente y cambia los roles." },
  Office: { label: "Sin rol", description: "Hoy usa el panel sin cambiar el equipo. Elegí si es administrador o chofer." },
  DriverOnly: { label: "Chofer", description: "Solo ve el portal del chofer: ni montos ni otros camiones." },
}

const ACCESS_ITEMS = (["Admin", "DriverOnly"] as const).map((value) => ({ value, label: ACCESS[value].label }))

const NO_TRUCK = "none"

/** Quiénes están en la empresa, qué acceso tienen y qué camión manejan. Solo administradores. */
export function TeamSection() {
  const [members, setMembers] = useState<TeamMember[] | null>(null)
  const [trucks, setTrucks] = useState<Truck[]>([])
  const [problem, setProblem] = useState<"forbidden" | "error" | null>(null)
  const [editing, setEditing] = useState<TeamMember | null>(null)
  const shown = useRetained(editing)

  const load = useCallback(async () => {
    try {
      const [teamRes, trucksRes] = await Promise.all([fetchWithAuth("/api/team"), fetchWithAuth("/api/trucks")])
      if (teamRes.status === 403) {
        setProblem("forbidden")
        return
      }
      if (!teamRes.ok || !trucksRes.ok) throw new Error()
      setTrucks(await trucksRes.json())
      setMembers(await teamRes.json())
      setProblem(null)
    } catch {
      setProblem("error")
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return (
    <section className="flex flex-col gap-3">
      <h2 className="border-b pb-2 font-semibold">Participantes</h2>
      {problem === "forbidden" ? (
        <p className="text-sm text-muted-foreground">Solo un administrador ve y cambia el equipo.</p>
      ) : problem === "error" ? (
        <div className="space-y-3 text-sm">
          <p className="text-muted-foreground">No se pudo cargar el equipo.</p>
          <Button size="sm" variant="outline" onClick={load}>
            Reintentar
          </Button>
        </div>
      ) : members === null ? (
        <div className="space-y-2" aria-busy="true" aria-label="Cargando">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : (
        <ul className="divide-y">
          {members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {m.username}
                  {m.isMe && <span className="font-normal text-muted-foreground"> (vos)</span>}
                </p>
                <p className="truncate text-xs text-muted-foreground">{m.email}</p>
              </div>
              <div className="shrink-0 text-right text-sm">
                <p>{ACCESS[m.access].label}</p>
                {m.truckLicensePlate ? (
                  <p className="text-xs text-muted-foreground">Maneja {m.truckLicensePlate}</p>
                ) : (
                  m.access === "DriverOnly" && <p className="text-xs text-warning">Sin camión</p>
                )}
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground"
                aria-label={`Cambiar el rol de ${m.username}`}
                onClick={() => setEditing(m)}
              >
                <PencilIcon className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={!!editing} onOpenChange={(next) => !next && setEditing(null)}>
        <DialogContent>
          {shown && (
            <EditMember
              key={shown.id}
              member={shown}
              trucks={trucks}
              onClose={() => setEditing(null)}
              onSaved={(saved) => {
                setMembers((prev) => prev?.map((m) => (m.id === saved.id ? saved : m)) ?? null)
                setEditing(null)
                if (saved.isMe) refreshMyAccess()
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}

function EditMember({
  member,
  trucks,
  onClose,
  onSaved,
}: {
  member: TeamMember
  trucks: Truck[]
  onClose: () => void
  onSaved: (saved: TeamMember) => void
}) {
  const [access, setAccess] = useState<TeamAccess>(member.access)
  const [truckId, setTruckId] = useState<string | null>(member.truckId)
  const [missingTruck, setMissingTruck] = useState(false)
  const [missingAccess, setMissingAccess] = useState(false)
  const [busy, setBusy] = useState(false)
  const driverOnly = access === "DriverOnly"
  const truckItems = [
    ...(driverOnly ? [] : [{ value: NO_TRUCK, label: "No maneja" }]),
    ...trucks.map((t) => ({ value: t.id, label: t.licensePlate })),
  ]

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (access === "Office") {
      setMissingAccess(true)
      return
    }
    if (driverOnly && !truckId) {
      setMissingTruck(true)
      return
    }
    setBusy(true)
    try {
      const res = await fetchWithAuth(`/api/team/${member.id}`, { method: "PUT", body: JSON.stringify({ access, truckId }) })
      if (!res.ok) {
        toast.error(await errorMessage(res, "No se pudo guardar el rol"))
        return
      }
      toast.success("Rol guardado")
      onSaved(await res.json())
    } catch {
      toast.error("No se pudo guardar el rol")
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="space-y-5">
      <DialogHeader>
        <DialogTitle>{member.username}</DialogTitle>
        <DialogDescription>{member.email}</DialogDescription>
      </DialogHeader>

      <div className="space-y-2">
        <Label htmlFor="member-access">Rol</Label>
        <Select
          items={ACCESS_ITEMS}
          value={access === "Office" ? null : access}
          disabled={member.isMe}
          onValueChange={(v) => {
            if (!v) return
            setAccess(v as TeamAccess)
            setMissingAccess(false)
          }}
        >
          <SelectTrigger id="member-access" className="w-full" aria-invalid={missingAccess || undefined}>
            <SelectValue placeholder="Elegir rol" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {ACCESS_ITEMS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <p className={missingAccess ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
          {member.isMe ? "Tu propio rol lo tiene que cambiar otro administrador." : ACCESS[access].description}
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="member-truck">Camión que maneja</Label>
        <Select
          items={truckItems}
          value={truckId ?? (driverOnly ? null : NO_TRUCK)}
          onValueChange={(v) => {
            setTruckId(v === NO_TRUCK ? null : v)
            setMissingTruck(false)
          }}
        >
          <SelectTrigger id="member-truck" className="w-full" aria-invalid={missingTruck || undefined}>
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
        {missingTruck ? (
          <p className="text-xs text-destructive">Elegí el camión que maneja</p>
        ) : (
          !driverOnly && (
            <p className="text-xs text-muted-foreground">
              Con un camión, además del panel usa el portal del chofer: inicia viajes y sube comprobantes.
            </p>
          )
        )}
      </div>

      {access !== member.access && (
        <p className="text-sm text-warning">
          Va a tener que volver a iniciar sesión. Si tiene la app abierta, puede seguir con el acceso anterior hasta una
          hora.
        </p>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? "Guardando..." : "Guardar"}
        </Button>
      </DialogFooter>
    </form>
  )
}
