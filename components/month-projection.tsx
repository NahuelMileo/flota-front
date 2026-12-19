import Link from "next/link"
import { AnimatedCurrency } from "@/components/animated-figure"

type Props = {
  balance: number
  pendingCollections: number
  pendingCount: number
  undatedCount: number
  remainingFixedCosts: number
}

/**
 * Cómo cerraría el mes: el balance de hoy más los cobros con fecha en el mes, menos la parte de
 * los costos fijos que falta. No adivina fletes ni gastos que nadie cargó.
 */
export function MonthProjection({ balance, pendingCollections, pendingCount, undatedCount, remainingFixedCosts }: Props) {
  const isProfit = balance >= 0
  return (
    <section aria-labelledby="month-projection" className="flex flex-col gap-2">
      <h2 id="month-projection" className="border-b pb-2 font-semibold">
        Proyección al cierre del mes
      </h2>
      <p className={`text-xl font-semibold tabular-nums ${isProfit ? "text-success" : "text-danger"}`}>
        <AnimatedCurrency value={balance} />
        <span className="ml-2 text-sm font-normal text-muted-foreground">{isProfit ? "de utilidad" : "de pérdida"}</span>
      </p>
      <dl className="flex flex-wrap gap-x-8 gap-y-1 text-sm">
        <div className="flex gap-1.5">
          <dt className="text-muted-foreground">
            Por cobrar este mes{pendingCount > 0 && ` (${pendingCount})`}
          </dt>
          <dd className="font-medium tabular-nums">
            <AnimatedCurrency value={pendingCollections} />
          </dd>
        </div>
        <div className="flex gap-1.5">
          <dt className="text-muted-foreground">Costos fijos que faltan</dt>
          <dd className="font-medium tabular-nums">
            <AnimatedCurrency value={remainingFixedCosts} />
          </dd>
        </div>
      </dl>
      {undatedCount > 0 && (
        <p className="text-sm text-muted-foreground">
          {undatedCount === 1
            ? "Hay 1 cobro pendiente sin fecha que no está sumado."
            : `Hay ${undatedCount} cobros pendientes sin fecha que no están sumados.`}{" "}
          <Link href="/cuentas-a-recibir" className="underline underline-offset-4">
            Ponerles fecha
          </Link>
        </p>
      )}
    </section>
  )
}
