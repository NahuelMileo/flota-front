"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { disablePush, enablePush, getPushState, type PushState } from "@/lib/push"

export function usePush() {
  const [state, setState] = useState<PushState>("loading")
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    getPushState().then(
      (s) => active && setState(s),
      () => active && setState("unsupported")
    )
    return () => {
      active = false
    }
  }, [])

  async function run(action: () => Promise<PushState>, error: string) {
    setBusy(true)
    try {
      const next = await action()
      setState(next)
      if (next === "blocked") toast.error("El navegador bloqueó los avisos", { description: "Permitilos en los ajustes del sitio." })
    } catch {
      toast.error(error, { description: "Intentá de nuevo en unos segundos." })
    } finally {
      setBusy(false)
    }
  }

  return {
    state,
    busy,
    enable: () => run(enablePush, "No se pudieron activar los avisos"),
    disable: () =>
      run(async () => {
        await disablePush()
        return "off"
      }, "No se pudieron desactivar los avisos"),
  }
}
