import { apiUrl } from "@/lib/api"
import type { DriverSubmissionKind, DriverSubmissionStatus } from "@/types/driver"

export const KIND_LABELS: Record<DriverSubmissionKind, string> = {
  TripStart: "Inicio de viaje",
  TripEnd: "Fin de viaje",
  Receipt: "Comprobante",
}

export const STATUS_LABELS: Record<DriverSubmissionStatus, string> = {
  Pending: "Pendiente",
  Confirmed: "Confirmado",
  Discarded: "Descartado",
}

export const STATUS_TONE: Record<DriverSubmissionStatus, string> = {
  Pending: "bg-warning-surface text-warning border-warning-border",
  Confirmed: "bg-success-surface text-success border-success-border",
  Discarded: "bg-danger-surface text-danger border-danger-border",
}

export function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("es-UY", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export function formatKm(km: number | null | undefined) {
  return km == null ? "—" : `${km.toLocaleString("es-UY", { maximumFractionDigits: 0 })} km`
}

/**
 * La foto puede leerse mal (un dígito de menos, decimales): avisar si no cierra con la última
 * lectura del camión, sin bloquear (el odómetro pudo cambiarse).
 */
export function kmLooksWrong(km: number | null, truckCurrentKm: number | null) {
  return km != null && truckCurrentKm != null && (km < truckCurrentKm || km > truckCurrentKm + 20000)
}

/** URL de una foto de la bandeja. Un <img> manda la cookie de sesión (mismo sitio). */
export function submissionPhotoUrl(submissionId: string, photoId: string) {
  return apiUrl(`/api/driver-submissions/${submissionId}/photos/${photoId}`)
}

export type CompressedPhoto = { blob: Blob; previewUrl: string }

/**
 * Achica la foto antes de subirla: una foto de celular pesa 3-8 MB y el back acepta hasta 5.
 * 1600 px y calidad 0,8 alcanzan para leer los dígitos del tablero (del prototipo, con más
 * resolución: a 1280 px algunos tableros se leían justo).
 */
export async function compressImage(file: File, maxSide = 1600, quality = 0.8): Promise<CompressedPhoto> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error("No se pudo leer la foto."))
      el.src = url
    })
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(img.naturalWidth * scale)
    canvas.height = Math.round(img.naturalHeight * scale)
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("No se pudo procesar la foto.")
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("No se pudo procesar la foto."))), "image/jpeg", quality)
    )
    return { blob, previewUrl: URL.createObjectURL(blob) }
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Lo que pone el back en un viaje que el chofer inició sin que la oficina lo programara. */
const UNDEFINED_PLACE = "A definir"
export const UNDEFINED_ROUTE = `${UNDEFINED_PLACE} → ${UNDEFINED_PLACE}`
