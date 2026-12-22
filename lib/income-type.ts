export type IncomeTypeValue = "1" | "2" | "3"

/** Tipos de ingreso en el orden en que se ofrecen. El valor es el del enum `IncomeType` del back. */
export const INCOME_TYPE_OPTIONS: { label: string; value: IncomeTypeValue }[] = [
  { label: "Flete", value: "1" },
  { label: "Diarias", value: "3" },
  { label: "Otro", value: "2" },
]

// La API manda el nombre del enum; los formularios trabajan con el número.
const VALUES: Record<string, IncomeTypeValue> = {
  "1": "1", Freight: "1",
  "2": "2", Other: "2",
  "3": "3", Detention: "3",
}

export function normalizeIncomeType(type: string | number): IncomeTypeValue {
  return VALUES[String(type)] ?? "1"
}

export function incomeTypeLabel(type: string | number): string {
  const value = normalizeIncomeType(type)
  return INCOME_TYPE_OPTIONS.find((o) => o.value === value)!.label
}
