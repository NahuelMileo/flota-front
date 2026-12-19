/* Espejo de Application/Dtos/Dashboard/DashboardSummaryDto.cs del back. */

export type Money = { usd: number; brl: number; uyu: number }

/** Cómo viene el mes y qué falta para cerrarlo. */
export type MonthOutlook = {
  /** Contando hoy; 0 si el mes no empezó. */
  daysElapsed: number
  daysInMonth: number
  fixedCosts: Money
  fixedCostsToDate: Money
  expensesToDate: Money
  pendingCollections: Money
  pendingCollectionsCount: number
  undatedCollectionsCount: number
}
