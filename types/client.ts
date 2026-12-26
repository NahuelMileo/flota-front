export type Client = {
  id: string
  name: string
}

export type ClientListResponse = {
  items: Client[]
  totalCount: number
  page: number
  pageSize: number
}

export type PaymentTermItemKind = "Payment" | "Toll" | "Discount"

export type PaymentTermItem = {
  concept: string
  /** Porcentaje del flete sin el peaje. Null = el monto se copia del contrato. */
  percentage: number | null
  kind: PaymentTermItemKind
}

/** Forma de cobro de un cliente. Es una plantilla: la cuenta copia sus cobros. */
export type ClientPaymentTerm = {
  id: string
  clientId: string
  name: string
  isDefault: boolean
  items: PaymentTermItem[]
}
