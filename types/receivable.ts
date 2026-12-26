// La API serializa los enums como strings.
export type ReceivableStatus = "Pending" | "Partial" | "Collected"

/** Plata que entró por un cobro: es un ingreso de /ingresos. */
export type ReceivableCollection = {
  incomeId: string
  amount: number
  dateUtc: string
}

/** Una parte del flete que se espera cobrar: "Adelanto 1", "Saldo", "Peaje". */
export type ReceivablePayment = {
  id: string
  concept: string
  /** Lo esperado, en la moneda de la cuenta. */
  amount: number
  /** Cuándo se espera cobrar (yyyy-MM-dd). */
  dueOn: string | null
  isToll: boolean
  collectedAmount: number
  pendingAmount: number
  status: ReceivableStatus
  isOverdue: boolean
  collections: ReceivableCollection[]
}

/** Lo que el cliente descuenta del flete. En positivo. */
export type ReceivableDiscount = { concept: string; amount: number }

export type Receivable = {
  id: string
  clientId: string
  clientName: string
  truckId: string
  truckLicensePlate: string
  truckColor: string | null
  tripId: string | null
  dateUtc: string
  currency: string // "USD" | "BRL" | "UYU"
  /** Valor del flete con el peaje incluido, antes de descuentos. */
  freightValue: number
  discountAmount: number
  /** Lo que se cobra: el flete menos los descuentos. Es la suma de los cobros. */
  netValue: number
  collectedAmount: number
  pendingAmount: number
  status: ReceivableStatus
  payments: ReceivablePayment[]
  discounts: ReceivableDiscount[]
  notes: string | null
  /** netValue convertido. */
  valueUSD: number | null
  valueBRL: number | null
  valueUYU: number | null
}

// Un solo par de colores para toda la pantalla: los mismos de las pastillas de cobro
// pintan la barra de cobranza, así el resumen y la grilla hablan el mismo idioma.
export const RECEIVABLE_COLORS = {
  collected: "var(--success)",
  pending: "var(--danger)",
} as const

export const RECEIVABLE_STATUS_LABELS: Record<ReceivableStatus, string> = {
  Pending: "Pendiente",
  Partial: "Parcial",
  Collected: "Cobrado",
}

// Los cobros vienen en la moneda del registro, pero los KPI se muestran en la moneda de
// visualización. La tasa es la misma para toda la fila, así que alcanza con aplicar la
// proporción pendiente al total ya convertido.
export function splitDisplayTotal(receivable: Receivable, displayTotal: number) {
  if (receivable.netValue === 0) return { collected: 0, pending: 0 }
  const pending = displayTotal * (receivable.pendingAmount / receivable.netValue)
  return { collected: displayTotal - pending, pending }
}
