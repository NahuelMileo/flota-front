type LabeledIncome = {
  description: string
  clientName?: string | null
  receivableId?: string | null
}

/** Detalle escrito a mano: vacío si la descripción es solo el nombre del cliente. */
export function incomeDetail(income: LabeledIncome): string {
  const same = income.clientName?.trim().toLowerCase() === income.description.trim().toLowerCase()
  return same ? "" : income.description
}

/** Cómo se nombra un ingreso en listados: "BBM", "BBM · Carga de soja" o "Venta de chatarra". */
export function incomeLabel(income: LabeledIncome): string {
  return [income.clientName, incomeDetail(income)].filter(Boolean).join(" · ")
}
