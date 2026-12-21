/* Espejo de Application/Dtos/Billing/BillingDtos.cs del back. */

export type SubscriptionStatus = "Active" | "Trialing" | "PastDue" | "Paused" | "Canceled"

export type BillingLineKind = "Base" | "ExtraTruckUpTo20" | "ExtraTruckUpTo50" | "ExtraTruckFrom51"

export type BillingLine = {
  kind: BillingLineKind
  quantity: number
  unitPriceBrl: number
}

export type BillingStatus = {
  /** false mientras falten las claves o los precios de Paddle en el back. */
  configured: boolean
  /** Activa, en prueba o con un pago atrasado. */
  hasActiveSubscription: boolean
  status: SubscriptionStatus | null
  /** Camiones activos hoy. */
  trucks: number
  monthlyTotalBrl: number
  lines: BillingLine[]
  /** Camiones que cubre la suscripción en Paddle (puede no coincidir con `trucks`). */
  billedTrucks: number | null
  currentPeriodEndsAtUtc: string | null
  cancelsAtUtc: string | null
}

export type BillingCheckout = { transactionId: string }
