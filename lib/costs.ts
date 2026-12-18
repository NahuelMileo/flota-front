import type { DisplayCurrency } from "@/lib/format"
import { getDisplayValue } from "@/lib/currency"
import type { FixedCost } from "@/types/costs"

export const MONTHS_OPTIONS = [
  { label: "Enero", value: "1" },
  { label: "Febrero", value: "2" },
  { label: "Marzo", value: "3" },
  { label: "Abril", value: "4" },
  { label: "Mayo", value: "5" },
  { label: "Junio", value: "6" },
  { label: "Julio", value: "7" },
  { label: "Agosto", value: "8" },
  { label: "Septiembre", value: "9" },
  { label: "Octubre", value: "10" },
  { label: "Noviembre", value: "11" },
  { label: "Diciembre", value: "12" },
]

type MonthYear = { month: number; year: number }

export function currentMonthYear(): MonthYear {
  const now = new Date()
  return { month: now.getMonth() + 1, year: now.getFullYear() }
}

export function formatMonthYear({ month, year }: MonthYear): string {
  return `${MONTHS_OPTIONS[month - 1].label.toLowerCase()} de ${year}`
}

export function isValidYear(year: number): boolean {
  return Number.isInteger(year) && year >= 2000 && year <= 2099
}

/** Meses entre dos, contando los dos extremos (0 o menos si `to` es anterior). */
export function monthsBetween(from: MonthYear, to: MonthYear): number {
  return to.year * 12 + to.month - (from.year * 12 + from.month) + 1
}

export function getTemplateDisplayAmount(t: FixedCost, currency: DisplayCurrency): number {
  // Los costos fijos no traen moneda: el back los registra siempre en reales.
  return getDisplayValue({ ...t, currency: "BRL" }, currency)
}

/** Meses que faltan entre el mes actual y el último generado (negativo si ya se cortó). */
export function monthsUntilGenerated(t: FixedCost): number | null {
  if (t.generatedUntilYear == null || t.generatedUntilMonth == null) return null
  const now = new Date()
  return (
    (t.generatedUntilYear * 12 + t.generatedUntilMonth) -
    (now.getFullYear() * 12 + now.getMonth() + 1)
  )
}
