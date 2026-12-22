"use client"

import Link from "next/link"
import { ExternalLinkIcon, FlaskConicalIcon, RotateCcwIcon } from "lucide-react"
import { toast } from "sonner"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { buttonVariants } from "@/components/ui/button-variants"
import { resetPrototype } from "@/lib/driver-prototype-store"

/**
 * Aviso y acciones del PROTOTIPO en la bandeja. En la versión real no existe: el chofer
 * entra con su login y los datos vienen del back.
 */
export function PrototypeBar() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b pb-3">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <FlaskConicalIcon aria-hidden className="size-3.5" />
        Prototipo · los viajes, envíos y egresos de esta pantalla son de prueba y quedan solo en este navegador.
      </p>
      <div className="ml-auto flex items-center gap-1">
        <Link href="/chofer" target="_blank" className={buttonVariants({ variant: "outline", size: "sm" })}>
          <ExternalLinkIcon />
          Abrir app del chofer
        </Link>
        <AlertDialog>
          <AlertDialogTrigger
            render={
              <Button variant="ghost" size="sm">
                <RotateCcwIcon />
                Reiniciar
              </Button>
            }
          />
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Reiniciar el prototipo?</AlertDialogTitle>
              <AlertDialogDescription>
                Se borran los viajes, envíos, fotos y egresos de prueba de este navegador. Los datos reales de
                Kilometría no se tocan.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  resetPrototype()
                  toast.success("Prototipo reiniciado")
                }}
              >
                Reiniciar
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  )
}
