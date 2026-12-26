import type { PaymentTermItem } from "@/types/client"

/** Lo que se usa con un cliente que no tiene formas de cobro propias. */
export const STANDARD_TERM_ITEMS: PaymentTermItem[] = [
  { concept: "Adelanto", percentage: 70 },
  { concept: "Saldo", percentage: 30 },
]

const toCents = (value: number) => Math.round(value * 100)

export const roundMoney = (value: number) => toCents(value) / 100

/** Suma en centavos: con decimales, 0.1 + 0.2 no da 0.3 y la cuenta "no cerraría". */
export function sumMoney(values: (number | null | undefined)[]): number {
  return values.reduce<number>((acc, v) => acc + (v && Number.isFinite(v) ? toCents(v) : 0), 0) / 100
}

/** Reparte un monto por porcentajes. El último absorbe el redondeo para que siempre cierre. */
export function splitByPercentages(total: number, percentages: number[]): number[] {
  const totalCents = toCents(total)
  let left = totalCents
  return percentages.map((percentage, i) => {
    const cents = i === percentages.length - 1 ? left : Math.round((totalCents * percentage) / 100)
    left -= cents
    return cents / 100
  })
}

/** "70%", "33,3%". Es solo informativo: lo que manda es el monto. */
export function formatPercentage(value: number): string {
  return `${new Intl.NumberFormat("es-UY", { maximumFractionDigits: 1 }).format(value)}%`
}

/** "70/30" */
export function termNameFrom(percentages: number[]): string {
  return percentages.map((p) => new Intl.NumberFormat("es-UY", { maximumFractionDigits: 2 }).format(p)).join("/")
}

/** "Adelanto 70% · Saldo 30%" */
export function describeTerm(items: PaymentTermItem[]): string {
  return items.map((i) => `${i.concept} ${formatPercentage(i.percentage)}`).join(" · ")
}

/** Nombres al partir un cobro: "Saldo" → Saldo 1 y Saldo 2; "Adelanto 1" → Adelanto 1 y el próximo libre. */
export function splitConcept(concept: string, existing: string[]): [string, string] {
  const base = concept.trim().replace(/ \d+$/, "").slice(0, 56)
  const used = existing
    .filter((c) => c.trim().replace(/ \d+$/, "") === base)
    .map((c) => Number(c.trim().match(/ (\d+)$/)?.[1] ?? 0))
  const next = Math.max(...used, 0) + 1
  const isNumbered = / \d+$/.test(concept.trim())
  return isNumbered ? [concept.trim(), `${base} ${next}`] : [`${base} ${next}`, `${base} ${next + 1}`]
}
