"use client"

import { createPendingStore } from "@/lib/pending-store"
import type { TripToComplete } from "@/types/driver"

/** Viajes que inició un chofer y a los que les faltan los km, la ruta o el cobro. */
const store = createPendingStore<TripToComplete>("/api/trips/to-complete")

export const refreshPendingTrips = store.refresh
export const usePendingTrips = store.usePending

export function missingLabel(trip: TripToComplete): string {
  const missing = [
    trip.missingKm && "los km",
    trip.missingRoute && "la ruta",
    trip.missingReceivable && "el cobro",
  ].filter((m): m is string => !!m)
  const last = missing.pop()
  return missing.length > 0 ? `Faltan ${missing.join(", ")} y ${last}` : `${last === "los km" ? "Faltan" : "Falta"} ${last}`
}
