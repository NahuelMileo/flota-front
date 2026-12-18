"use client"

import { useEffect, useState } from "react"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { useRetained } from "@/hooks/use-retained"
import { fetchWithAuth } from "@/lib/api"
import { formatDateTime, submissionPhotoUrl } from "@/lib/driver"
import type { DriverSubmission } from "@/types/driver"

/** Las fotos del comprobante del que salió un egreso. */
export function ReceiptDialog({ submissionId, onClose }: { submissionId: string | null; onClose: () => void }) {
  const shown = useRetained(submissionId)
  return (
    <Dialog open={!!submissionId} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogTitle>Comprobante</DialogTitle>
        {shown && <ReceiptPhotos key={shown} submissionId={shown} />}
      </DialogContent>
    </Dialog>
  )
}

function ReceiptPhotos({ submissionId }: { submissionId: string }) {
  const [submission, setSubmission] = useState<DriverSubmission | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetchWithAuth(`/api/driver-submissions/${submissionId}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error())))
      .then((data) => !cancelled && setSubmission(data))
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
    }
  }, [submissionId])

  if (failed) return <p className="text-sm text-danger">No se pudo cargar el comprobante.</p>
  if (!submission) return <Skeleton className="h-80 w-full" />
  return (
    <>
      <DialogDescription>
        {submission.driverName} · {submission.truckLicensePlate} · {formatDateTime(submission.createdAtUtc)}
      </DialogDescription>
      {submission.photos.map((p) => (
        // eslint-disable-next-line @next/next/no-img-element -- foto privada servida por la API
        <img
          key={p.id}
          src={submissionPhotoUrl(submission.id, p.id)}
          alt={p.kind === "Receipt" ? "Foto del comprobante" : "Foto del tablero"}
          className="w-full rounded-lg border object-contain"
        />
      ))}
    </>
  )
}
