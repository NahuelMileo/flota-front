"use client"

import { Combobox } from "@/components/ui/combobox"
import type { ExpenseCategory } from "@/types/expense-category"

const NONE = "none"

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
    ...categories.map((c) => ({ label: c.name, value: c.id })),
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
