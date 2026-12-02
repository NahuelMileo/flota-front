"use client"

import { useState } from "react"

/**
 * Devuelve `value`, o el último valor no nulo que tuvo si ahora es null.
 *
 * Para el contenido de un Sheet/Dialog que se abre con `open={!!editing}`: al cerrar,
 * `editing` pasa a null y, si el contenido depende de él, se desmonta de golpe y el panel
 * anima su salida vacío. Renderizando el valor retenido, el contenido sigue ahí hasta que
 * termina la animación (el Popup se desmonta solo después).
 *
 *   const shownExpense = useRetained(editingExpense)
 *   <Sheet open={!!editingExpense} ...>
 *     {shownExpense && <EditExpenseForm expense={shownExpense} />}
 */
export function useRetained<T>(value: T | null | undefined): T | null {
  const [last, setLast] = useState<T | null>(value ?? null)
  // setState durante el render (patrón documentado de React para derivar de props previas).
  if (value != null && value !== last) setLast(value)
  return value ?? last
}
