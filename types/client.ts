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

export type PaymentTermItem = {
  concept: string
  /** Porcentaje del flete sin el peaje. */
  percentage: number
}

/** Forma de cobro de un cliente. Es una plantilla: la cuenta copia sus cobros. */
export type ClientPaymentTerm = {
  id: string
  clientId: string
  name: string
  isDefault: boolean
  items: PaymentTermItem[]
}
