"use client"

import { useEffect, useState } from "react"
import { formatDistanceToNow } from "date-fns"
import { es } from "date-fns/locale"
import { Check, Copy, Smartphone } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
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
import { fetchWithAuth, ensureOk, messageOf } from "@/lib/api"

// Widget de iPhone con la app Scriptable. El script es public/widget-iphone.js y lee
// GET /api/widget/resumen-mes con un token propio de solo lectura, que se ve una única vez.

type TokenStatus = { exists: boolean; createdAtUtc: string | null; lastUsedAtUtc: string | null }

const ago = (dateUtc: string) => formatDistanceToNow(new Date(dateUtc), { addSuffix: true, locale: es })

function CopyButton({ text, label }: { text: string | null; label: string }) {
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error("No se pudo copiar", { description: "Intentá de nuevo." })
    }
  }

  return (
    <Button variant="outline" className="shrink-0 gap-1.5" disabled={!text} onClick={handleCopy}>
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      {copied ? "Copiado" : label}
    </Button>
  )
}

export function WidgetSection() {
  const [status, setStatus] = useState<TokenStatus | null>(null)
  const [hasError, setHasError] = useState(false)
  const [script, setScript] = useState<string | null>(null)
  const [newToken, setNewToken] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetchWithAuth("/api/widget/token")
      .then(async (res) => {
        if (!res.ok) throw new Error()
        setStatus(await res.json())
      })
      .catch(() => setHasError(true))
    // Se baja al abrir y no al tocar "Copiar": Safari solo deja copiar dentro del mismo toque.
    fetch("/widget-iphone.js")
      .then(async (res) => {
        if (res.ok) setScript(await res.text())
      })
      .catch(() => {})
  }, [])

  async function handleCreate() {
    setBusy(true)
    try {
      const res = await fetchWithAuth("/api/widget/token", { method: "POST" })
      await ensureOk(res)
      const { token, createdAtUtc } = await res.json()
      setNewToken(token)
      setStatus({ exists: true, createdAtUtc, lastUsedAtUtc: null })
    } catch (err) {
      toast.error(messageOf(err, "No se pudo generar el token"), { description: "Intentá de nuevo en unos segundos." })
    } finally {
      setBusy(false)
    }
  }

  async function handleRevoke() {
    setBusy(true)
    try {
      const res = await fetchWithAuth("/api/widget/token", { method: "DELETE" })
      await ensureOk(res)
      setNewToken(null)
      setStatus({ exists: false, createdAtUtc: null, lastUsedAtUtc: null })
      toast.success("Token revocado", { description: "El widget ya no puede leer los datos." })
    } catch (err) {
      toast.error(messageOf(err, "No se pudo revocar el token"), { description: "Intentá de nuevo en unos segundos." })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <h2 className="flex items-center gap-2 border-b pb-2 font-semibold">
        <Smartphone className="size-4 text-muted-foreground" />
        Widget para iPhone
      </h2>
      <p className="text-sm text-muted-foreground">
        Ingresos, egresos y balance del mes en la pantalla de inicio. Usa Scriptable, una app gratuita del App Store.
      </p>

      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">1. Copiá el script</span>
        <p className="text-sm text-muted-foreground">En Scriptable tocá +, pegalo y ponele de nombre Kilometría.</p>
        <div>
          <CopyButton text={script} label="Copiar script" />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">2. Generá tu token</span>
        <p className="text-sm text-muted-foreground">
          Ejecutá el script una vez y pegá el token. Solo puede leer esos tres números.
        </p>

        {hasError ? (
          <p className="text-sm text-destructive">No se pudo consultar el token. Recargá la página.</p>
        ) : !status ? (
          <Skeleton className="h-9 w-40" />
        ) : (
          <>
            {newToken && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded-md border bg-muted/40 px-3 py-2 font-mono text-sm">{newToken}</code>
                  <CopyButton text={newToken} label="Copiar" />
                </div>
                <p className="text-sm">Copialo ahora: no se vuelve a mostrar.</p>
              </div>
            )}

            {status.exists ? (
              <div className="flex flex-wrap items-center gap-2">
                {!newToken && (
                  <span className="w-full text-sm text-muted-foreground">
                    Token generado {status.createdAtUtc && ago(status.createdAtUtc)} ·{" "}
                    {status.lastUsedAtUtc ? `último uso ${ago(status.lastUsedAtUtc)}` : "sin uso todavía"}
                  </span>
                )}
                <ConfirmButton
                  label="Generar otro"
                  title="¿Generar otro token?"
                  description="El widget que usa el token actual deja de funcionar hasta que le pegues el nuevo."
                  disabled={busy}
                  onConfirm={handleCreate}
                />
                <ConfirmButton
                  label="Revocar"
                  title="¿Revocar el token?"
                  description="El widget deja de mostrar datos. Para volver a usarlo hay que generar otro."
                  disabled={busy}
                  onConfirm={handleRevoke}
                />
              </div>
            ) : (
              <Button className="w-fit" disabled={busy} onClick={handleCreate}>
                {busy ? "Generando..." : "Generar token"}
              </Button>
            )}
          </>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">3. Agregá el widget</span>
        <p className="text-sm text-muted-foreground">
          En la pantalla de inicio mantené apretado, agregá un widget de Scriptable chico o mediano y, en Editar widget, elegí el
          script Kilometría.
        </p>
      </div>
    </section>
  )
}

function ConfirmButton({
  label,
  title,
  description,
  disabled,
  onConfirm,
}: {
  label: string
  title: string
  description: string
  disabled: boolean
  onConfirm: () => void
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button size="sm" variant="outline" disabled={disabled} />}>{label}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{label}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
