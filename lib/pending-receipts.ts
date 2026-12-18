"use client"

import { useMemo } from "react"
import { createPendingStore } from "@/lib/pending-store"
import type { DriverSubmission } from "@/types/driver"

/** Todo lo que mandaron los choferes sin revisar, del más viejo al más nuevo. */
const store = createPendingStore<DriverSubmission>("/api/driver-submissions?status=Pending", (all) =>
  [...all].sort((a, b) => a.createdAtUtc.localeCompare(b.createdAtUtc))
)

export const refreshPendingReceipts = store.refresh
export const removePendingReceipt = store.remove
export const usePendingSubmissions = store.usePending

/** Solo los comprobantes sin cargar, en el orden en que se cargan. */
export function usePendingReceipts(): DriverSubmission[] | null {
  const all = store.usePending()
  return useMemo(() => all?.filter((s) => s.kind === "Receipt") ?? null, [all])
}
