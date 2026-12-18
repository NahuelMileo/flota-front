"use client"

import { createContext, useCallback, useContext, useEffect, useRef } from "react"
import * as signalR from "@microsoft/signalr"
import { apiUrl, fetchWithAuth } from "@/lib/api"

type Listener = () => void
type Subscribe = (event: string, listener: Listener) => () => void

const RealtimeContext = createContext<Subscribe>(() => () => {})

const EVENTS = ["MaintenanceAlertsChanged", "DueDatesChanged", "DriverActivityChanged"]
const RETRY_DELAYS = [1_000, 3_000, 10_000, 30_000]
// Volver después de este tiempo en segundo plano refresca todo: el celular congela la página y
// los avisos de ese rato se pierden, aunque la conexión figure abierta.
const STALE_AFTER_HIDDEN = 15_000

// Una sola conexión SignalR por sesión del dashboard. El hub (hubs/maintenance-alerts)
// solo avisa "algo cambió para tu tenant" con eventos sin payload y cada pantalla reacciona
// refetcheando su GET: los datos que se muestran siempre salen de REST, nunca del socket.
//
// Reintenta siempre, incluido el primer intento (withAutomaticReconnect no lo cubre y además se
// rinde a los 4). Al reconectar avisa a todos, porque los eventos del corte no se reenvían.
export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const listeners = useRef(new Map<string, Set<Listener>>())

  const subscribe = useCallback<Subscribe>((event, listener) => {
    const set = listeners.current.get(event) ?? new Set()
    listeners.current.set(event, set)
    set.add(listener)
    return () => {
      set.delete(listener)
    }
  }, [])

  useEffect(() => {
    const emit = (event: string) => listeners.current.get(event)?.forEach((l) => l())
    const emitAll = () => EVENTS.forEach(emit)

    const conn = new signalR.HubConnectionBuilder()
      .withUrl(apiUrl("/hubs/maintenance-alerts"), { withCredentials: true })
      .configureLogging(signalR.LogLevel.None)
      .build()
    EVENTS.forEach((event) => conn.on(event, () => emit(event)))

    let disposed = false
    let failures = 0
    let missedEvents = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let starting: Promise<void> | null = null

    async function attempt() {
      try {
        await conn.start()
        failures = 0
        if (missedEvents && !disposed) emitAll()
        missedEvents = false
      } catch (err) {
        if (disposed) return
        missedEvents = true
        // Sesión vencida: un pedido común la renueva (o manda al login) y el próximo intento entra.
        if (String(err).includes("401")) await fetchWithAuth("/api/users/me/currency").catch(() => {})
        schedule()
      }
    }

    function connect() {
      clearTimeout(timer)
      if (disposed || starting || conn.state !== signalR.HubConnectionState.Disconnected) return
      starting = attempt().finally(() => {
        starting = null
      })
    }

    function schedule() {
      clearTimeout(timer)
      if (disposed) return
      timer = setTimeout(connect, RETRY_DELAYS[Math.min(failures++, RETRY_DELAYS.length - 1)])
    }

    conn.onclose(() => {
      missedEvents = true
      schedule()
    })

    let hiddenAt = 0
    function onVisibility() {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now()
        return
      }
      connect()
      if (hiddenAt && Date.now() - hiddenAt > STALE_AFTER_HIDDEN) emitAll()
      hiddenAt = 0
    }
    document.addEventListener("visibilitychange", onVisibility)
    window.addEventListener("online", connect)
    connect()

    return () => {
      disposed = true
      clearTimeout(timer)
      document.removeEventListener("visibilitychange", onVisibility)
      window.removeEventListener("online", connect)
      // StrictMode (dev) monta cada efecto dos veces: cortar a mitad de la negociación tira
      // "stopped during negotiation", así que se cierra recién cuando el intento terminó.
      Promise.resolve(starting).finally(() => conn.stop())
    }
  }, [])

  return <RealtimeContext.Provider value={subscribe}>{children}</RealtimeContext.Provider>
}

/** Ejecuta `handler` cada vez que el hub emite `event`. El handler puede cambiar de identidad. */
export function useRealtimeEvent(event: string, handler: () => void) {
  const subscribe = useContext(RealtimeContext)
  const handlerRef = useRef(handler)

  useEffect(() => {
    handlerRef.current = handler
  })

  useEffect(() => subscribe(event, () => handlerRef.current()), [subscribe, event])
}
