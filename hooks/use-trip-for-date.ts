"use client"

import { useEffect, useState } from "react"
import { fetchWithAuth } from "@/lib/api"

export type TripForDate = { id: string; origin: string; destination: string }

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/*
  Viaje del camión que abarca una fecha (GET /api/trips/active?date=), para asociarle un
  egreso. Un gasto del 19 no va al viaje que sale el 21 ni a uno que llegó el 18: la regla
  vive en el back (TripService.GetActiveTripByTruckIdAsync). Se vuelve a pedir cuando cambia
  el camión o la fecha; mientras llega, o si no hay viaje ese día, devuelve null.
*/
export function useTripForDate(truckId: string | null | undefined, date: string | null | undefined): TripForDate | null {
  const key = truckId && truckId !== "none" && date && ISO_DATE.test(date) ? `${truckId}|${date}` : null
  const [result, setResult] = useState<{ key: string; trip: TripForDate | null } | null>(null)

  useEffect(() => {
    if (!key) return
    const [truck, day] = key.split("|")
    let cancelled = false // cambió el camión o la fecha antes de que llegue la respuesta
    fetchWithAuth(`/api/trips/active?truckId=${encodeURIComponent(truck)}&date=${day}`)
      .then(async (res) => {
        const trip: TripForDate | null = res.ok ? await res.json() : null
        if (!cancelled) setResult({ key, trip })
      })
      .catch(() => {
        if (!cancelled) setResult({ key, trip: null })
      })
    return () => {
      cancelled = true
    }
  }, [key])

  return result?.key === key ? result.trip : null
}
