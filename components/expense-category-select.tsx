"use client"

import { Combobox } from "@/components/ui/combobox"
import type { ExpenseCategory } from "@/types/expense-category"

const NONE = "none"
const MOST_USED_COUNT = 5

// Las más usadas de la empresa van primero: casi siempre se carga una de esas (Diesel,
// Manutenção...) y así no hace falta buscarla. El resto sigue en orden alfabético.
function buildOptions(categories: ExpenseCategory[]) {
  const mostUsed = categories
    .filter((c) => c.expenseCount > 0)
    .sort((a, b) => b.expenseCount - a.expenseCount)
    .slice(0, MOST_USED_COUNT)
  const mostUsedIds = new Set(mostUsed.map((c) => c.id))
  const rest = categories
    .filter((c) => !mostUsedIds.has(c.id))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
  // Sin categorías usadas (empresa nueva) no hace falta separar en grupos.
  if (mostUsed.length === 0) return rest.map((c) => ({ label: c.name, value: c.id }))
  return [
    ...mostUsed.map((c) => ({ label: c.name, value: c.id, group: "Más usadas" })),
    ...rest.map((c) => ({ label: c.name, value: c.id, group: "Todas" })),
  ]
}

// Selector de categoría de egreso con buscador: una empresa arranca con más de 50.
export function ExpenseCategorySelect({
  categories,
  value,
  onChange,
  allowNone = false,
  disabled,
}: {
  categories: ExpenseCategory[]
  value: string | null | undefined
  onChange: (value: string | null) => void
  allowNone?: boolean
  disabled?: boolean
}) {
  const options = [
    ...(allowNone ? [{ label: "Sin categoría", value: NONE }] : []),
    ...buildOptions(categories),
  ]

  return (
    <Combobox
      options={options}
      value={value ?? (allowNone ? NONE : "")}
      onValueChange={(v) => onChange(v === NONE ? null : v)}
      placeholder="Seleccionar categoría"
      searchPlaceholder="Buscar categoría..."
      emptyMessage="No se encontraron categorías."
      disabled={disabled}
    />
  )
}
