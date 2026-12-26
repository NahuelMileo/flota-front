"use client"

import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { errorMessage, fetchWithAuth } from "@/lib/api"
import type { ClientPaymentTerm } from "@/types/client"

/** Formas de cobro de un cliente, la por defecto primero. `null` mientras cargan. */
export function usePaymentTerms(clientId: string | null | undefined) {
  const [loaded, setLoaded] = useState<{ clientId: string; terms: ClientPaymentTerm[] } | null>(null)

  const load = useCallback(async (id: string, isCurrent: () => boolean = () => true) => {
    try {
      const res = await fetchWithAuth(`/api/clients/${id}/payment-terms`)
      if (!res.ok) throw new Error(await errorMessage(res, "Error al cargar las formas de cobro"))
      const terms: ClientPaymentTerm[] = await res.json()
      if (isCurrent()) setLoaded({ clientId: id, terms })
    } catch {
      if (!isCurrent()) return
      toast.error("Error al cargar las formas de cobro")
      setLoaded({ clientId: id, terms: [] })
    }
  }, [])

  useEffect(() => {
    if (!clientId) return
    let current = true
    load(clientId, () => current)
    return () => {
      current = false
    }
  }, [clientId, load])

  return {
    terms: clientId && loaded?.clientId === clientId ? loaded.terms : null,
    reload: useCallback(async () => {
      if (clientId) await load(clientId)
    }, [clientId, load]),
  }
}
