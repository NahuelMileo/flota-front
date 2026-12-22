"use client"
import { useEffect, useState } from "react"
import { useTheme } from "next-themes"
import { LayoutDashboardIcon, MapPin, MenuIcon, TruckIcon } from "lucide-react"
import { Sidebar, SidebarContent, SidebarGroup, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, useSidebar } from "@/components/ui/sidebar"

const OPTIONS = [
  ["1", "Arreglo actual"],
  ["2", "Rojo (solo para ver si reacciona)"],
  ["3", "Tira siempre puesta"],
  ["4", "Fondo de la página"],
  ["5", "Color del tema (theme-color)"],
  ["6", "Todo junto (3 + 4 + 5)"],
  ["0", "Sin arreglo"],
] as const
const items = [["Dashboard", LayoutDashboardIcon], ["Viajes", MapPin], ["Camiones", TruckIcon]] as const

function Variant({ v, theme }: { v: string; theme?: string }) {
  const { openMobile } = useSidebar()
  const color = theme === "dark" ? { page: "#0a0a0a", side: "#050505" } : { page: "#f5f8f6", side: "#ecf1ee" }
  const useBody = v === "4" || v === "6"
  const useMeta = v === "5" || v === "6"
  useEffect(() => {
    const els = [document.documentElement, document.body]
    els.forEach((e) => { e.style.backgroundColor = useBody ? (openMobile ? color.side : color.page) : "" })
    let m = document.querySelector<HTMLMetaElement>("meta[name=theme-color]")
    if (useMeta) {
      if (!m) { m = document.createElement("meta"); m.name = "theme-color"; document.head.append(m) }
      m.content = openMobile ? color.side : color.page
    } else m?.remove()
  }, [openMobile, useBody, useMeta, color.page, color.side])
  const base = "pointer-events-none fixed inset-x-0 top-0 h-3 bg-clip-text"
  if (v === "2") return openMobile ? <div aria-hidden data-v className={base} style={{ zIndex: 60, backgroundColor: "#ff0000" }} /> : null
  if (v === "3" || v === "6") return <div aria-hidden data-v className={base} style={{ zIndex: 60, backgroundColor: openMobile ? color.side : color.page }} />
  return null
}

function Open() {
  const { setOpenMobile } = useSidebar()
  return <button onClick={() => setOpenMobile(true)} className="fixed inset-x-0 bottom-0 z-40 flex h-20 flex-col items-center justify-center gap-0.5 border-t bg-background pb-4 text-xs font-medium"><MenuIcon className="size-5" />Más (abrir menú)</button>
}

export default function Page() {
  const [v, setV] = useState("1")
  const [info, setInfo] = useState("")
  const { theme, setTheme } = useTheme()
  useEffect(() => {
    const os = navigator.userAgent.match(/OS (\d+_\d+)/)?.[1] ?? "?"
    const ver = navigator.userAgent.match(/Version\/([\d.]+)/)?.[1] ?? "?"
    setInfo(`Safari ${ver} · OS ${os} · ${matchMedia("(display-mode: standalone)").matches ? "desde el ícono" : "en Safari"} · iPhone en modo ${matchMedia("(prefers-color-scheme: dark)").matches ? "oscuro" : "claro"}`)
  }, [])
  return (
    <SidebarProvider data-v={v}>
      <style>{`[data-slot=sidebar-wrapper]:not([data-v="1"]) > .bg-clip-text:not([data-v]) { display: none; }`}</style>
      <Variant v={v} theme={theme} />
      <Sidebar collapsible="offcanvas">
        <SidebarHeader><span className="p-1.5 text-base font-semibold">Opción {v}</span></SidebarHeader>
        <SidebarContent><SidebarGroup><SidebarMenu>
          {items.map(([t, Icon], i) => <SidebarMenuItem key={t}><SidebarMenuButton isActive={i === 0}><Icon /><span>{t}</span></SidebarMenuButton></SidebarMenuItem>)}
        </SidebarMenu></SidebarGroup></SidebarContent>
      </Sidebar>
      <SidebarInset>
        <div className="flex-1 space-y-2 overflow-y-auto px-4 pt-4 pb-28">
          <h1 className="text-lg font-semibold">Prueba en oscuro</h1>
          <p className="text-sm text-muted-foreground">{info}</p>
          {OPTIONS.map(([id, label]) => (
            <button key={id} onClick={() => setV(id)} className={`block h-11 w-full rounded-lg border px-3 text-left text-sm font-medium ${v === id ? "border-success bg-success-surface" : ""}`}>{id}. {label}</button>
          ))}
          <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="h-11 w-full text-sm underline">Cambiar a tema {theme === "dark" ? "claro" : "oscuro"}</button>
        </div>
        <Open />
      </SidebarInset>
    </SidebarProvider>
  )
}
