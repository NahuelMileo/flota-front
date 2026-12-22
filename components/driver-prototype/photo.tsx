"use client"

import { useRef, useState } from "react"
import { CameraIcon, ImageIcon, XIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { compressImage } from "@/lib/driver-prototype-store"

/** Pastilla de estado, igual que DueDateStatusBadge. */
export function StatusPill({ label, tone, className }: { label: string; tone: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded-full border px-2 text-xs font-medium whitespace-nowrap",
        tone,
        className
      )}
    >
      {label}
    </span>
  )
}

/**
 * Campo de foto para el celular. "Sacar foto" abre la cámara trasera directo (capture);
 * "Galería" deja elegir una que ya sacó. No requiere HTTPS: un input file anda en la red local.
 */
export function PhotoInput({
  label,
  required,
  hint,
  value,
  onChange,
}: {
  label: string
  required?: boolean
  hint?: string
  value?: string
  onChange: (dataUrl: string | undefined) => void
}) {
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    setBusy(true)
    try {
      onChange(await compressImage(file))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo leer la foto")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2">
      <div>
        <p className="text-sm font-medium">
          {label}
          {required && " *"}
        </p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {value ? (
        <div className="relative w-fit">
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL local, sin optimizar */}
          <img src={value} alt={label} className="max-h-48 rounded-lg border object-contain" />
          <Button
            type="button"
            size="icon-sm"
            variant="secondary"
            className="absolute top-1.5 right-1.5"
            onClick={() => onChange(undefined)}
            aria-label="Quitar foto"
          >
            <XIcon />
          </Button>
        </div>
      ) : (
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-12 flex-1"
            disabled={busy}
            onClick={() => cameraRef.current?.click()}
          >
            <CameraIcon />
            {busy ? "Procesando..." : "Sacar foto"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="h-12"
            disabled={busy}
            onClick={() => galleryRef.current?.click()}
          >
            <ImageIcon />
            Galería
          </Button>
        </div>
      )}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />
      <input ref={galleryRef} type="file" accept="image/*" hidden onChange={onFile} />
    </div>
  )
}

/** Miniatura que abre la foto en grande. */
export function PhotoView({
  src,
  label,
  className,
}: {
  src: string
  label: string
  className?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn("block overflow-hidden rounded-lg border bg-muted", className)}
        aria-label={`Ver ${label} en grande`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- data URL local, sin optimizar */}
        <img src={src} alt={label} className="h-full w-full object-contain" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-[min(96vw,64rem)] p-2 sm:max-w-[min(96vw,64rem)]">
          <DialogTitle className="sr-only">{label}</DialogTitle>
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL local, sin optimizar */}
          <img src={src} alt={label} className="max-h-[85vh] w-full rounded object-contain" />
        </DialogContent>
      </Dialog>
    </>
  )
}
