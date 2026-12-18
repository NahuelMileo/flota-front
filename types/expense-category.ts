export type ExpenseCategory = {
  id: string
  name: string
  isDefault: boolean
  /** Egresos cargados con la categoría. */
  expenseCount: number
  /** La usa un egreso, costo fijo, concepto o plan de cuotas: no se puede borrar. */
  inUse: boolean
}
