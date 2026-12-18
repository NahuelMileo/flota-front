"use client"

import { useEffect, useRef } from "react"
import { AnimatePresence, motion } from "motion/react"
import { submissionPhotoUrl } from "@/lib/driver"
import { PhotoView } from "@/components/driver/photo"
import type { DriverSubmission } from "@/types/driver"

const VISIBLE = 3
const PEEK = 18

/**
 * Pila de comprobantes: el de arriba es el que se está cargando y los dos siguientes asoman por
 * debajo, para que se vea que hay más. Al guardar, el de arriba sale y los otros suben.
 */
export function ReceiptStack({ receipts }: { receipts: DriverSubmission[] }) {
  const visible = receipts.slice(0, VISIBLE)
  const ref = useRef<HTMLDivElement>(null)
  const topId = receipts[0]?.id

  // En el celular se guarda desde abajo de todo: al avanzar hay que volver a la foto.
  useEffect(() => {
    ref.current?.closest("[data-slot=sheet-content]")?.scrollTo({ top: 0 })
  }, [topId])

  return (
    <div ref={ref} className="relative h-72 md:h-[26rem]" style={{ marginBottom: (visible.length - 1) * PEEK + 16 }}>
      <AnimatePresence initial={false}>
        {visible.map((r, i) => {
          const photo = r.photos.find((p) => p.kind === "Receipt") ?? r.photos[0]
          return (
            <motion.div
              key={r.id}
              className="absolute inset-0 origin-bottom"
              style={{ zIndex: VISIBLE - i }}
              initial={{ opacity: 0, y: VISIBLE * PEEK, scale: 1 - VISIBLE * 0.04 }}
              animate={{ opacity: 1, y: i * PEEK, scale: 1 - i * 0.04 }}
              exit={{ opacity: 0, y: -60 }}
              transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
              inert={i > 0}
            >
              {photo && (
                <PhotoView
                  src={submissionPhotoUrl(r.id, photo.id)}
                  label="Foto del comprobante"
                  className="h-full w-full shadow-sm"
                />
              )}
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
