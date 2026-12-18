"use client"

import { useEffect, useState } from "react"

/*
  Portal del chofer: fuera de (dashboard) a propósito. El chofer no usa el panel: sin sidebar,
  sin filtros de mes ni moneda, solo sus tres acciones. Pensado para el celular.

  El guard es de comodidad (el back responde 403 a un no-chofer en /api/driver): sin sesión va
  al login, y alguien de oficina vuelve al panel.
*/
export default function PortalLayout({ children }: { children: React.ReactNode }) {
  const [authorized, setAuthorized] = useState(false)

  useEffect(() => {
    if (!localStorage.getItem("isAuthenticated")) {
      window.location.href = "/login"
      return
    }
    if (localStorage.getItem("role") !== "Driver") {
      window.location.href = "/dashboard"
      return
    }
    // Igual que AuthGuard: localStorage solo existe en el navegador, se lee después de montar.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAuthorized(true)
  }, [])

  if (!authorized) return null
  return <div className="min-h-dvh bg-background">{children}</div>
}
