"use client"

import { useEffect, useSyncExternalStore } from "react"
import { fetchWithAuth } from "@/lib/api"
import type { MyAccess } from "@/types/team"

/** Qué puede usar quien entró. Sale del back y no de localStorage: un administrador lo puede cambiar. */
let access: MyAccess | null = null
const listeners = new Set<() => void>()

export async function refreshMyAccess(): Promise<void> {
  try {
    const res = await fetchWithAuth("/api/users/me/access")
    if (!res.ok) return
    access = await res.json()
    listeners.forEach((l) => l())
  } catch {
    // Solo decide si se muestra un acceso en el menú.
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** null mientras no se cargó. */
export function useMyAccess(): MyAccess | null {
  const value = useSyncExternalStore(subscribe, () => access, () => null)
  useEffect(() => {
    refreshMyAccess()
  }, [])
  return value
}
