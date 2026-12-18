"use client"

import { createPendingStore } from "@/lib/pending-store"
import type { DriverSubmission } from "@/types/driver"

/** Comprobantes de choferes sin cargar, del más viejo al más nuevo: es el orden en que se cargan. */
const store = createPendingStore<DriverSubmission>("/api/driver-submissions?status=Pending", (all) =>
  all.filter((s) => s.kind === "Receipt").sort((a, b) => a.createdAtUtc.localeCompare(b.createdAtUtc))
)

export const refreshPendingReceipts = store.refresh
export const removePendingReceipt = store.remove
export const usePendingReceipts = store.usePending
