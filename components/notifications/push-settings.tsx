"use client"

import { useEffect } from "react"
import Link from "next/link"
import { BellRingIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { usePush } from "@/hooks/use-push"
import { syncPush } from "@/lib/push"

/** Renueva la suscripción al entrar al panel. No dibuja nada. */
export function PushSync() {
  useEffect(() => {
    syncPush().catch(() => {})
  }, [])
  return null
}

/** Configuración → Avisos. */
export function PushSettingsSection() {
  const { state, busy, enable, disable } = usePush()

  return (
    <section className="flex flex-col gap-3">
      <h2 className="flex items-center gap-2 border-b pb-2 font-semibold">
        <BellRingIcon className="size-4 text-muted-foreground" />
        Avisos en este equipo
      </h2>
      <p className="text-sm text-muted-foreground">
        Te avisa aunque tengas Kilometría cerrada cuando un chofer inicia o termina un viaje, o manda un comprobante. Se activa en
        cada celular o PC por separado.
      </p>

      {state === "loading" && <Skeleton className="h-9 w-36" />}
      {state === "off" && (
        <Button className="w-full sm:w-fit" disabled={busy} onClick={enable}>
          {busy ? "Activando..." : "Activar avisos"}
        </Button>
      )}
      {state === "on" && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm font-medium">Activados en este equipo</p>
          <Button variant="outline" size="sm" disabled={busy} onClick={disable}>
            Desactivar
          </Button>
        </div>
      )}
      {state === "install" && (
        <div className="space-y-2 text-sm">
          <p className="font-medium">En iPhone primero hay que instalar la app:</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>Abrí esta página en Safari y tocá Compartir.</li>
            <li>Elegí &quot;Agregar a inicio&quot;.</li>
            <li>Abrí Kilometría desde el ícono nuevo e iniciá sesión.</li>
            <li>Volvé a Configuración → Avisos y tocá &quot;Activar avisos&quot;.</li>
          </ol>
        </div>
      )}
      {state === "blocked" && (
        <p className="text-sm">
          El navegador tiene bloqueados los avisos de Kilometría. Permitilos en los ajustes del sitio y volvé a abrir esta página.
        </p>
      )}
      {state === "unsupported" && <p className="text-sm">Este navegador no puede recibir avisos. Probá con Chrome actualizado.</p>}
      {state === "disabled" && <p className="text-sm">Los avisos todavía no están configurados en el servidor.</p>}
    </section>
  )
}

/** Línea en la campanita mientras no estén activados en este equipo. */
export function PushPrompt({ onNavigate }: { onNavigate: () => void }) {
  const { state, busy, enable } = usePush()
  if (state !== "off" && state !== "install") return null
  return (
    <div className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
      <span className="min-w-0 flex-1">Recibí los avisos de los choferes con la app cerrada</span>
      {state === "off" ? (
        <Button size="sm" variant="outline" disabled={busy} onClick={enable}>
          Activar
        </Button>
      ) : (
        <Button
          size="sm"
          variant="outline"
          nativeButton={false}
          render={<Link href="/configuracion?seccion=avisos" onClick={onNavigate} />}
        >
          Cómo activar
        </Button>
      )}
    </div>
  )
}
