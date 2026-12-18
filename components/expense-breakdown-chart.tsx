"use client";

import { useState } from "react";
import { Expense } from "@/app/(dashboard)/egresos/columns";
import { formatCurrency, DisplayCurrency } from "@/lib/format";
import { getDisplayValue } from "@/lib/currency";
import { Button } from "@/components/ui/button";

type Props = {
  expenses: Expense[];
  displayCurrency: DisplayCurrency;
};

/** Cuántas categorías se ven antes de "Ver todas". */
const VISIBLE_CATEGORIES = 8;

/**
 * Ranking de categorías con barras horizontales. Era un gráfico de columnas con los
 * nombres inclinados: con 20+ categorías brasileñas los rótulos se encimaban y en el
 * celular no se leía ninguno. Acá cada fila tiene el nombre completo, el monto y el
 * peso sobre el total, y se lee igual a 390px que en escritorio.
 */
export function ExpenseBreakdownChart({ expenses, displayCurrency }: Props) {
  const [showAll, setShowAll] = useState(false);

  const data = Object.entries(
    expenses.reduce((acc, e) => {
      const label = e.categoryName ?? "Sin categoría";
      acc[label] = (acc[label] ?? 0) + getDisplayValue(e, displayCurrency);
      return acc;
    }, {} as Record<string, number>)
  )
    .map(([name, total]) => ({ name, total }))
    .sort((a, b) => b.total - a.total);

  const grandTotal = data.reduce((sum, d) => sum + d.total, 0);
  const max = data[0]?.total ?? 0;
  const visible = showAll ? data : data.slice(0, VISIBLE_CATEGORIES);
  const hidden = data.length - visible.length;

  return (
    <section className="space-y-3">
      <h2 className="border-b pb-2 font-semibold">Egresos por categoría</h2>
      {data.length === 0 ? (
        <p className="py-6 text-sm text-muted-foreground">
          Todavía no hay egresos para mostrar en este período.
        </p>
      ) : (
        <>
          <ul className="space-y-2.5">
            {visible.map((d) => {
              const share = grandTotal > 0 ? Math.round((d.total / grandTotal) * 100) : 0;
              return (
                <li key={d.name} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate">{d.name}</span>
                    <span className="shrink-0 tabular-nums">
                      <span className="font-medium">{formatCurrency(d.total, displayCurrency)}</span>
                      <span className="ml-2 inline-block w-9 text-right text-xs text-muted-foreground">
                        {share}%
                      </span>
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                    <div
                      className="h-full rounded-full bg-danger transition-[width] duration-(--dur-figure) ease-emphasis motion-reduce:transition-none"
                      style={{ width: `${max > 0 ? (d.total / max) * 100 : 0}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          {data.length > VISIBLE_CATEGORIES && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="-ml-2 self-start text-muted-foreground"
              onClick={() => setShowAll((v) => !v)}
            >
              {showAll ? "Ver menos" : `Ver ${hidden} categorías más`}
            </Button>
          )}
        </>
      )}
    </section>
  );
}
