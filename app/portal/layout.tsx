"use client"

import { useEffect, useState } from "react"

/*
  Portal del chofer: fuera de (dashboard) a propósito. El chofer no usa el panel: sin sidebar,
  sin filtros de mes ni moneda, solo sus tres acciones. Pensado para el celular.

  También lo usa quien tiene el panel y además maneja (un administrador con camión asignado). El
  guard solo mira que haya sesión: quién maneja lo dice el back, y a quien no maneja la página lo
  devuelve al panel.
*/
export default function PortalLayout({ children }: { children: React.ReactNode }) {
  const [authorized, setAuthorized] = useState(false)

  useEffect(() => {
    if (!localStorage.getItem("isAuthenticated")) {
      window.location.href = "/login"
      return
    }
    // Igual que AuthGuard: localStorage solo existe en el navegador, se lee después de montar.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAuthorized(true)
  }, [])

  if (!authorized) return null
  return <div className="min-h-dvh bg-background">{children}</div>
}
