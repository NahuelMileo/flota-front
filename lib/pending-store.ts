"use client"

import { useEffect, useSyncExternalStore } from "react"
import { fetchWithAuth } from "@/lib/api"
import { useRealtimeEvent } from "@/context/realtime-context"

/**
 * Lista de pendientes que mandaron los choferes, compartida por todos los lugares que la muestran
 * (aviso de la pantalla, menú, barra del celular, campanita): al resolver uno, baja en todos a la
 * vez. Se actualiza en vivo cuando un chofer manda algo y al volver a la pestaña.
 */
export function createPendingStore<T extends { id: string }>(path: string, prepare: (items: T[]) => T[] = (i) => i) {
  let items: T[] | null = null
  let inFlight: Promise<void> | null = null
  let again = false
  const listeners = new Set<() => void>()

  function set(next: T[]) {
    items = next
    listeners.forEach((l) => l())
  }

  async function load() {
    try {
      const res = await fetchWithAuth(path)
      if (res.ok) set(prepare(await res.json()))
    } catch {
      // Es un aviso: si falla se queda con lo último que había.
    } finally {
      inFlight = null
    }
    if (again) {
      again = false
      await refresh()
    }
  }

  function refresh(): Promise<void> {
    // Si llega un aviso con un pedido en curso, esa respuesta puede no traerlo: se pide de nuevo.
    if (inFlight) again = true
    inFlight ??= load()
    return inFlight
  }

  function remove(id: string) {
    if (items) set(items.filter((i) => i.id !== id))
  }

  function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }

  /** null mientras no se cargó. */
  function usePending(): T[] | null {
    const value = useSyncExternalStore(subscribe, () => items, () => null)
    useRealtimeEvent("DriverActivityChanged", refresh)
    useEffect(() => {
      if (!inFlight) refresh()
      window.addEventListener("focus", refresh)
      return () => window.removeEventListener("focus", refresh)
    }, [])
    return value
  }

  return { refresh, remove, usePending }
}
