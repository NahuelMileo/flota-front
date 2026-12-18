"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  BanknoteArrowDown,
  LayoutDashboardIcon,
  MapPin,
  MenuIcon,
  TruckIcon,
} from "lucide-react"
import { useSidebar } from "@/components/ui/sidebar"
import { usePendingReceipts } from "@/lib/pending-receipts"
import { usePendingTrips } from "@/lib/pending-trips"
import { cn } from "@/lib/utils"

const ITEMS = [
  { title: "Inicio", url: "/dashboard", icon: LayoutDashboardIcon },
  { title: "Viajes", url: "/trips", icon: MapPin },
  { title: "Egresos", url: "/egresos", icon: BanknoteArrowDown },
  { title: "Camiones", url: "/camiones", icon: TruckIcon },
]

/**
 * Navegación fija abajo, solo en el celular. Las cuatro pantallas que más se abren desde
 * el teléfono quedan a un toque y al alcance del pulgar; "Más" abre el menú lateral con
 * todo lo demás (mantenimientos, vencimientos, cuentas a recibir, configuración...).
 * Desde md desaparece: en escritorio manda el sidebar.
 */
export function MobileBottomNav() {
  const pathname = usePathname()
  const { setOpenMobile } = useSidebar()
  const pendingReceipts = usePendingReceipts()?.length ?? 0
  const pendingTrips = usePendingTrips()?.length ?? 0
  const badges: Record<string, { count: number; label: string }> = {
    "/trips": { count: pendingTrips, label: "viajes por completar" },
    "/egresos": { count: pendingReceipts, label: "comprobantes por cargar" },
  }

  const isActive = (url: string) => pathname === url || pathname.startsWith(`${url}/`)
  const activeInBar = ITEMS.some((item) => isActive(item.url))

  const itemClass = (active: boolean) =>
    cn(
      "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors",
      active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
    )

  return (
    <nav
      aria-label="Navegación principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="flex h-16">
        {ITEMS.map((item) => {
          const active = isActive(item.url)
          const Icon = item.icon
          return (
            <li key={item.url} className="flex flex-1">
              <Link
                href={item.url}
                aria-current={active ? "page" : undefined}
                className={itemClass(active)}
              >
                <span className="relative">
                  <Icon aria-hidden className={cn("size-5", active && "stroke-[2.25]")} />
                  {badges[item.url]?.count > 0 && (
                    <span className="absolute -top-1 left-3.5 min-w-4 rounded-full bg-foreground px-1 text-center text-[10px] leading-4 text-background tabular-nums">
                      {badges[item.url].count}
                      <span className="sr-only"> {badges[item.url].label}</span>
                    </span>
                  )}
                </span>
                <span className="truncate">{item.title}</span>
              </Link>
            </li>
          )
        })}
        <li className="flex flex-1">
          <button
            type="button"
            onClick={() => setOpenMobile(true)}
            // Resaltado cuando la pantalla actual no está en la barra: así siempre hay
            // un ítem marcado y se entiende que lo que estás viendo vive en "Más".
            className={itemClass(!activeInBar)}
          >
            <MenuIcon aria-hidden className="size-5" />
            <span>Más</span>
          </button>
        </li>
      </ul>
    </nav>
  )
}
