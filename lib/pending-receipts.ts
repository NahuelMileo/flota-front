"use client"

import { useEffect, useSyncExternalStore } from "react"
import { fetchWithAuth } from "@/lib/api"
import type { DriverSubmission } from "@/types/driver"

/*
  Comprobantes de choferes sin cargar. Un solo estado para los tres lugares que lo muestran (el
  aviso de Egresos, el menú y la barra del celular): al guardar uno, baja en todos a la vez.
*/
let receipts: DriverSubmission[] | null = null
let inFlight: Promise<void> | null = null
const listeners = new Set<() => void>()

function set(next: DriverSubmission[]) {
  receipts = next
  listeners.forEach((l) => l())
}

async function load() {
  try {
    const res = await fetchWithAuth("/api/driver-submissions?status=Pending")
    if (!res.ok) return
    const all: DriverSubmission[] = await res.json()
    // Del más viejo al más nuevo: es el orden en que se cargan.
    set(all.filter((s) => s.kind === "Receipt").sort((a, b) => a.createdAtUtc.localeCompare(b.createdAtUtc)))
  } catch {
    // Es un aviso: si falla se queda con lo último que había.
  } finally {
    inFlight = null
  }
}

export function refreshPendingReceipts(): Promise<void> {
  inFlight ??= load()
  return inFlight
}

export function removePendingReceipt(id: string) {
  if (receipts) set(receipts.filter((r) => r.id !== id))
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** null mientras no se cargó. */
export function usePendingReceipts(): DriverSubmission[] | null {
  const value = useSyncExternalStore(subscribe, () => receipts, () => null)
  useEffect(() => {
    refreshPendingReceipts()
    window.addEventListener("focus", refreshPendingReceipts)
    return () => window.removeEventListener("focus", refreshPendingReceipts)
  }, [])
  return value
}
