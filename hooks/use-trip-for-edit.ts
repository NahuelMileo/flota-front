"use client"

import { useEffect, useState } from "react"
import { fetchWithAuth } from "@/lib/api"
import { useTripForDate, type TripForDate } from "@/hooks/use-trip-for-date"

type Saved = { tripId?: string | null; truckId: string | null; date: string }

/*
  Viaje de un ingreso, egreso, mantenimiento o cuenta a recibir que se está editando. Mientras no cambien el camión
  ni la fecha, conserva el que ya tenía (o ninguno): corregir un monto no puede moverlo de
  viaje. Si cambian, pasa al viaje de ese camión en esa fecha, igual que en un alta.

  `keepOnDateChange`: para los cobros de una cuenta a recibir. Su viaje es el de la cuenta y
  la fecha es solo la del cobro, que suele ser posterior al viaje.
*/
export function useTripForEdit(
  saved: Saved,
  truckId: string | null | undefined,
  date: string | null | undefined,
  { keepOnDateChange = false }: { keepOnDateChange?: boolean } = {},
): { tripId: string | null; trip: TripForDate | null } {
  const truck = truckId && truckId !== "none" ? truckId : null
  const keep = truck === (saved.truckId ?? null) && (keepOnDateChange || date === saved.date)

  const savedTripId = saved.tripId ?? null
  const [savedTrip, setSavedTrip] = useState<TripForDate | null>(null)
  const tripForDate = useTripForDate(keep ? null : truck, date)

  // Solo para mostrar origen y destino: si falla, el viaje se conserva igual por su id.
  useEffect(() => {
    if (!savedTripId) return
    let cancelled = false
    fetchWithAuth(`/api/trips/${savedTripId}`)
      .then(async (res) => {
        const trip: TripForDate | null = res.ok ? await res.json() : null
        if (!cancelled) setSavedTrip(trip)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [savedTripId])

  if (keep) return { tripId: savedTripId, trip: savedTrip?.id === savedTripId ? savedTrip : null }
  return { tripId: tripForDate?.id ?? null, trip: tripForDate }
}
