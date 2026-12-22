/*
  Tipos del PROTOTIPO del rework de costos fijos. No hay backend: ver
  lib/costs-prototype-store.ts. La idea que se prueba es que el costo es una REGLA
  (desde, hasta, historial de montos) y los meses se calculan a partir de ella; lo único
  que se guarda mes a mes es lo que se sale de la regla.
*/

/** Mes de calendario como "yyyy-MM". Ordena bien como string. */
export type YearMonth = string

export type ProtoCostKind = "fixed" | "installments"

export interface ProtoTruck {
  id: string
  licensePlate: string
  color: string
  estimatedMonthlyKm: number
}

/** "Desde este mes vale X". El primero arranca en el inicio del costo. */
export interface ProtoAmountChange {
  from: YearMonth
  amount: number
}

/** Lo que se sale de la regla en un mes puntual. */
export interface ProtoMonthOverride {
  /** Monto distinto solo para ese mes. */
  amount: number
}

export interface ProtoRecurringCost {
  id: string
  name: string
  category: string
  /** null = toda la empresa, se reparte entre los camiones. */
  truckId: string | null
  kind: ProtoCostKind
  start: YearMonth
  /** Último mes que se cobra. null = sin fin. En cuotas siempre tiene valor. */
  end: YearMonth | null
  amounts: ProtoAmountChange[]
  overrides: Record<YearMonth, ProtoMonthOverride>
  /**
   * Meses pagados, con el monto congelado al pagarlo: si después cambia la regla, lo
   * pagado no se mueve.
   */
  payments: Record<YearMonth, number>
}

export interface ProtoCostsState {
  version: number
  trucks: ProtoTruck[]
  costs: ProtoRecurringCost[]
}

/** Un mes calculado de un costo. */
export interface ProtoCell {
  month: YearMonth
  /** Monto del costo completo (sin repartir). */
  amount: number
  paid: boolean
  /** El monto de este mes difiere de la regla. */
  overridden: boolean
  /** Número de cuota (solo cuotas). */
  installmentNumber?: number
}
