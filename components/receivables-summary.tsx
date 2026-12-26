"use client"
import { formatCurrency } from "@/lib/format"
import { useCurrency } from "@/context/currency-context"
import { AnimatedCurrency } from "@/components/animated-figure"
import { RECEIVABLE_COLORS } from "@/types/receivable"
import { ProportionSummary } from "@/components/proportion-summary"

type Props = {
  total: number
  collected: number
  pending: number
  /** Lo que descontaron los clientes. Ya está fuera del total. */
  discounts: number
  /** Fletes del mes. */
  count: number
  /** Fletes que todavía deben algo: es lo que el usuario cuenta cuando mira lo pendiente. */
  pendingCount: number
}

/**
 * Lo que esta pantalla responde es una sola pregunta: cuánto falta cobrar. La barra usa
 * los mismos verde y rojo de las celdas de monto, así el resumen y la grilla se leen
 * como una sola cosa.
 */
export function ReceivablesSummary({ total, collected, pending, discounts, count, pendingCount }: Props) {
  const { displayCurrency } = useCurrency()

  if (count === 0) {
    return <p className="text-sm text-muted-foreground">Sin fletes registrados en este mes.</p>
  }

  const discountText = discounts > 0 ? `${formatCurrency(discounts, displayCurrency)} de descuentos` : ""

  // Con todo cobrado, "0 a recibir de 4 fletes" se lee como si faltara cobrar cuatro.
  if (pendingCount === 0) {
    return (
      <ProportionSummary
        headline={<AnimatedCurrency value={collected} />}
        headlineLabel={`cobrados, sin nada pendiente en ${count} ${count === 1 ? "flete" : "fletes"}`}
        context={discountText}
        ratio={1}
        colors={{ done: RECEIVABLE_COLORS.collected, rest: RECEIVABLE_COLORS.pending }}
        ariaLabel="Resumen de cobranza"
      />
    )
  }

  return (
    <ProportionSummary
      headline={<AnimatedCurrency value={pending} />}
      headlineLabel={`a recibir de ${pendingCount} ${pendingCount === 1 ? "flete" : "fletes"}`}
      context={`${formatCurrency(collected, displayCurrency)} cobrados de ${formatCurrency(total, displayCurrency)}${discountText && ` · ${discountText}`}`}
      ratio={total > 0 ? collected / total : 0}
      colors={{ done: RECEIVABLE_COLORS.collected, rest: RECEIVABLE_COLORS.pending }}
      ariaLabel="Resumen de cobranza"
    />
  )
}
