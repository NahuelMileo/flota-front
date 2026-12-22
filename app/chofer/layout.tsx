import Link from "next/link"
import { ArrowLeftIcon, FlaskConicalIcon } from "lucide-react"

/*
  App del chofer: fuera de (dashboard) a propósito. El chofer no usa el panel: sin sidebar,
  sin filtros de mes ni moneda, solo sus acciones. La barra de arriba es del PROTOTIPO
  (en la versión real el chofer entra con su login y no vuelve a ningún panel).
*/
export default function DriverLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-background">
      <div className="border-b">
        <div className="mx-auto flex max-w-md items-center justify-between gap-3 px-4 py-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <FlaskConicalIcon aria-hidden className="size-3.5" />
            Prototipo
          </span>
          <Link href="/bandeja" className="flex items-center gap-1 hover:text-foreground">
            <ArrowLeftIcon aria-hidden className="size-3.5" />
            Volver a la bandeja
          </Link>
        </div>
      </div>
      {children}
    </div>
  )
}
