"use client"

import { useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { usePendingSubmissions } from "@/lib/pending-receipts"
import type { DriverSubmission } from "@/types/driver"

const ACTIVITY: Record<DriverSubmission["kind"], { text: string; href: string }> = {
  TripStart: { text: "inició un viaje", href: "/trips" },
  TripEnd: { text: "terminó el viaje", href: "/choferes" },
  Receipt: { text: "mandó un comprobante", href: "/egresos" },
}

/** Cartel cuando un chofer manda algo con la app abierta. Lo que ya estaba al entrar no avisa. */
export function DriverActivityToasts() {
  const router = useRouter()
  const submissions = usePendingSubmissions()
  const latest = useRef<string | null>(null)

  useEffect(() => {
    if (!submissions) return
    const since = latest.current
    // Van ordenados por fecha. Se compara por fecha y no por id: algo devuelto a pendientes no es nuevo.
    const newest = submissions.at(-1)?.createdAtUtc ?? ""
    if (since === null || newest > since) latest.current = newest
    if (since === null) return
    // Lo que mandó uno mismo desde el portal no se avisa.
    const me = localStorage.getItem("userId")
    const fresh = submissions.filter((s) => s.createdAtUtc > since && s.userId !== me)
    if (fresh.length === 0) return

    const last = fresh[fresh.length - 1]
    const { text, href } = ACTIVITY[last.kind]
    toast.info(fresh.length === 1 ? `${last.driverName} ${text}` : `${fresh.length} envíos nuevos de los choferes`, {
      description: fresh.length === 1 ? `Camión ${last.truckLicensePlate}` : undefined,
      duration: 8000,
      action: { label: "Ver", onClick: () => router.push(href) },
    })
  }, [submissions, router])

  return null
}
